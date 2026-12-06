import type { Box } from './geometry';

/** Where a District's Police Station stands: from one corner to the other (whole tile units), a whole block; it faces north. */
export interface PoliceStationDefinition {
  from: { col: number; row: number };
  to: { col: number; row: number };
}

/**
 * The Police Station's build (m), from its grounds' north-west corner: the building (from west to east, north to south,
 * a storey, how many); its main entrance in the middle of its front, how wide and high (its doors shut); the Metal
 * Fence round the grounds (how high, how thick), the way in for vehicles and the gate for people in its north side
 * (from west to east); the path from the gate to the entrance (how wide); the parking bays in the yard (from west to
 * east, north to south, each so wide); the posts standing before the building, from the middle of its footprint (east,
 * south, how thick): the canopy's two columns over the porch, and three flagpoles before the east wing (see
 * tools/forma/police-station.forma).
 */
export const POLICE_STATION = {
  building: { west: 6, east: 30, north: 20, south: 33, storey: 3.6, storeys: 2 },
  entrance: { width: 2.4, height: 2.6 },
  fence: { height: 2.4, thickness: 0.15 },
  driveway: { west: 3, east: 10 },
  gate: { west: 16.8, east: 19.2 },
  path: { width: 2.4 },
  bays: { west: 3, east: 12, north: 9, south: 15, width: 3 },
  posts: [
    { east: -3.3, south: -8.6, thickness: 0.32 },
    { east: 3.3, south: -8.6, thickness: 0.32 },
    { east: 6, south: -9.5, thickness: 0.2 },
    { east: 7.5, south: -9.5, thickness: 0.2 },
    { east: 9, south: -9.5, thickness: 0.2 },
  ],
};

/** A rectangle on the ground (m). */
export interface GroundArea {
  west: number;
  east: number;
  north: number;
  south: number;
}

/**
 * The Police Station as placed, all in metres: the ground it stands on; its grounds (the whole block); the building,
 * from the ground to the top of its roof; its main entrance (from west to east along its front, how high); the ways
 * through the north fence (the driveway, the gate); the path from the gate to the entrance; the parking bays; the
 * Metal Fence's pieces.
 */
export interface PoliceStation {
  floor: number;
  grounds: GroundArea;
  building: Box;
  entrance: { from: number; to: number; height: number };
  driveway: { from: number; to: number };
  gate: { from: number; to: number };
  path: GroundArea;
  bays: GroundArea[];
  fence: Box[];
  /** The canopy's columns and the flagpoles, as high as the building. */
  posts: Box[];
}

const box = (west: number, east: number, north: number, south: number, bottom: number, top: number): Box => ({
  center: { x: (west + east) / 2, y: (bottom + top) / 2, z: (north + south) / 2 },
  halfExtents: { x: (east - west) / 2, y: (top - bottom) / 2, z: (south - north) / 2 },
});

/** The Police Station on the ground `floor` high, its grounds from `west` to `east` and `north` to `south` (laid out for 36 × 36 m). */
export function placePoliceStation(west: number, east: number, north: number, south: number, floor: number): PoliceStation {
  const { building: b, entrance, fence, driveway, gate, path, bays, posts } = POLICE_STATION;
  const middle = west + (b.west + b.east) / 2;
  const centre = north + (b.north + b.south) / 2;
  const [fenceTop, t] = [floor + fence.height, fence.thickness];
  const northFence: [number, number][] = [
    [west, west + driveway.west],
    [west + driveway.east, west + gate.west],
    [west + gate.east, east],
  ];
  return {
    floor,
    grounds: { west, east, north, south },
    building: box(west + b.west, west + b.east, north + b.north, north + b.south, floor, floor + b.storey * b.storeys),
    entrance: { from: middle - entrance.width / 2, to: middle + entrance.width / 2, height: entrance.height },
    driveway: { from: west + driveway.west, to: west + driveway.east },
    gate: { from: west + gate.west, to: west + gate.east },
    path: { west: middle - path.width / 2, east: middle + path.width / 2, north, south: north + b.north },
    bays: Array.from({ length: Math.round((bays.east - bays.west) / bays.width) }, (_, i) => ({
      west: west + bays.west + i * bays.width,
      east: west + bays.west + (i + 1) * bays.width,
      north: north + bays.north,
      south: north + bays.south,
    })),
    posts: posts.map(({ east: e, south: s, thickness }) =>
      box(middle + e - thickness / 2, middle + e + thickness / 2, centre + s - thickness / 2, centre + s + thickness / 2, floor, floor + b.storey * b.storeys),
    ),
    fence: [
      ...northFence.map(([a, c]) => box(a, c, north, north + t, floor, fenceTop)),
      box(west, east, south - t, south, floor, fenceTop),
      box(west, west + t, north + t, south - t, floor, fenceTop),
      box(east - t, east, north + t, south - t, floor, fenceTop),
    ],
  };
}

/** The Police Station's solids: the building (its doors shut) and the posts before it, the Metal Fence's pieces. */
export const policeStationParts = ({ building, posts, fence }: PoliceStation) => ({ building: [building, ...posts], fence });
