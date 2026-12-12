import RAPIER from '@dimforge/rapier3d-compat';
import { LIMB_GROUPS, LYING_LIMB_GROUPS } from './collisionGroups';
import { aboutAxis, compose, cross, rotate, type Quat, type Vec3 } from './geometry';

/**
 * A thrown Pedestrian's body (a ragdoll): limp, its parts joined at the waist, neck, shoulders, elbows, hips and
 * knees, each bending only so far as a person's does. It flies where it was thrown, tumbles, and lies where it comes to
 * rest. Its parts are laid out as the Pedestrians' figure stands in its T-pose (see the models in
 * public/models/pedestrians/: the man's, the woman's a little smaller): feet at the origin, facing -Z, its right +X.
 */

export const RAGDOLL_PARTS = [
  'pelvis',
  'chest',
  'head',
  'upperArmLeft',
  'forearmLeft',
  'upperArmRight',
  'forearmRight',
  'thighLeft',
  'shinLeft',
  'thighRight',
  'shinRight',
] as const;
export type RagdollPart = (typeof RAGDOLL_PARTS)[number];

/**
 * Where a part is: the joint it turns about (the pelvis: the middle of its hips; the chest: the waist; the head: the
 * neck; and so on down each limb), and how it is turned from the T-pose.
 */
export interface PartPose {
  position: Vec3;
  rotation: Quat;
}
export type RagdollPose = Record<RagdollPart, PartPose>;

/** A shape of a part: a capsule lying along X (an arm) or standing along Y (a leg), a box with rounded edges, a ball. */
type Shape =
  | { capsule: { halfHeight: number; radius: number; along: 'x' | 'y' } }
  | { box: Vec3; rounded: number }
  | { ball: number };

/** Turning so far either way about each axis (rad, the least first). */
interface Ball {
  kind: 'ball';
  /** The joint's axes: the parent's own (T-pose) axes, or these turned so (the shoulders': along the hanging arm). */
  frame?: Quat;
  x: readonly [number, number];
  y: readonly [number, number];
  z: readonly [number, number];
}
/** Bending one way about `axis` (in the T-pose), from straight to `bend` (rad). */
interface Hinge {
  kind: 'hinge';
  axis: Vec3;
  bend: number;
}

interface PartDefinition {
  parent?: RagdollPart;
  /** The joint it turns about, in the T-pose. */
  pivot: Vec3;
  /** Its shapes, each with its middle `at` (in the T-pose) and its mass (kg). */
  shapes: { shape: Shape; at: Vec3; mass: number }[];
  joint?: Ball | Hinge;
  /** How it hangs, standing, turned from the T-pose about its pivot (the arms: down at the sides). */
  hang?: Quat;
}

const Z_AXIS = { x: 0, y: 0, z: 1 };
/** A capsule's own axis is Y; one along X is turned so. */
const ALONG_X = aboutAxis(Z_AXIS, -Math.PI / 2);
const IDENTITY: Quat = { x: 0, y: 0, z: 0, w: 1 };

/** An arm (`side` -1 the left, +1 the right): upper arm from the shoulder, forearm and hand from the elbow. */
function arm(side: -1 | 1): Partial<Record<RagdollPart, PartDefinition>> {
  const [upper, fore]: RagdollPart[] = side < 0 ? ['upperArmLeft', 'forearmLeft'] : ['upperArmRight', 'forearmRight'];
  // Down at its side: the left arm (along -X) turned anticlockwise about Z as seen from behind, the right one clockwise.
  const hang = aboutAxis(Z_AXIS, (-side * Math.PI) / 2);
  return {
    [upper!]: {
      parent: 'chest',
      pivot: { x: 0.212 * side, y: 1.455, z: 0.065 },
      shapes: [{ shape: { capsule: { halfHeight: 0.1, radius: 0.055, along: 'x' } }, at: { x: 0.338 * side, y: 1.455, z: 0.069 }, mass: 2.2 }],
      // About the hanging arm: twisting about itself (X), swinging forward and back (Y, forward is +Y for the right
      // arm), out to the side and up (Z, outwards is +Z for the right arm).
      joint: {
        kind: 'ball',
        frame: hang,
        x: [-1.2, 1.2],
        y: side < 0 ? [-2.6, 0.9] : [-0.9, 2.6],
        z: side < 0 ? [-2.6, 0.3] : [-0.3, 2.6],
      },
      hang,
    },
    [fore!]: {
      parent: upper,
      pivot: { x: 0.463 * side, y: 1.455, z: 0.073 },
      shapes: [{ shape: { capsule: { halfHeight: 0.19, radius: 0.045, along: 'x' } }, at: { x: 0.696 * side, y: 1.455, z: 0.07 }, mass: 1.8 }],
      // The elbow bends the forearm forward (towards -Z, in the T-pose).
      joint: { kind: 'hinge', axis: { x: 0, y: side, z: 0 }, bend: 2.5 },
    },
  };
}

