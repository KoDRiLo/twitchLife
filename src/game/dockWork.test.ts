import RAPIER from '@dimforge/rapier3d-compat';
import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, CRANE_BOOM, tileKindAt } from './district';
import { craneWork, createDockWork, DOCK_WORK, KEEP_CLEAR, ROUND_SECONDS, stackCell, workingCranes, type CraneWorkPose, type WorkingCrane } from './dockWork';
import type { Box } from './geometry';
import { GRAVITY, STEP_SECONDS } from './model';
import { SHIP } from './ship';

const city = buildCity(coralBay);
const [ship] = city.ships;
const cranes = workingCranes(city);
const { length, width, height } = SHIP.container;
/** One whole turn of the stacks: each filled and emptied once. */
const TURN = ROUND_SECONDS * DOCK_WORK.rows.length * DOCK_WORK.high;
/** How high a container's top is when it has gone down into the hold. */
const inHold = (crane: WorkingCrane) => crane.deck - DOCK_WORK.intoHold;

/** Every container about `crane`: on its stacks, or hanging from its spreader (its middle, and how far it is turned across). */
function containers(crane: WorkingCrane, pose: CraneWorkPose) {
  const at = new Map<number, { x: number; y: number; z: number; turn: number }>();
  pose.stacks.forEach((stack, row) =>
    stack.forEach((number, level) => {
      const { center } = stackCell(crane, row, level);
      at.set(number, { ...center, turn: 0 });
    }),
  );
  if (pose.carried !== undefined) at.set(pose.carried, { x: pose.trolley, y: pose.hook - height / 2, z: crane.z, turn: pose.turn });
  return at;
}

/** Whether a container lying at (x, z), turned `turn` of the way across, overlaps `box` seen from above. */
function overlapsFromAbove({ x, z, turn }: { x: number; z: number; turn: number }, { center, halfExtents: half }: Box): boolean {
  const angle = (turn * Math.PI) / 2;
  // The container's own axes: along (its length) and across, from above.
  const axes = [
    { x: Math.sin(angle), z: Math.cos(angle) },
    { x: Math.cos(angle), z: -Math.sin(angle) },
  ];
  const own = [length / 2, width / 2];
  const corners = [-1, 1].flatMap((a) =>
    [-1, 1].map((b) => ({ x: x + a * own[0]! * axes[0]!.x + b * own[1]! * axes[1]!.x, z: z + a * own[0]! * axes[0]!.z + b * own[1]! * axes[1]!.z })),
  );
  // Separated along the box's axes?
  if (corners.every((c) => c.x <= center.x - half.x) || corners.every((c) => c.x >= center.x + half.x)) return false;
  if (corners.every((c) => c.z <= center.z - half.z) || corners.every((c) => c.z >= center.z + half.z)) return false;
  // Separated along the container's axes?
  const boxCorners = [-1, 1].flatMap((a) => [-1, 1].map((b) => ({ x: center.x + a * half.x, z: center.z + b * half.z })));
  return axes.every((axis, i) => {
    const middle = x * axis.x + z * axis.z;
    const along = boxCorners.map((c) => c.x * axis.x + c.z * axis.z - middle);
    return !(along.every((d) => d <= -own[i]!) || along.every((d) => d >= own[i]!));
  });
}

