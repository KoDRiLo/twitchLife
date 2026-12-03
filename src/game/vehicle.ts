import RAPIER from '@dimforge/rapier3d-compat';
import { rotate, type Quat, type Vec3 } from './geometry';
import { STEP_SECONDS } from './model';
import { clamp } from './numbers';

/** The placeholder car's size, in metres; it faces -Z when its heading is 0. */
export const VEHICLE_SHAPE = {
  halfWidth: 0.9,
  halfHeight: 0.4,
  halfLength: 2.1,
  wheelRadius: 0.36,
  /** Wheel hubs relative to the chassis centre; front wheels first, left (-X) before right. */
  wheels: [
    { x: -0.8, z: -1.35 },
    { x: 0.8, z: -1.35 },
    { x: -0.8, z: 1.35 },
    { x: 0.8, z: 1.35 },
  ],
  wheelHubHeight: -0.15,
  suspensionRestLength: 0.35,
} as const;

const MASS = 1000;
/** Centre of mass well below the chassis centre, so the car hardly ever rolls over. */
const CENTRE_OF_MASS: Vec3 = { x: 0, y: -0.45, z: 0 };
const SUSPENSION_REST_LENGTH = VEHICLE_SHAPE.suspensionRestLength;
const SUSPENSION_STIFFNESS = 30;
const SUSPENSION_COMPRESSION = 4.4;
const SUSPENSION_RELAXATION = 5.5;
const MAX_SUSPENSION_FORCE = 20000;
const FRICTION_SLIP = 10.5;

/** Rear-wheel drive force at a standstill, per wheel (N); it fades out towards TOP_SPEED. */
const ENGINE_FORCE = 4500;
const REVERSE_FORCE = 1800;
const TOP_SPEED = 32;
const TOP_REVERSE_SPEED = 8;
/** Brake impulse per wheel and step. */
const BRAKE = 45;
/** Gentle braking without throttle, so the car rolls to a stop. */
const COAST_BRAKE = 2;
const PARKED_BRAKE = 20;
/** Below this speed (m/s), pressing against the direction of travel drives that way instead of braking. */
const REVERSE_BELOW_SPEED = 0.5;

/** Steering lock in radians: sharp at walking pace, gentle at full speed. */
const STEER_SLOW = 0.6;
const STEER_FAST = 0.16;
const STEER_FAST_SPEED = 25;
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
  /** Advances the car's drive, brakes and steering; `undefined` controls mean nobody is driving. Call before world.step(). */
  step(controls: DriverControls | undefined): void;
  /** A point given relative to the chassis centre, in world coordinates. */
  toWorld(local: Vec3): Vec3;
  /** Distance on the ground plane from `point` to the car's outline; 0 when inside it. */
  distanceTo(point: Vec3): number;
  readonly chassis: RAPIER.RigidBody;
  position(): Vec3;
  rotation(): Quat;
  /** Yaw of the car's nose in radians; 0 faces -Z, positive turns left. */
  heading(): number;
  /** Forward speed in m/s; negative when reversing. */
  speed(): number;
  /** Front wheels' steering angle in radians; positive turns left. */
  readonly steering: number;
  /** How far the wheels have rolled, as an angle in radians. */
  wheelSpin(): number;
}