/** A leg (`side` -1 the left, +1 the right): thigh from the hip, shin and foot from the knee. */
function leg(side: -1 | 1): Partial<Record<RagdollPart, PartDefinition>> {
  const [thigh, shin]: RagdollPart[] = side < 0 ? ['thighLeft', 'shinLeft'] : ['thighRight', 'shinRight'];
  return {
    [thigh!]: {
      parent: 'pelvis',
      pivot: { x: 0.114 * side, y: 0.971, z: 0.036 },
      shapes: [{ shape: { capsule: { halfHeight: 0.14, radius: 0.075, along: 'y' } }, at: { x: 0.114 * side, y: 0.757, z: 0.036 }, mass: 8.5 }],
      // Forward (X: +), twisting (Y), out to the side (Z: outwards is - for the left leg).
      joint: { kind: 'ball', x: [-0.4, 1.9], y: [-0.6, 0.6], z: side < 0 ? [-0.8, 0.25] : [-0.25, 0.8] },
    },
    [shin!]: {
      parent: thigh,
      pivot: { x: 0.114 * side, y: 0.542, z: 0.036 },
      shapes: [
        { shape: { capsule: { halfHeight: 0.173, radius: 0.055, along: 'y' } }, at: { x: 0.114 * side, y: 0.314, z: 0.062 }, mass: 3.3 },
        { shape: { box: { x: 0.035, y: 0.025, z: 0.115 }, rounded: 0.01 }, at: { x: 0.114 * side, y: 0.035, z: -0.005 }, mass: 1.2 },
      ],
      // The knee bends the shin back (towards +Z).
      joint: { kind: 'hinge', axis: { x: -1, y: 0, z: 0 }, bend: 2.4 },
    },
  };
}

const PARTS: Record<RagdollPart, PartDefinition> = {
  pelvis: {
    pivot: { x: 0, y: 0.949, z: 0.043 },
    shapes: [{ shape: { capsule: { halfHeight: 0.06, radius: 0.12, along: 'x' } }, at: { x: 0, y: 0.97, z: 0.033 }, mass: 11 }],
  },
  chest: {
    parent: 'pelvis',
    pivot: { x: 0, y: 1.072, z: 0.007 },
    shapes: [{ shape: { box: { x: 0.13, y: 0.17, z: 0.075 }, rounded: 0.04 }, at: { x: 0, y: 1.3, z: 0.01 }, mass: 24 }],
    // Bending forward (X: -) and back, twisting (Y), to the side (Z).
    joint: { kind: 'ball', x: [-1.05, 0.45], y: [-0.6, 0.6], z: [-0.5, 0.5] },
  },
  head: {
    parent: 'chest',
    pivot: { x: 0, y: 1.52, z: 0.041 },
    shapes: [{ shape: { ball: 0.115 }, at: { x: 0, y: 1.695, z: 0.01 }, mass: 5 }],
    // Nodding (X: - is the chin down), turning (Y), tilting (Z).
    joint: { kind: 'ball', x: [-0.7, 0.6], y: [-1, 1], z: [-0.5, 0.5] },
  },
  ...arm(-1),
  ...arm(1),
  ...leg(-1),
  ...leg(1),
} as Record<RagdollPart, PartDefinition>;

