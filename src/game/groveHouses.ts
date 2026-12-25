import { box, designSolids, footprintOf, fromDesign, inArea, placeDesign, post, slab, type Area, type DesignBuild, type LocalBox, type Placed } from './designs';
import type { Facing, GroundPoint, Solid } from './district';
import type { Box, Vec3 } from './geometry';

/**
 * What stands in Palm Grove, each design a part of the same name of one model (tools/forma/palm-grove.forma): the House
 * Lots, each a house with all of its ground; a gazebo and a playground for the greens; the boats in the lagoon.
 */
export type HouseLotDesign = 'bungalow' | 'cottage' | 'deco-house' | 'villa' | 'modern-house';
export type GroveDesign = HouseLotDesign | 'gazebo' | 'playground' | 'motorboat' | 'sailboat';

/**
 * Where one of them stands: the middle of its ground (tile units), which way its front looks; mirrored, its left and its
 * right change places.
 */
export interface GroveBuildingDefinition {
  design: GroveDesign;
  at: { col: number; row: number };
  facing: Facing;
  mirrored?: boolean;
}

export interface GroveBuilding extends Placed<GroveDesign> {
  mirrored: boolean;
}

/** What of a design is solid: its house (its walls and roofs), and what is lower round it: fences, hedges, steps, garden furniture. */
interface GroveBuild extends Omit<DesignBuild, 'solids'> {
  house: readonly LocalBox[];
  garden: readonly LocalBox[];
}

/** What a House Lot has besides, in its own frame (m). */
interface LotPlan {
  /** Where a car stands on its drive, facing the street. */
  car: { x: number; z: number };
  /** From where to where along its front its drive and its path come out onto the street. */
  ways: readonly (readonly [number, number])[];
  /** Where palms grow in its garden. */
  palms: readonly { x: number; z: number }[];
  /** The swimming pool behind the house, on pool tiles exactly. */
  pool?: { x: readonly [number, number]; z: readonly [number, number] };
}

const mailbox = (x: number, z: number) => post(x, z, 0.24, 0.5, 0, 1.24);
const lounger = (x: number, z: number) => box(x - 0.35, x + 0.35, 0, 0.42, z - 0.4, z + 0.95);
/** The pool's far end filled in up to the deck, and the steps down into it, walked as a slope. */
const POOL = { x: [-3, 3], z: [-12, -6] } as const;
const poolSolids = [box(-3, 3, -1.4, 0.05, -12, -11.05), slab(-3, -1.2, [-6, 0], [-8.4, -1.4])];