/** A Rapier raycast vehicle with arcade tuning, parked on the ground at `at` facing -Z. */
export function createVehicleBody(world: RAPIER.World, at: Vec3): VehicleBody {
  const rideHeight = SUSPENSION_REST_LENGTH + VEHICLE_SHAPE.wheelRadius - VEHICLE_SHAPE.wheelHubHeight;
  const chassis = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(at.x, at.y + rideHeight, at.z)
      .setLinearDamping(0.05)
      .setAngularDamping(0.5)
      .setCanSleep(false),
  );
  const { halfWidth: w, halfHeight: h, halfLength: l } = VEHICLE_SHAPE;
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(w, h, l)
      .setFriction(0.3)
      .setMassProperties(
        MASS,
        CENTRE_OF_MASS,
        { x: (MASS / 3) * (h * h + l * l), y: (MASS / 3) * (w * w + l * l), z: (MASS / 3) * (w * w + h * h) },
        { x: 0, y: 0, z: 0, w: 1 },
      ),
    chassis,
  );

  const controller = world.createVehicleController(chassis);
  controller.indexUpAxis = 1;
  controller.setIndexForwardAxis = 2; // the chassis's Z axis (the car's nose points along -Z)
  for (const wheel of VEHICLE_SHAPE.wheels) {
    controller.addWheel(
      { x: wheel.x, y: VEHICLE_SHAPE.wheelHubHeight, z: wheel.z },
      { x: 0, y: -1, z: 0 },
      { x: -1, y: 0, z: 0 },
      SUSPENSION_REST_LENGTH,
      VEHICLE_SHAPE.wheelRadius,
    );
  }
  const wheels = VEHICLE_SHAPE.wheels.map((_, index) => index);
  const front = [0, 1];
  const rear = [2, 3];
  for (const i of wheels) {
    controller.setWheelSuspensionStiffness(i, SUSPENSION_STIFFNESS);
    controller.setWheelSuspensionCompression(i, SUSPENSION_COMPRESSION);
    controller.setWheelSuspensionRelaxation(i, SUSPENSION_RELAXATION);
    controller.setWheelMaxSuspensionForce(i, MAX_SUSPENSION_FORCE);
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
    let brake = controls ? COAST_BRAKE : PARKED_BRAKE;
    const throttle = controls?.throttle ?? 0;
    // Pressing against the direction of travel brakes; once (nearly) stopped it drives that way.
    const against = (throttle > 0 && forwardSpeed < -REVERSE_BELOW_SPEED) || (throttle < 0 && forwardSpeed > REVERSE_BELOW_SPEED);
    if (against) brake = BRAKE * Math.abs(throttle);
    else if (throttle > 0) engine = ENGINE_FORCE * throttle * clamp(1 - forwardSpeed / TOP_SPEED, 0, 1);
    else if (throttle < 0) engine = REVERSE_FORCE * throttle * clamp(1 + forwardSpeed / TOP_REVERSE_SPEED, 0, 1);
    const handbrake = controls?.handbrake ?? false;
    // The controller's forward axis is +Z, the nose points along -Z: forward drive is a negative force.
    for (const i of rear) controller.setWheelEngineForce(i, -engine);
    for (const i of front) controller.setWheelBrake(i, brake);
    for (const i of rear) {
      controller.setWheelBrake(i, handbrake ? HANDBRAKE : brake);
      controller.setWheelSideFrictionStiffness(i, handbrake ? HANDBRAKE_SIDE_GRIP : 1);
      controller.setWheelFrictionSlip(i, handbrake ? HANDBRAKE_FRICTION_SLIP : FRICTION_SLIP);
    }

    const lock = STEER_SLOW + (STEER_FAST - STEER_SLOW) * clamp(Math.abs(forwardSpeed) / STEER_FAST_SPEED, 0, 1);
    const wanted = (controls?.steer ?? 0) * lock;
    const maxChange = STEER_RATE * STEP_SECONDS;
    steering += clamp(wanted - steering, -maxChange, maxChange);
    for (const i of front) controller.setWheelSteering(i, steering);
  };

  return {
    step(controls) {
      drive(controls);
      controller.updateVehicle(STEP_SECONDS);
    },
    toWorld,
    distanceTo(point) {
      const centre = chassis.translation();
      const yaw = heading();
      const dx = point.x - centre.x;
      const dz = point.z - centre.z;
      // Into the car's frame (rotation about Y by -heading).
      const localX = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
      const localZ = Math.sin(yaw) * dx + Math.cos(yaw) * dz;
      return Math.hypot(Math.max(0, Math.abs(localX) - w), Math.max(0, Math.abs(localZ) - l));
    },
    chassis,
    position: () => ({ ...chassis.translation() }),
    rotation: () => ({ ...rotation() }),
    heading,
    speed,
    get steering() {
      return steering;
    },
    wheelSpin: () => controller.wheelRotation(2) ?? 0,
  };
}