/**
 * How limp it is: each joint's turning is damped by `joints` (1/s); the body slows in the air (`air`, 1/s) and its
 * turning more (`spin`, 1/s). On the ground it slides with `friction`, hardly bouncing (`bounce`). Its parts get
 * `iterations` more solver passes than other bodies, so its joints hold together at speed. With none of its parts
 * going faster than `still` (m/s) for `settle` seconds, it lies still.
 */
const LIMP = { joints: 2, air: 0.05, spin: 0.6, friction: 1, bounce: 0.05, iterations: 4, still: 0.3, settle: 0.5 };

const minus = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const plus = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });

function colliderOf({ shape }: { shape: Shape }): RAPIER.ColliderDesc {
  if ('capsule' in shape) {
    const { halfHeight, radius, along } = shape.capsule;
    const desc = RAPIER.ColliderDesc.capsule(halfHeight, radius);
    return along === 'x' ? desc.setRotation(ALONG_X) : desc;
  }
  if ('box' in shape) return RAPIER.ColliderDesc.roundCuboid(shape.box.x, shape.box.y, shape.box.z, shape.rounded);
  return RAPIER.ColliderDesc.ball(shape.ball);
}

/** The ragdoll's middle (its centre of mass), standing with its arms down. */
function standingCentre(): Vec3 {
  let mass = 0;
  const sum = { x: 0, y: 0, z: 0 };
  for (const part of RAGDOLL_PARTS) {
    const { at: hung } = standingPlace(part);
    for (const { at, mass: m } of PARTS[part].shapes) {
      const offset = rotate(standingTurn(part), minus(at, PARTS[part].pivot));
      const centre = plus(hung, offset);
      sum.x += centre.x * m;
      sum.y += centre.y * m;
      sum.z += centre.z * m;
      mass += m;
    }
  }
  return { x: sum.x / mass, y: sum.y / mass, z: sum.z / mass };
}

/** How `part` is turned standing: its own hang after its parent's. */
function standingTurn(part: RagdollPart): Quat {
  const { parent, hang = IDENTITY } = PARTS[part];
  return parent ? compose(standingTurn(parent), hang) : hang;
}

/** Where `part`'s pivot is standing (feet at the origin, facing -Z), its parent's hang carrying it. */
function standingPlace(part: RagdollPart): { at: Vec3 } {
  const { parent, pivot } = PARTS[part];
  if (!parent) return { at: pivot };
  const { at } = standingPlace(parent);
  return { at: plus(at, rotate(standingTurn(parent), minus(pivot, PARTS[parent].pivot))) };
}

/**
 * Throws a ragdoll into `world`: standing with its feet at `feet`, facing `facing` (rad; 0 faces -Z), its arms at
 * its sides, its middle going at `velocity` (m/s) and the whole of it turning at `spin` (rad/s, about its middle).
 */
