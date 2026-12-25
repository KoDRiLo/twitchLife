import RAPIER from '@dimforge/rapier3d-compat';
import { VEHICLE_GROUPS, WHEEL_RAYS } from './collisionGroups';
import { rotate, type Quat, type Vec3 } from './geometry';
import { STEP_SECONDS } from './model';
import { clamp } from './numbers';
import { createVehicleHealth, type VehicleHealth } from './vehicleHealth';
import { SPEED_SCALE, SUSPENSION_STIFFNESS, type VehicleType } from './vehicleTypes';

/** Forces and impulses below are for a Vehicle of this mass (kg); heavier ones get proportionally more. */
const REFERENCE_MASS = 1000;
/**
 * How far below the ground a Vehicle (or a Police Officer) stands on, or above its roof (their head), someone can still
 * be at its height (m): a kerb, a slope, a crate stood on; far less than a Parking Garage's storey.
 */
export const LEVEL_GAP = 1;
const MAX_SUSPENSION_FORCE = 20000;
const SUSPENSION_COMPRESSION = 4.4;
const SUSPENSION_RELAXATION = 5.5;
const FRICTION_SLIP = 10.5;
/** The centre of mass this far below the chassis box, so the Vehicle hardly ever rolls over. */
const CENTRE_OF_MASS_BELOW = 0.05;

/** Tilted further than this (the up axis's height, 1 = level), the Vehicle counts as flipped: on its side or roof. */
const FLIPPED_UP = 0.5;

/** Reversing pulls this much of the forward pull, up to TOP_REVERSE_SPEED (or half the top speed, if less). */
const REVERSE_PULL = 0.4;
const TOP_REVERSE_SPEED = 8;
/** Brake impulse per wheel and step. */
const BRAKE = 45;
/** Gentle braking without throttle, so the Vehicle rolls to a stop. */
const COAST_BRAKE = 2;
/** Without a driver (or while the Player Exits) the Vehicle brakes fully. */
const PARKED_BRAKE = BRAKE;
/** Below this speed (m/s), pressing against the direction of travel drives that way instead of braking. */
const REVERSE_BELOW_SPEED = 0.5;

/** Steering lock in radians: sharp at walking pace, gentle at full speed. */
const STEER_SLOW = 0.6;
const STEER_FAST = 0.16;
const STEER_FAST_SPEED = 25 * SPEED_SCALE;
/** How fast the front wheels turn towards the wanted lock (rad/s). */
const STEER_RATE = 3;

/** The handbrake locks the rear wheels and lets them slide sideways. */
const HANDBRAKE = 60;
const HANDBRAKE_SIDE_GRIP = 0.3;
const HANDBRAKE_FRICTION_SLIP = 2.5;

/** What the driver does this step: throttle -1..1 (negative brakes / reverses), steer -1..1 (positive turns left). */
export interface DriverControls {
  throttle: number;
  steer: number;
  handbrake: boolean;
}

export interface VehicleBody {
  readonly type: VehicleType;
  /** Advances the Vehicle's drive, brakes and steering; `undefined` controls mean nobody is driving. Call before world.step(). */
  step(controls: DriverControls | undefined): void;
  /**
   * Calls `visit` with every other collider the chassis would touch if it moved by `offset`, with `margin` metres to
   * spare all round.
   */
  touching(offset: Vec3, margin: number, visit: (collider: RAPIER.Collider) => void): void;
  /** Velocity of the chassis, in m/s. */
  velocity(): Vec3;
  /** A point given relative to the chassis centre, in world coordinates. */
  toWorld(local: Vec3): Vec3;
  /**
   * Distance on the ground plane from `point` to the Vehicle's outline, 0 when inside it; but Infinity when the point is
   * not at the Vehicle's height: further below the ground it stands on, or above its roof, than LEVEL_GAP (so a Vehicle
   * on the level over or under the point, in a Parking Garage, is never near it).
   */
  distanceTo(point: Vec3): number;
  readonly chassis: RAPIER.RigidBody;
  position(): Vec3;
  rotation(): Quat;
  /** Yaw of the Vehicle's nose in radians; 0 faces -Z, positive turns left. */
  heading(): number;
  /** Forward speed in m/s; negative when reversing. */
  speed(): number;
  /** Front wheels' steering angle in radians; positive turns left. */
  readonly steering: number;
  /** How far the wheels have rolled, as an angle in radians. */
  wheelSpin(): number;
  /** On its side or roof. */
  flipped(): boolean;
  /** Its Health (see GLOSSARY.md): worn down, it is Smoking, then Burning, and blows up. */
  readonly health: VehicleHealth;
  /** Puts the Vehicle back on the ground at `at`, upright, facing `heading`, at rest. */
  park(at: Vec3, heading: number): void;
  /** Takes the Vehicle out of the world for good. */
  remove(): void;
}

