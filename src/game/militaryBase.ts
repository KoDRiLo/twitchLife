import { box, designSolids, footprintOf, placeDesign, post, type Area, type DesignBuild, type Placed } from './designs';
import type { Facing, GroundPoint } from './district';
import type { Box, Vec3 } from './geometry';

/**
 * What stands on a Military Base, each drawn by the part of tools/forma/military-base.forma named after it: the
 * barracks, the hangars (open at the front, to walk or drive into), the headquarters, the airfield's control tower, the
 * guard towers at the fence's corners, the gatehouse with its barrier (raised), the fuel tanks, the radar, walls of
 * sandbags, the flagpole, the windsock and the floodlight masts.
 */
export type BaseDesign =
  | 'barracks'
  | 'hangar'
  | 'headquarters'
  | 'control-tower'
  | 'guard-tower'
  | 'gatehouse'
  | 'fuel-tanks'
  | 'radar'
  | 'sandbags'
  | 'flagpole'
  | 'windsock'
  | 'floodlight'
  | 'jet';

/**
 * A hangar's build (m): how wide and deep it is, its walls' height and thickness, its roof's top; its doorway in the
 * front, as wide and high as this (its doors slid open for good).
 */
export const BASE_HANGAR = { width: 28, depth: 22, walls: 7.5, wall: 0.4, top: 10.6, door: { width: 21, height: 6.4 } };

/** How high a parked jet stands on its undercarriage: from the ground to its fuselage's middle (m; see fighter.forma). */
export const JET_HEIGHT = 1.9;

/**
 * Each design's build (m): the ground it takes up, how wide across its front and how deep; and what of it is solid, in
 * its own frame.
 */
export const BASE_DESIGNS: Record<BaseDesign, DesignBuild> = {
  barracks: {
    width: 22,
    depth: 10.8,
    // Its walls, the gable over them in two steps, the steps before its door (and as much ground behind it).
    solids: [box(-11, 11, 0, 3.4, -4.5, 4.5), box(-11, 11, 3.4, 4.6, -2.9, 2.9), box(-11, 11, 4.6, 5.6, -1.2, 1.2), box(-1.1, 1.1, 0, 0.3, 4.5, 5.4)],
  },
  hangar: {
    width: BASE_HANGAR.width,
    depth: BASE_HANGAR.depth,
    solids: (() => {
      const { width, depth, walls, wall, top, door } = BASE_HANGAR;
      const [hw, hd, hd2] = [width / 2, depth / 2, door.width / 2];
      return [
        box(-hw, -hw + wall, 0, walls, -hd, hd),
        box(hw - wall, hw, 0, walls, -hd, hd),
        box(-hw + wall, hw - wall, 0, walls, -hd, -hd + wall),
        // The front, either side of the doorway and over it; the roof, over the arch's springing.
        box(-hw + wall, -hd2, 0, walls, hd - wall, hd),
        box(hd2, hw - wall, 0, walls, hd - wall, hd),
        box(-hd2, hd2, door.height, walls, hd - wall, hd),
        box(-hw, hw, walls, walls + 1.5, -hd, hd),
        box(-hw * 0.7, hw * 0.7, walls + 1.5, top, -hd, hd),
      ];
    })(),
  },
  headquarters: {
    width: 24,
    depth: 11,
    solids: [box(-12, 12, 0, 8.2, -5.5, 4.5), box(-3, 3, 0, 0.3, 4.5, 5.5), post(-2.6, 5.2, 0.35, 0.35, 0.3, 3.2), post(2.6, 5.2, 0.35, 0.35, 0.3, 3.2), box(-3, 3, 3.2, 3.6, 4.5, 5.5)],
  },
  'control-tower': {
    width: 7,
    depth: 7,
    solids: [box(-3.5, 3.5, 0, 3.4, -3.5, 3.5), post(0, 0, 4, 4, 3.4, 13), post(0, 0, 6.8, 6.8, 13, 17.4)],
  },
  'guard-tower': {
    width: 3.4,
    depth: 3.4,
    solids: [...[-1, 1].flatMap((x) => [-1, 1].map((z) => post(x * 1.45, z * 1.45, 0.3, 0.3, 0, 5))), post(0, 0, 3.4, 3.4, 5, 8.3)],
  },
  gatehouse: {
    width: 5,
    depth: 3.6,
    // The booth, and the barrier's post before it, by the road.
    solids: [box(-2.5, 1.7, 0, 3.1, -1.8, 1.4), post(2.2, 0, 0.35, 0.35, 0, 1.1)],
  },
  'fuel-tanks': {
    width: 13,
    depth: 9,
    solids: [post(-3.2, 0, 4.6, 4.6, 0, 6), post(3.2, 0, 4.6, 4.6, 0, 6), box(-6.5, 6.5, 0, 0.7, -4.5, -4.2), box(-6.5, 6.5, 0, 0.7, 4.2, 4.5), box(-6.5, -6.2, 0, 0.7, -4.2, 4.2), box(6.2, 6.5, 0, 0.7, -4.2, 4.2)],
  },
  radar: { width: 5, depth: 5, solids: [post(0, 0, 4.4, 4.4, 0, 3), post(0, 0, 1, 1, 3, 6)] },
  sandbags: { width: 4.6, depth: 1.6, solids: [box(-2.3, 2.3, 0, 1.1, -0.35, 0.35), box(-2.3, -1.6, 0, 1.1, -0.8, -0.35), box(1.6, 2.3, 0, 1.1, -0.8, -0.35)] },
  flagpole: { width: 1.6, depth: 1.6, solids: [post(0, 0, 1.6, 1.6, 0, 0.4), post(0, 0, 0.2, 0.2, 0.4, 12)] },
  windsock: { width: 0.6, depth: 0.6, solids: [post(0, 0, 0.2, 0.2, 0, 6.2)] },
  floodlight: { width: 0.7, depth: 0.7, solids: [post(0, 0, 0.5, 0.5, 0, 0.5), post(0, 0, 0.24, 0.24, 0.5, 10)] },
  // Its fuselage, its wings and its tail, standing on its undercarriage; its nose is its front.
  jet: {
    width: 10.4,
    depth: 15.4,
    solids: [box(-1.1, 1.1, 0.9, 2.8, -7.6, 7.7), box(-5.2, 5.2, 1.5, 1.85, -5, 0.5), box(-1.6, 1.6, 2.8, 4.7, -7.4, -4.4)],
  },
};