export function createRagdoll(world: RAPIER.World, feet: Vec3, facing: number, velocity: Vec3, spin: Vec3) {
  const yaw = aboutAxis({ x: 0, y: 1, z: 0 }, facing);
  const middle = plus(feet, rotate(yaw, standingCentre()));
  // A ball joint's limits and damping, axis by axis: the joint set's own calls (rapier.js has none on the joint for them).
  const raw = world.impulseJoints.raw as unknown as {
    jointSetLimits(handle: number, axis: number, min: number, max: number): void;
    jointConfigureMotorVelocity(handle: number, axis: number, velocity: number, factor: number): void;
  };
  const bodies = {} as Record<RagdollPart, RAPIER.RigidBody>;

  for (const part of RAGDOLL_PARTS) {
    const definition = PARTS[part];
    const turn = compose(yaw, standingTurn(part));
    const at = plus(feet, rotate(yaw, standingPlace(part).at));
    // Each point of it moves with its middle and turns with the whole: v = velocity + spin × (point − middle).
    let mass = 0;
    const centre = { x: 0, y: 0, z: 0 };
    for (const shape of definition.shapes) {
      const point = plus(at, rotate(turn, minus(shape.at, definition.pivot)));
      centre.x += point.x * shape.mass;
      centre.y += point.y * shape.mass;
      centre.z += point.z * shape.mass;
      mass += shape.mass;
    }
    const linvel = plus(velocity, cross(spin, minus({ x: centre.x / mass, y: centre.y / mass, z: centre.z / mass }, middle)));
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(at.x, at.y, at.z)
        .setRotation(turn)
        .setLinvel(linvel.x, linvel.y, linvel.z)
        .setAngvel(spin)
        .setLinearDamping(LIMP.air)
        .setAngularDamping(LIMP.spin)
        .setCcdEnabled(true)
        .setAdditionalSolverIterations(LIMP.iterations)
        // Vehicles shove it aside without feeling it (as if it weighed nothing to them).
        .setDominanceGroup(-1),
    );
    for (const shape of definition.shapes) {
      const offset = minus(shape.at, definition.pivot);
      const desc = colliderOf(shape)
        .setTranslation(offset.x, offset.y, offset.z)
        .setMass(shape.mass)
        // Its own grip and bounce, whatever it lands on (the ground's own grip is less).
        .setFriction(LIMP.friction)
        .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Max)
        .setRestitution(LIMP.bounce)
        .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min)
        .setCollisionGroups(LIMB_GROUPS);
      world.createCollider(desc, body);
    }
    bodies[part] = body;

    const { parent, joint } = definition;
    if (!parent || !joint) continue;
    const anchor = minus(definition.pivot, PARTS[parent].pivot);
    if (joint.kind === 'hinge') {
      const hinge = world.createImpulseJoint(RAPIER.JointData.revolute(anchor, { x: 0, y: 0, z: 0 }, joint.axis), bodies[parent], body, true) as RAPIER.RevoluteImpulseJoint;
      hinge.setLimits(0, joint.bend);
      hinge.configureMotorVelocity(0, LIMP.joints);
      hinge.setContactsEnabled(false);
    } else {
      const ball = world.createImpulseJoint(RAPIER.JointData.spherical(anchor, { x: 0, y: 0, z: 0 }), bodies[parent], body, true) as RAPIER.SphericalImpulseJoint;
      if (joint.frame) ball.setFrameX1(joint.frame);
      const axes = [
        [RAPIER.JointAxis.AngX, joint.x],
        [RAPIER.JointAxis.AngY, joint.y],
        [RAPIER.JointAxis.AngZ, joint.z],
      ] as const;
      for (const [axis, [min, max]] of axes) {
        raw.jointSetLimits(ball.handle, axis, min, max);
        raw.jointConfigureMotorVelocity(ball.handle, axis, 0, LIMP.joints);
      }
      ball.setContactsEnabled(false);
    }
  }

  /** How long it has been still (s), and whether it lies still now (for good: Vehicles drive through it then). */
  let still = 0;
  let lying = false;

  return {
    /**
     * After a step of the world: once it has kept still long enough, it lies still, and Vehicles no longer touch it
     * (so a low one driven over it does not flip it up into the air off its chassis' edge).
     */
    step(seconds: number) {
      if (lying) return;
      const moving = RAGDOLL_PARTS.some((part) => {
        const { x, y, z } = bodies[part].linvel();
        return Math.hypot(x, y, z) > LIMP.still;
      });
      still = moving ? 0 : still + seconds;
      if (still < LIMP.settle) return;
      lying = true;
      for (const part of RAGDOLL_PARTS) {
        const body = bodies[part];
        for (let i = 0; i < body.numColliders(); i++) body.collider(i).setCollisionGroups(LYING_LIMB_GROUPS);
      }
    },
    /** It lies still (see `step`). */
    get lying() {
      return lying;
    },
    /** Where each part is now. */
    pose(): RagdollPose {
      return Object.fromEntries(
        RAGDOLL_PARTS.map((part) => [part, { position: { ...bodies[part].translation() }, rotation: { ...bodies[part].rotation() } }]),
      ) as RagdollPose;
    },
    /** The middle of its hips. */
    hips: (): Vec3 => ({ ...bodies.pelvis.translation() }),
    /** Takes it out of the world, joints and all. */
    remove() {
      for (const part of RAGDOLL_PARTS) world.removeRigidBody(bodies[part]);
    },
  };
}

export type Ragdoll = ReturnType<typeof createRagdoll>;