/** How far the front wheels turn at full steer (rad) at `speed` (m/s): sharp at walking pace, gentle at full speed. */
export const steerLock = (speed: number) => STEER_SLOW + (STEER_FAST - STEER_SLOW) * clamp(Math.abs(speed) / STEER_FAST_SPEED, 0, 1);

/** The Vehicle whose chassis `collider` is, if it is one's: what a bullet or a Blast reaching it wears down. */
export const vehicleOf = (collider: RAPIER.Collider): VehicleBody | undefined =>
  (collider.parent()?.userData as { vehicle?: VehicleBody } | undefined)?.vehicle;

/** The rotation of a Vehicle facing `heading` (0 faces -Z, positive turns left). */
const facing = (heading: number): Quat => ({ x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) });

/** A Rapier raycast vehicle of `type` with arcade tuning, parked on the ground at `at` facing `parkedHeading`. */
export function createVehicleBody(world: RAPIER.World, type: VehicleType, at: Vec3, parkedHeading = 0): VehicleBody {
  const { rideHeight, mass } = type;
  /** Forces and impulses scale with the weight they move. */
  const heft = mass / REFERENCE_MASS;
  const engineForce = (mass * type.acceleration) / 2; // two driven wheels
  const topReverseSpeed = Math.min(TOP_REVERSE_SPEED, type.topSpeed / 2);
  const chassis = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(at.x, at.y + rideHeight, at.z)
      .setRotation(facing(parkedHeading))
      .setLinearDamping(0.05)
      .setAngularDamping(0.5),
  );
  const { halfWidth: w, halfHeight: h, halfLength: l } = type;
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(w, h, l)
      .setCollisionGroups(VEHICLE_GROUPS)
      .setFriction(0.3)
      .setMassProperties(
        mass,
        { x: 0, y: -h - CENTRE_OF_MASS_BELOW, z: 0 },
        { x: (mass / 3) * (h * h + l * l), y: (mass / 3) * (w * w + l * l), z: (mass / 3) * (w * w + h * h) },
        { x: 0, y: 0, z: 0, w: 1 },
      ),
    chassis,
  );

  const controller = world.createVehicleController(chassis);
  controller.indexUpAxis = 1;
  controller.setIndexForwardAxis = 2; // the chassis's Z axis (the car's nose points along -Z)
  for (const wheel of type.wheels) {
    controller.addWheel(
      { x: wheel.x, y: wheel.y, z: wheel.z },
      { x: 0, y: -1, z: 0 },
      { x: -1, y: 0, z: 0 },
      type.suspensionRestLength,
      wheel.radius,
    );
  }
  const wheels = type.wheels.map((_, index) => index);
  const front = wheels.filter((i) => type.wheels[i]!.front);
  const rear = wheels.filter((i) => !type.wheels[i]!.front);
  for (const i of wheels) {
    controller.setWheelSuspensionStiffness(i, SUSPENSION_STIFFNESS);
    controller.setWheelSuspensionCompression(i, SUSPENSION_COMPRESSION);
    controller.setWheelSuspensionRelaxation(i, SUSPENSION_RELAXATION);
    controller.setWheelMaxSuspensionForce(i, MAX_SUSPENSION_FORCE * heft);
    controller.setWheelFrictionSlip(i, FRICTION_SLIP);
  }

  let steering = 0;

  const rotation = (): Quat => chassis.rotation();
  const toWorld = (local: Vec3): Vec3 => {
    const offset = rotate(rotation(), local);
    const centre = chassis.translation();
    return { x: centre.x + offset.x, y: centre.y + offset.y, z: centre.z + offset.z };
  };
  const forward = () => rotate(rotation(), { x: 0, y: 0, z: -1 });
  const heading = () => {
    const nose = forward();
    return Math.atan2(-nose.x, -nose.z);
  };
  const speed = () => {
    const velocity = chassis.linvel();
    const nose = forward();
    return velocity.x * nose.x + velocity.y * nose.y + velocity.z * nose.z;
  };

  const drive = (controls: DriverControls | undefined) => {
    const forwardSpeed = speed();
    let engine = 0;
    let brake = (controls ? COAST_BRAKE : PARKED_BRAKE) * heft;
    const throttle = controls?.throttle ?? 0;
    // Pressing against the direction of travel brakes; once (nearly) stopped it drives that way.
    const against = (throttle > 0 && forwardSpeed < -REVERSE_BELOW_SPEED) || (throttle < 0 && forwardSpeed > REVERSE_BELOW_SPEED);
    if (against) brake = BRAKE * (type.brakes ?? 1) * heft * Math.abs(throttle);
    else if (throttle > 0) engine = engineForce * throttle * clamp(1 - forwardSpeed / type.topSpeed, 0, 1);
    else if (throttle < 0) {
      engine = engineForce * REVERSE_PULL * throttle * clamp(1 + forwardSpeed / topReverseSpeed, 0, 1);
    }
    const handbrake = controls?.handbrake ?? false;
    // The controller's forward axis is +Z, the nose points along -Z: forward drive is a negative force.
    for (const i of rear) controller.setWheelEngineForce(i, -engine);
    for (const i of front) controller.setWheelBrake(i, brake);
    for (const i of rear) {
      controller.setWheelBrake(i, handbrake ? HANDBRAKE * heft : brake);
      controller.setWheelSideFrictionStiffness(i, handbrake ? HANDBRAKE_SIDE_GRIP : 1);
      controller.setWheelFrictionSlip(i, handbrake ? HANDBRAKE_FRICTION_SLIP : FRICTION_SLIP);
    }

    const lock = steerLock(forwardSpeed);
    const wanted = (controls?.steer ?? 0) * lock;
    const maxChange = STEER_RATE * STEP_SECONDS;
    steering += clamp(wanted - steering, -maxChange, maxChange);
    for (const i of front) controller.setWheelSteering(i, steering);
  };

  const body: VehicleBody = {
    type,
    step(controls) {
      // Left at rest, a Vehicle falls asleep: its wheels need no updating until a driver, or a crash, wakes it.
      if (controls) chassis.wakeUp();
      else if (chassis.isSleeping()) return;
      drive(controls);
      // Its wheels roll over a thrown Pedestrian's limbs as if they were not there (its chassis shoves them aside), and
      // bump over a fallen lamp.
      controller.updateVehicle(STEP_SECONDS, undefined, WHEEL_RAYS);
    },
    toWorld,
    touching(offset, margin, visit) {
      const grown = new RAPIER.Cuboid(w + margin, h + margin, l + margin);
      const found: RAPIER.Collider[] = [];
      const centre = chassis.translation();
      const moved = { x: centre.x + offset.x, y: centre.y + offset.y, z: centre.z + offset.z };
      world.intersectionsWithShape(moved, rotation(), grown, (collider) => {
        found.push(collider);
        return true;
      }, undefined, undefined, undefined, chassis);
      found.forEach(visit);
    },
    velocity: () => ({ ...chassis.linvel() }),
    distanceTo(point) {
      const centre = chassis.translation();
      const { x, y, z, w: qw } = rotation();
      const local = rotate(
        { x: -x, y: -y, z: -z, w: qw }, // the inverse rotation: into the Vehicle's frame
        { x: point.x - centre.x, y: point.y - centre.y, z: point.z - centre.z },
      );
      // Below: from the ground it stands on (its ride height under its centre); above: from its roof.
      const off = local.y < 0 ? -local.y - Math.max(h, type.rideHeight) : local.y - h;
      if (off > LEVEL_GAP) return Infinity;
      return Math.hypot(Math.max(0, Math.abs(local.x) - w), Math.max(0, Math.abs(local.z) - l));
    },
    chassis,
    position: () => ({ ...chassis.translation() }),
    rotation: () => ({ ...rotation() }),
    heading,
    speed,
    get steering() {
      return steering;
    },
    wheelSpin: () => controller.wheelRotation(rear[0]!) ?? 0,
    flipped: () => rotate(rotation(), { x: 0, y: 1, z: 0 }).y < FLIPPED_UP,
    park(spot, towards) {
      chassis.setTranslation({ x: spot.x, y: spot.y + rideHeight, z: spot.z }, true);
      chassis.setRotation(facing(towards), true);
      chassis.setLinvel({ x: 0, y: 0, z: 0 }, true);
      chassis.setAngvel({ x: 0, y: 0, z: 0 }, true);
      steering = 0;
    },
    health: createVehicleHealth(type.health),
    remove() {
      world.removeVehicleController(controller);
      world.removeRigidBody(chassis);
    },
  };
  chassis.userData = { vehicle: body };
  return body;
}