describe('The cranes at work', () => {
  it('four cranes work the Container Ship, each abreast of an open hatch in its deck that its boom reaches across', () => {
    expect(cranes).toHaveLength(4);
    const cargo = city.solids.filter(({ kind }) => kind === 'ship-cargo');
    for (const crane of cranes) {
      expect(ship!.cranes).toContainEqual({ x: crane.x, z: crane.z });
      // Nothing stands on the hatch: its cells are open down into the hold.
      for (const x of crane.cells) {
        const inTheWay = cargo.filter(
          ({ box: { center, halfExtents: half } }) => Math.abs(center.x - x) < half.x + width / 2 - 0.01 && Math.abs(center.z - crane.z) < half.z + length / 2 - 0.01,
        );
        expect(inTheWay).toEqual([]);
        expect(Math.abs(x - crane.x)).toBeLessThanOrEqual(CRANE_BOOM.out - DOCK_WORK.trolley.size / 2);
      }
      // And back over every stack behind it.
      for (const x of crane.rows) expect(Math.abs(x - crane.x)).toBeLessThanOrEqual(CRANE_BOOM.back - DOCK_WORK.trolley.size / 2);
    }
  });

  it('behind each, three stacks stand on the quay, never more than three high, with six containers on them between rounds', () => {
    for (const crane of cranes) {
      for (let row = 0; row < DOCK_WORK.rows.length; row++) {
        const { center, halfExtents: half } = stackCell(crane, row, 0);
        for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
          expect(tileKindAt(city, { x: center.x + dx * half.x, z: center.z + dz * half.z })).toBe('quay');
        }
      }
      for (let n = -20; n < 20; n++) {
        const pose = craneWork(crane, n * ROUND_SECONDS);
        expect(pose.stacks).toHaveLength(3);
        for (const stack of pose.stacks) expect(stack.length).toBeLessThanOrEqual(3);
        expect(pose.stacks.flat()).toHaveLength(6);
        expect(pose.carried).toBeUndefined();
      }
    }
  });

  it('a container only comes out of the hold and goes back into it: on the quay it is on a stack or under the spreader, and never jumps', () => {
    const crane = cranes[0]!;
    const every = 0.05;
    let before = containers(crane, craneWork(crane, 0));
    let [came, went] = [0, 0];
    for (let clock = every; clock <= 2 * TURN; clock += every) {
      const now = containers(crane, craneWork(crane, clock));
      for (const [number, place] of now) {
        const was = before.get(number);
        if (was) expect(Math.hypot(place.x - was.x, place.y - was.y, place.z - was.z)).toBeLessThan(1);
        else {
          // Come up out of the hold.
          expect(place.y + height / 2).toBeCloseTo(inHold(crane), 6);
          came++;
        }
      }
      for (const [number, was] of before) {
        if (now.has(number)) continue;
        // Gone down into it.
        expect(was.y + height / 2).toBeCloseTo(inHold(crane), 6);
        went++;
      }
      before = now;
    }
    // One each way every round.
    expect(came).toBe(2 * DOCK_WORK.rows.length * DOCK_WORK.high);
    expect(went).toBe(came);
  });

  it('a container set down on the quay stays there four rounds or more before it goes back into the ship', () => {
    const crane = cranes[0]!;
    for (let n = -30; n < 30; n++) {
      // Just lifted off its stack, on its way out to the hatch.
      const carried = craneWork(crane, n * ROUND_SECONDS + 7).carried!;
      expect(n - carried).toBeGreaterThanOrEqual(4);
    }
  });

  it('it carries a container clear of its own legs, of the containers on the deck and of those on its stacks', () => {
    const cargo = city.solids.filter(({ kind }) => kind === 'ship-cargo').map(({ box }) => box);
    // (A container standing over a leg, along the ship or turned across, does overlap it.)
    const leg = { center: { x: 0, y: 0, z: 0 }, halfExtents: { x: 0.4, y: 13, z: 0.4 } };
    expect(overlapsFromAbove({ x: 1, z: 5.5, turn: 0 }, leg)).toBe(true);
    expect(overlapsFromAbove({ x: 5.5, z: 1, turn: 1 }, leg)).toBe(true);
    expect(overlapsFromAbove({ x: 5.5, z: 1, turn: 0 }, leg)).toBe(false);
    expect(overlapsFromAbove({ x: 5, z: 5, turn: 0.5 }, leg)).toBe(false);
    expect(overlapsFromAbove({ x: 3.2, z: 3.2, turn: 0.5 }, leg)).toBe(true);
    let checked = 0;
    for (const crane of cranes) {
      const legs = city.solids.filter(({ kind, box }) => kind === 'crane' && Math.hypot(box.center.x - crane.x, box.center.z - crane.z) < 6).map(({ box }) => box);
      expect(legs).toHaveLength(4);
      for (let clock = 0; clock <= TURN; clock += 0.1) {
        const pose = craneWork(crane, clock);
        if (pose.carried === undefined) continue;
        const middle = { x: pose.trolley, z: crane.z, turn: pose.turn };
        const [bottom, top] = [pose.hook - height, pose.hook];
        const onStacks = pose.stacks.flatMap((stack, row) => stack.map((_, level) => stackCell(crane, row, level)));
        for (const box of [...legs, ...cargo, ...onStacks]) {
          const below = box.center.y + box.halfExtents.y <= bottom + 0.01;
          const above = box.center.y - box.halfExtents.y >= top - 0.01;
          if (below || above) continue;
          expect(overlapsFromAbove(middle, box), `at ${clock.toFixed(1)} s, over ${JSON.stringify(box.center)}`).toBe(false);
          checked++;
        }
      }
    }
    // The legs stand as high as the boom, so every carried container was checked against them.
    expect(checked).toBeGreaterThan(1000);
  });

  describe('in the game', () => {
    const start = async () => {
      await RAPIER.init();
      const world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
      world.timestep = STEP_SECONDS;
      return { world, work: createDockWork(world, city) };
    };
    /** Steps `work` until the first crane is at the stack it next sets a container on or takes one off (at most `seconds`). */
    const untilOver = (work: Awaited<ReturnType<typeof start>>['work'], people: { x: number; y: number; z: number }[] = []) => {
      for (let i = 0; i < ROUND_SECONDS / STEP_SECONDS; i++) {
        if (craneWork(cranes[0]!, work.snapshot()[0]! + STEP_SECONDS).over !== undefined) return;
        work.step(people, []);
      }
      throw new Error('the crane never came to a stack');
    };

    it('a crane waits while someone stands where it is about to set a container down or take one off, and goes on once they have gone', async () => {
      const { work } = await start();
      untilOver(work);
      const row = craneWork(cranes[0]!, work.snapshot()[0]! + STEP_SECONDS).over!;
      const { center } = stackCell(cranes[0]!, row, 0);
      const there = { x: center.x, y: cranes[0]!.quay, z: center.z + 4 };
      const held = work.snapshot()[0]!;
      for (let i = 0; i < 120; i++) work.step([there], []);
      expect(work.snapshot()[0]).toBe(held);
      // The other cranes go on meanwhile.
      expect(work.snapshot()[1]).toBeGreaterThan(DOCK_WORK.stagger + 1.9);
      for (let i = 0; i < 60; i++) work.step([], []);
      expect(work.snapshot()[0]).toBeCloseTo(held + 1, 6);
    });

    it('a Vehicle beside the stack holds it up too, but not one well clear of it', async () => {
      const { work } = await start();
      untilOver(work);
      const row = craneWork(cranes[0]!, work.snapshot()[0]! + STEP_SECONDS).over!;
      const { center, halfExtents: half } = stackCell(cranes[0]!, row, 0);
      const held = work.snapshot()[0]!;
      const beside = { x: center.x + half.x + KEEP_CLEAR.vehicle - 0.5, y: 1, z: center.z };
      for (let i = 0; i < 60; i++) work.step([], [beside]);
      expect(work.snapshot()[0]).toBe(held);
      const clear = { x: center.x + half.x + KEEP_CLEAR.vehicle + 0.5, y: 1, z: center.z };
      for (let i = 0; i < 60; i++) work.step([], [clear]);
      expect(work.snapshot()[0]).toBeCloseTo(held + 1, 6);
    });

    it('the containers on the stacks are solid, and nothing is where there is none', async () => {
      const { world, work } = await start();
      for (let i = 0; i < 40 / STEP_SECONDS; i++) {
        work.step([], []);
        if (i % 300 !== 0) continue;
        world.step();
        work.snapshot().forEach((clock, index) => {
          const crane = cranes[index]!;
          const pose = craneWork(crane, clock);
          pose.stacks.forEach((stack, row) => {
            for (let level = 0; level < DOCK_WORK.high; level++) {
              let solid = false;
              world.intersectionsWithPoint(stackCell(crane, row, level).center, () => {
                solid = true;
                return false;
              });
              expect(solid, `crane ${index}, stack ${row}, level ${level}`).toBe(level < stack.length);
            }
          });
        });
      }
    });
  });
});
