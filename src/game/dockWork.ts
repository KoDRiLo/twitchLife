import RAPIER from '@dimforge/rapier3d-compat';
import { CRANE_BOOM, SURFACE_TOP, type WorldLayout } from './district';
import type { Box, Vec3 } from './geometry';
import { STEP_SECONDS } from './model';
import { hatchCells, SHIP } from './ship';

/**
 * The cranes' work (m, s). Each crane beside the Container Ship works the open hatch abreast of it in rounds: it takes
 * a container off one of the stacks behind it on the quay, carries it out along its boom and lowers it into the hold;
 * lifts another out of the hold, carries it back and sets it on another stack. So a container is only ever on a stack,
 * under the spreader, or out of sight in the hold.
 *
 * The trolley runs under the boom, the spreader hangs from it on its cables; a container is carried with its top
 * `clearOfCabin` under the boom's underside. In the hold a container's top sinks `intoHold` under the deck; moving
 * from cell to cell, the empty spreader passes `overCoaming` over the hatch's coaming. The stacks stand in `rows` so
 * far behind the crane's middle (the nearest far enough that a container turned over it clears the crane's legs), up
 * to `high` containers each. Each crane is `stagger` seconds further on in its rounds than the one before it.
 */
export const DOCK_WORK = {
  trolley: { size: 2.4, height: 1 },
  spreader: 0.4,
  cable: 0.05,
  clearOfCabin: 2.2,
  intoHold: 2.6,
  overCoaming: 0.4,
  rows: [9.2, 12, 14.8],
  high: 3,
  stagger: 17,
};

/**
 * How far round a stack (m) someone on foot, or a Vehicle's middle, keeps its crane from setting a container down on
 * it or taking one off it: the crane waits until they have gone.
 */
export const KEEP_CLEAR = { person: 0.5, vehicle: 2.5 };

/** A crane working a ship's hatch, and the stacks behind it on the quay. */
export interface WorkingCrane {
  /** Its middle. */
  x: number;
  z: number;
  /** Which way along x its boom reaches out over the ship (±1). */
  out: 1 | -1;
  /** The top of the quay, where the stacks stand, and of the ship's deck. */
  quay: number;
  deck: number;
  /** The hold's cells under the hatch (x), from west to east. */
  cells: number[];
  /** The stacks' rows behind the crane (x), the nearest first. */
  rows: number[];
}

/** Every crane working a ship in `layout`, ship by ship, from north to south along each. */
export function workingCranes(layout: Pick<WorldLayout, 'ships'>): WorkingCrane[] {
  return layout.ships.flatMap((ship) =>
    ship.cranes.map(({ x, z }): WorkingCrane => {
      const out = ship.centre.x > x ? 1 : -1;
      return { x, z, out, quay: SURFACE_TOP.quay, deck: ship.deck, cells: hatchCells(ship), rows: DOCK_WORK.rows.map((behind) => x - out * behind) };
    }),
  );
}

/** Where the container `level` up (0 the bottom) in stack `row` behind `crane` stands: lying along the ship. */
export function stackCell(crane: WorkingCrane, row: number, level: number): Box {
  const { length, width, height } = SHIP.container;
  return {
    center: { x: crane.rows[row]!, y: crane.quay + height * (level + 0.5), z: crane.z },
    halfExtents: { x: width / 2, y: height / 2, z: length / 2 },
  };
}

/** A crane at one moment of its work. */
export interface CraneWorkPose {
  /** Where the trolley is along the boom (x). */
  trolley: number;
  /** How high the spreader's underside hangs: the top of the container it carries. */
  hook: number;
  /** How the spreader (and what it carries) is turned: 0 along the ship and the stacks (z), 1 across, between the legs (x). */
  turn: number;
  /** The container hanging from it, if any: its number. */
  carried?: number;
  /** The stacks behind the crane, in the order of its rows: each its containers' numbers from the bottom up. */
  stacks: number[][];
  /** The stack the crane is lowering onto or taking from just now: it waits while anyone or anything is at it. */
  over?: number;
}