/** Each design's build (m), its front towards +Z (the model's -y); heights from its ground, a boat's from the water. */
const DESIGNS: Record<GroveDesign, GroveBuild> = {
  bungalow: {
    width: 18,
    depth: 18,
    house: [
      box(-8, 3.6, 0, 3.1, -6.4, 2),
      box(-8, -3.4, 0, 3.1, 1.9, 4.4),
      box(-7.4, 3, 3.1, 3.8, -5.8, 1.4),
      box(-5, 0.6, 3.8, 4.7, -4.2, 0),
      // The porch's roof, the carport's, the store behind it.
      box(-3.3, 3.9, 2.55, 2.78, 2, 4.75),
      box(3.62, 8.55, 2.48, 2.72, -6.4, 2.45),
      box(3.6, 8.4, 0, 2.5, -6.35, -4.9),
    ],
    garden: [
      box(-3.4, 3.6, 0, 0.16, 2, 4.4),
      ...[0.48, 3.38].map((x) => post(x, 4.32, 0.18, 0.18, 0, 2.55)),
      ...[2.12, -1.48].map((z) => post(8.28, z, 0.18, 0.18, 0, 2.48)),
      box(-8.8, -2.7, 0, 0.95, 8.05, 8.75),
      box(-0.3, 3.4, 0, 0.95, 8.05, 8.75),
      box(-8.95, 8.95, 0, 1.6, -8.88, -8.8),
      box(-8.95, -8.87, 0, 1.6, -8.8, -6.4),
      box(8.87, 8.95, 0, 1.6, -8.8, -6.4),
      mailbox(3.7, 8.8),
      lounger(4.6, -7.9),
    ],
  },
  cottage: {
    width: 18,
    depth: 18,
    house: [box(-6.4, 2.6, 0, 3.5, -6.4, 2.6), box(-4.9, 1.1, 3.5, 4.8, -6.4, 2.6), box(-3.2, -0.6, 4.8, 6.3, -6.4, 2.6), box(-6.8, 3, 2.85, 3.5, 2.6, 4.2), box(-6.8, 3, 2.85, 3.25, 4.2, 5.7)],
    garden: [
      box(-6.4, 2.6, 0, 0.62, 2.6, 5.3),
      slab(-2.8, -1, [6.4, 0], [5.3, 0.62]),
      ...[-6.3, -3, -0.8, 2.5].map((x) => post(x, 5.2, 0.16, 0.16, 0.6, 2.85)),
      box(-6.3, -3, 0.6, 1.5, 5.15, 5.25),
      box(-0.8, 2.5, 0.6, 1.5, 5.15, 5.25),
      box(-6.35, -6.25, 0.6, 1.5, 2.6, 5.2),
      box(2.45, 2.55, 0.6, 1.5, 2.6, 5.2),
      box(-8.86, -3.04, 0, 0.92, 8.74, 8.83),
      box(-0.86, 4.06, 0, 0.92, 8.74, 8.83),
      box(-8.88, -8.78, 0, 0.92, -3.2, 8.7),
      box(-8.6, 8.8, 0, 1.3, -8.88, -8.8),
      ...[5, 8.2].map((x) => post(x, -7.2, 0.1, 0.1, 0, 2)),
      mailbox(4.15, 8.6),
    ],
  },
  'deco-house': {
    width: 18,
    depth: 18,
    house: [
      // Its front corner is round.
      box(-4.8, 2.6, 0, 6.7, -6, 3.4),
      box(-7.4, -4.8, 0, 6.7, -6, 0.8),
      box(-6.64, -4.8, 0, 6.7, 0.8, 2.64),
      box(2.6, 8.2, 0, 3.12, -6, 2.4),
      box(2.2, 2.75, 0, 7.8, 2, 4.2),
    ],
    garden: [
      box(0.4, 2.15, 0, 0.12, 3.4, 4.6),
      box(-6.4, -0.6, 0, 0.6, 4.2, 4.9),
      box(-8.85, 0.2, 0, 0.8, 8.6, 8.85),
      box(2.4, 3.4, 0, 0.8, 8.6, 8.85),
      box(-8.85, -8.6, 0, 0.75, -8.85, 8.7),
      box(-8.7, 8.85, 0, 1.5, -8.85, -8.6),
      box(8.6, 8.85, 0, 0.75, -8.7, 2),
      mailbox(3.55, 8.3),
      lounger(-4.4, -7.4),
      lounger(-3, -7.4),
    ],
  },
  villa: {
    width: 18,
    depth: 24,
    house: [
      box(-7.6, 2.4, 0, 6.3, -3.4, 5),
      box(-6.8, 1.6, 6.3, 7, -2.6, 4.2),
      box(-4.5, -0.7, 7, 7.8, -0.5, 2),
      box(-1.2, 2.2, 0, 7.1, 4.9, 6.4),
      box(2.35, 8, 0, 3.1, -2.6, 4.4),
      box(3.4, 7, 3.1, 4, -1.4, 3.2),
      // The arcade: its piers, and the balcony over it.
      ...([[-7.6, -7], [-5.6, -5.1], [-3.7, -3.2], [-1.8, -1.15]] as const).map(([west, east]) => box(west, east, 0, 2.95, 6.9, 7.2)),
      box(-7.6, -7.2, 0, 2.95, 5, 5.3),
      box(-7.6, -7.2, 0, 2.95, 6.6, 7.2),
      box(-7.6, -1.15, 2.95, 3.42, 5, 7.2),
    ],
    garden: [
      box(-7.5, -1.2, 0, 0.12, 5, 7.1),
      box(-7.65, -1.2, 3.42, 4.32, 7.05, 7.25),
      box(-7.65, -7.45, 3.42, 4.32, 5, 7.05),
      box(-8.88, -8.64, 0, 1.6, -11.9, 11.8),
      box(8.64, 8.88, 0, 1.6, -11.9, 11.8),
      box(-8.7, -0.9, 0, 0.9, 11.6, 11.84),
      box(1.9, 3, 0, 0.9, 11.6, 11.84),
      box(7.6, 8.7, 0, 0.9, 11.6, 11.84),
      post(-1.07, 11.71, 0.45, 0.42, 0, 1.6),
      post(2.07, 11.71, 0.45, 0.42, 0, 1.6),
      box(-8.6, -8, 0, 1.2, -3, 11.4),
      mailbox(2.75, 11.2),
      lounger(-4.4, -7.4),
      lounger(-4.4, -9.9),
      lounger(6.6, -9.8),
      lounger(7.7, -9.8),
      post(6.9, -7.2, 0.9, 0.9, 0, 0.75),
      ...poolSolids,
    ],
  },
  'modern-house': {
    width: 18,
    depth: 24,
    house: [box(-7.8, 2.2, 0, 3.1, -3.2, 4.4), box(-3.6, 8.2, 2.94, 6.24, -1.8, 6.2), box(-3.95, -3.6, 0, 7.4, -2.6, 7.6)],
    garden: [
      post(7.7, 5.7, 0.4, 0.4, 0, 2.94),
      post(7.7, -1.3, 0.4, 0.4, 0, 2.94),
      box(-8.88, -8.64, 0, 1.3, -11.9, 11.8),
      box(-8.7, -1, 0, 1, 11.6, 11.84),
      box(8.64, 8.88, 0, 1.3, -11.9, -2),
      box(8.3, 8.86, 0, 1, -1.95, 11.8),
      box(-8.6, -8.1, 0, 0.8, 5.2, 11.55),
      mailbox(2.6, 11.5),
      lounger(-4.4, -7.4),
      lounger(-4.4, -9.9),
      lounger(6.8, -8.6),
      post(6.8, -5, 0.9, 0.9, 0, 0.75),
      ...poolSolids,
    ],
  },
  gazebo: {
    width: 6,
    depth: 6,
    house: [post(0, 0, 4.6, 4.6, 2.85, 3.9)],
    garden: [
      post(0, 0, 4.8, 4.8, 0, 0.2),
      post(0, 0, 4.4, 4.4, 0.2, 0.36),
      // Its rails, all round but the front: straight ones in one, slanting ones in three pieces.
      box(-2.2, -2.05, 0, 1.25, -0.9, 0.9),
      box(2.05, 2.2, 0, 1.25, -0.9, 0.9),
      box(-0.9, 0.9, 0, 1.25, -2.2, -2.05),
      ...[-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [-0.45, 0, 0.45].map((along) => post(x * (1.5 + along), z * (1.5 - along), 0.45, 0.45, 0, 1.25)))),
    ],
  },
  playground: {
    width: 12,
    depth: 6,
    house: [],
    garden: [
      ...[-5.2, -1.6].flatMap((x) => [-0.7, 0.7].map((z) => post(x, z, 0.15, 0.5, 0, 1.6))),
      ...[1.4, 2.8].flatMap((x) => [-0.7, 0.7].map((z) => post(x, z, 0.14, 0.14, 0, 2.9))),
      box(1.3, 2.9, 1.3, 1.42, -0.8, 0.8),
      // The slide, in two steps.
      box(2.9, 3.9, 0, 0.9, -0.45, 0.45),
      box(3.9, 5, 0, 0.45, -0.45, 0.45),
    ],
  },
  motorboat: {
    width: 2.6,
    depth: 7,
    house: [],
    garden: [box(-1.25, 1.25, -0.35, 0.75, -3.5, 0.84), box(-0.8, 0.8, -0.35, 0.75, 0.84, 2.4), box(-0.9, 0.9, 0.75, 1.3, -0.8, 1.4)],
  },
  sailboat: {
    width: 2.6,
    depth: 8.4,
    house: [],
    garden: [box(-1.25, 1.25, -0.35, 0.8, -4.2, 1), box(-0.8, 0.8, -0.35, 0.8, 1, 3), box(-0.75, 0.75, 0.8, 1.35, -1.2, 1.4), post(0, 1, 0.16, 0.16, 0.8, 10)],
  },
};