/** Where something of a District's Military Base stands: its middle (tile units, fractions too), and which way its front looks. */
export interface BaseBuildingDefinition {
  design: BaseDesign;
  at: { col: number; row: number };
  facing: Facing;
}

/**
 * Where one of a Military Base's garrison is on duty (tile units): standing guard at `at`, facing the way it says; or,
 * with `beat`, walking to and fro from there along its points.
 */
export interface SentryDefinition {
  at: { col: number; row: number };
  facing?: Facing;
  beat?: readonly { col: number; row: number }[];
}

/**
 * A Military Base in a District: the block of tiles its chain-link fence runs round (whole tile units), open where a
 * road comes in; what stands in it; its runway's tiles; its garrison.
 */
export interface MilitaryBaseDefinition {
  fence: { from: { col: number; row: number }; to: { col: number; row: number } };
  buildings: readonly BaseBuildingDefinition[];
  runway: { from: { col: number; row: number }; to: { col: number; row: number } };
  sentries: readonly SentryDefinition[];
}

/** One of a Military Base's garrison as placed: the points of their beat (one alone: a post), and the way they face at it (rad). */
export interface Sentry {
  beat: Vec3[];
  facing: number;
}

/** Something standing on a Military Base as placed. */
export type BaseBuilding = Placed<BaseDesign>;

export interface MilitaryBase {
  /** Inside its fence. */
  area: Area;
  buildings: BaseBuilding[];
  runway: Area;
  sentries: Sentry[];
}

export const placeBaseBuilding = (design: BaseDesign, facing: Facing, centre: Vec3): BaseBuilding => placeDesign(design, facing, centre);

/** The ground a building takes up. */
export const baseFootprint = (building: BaseBuilding): Area => footprintOf(building, BASE_DESIGNS[building.design]);

/** What of a building is solid, in the world. */
export const baseBuildingSolids = (building: BaseBuilding): Box[] => designSolids(building, BASE_DESIGNS[building.design]).map(({ box }) => box);

/**
 * A pylon of the Great Bridge (m): its two legs stand in the sea either side of the bridge, `out` from its middle, each
 * `along` it and `across`, from the seabed up to `top`; its cables hold `span` of the deck, half either side of it (see
 * tools/forma/great-bridge.forma).
 */
export const PYLON = { out: 14, along: 3.2, across: 2.2, bottom: -4, top: 48, span: 90 };

/** What of a pylon at `centre` (over the middle of its bridge, which runs east to west) is solid: its legs. */
export const pylonSolids = (centre: GroundPoint): Box[] =>
  [-1, 1].map((side) => ({
    center: { x: centre.x, y: (PYLON.bottom + PYLON.top) / 2, z: centre.z + side * PYLON.out },
    halfExtents: { x: PYLON.along / 2, y: (PYLON.top - PYLON.bottom) / 2, z: PYLON.across / 2 },
  }));