/** The steps of one round, in order, each so long (s). */
const STEPS = [
  // Down onto the stack being emptied; take its top container.
  ['lower', 4],
  ['take', 1],
  // Up with it, turned across to pass between the legs, out along the boom, turned along the ship over the hatch.
  ['hoist', 4],
  ['turn-across', 2],
  ['out', 8],
  ['turn-along', 2],
  // Down into the hold; let it go there.
  ['into-hold', 4.5],
  ['let-go', 1],
  // Up clear of the coaming, over the next cell, down to the container there; take it.
  ['clear', 2],
  ['next-cell', 1.5],
  ['down', 2],
  ['take-out', 1],
  // Up out of the hold, turned across, back along the boom, turned along the stacks.
  ['hoist-out', 4.5],
  ['turn-across-back', 2],
  ['back', 8],
  ['turn-along-back', 2],
  // Down onto the stack being filled; set it down there.
  ['onto-stack', 4],
  ['set-down', 1],
  // Up empty, over the stack the next round empties; a moment's rest.
  ['hoist-empty', 4],
  ['over-next', 2],
  ['rest', 2],
] as const;

/** How long one round takes (s). */
export const ROUND_SECONDS = STEPS.reduce((sum, [, seconds]) => sum + seconds, 0);

/** Which step of a round (its place in STEPS) is called `name`. */
const stepCalled = (name: (typeof STEPS)[number][0]) => STEPS.findIndex(([each]) => each === name);

const mod = (n: number, m: number) => ((n % m) + m) % m;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/**
 * Which stacks round `n` works: in turn, one stack is filled over `high` rounds while the next is emptied, the third
 * standing full, so a container set down stays on the quay for at least four rounds before it goes back to the ship.
 * The containers are numbered by the round they came out of the hold in.
 */
function roundOf(n: number) {
  const rows = DOCK_WORK.rows.length;
  const { high } = DOCK_WORK;
  const turn = rows * high;
  const period = Math.floor(n / turn);
  const phase = Math.floor(mod(n, turn) / high);
  const done = mod(n, high);
  const fill = phase;
  const empty = (phase + 1) % rows;
  /** The number of the bottom container of stack `s`, filled most recently in this turn of the stacks or the last. */
  const bottom = (s: number) => turn * (s <= phase ? period : period - 1) + high * s;
  const stacks = Array.from({ length: rows }, (_, s) => {
    const count = s === fill ? done : s === empty ? high - done : high;
    return Array.from({ length: count }, (_, i) => bottom(s) + i);
  });
  return { fill, empty, stacks };
}

/** Where `crane` is in its work `clock` seconds in (from the start of its round 0), and what is on its stacks. */
export function craneWork(crane: WorkingCrane, clock: number): CraneWorkPose {
  const n = Math.floor(clock / ROUND_SECONDS);
  let t = clock - n * ROUND_SECONDS;
  let step = 0;
  while (step < STEPS.length - 1 && t >= STEPS[step]![1]) {
    t -= STEPS[step]![1];
    step++;
  }
  const [name, seconds] = STEPS[step]!;
  const s = smooth(t / seconds);

  const round = roundOf(n);
  const next = roundOf(n + 1);
  const { height } = SHIP.container;
  const emptyStack = round.stacks[round.empty]!;
  const fillStack = round.stacks[round.fill]!;
  const exported = emptyStack[emptyStack.length - 1]!;
  const imported = n;
  const high = crane.quay + CRANE_BOOM.height - CRANE_BOOM.depth / 2 - DOCK_WORK.clearOfCabin;
  const takeAt = crane.quay + emptyStack.length * height;
  const setAt = crane.quay + (fillStack.length + 1) * height;
  const hold = crane.deck - DOCK_WORK.intoHold;
  const clear = crane.deck + SHIP.hatch.coaming + DOCK_WORK.overCoaming;
  const [fromStack, toStack, nextStack] = [crane.rows[round.empty]!, crane.rows[round.fill]!, crane.rows[next.empty]!];
  const [outCell, inCell] = [crane.cells[mod(n, crane.cells.length)]!, crane.cells[mod(n + 1, crane.cells.length)]!];

  // The stacks: the emptied one loses its top once it is taken, the filled one gains the new one once it is set down.
  const taken = step > stepCalled('take');
  const setDown = step > stepCalled('set-down');
  const stacks = round.stacks.map((stack, i) => {
    if (i === round.empty && taken) return stack.slice(0, -1);
    if (i === round.fill && setDown) return [...stack, imported];
    return stack;
  });

  const at = (trolley: number, hook: number, turn: number, carried?: number, over?: number): CraneWorkPose => ({
    trolley,
    hook,
    turn,
    ...(carried !== undefined && { carried }),
    stacks,
    ...(over !== undefined && { over }),
  });
  switch (name) {
    case 'lower':
      return at(fromStack, lerp(high, takeAt, s), 0, undefined, round.empty);
    case 'take':
      return at(fromStack, takeAt, 0, undefined, round.empty);
    case 'hoist':
      return at(fromStack, lerp(takeAt, high, s), 0, exported);
    case 'turn-across':
      return at(fromStack, high, s, exported);
    case 'out':
      return at(lerp(fromStack, outCell, s), high, 1, exported);
    case 'turn-along':
      return at(outCell, high, 1 - s, exported);
    case 'into-hold':
      return at(outCell, lerp(high, hold, s), 0, exported);
    case 'let-go':
      return at(outCell, hold, 0, exported);
    case 'clear':
      return at(outCell, lerp(hold, clear, s), 0);
    case 'next-cell':
      return at(lerp(outCell, inCell, s), clear, 0);
    case 'down':
      return at(inCell, lerp(clear, hold, s), 0);
    case 'take-out':
      return at(inCell, hold, 0, imported);
    case 'hoist-out':
      return at(inCell, lerp(hold, high, s), 0, imported);
    case 'turn-across-back':
      return at(inCell, high, s, imported);
    case 'back':
      return at(lerp(inCell, toStack, s), high, 1, imported);
    case 'turn-along-back':
      return at(toStack, high, 1 - s, imported);
    case 'onto-stack':
      return at(toStack, lerp(high, setAt, s), 0, imported, round.fill);
    case 'set-down':
      return at(toStack, setAt, 0, imported, round.fill);
    case 'hoist-empty':
      return at(toStack, lerp(setAt, high, s), 0);
    case 'over-next':
      return at(lerp(toStack, nextStack, s), high, 0);
    case 'rest':
      return at(nextStack, high, 0);
  }
}

