import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Quat, Vec3 } from './geometry';
import { GRAVITY, STEP_SECONDS } from './model';
import { createRagdoll, RAGDOLL_PARTS, type RagdollPart, type RagdollPose } from './ragdoll';

beforeAll(() => RAPIER.init());

/** Each part with the part it hangs from. */
const JOINED: [RagdollPart, RagdollPart][] = [
  ['chest', 'pelvis'],
  ['head', 'chest'],
  ['upperArmLeft', 'chest'],
  ['forearmLeft', 'upperArmLeft'],
  ['upperArmRight', 'chest'],
  ['forearmRight', 'upperArmRight'],
  ['thighLeft', 'pelvis'],
  ['shinLeft', 'thighLeft'],
  ['thighRight', 'pelvis'],
  ['shinRight', 'thighRight'],
];

/** The knees and elbows: the part bent, the part it bends from, the way it bends about (in the T-pose), how far. */
const HINGES: [RagdollPart, RagdollPart, Vec3, number][] = [
  ['shinLeft', 'thighLeft', { x: -1, y: 0, z: 0 }, 2.4],
  ['shinRight', 'thighRight', { x: -1, y: 0, z: 0 }, 2.4],
  ['forearmLeft', 'upperArmLeft', { x: 0, y: -1, z: 0 }, 2.5],
  ['forearmRight', 'upperArmRight', { x: 0, y: 1, z: 0 }, 2.5],
];

const apart = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** How far `child` is turned about `axis` from `parent` (rad): q⁻¹(parent) · q(child), about the axis. */
function bent(parent: Quat, child: Quat, axis: Vec3) {
  const [a, b] = [{ x: -parent.x, y: -parent.y, z: -parent.z, w: parent.w }, child];
  const relative = {
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  };
  const along = relative.x * axis.x + relative.y * axis.y + relative.z * axis.z;
  let angle = 2 * Math.atan2(along, relative.w);
  if (angle > Math.PI) angle -= 2 * Math.PI;
  if (angle < -Math.PI) angle += 2 * Math.PI;
  return angle;
}

/**
 * On flat ground (its top at y = 0), a body standing at the origin side on to a Vehicle going north (-Z) at `speed`
 * m/s, thrown on north as fast, rising, tumbling over backwards; run for `seconds`, watching each step.
 */
function thrown(speed: number, seconds: number, watch: (pose: RagdollPose, standing: RagdollPose) => void = () => {}) {
  const world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
  world.timestep = STEP_SECONDS;
  world.createCollider(RAPIER.ColliderDesc.cuboid(500, 1, 500).setTranslation(0, -1, 0));
  world.step();
  const before = { bodies: world.bodies.len(), colliders: world.colliders.len(), joints: world.impulseJoints.len() };
  const ragdoll = createRagdoll(world, { x: 0, y: 0, z: 0 }, -Math.PI / 2, { x: 0, y: Math.min(4, speed * 0.2), z: -speed }, { x: Math.min(8, speed * 0.35), y: 0, z: 0 });
  const standing = ragdoll.pose();
  let highest = 0;
  for (let step = 0; step < seconds / STEP_SECONDS; step++) {
    world.step();
    ragdoll.step(STEP_SECONDS);
    const pose = ragdoll.pose();
    highest = Math.max(highest, pose.pelvis.position.y);
    watch(pose, standing);
  }
  return { world, ragdoll, standing, highest, before };
}

describe('A thrown body (ragdoll)', () => {
  it('flies on, lands, tumbles and comes to rest lying on the ground some metres on', () => {
    const { ragdoll, standing, highest } = thrown(10, 6);
    // Up off its feet, its hips higher than standing.
    expect(highest).toBeGreaterThan(standing.pelvis.position.y + 0.1);
    expect(ragdoll.lying).toBe(true);
    const hips = ragdoll.hips();
    expect(-hips.z).toBeGreaterThan(4);
    expect(-hips.z).toBeLessThan(16);
    // Lying (flat, on its side or curled up; not sitting up): every joint low, none sunk into the ground.
    for (const part of RAGDOLL_PARTS) {
      const { y } = ragdoll.pose()[part].position;
      expect(y, part).toBeGreaterThan(-0.02);
      expect(y, part).toBeLessThan(0.5);
    }
  });

  it('does not lie still while it is still sliding or rolling', () => {
    const { ragdoll } = thrown(15, 1);
    expect(ragdoll.lying).toBe(false);
  });

  it('holds together at speed, its knees and elbows bending only the way they do', () => {
    let pulled = 0;
    let least = Infinity;
    let most = -Infinity;
    thrown(20, 5, (pose, standing) => {
      // Each joint holds its part where it hangs from the other: the two pivots stay as far apart as standing.
      for (const [child, parent] of JOINED) {
        const length = apart(standing[child].position, standing[parent].position);
        pulled = Math.max(pulled, Math.abs(apart(pose[child].position, pose[parent].position) - length));
      }
      for (const [child, parent, axis, bend] of HINGES) {
        const angle = bent(pose[parent].rotation, pose[child].rotation, axis);
        least = Math.min(least, angle);
        most = Math.max(most, angle - bend);
      }
    });
    expect(pulled).toBeLessThan(0.2);
    // Never bent backwards, nor further than they go (a little give either way).
    expect(least).toBeGreaterThan(-0.15);
    expect(most).toBeLessThan(0.15);
  });

  it('taken out of the world, leaves nothing of itself behind', () => {
    const { world, ragdoll, before } = thrown(10, 0.5);
    expect(world.bodies.len()).toBe(before.bodies + RAGDOLL_PARTS.length);
    ragdoll.remove();
    world.step();
    expect({ bodies: world.bodies.len(), colliders: world.colliders.len(), joints: world.impulseJoints.len() }).toEqual(before);
  });
});