export const HOUSE_LOTS: Record<HouseLotDesign, LotPlan> = {
  bungalow: { car: { x: 6, z: -1.4 }, ways: [[4, 8], [-2.2, -0.8]], palms: [{ x: -5.8, z: 6.6 }, { x: -6.5, z: -7.6 }] },
  cottage: { car: { x: 6.3, z: 1 }, ways: [[4.4, 8.2], [-2.6, -1.2]], palms: [{ x: -7.6, z: 7 }, { x: 3.6, z: -7.6 }] },
  'deco-house': { car: { x: 5.7, z: 5.6 }, ways: [[3.8, 7.6], [0.6, 2]], palms: [{ x: -7.2, z: 6.6 }, { x: 6.8, z: -7.3 }] },
  villa: { car: { x: 5.3, z: 7.8 }, ways: [[3.4, 7.2], [-0.3, 1.3]], palms: [{ x: -5.4, z: 9.9 }, { x: 7.4, z: -4.4 }], pool: POOL },
  'modern-house': { car: { x: 5.3, z: 2.6 }, ways: [[3.4, 7.2], [-0.2, 2]], palms: [{ x: -6.2, z: 9 }, { x: 7.2, z: -11 }], pool: POOL },
};

/** Every design there is a part of the model for. */
export const GROVE_DESIGNS = Object.keys(DESIGNS) as GroveDesign[];
export const isHouseLot = <T extends { design: GroveDesign }>(building: T): building is T & { design: HouseLotDesign } => building.design in HOUSE_LOTS;
export const isBoat = ({ design }: { design: GroveDesign }) => design === 'motorboat' || design === 'sailboat';