/** The cranes at work: each waits while anyone or anything is at the stack it is about to set a container on or take one off. */
export interface DockWork {
  /** One step of every crane's work: `people` are the feet of everyone on foot, `vehicles` every Vehicle's middle. */
  step(people: Vec3[], vehicles: Vec3[]): void;
  /** How far each working crane has got with its work (s), in the order of workingCranes. */
  snapshot(): number[];
}

/** Whether anyone in `people`, or any of `vehicles`, is at stack `row` behind `crane`. */
function atStack(crane: WorkingCrane, row: number, people: Vec3[], vehicles: Vec3[]): boolean {
  const { center, halfExtents: half } = stackCell(crane, row, 0);
  const within = ({ x, z }: Vec3, margin: number) => Math.abs(x - center.x) < half.x + margin && Math.abs(z - center.z) < half.z + margin;
  return people.some((feet) => within(feet, KEEP_CLEAR.person)) || vehicles.some((middle) => within(middle, KEEP_CLEAR.vehicle));
}

/** The cranes working the ships in `layout`, each at its own point of its rounds; the containers on their stacks are solid. */
export function createDockWork(world: RAPIER.World, layout: Pick<WorldLayout, 'ships'>): DockWork {
  const cranes = workingCranes(layout).map((crane, index) => ({
    crane,
    clock: index * DOCK_WORK.stagger,
    // A solid for every place on the stacks, there while a container is.
    cells: crane.rows.map((_, row) =>
      Array.from({ length: DOCK_WORK.high }, (_, level) => {
        const { center, halfExtents: half } = stackCell(crane, row, level);
        const collider = world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setTranslation(center.x, center.y, center.z));
        collider.setEnabled(false);
        return collider;
      }),
    ),
  }));
  const settle = ({ cells }: (typeof cranes)[number], pose: CraneWorkPose) => {
    cells.forEach((stack, row) =>
      stack.forEach((collider, level) => {
        const there = level < pose.stacks[row]!.length;
        if (collider.isEnabled() !== there) collider.setEnabled(there);
      }),
    );
  };
  for (const entry of cranes) settle(entry, craneWork(entry.crane, entry.clock));

  return {
    step(people, vehicles) {
      for (const entry of cranes) {
        const pose = craneWork(entry.crane, entry.clock + STEP_SECONDS);
        if (pose.over !== undefined && atStack(entry.crane, pose.over, people, vehicles)) continue;
        entry.clock += STEP_SECONDS;
        settle(entry, pose);
      }
    },
    snapshot: () => cranes.map(({ clock }) => clock),
  };
}