export const placeGroveBuilding = ({ design, facing, mirrored = false }: GroveBuildingDefinition, centre: Vec3): GroveBuilding => ({
  ...placeDesign(design, facing, centre),
  mirrored,
});

/** The ground one of them takes up. */
export const groveFootprint = (building: GroveBuilding): Area => footprintOf(building, { ...DESIGNS[building.design], solids: [] });

/** A point of a House Lot's own frame (m) in the world, whichever way round it is. */
const pointOf = (building: GroveBuilding, { x, z }: GroundPoint) => fromDesign(building, building.mirrored ? -x : x, z);

/** What of one of them is solid, in the world. */
export function groveSolids(building: GroveBuilding): Solid[] {
  const { house, garden } = DESIGNS[building.design];
  const turned = (boxes: readonly LocalBox[]) => (building.mirrored ? boxes.map((local): LocalBox => ({ ...local, x: [-local.x[1], -local.x[0]] })) : boxes);
  const solids = (boxes: readonly LocalBox[]) => designSolids(building, { width: 0, depth: 0, solids: turned(boxes) });
  return [...solids(house).map((solid): Solid => ({ kind: 'house', ...solid })), ...solids(garden).map((solid): Solid => ({ kind: isBoat(building) ? 'boat' : 'garden', ...solid }))];
}

/** Whether `point` is in a House Lot's swimming pool. */
export function inPool(building: GroveBuilding, point: GroundPoint): boolean {
  const pool = isHouseLot(building) && HOUSE_LOTS[building.design].pool;
  if (!pool) return false;
  const [a, b] = [pointOf(building, { x: pool.x[0], z: pool.z[0] }), pointOf(building, { x: pool.x[1], z: pool.z[1] })];
  return inArea({ west: Math.min(a.x, b.x), east: Math.max(a.x, b.x), north: Math.min(a.z, b.z), south: Math.max(a.z, b.z) }, point);
}

/** Where palms grow in a House Lot's garden. */
export const gardenPalms = (building: GroveBuilding): GroundPoint[] => (isHouseLot(building) ? HOUSE_LOTS[building.design].palms.map((palm) => pointOf(building, palm)) : []);

/** Where a car stands on a House Lot's drive (tile units, of tiles so many metres big), facing the street as the Lot does. */
export function driveOf(lot: GroveBuildingDefinition & { design: HouseLotDesign }, tileSize: number): { col: number; row: number } {
  const at = pointOf(placeGroveBuilding(lot, { x: lot.at.col * tileSize, y: 0, z: lot.at.row * tileSize }), HOUSE_LOTS[lot.design].car);
  return { col: at.x / tileSize, row: at.z / tileSize };
}

/** How far out from a House Lot the sidewalk before it is kept clear for its drive and its path (m). */
const WAY_OUT = 6;

/** What is to be kept clear before a House Lot: where its drive and its path cross the sidewalk, each `less` narrower on either side. */
export function waysOut(building: GroveBuilding, less: number): Box[] {
  if (!isHouseLot(building)) return [];
  const front = DESIGNS[building.design].depth / 2;
  return HOUSE_LOTS[building.design].ways.map(([from, to]) => {
    const [a, b] = [pointOf(building, { x: from + less, z: front }), pointOf(building, { x: to - less, z: front + WAY_OUT })];
    return { center: { x: (a.x + b.x) / 2, y: 0, z: (a.z + b.z) / 2 }, halfExtents: { x: Math.abs(a.x - b.x) / 2, y: 50, z: Math.abs(a.z - b.z) / 2 } };
  });
}
