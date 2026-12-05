import type { Box, Quat } from './geometry';

/** Where a District's Parking Garage stands: from one corner to the other (whole tile units), on its parking lot. */
export interface ParkingGarageDefinition {
  from: { col: number; row: number };
  to: { col: number; row: number };
}

/**
 * The Parking Garage's build (m): a storey, deck to deck; how thick its decks are; the parapet round each deck above
 * the ground, how high and thick; its columns, how thick, and how far apart at most across its interior; its ramps,
 * how wide, how long (along the garage's depth, centred in it) and how thick under their slope (no thicker than a
 * deck, so the foot of one rising from a deck does not stick out under it); the railing round
 * the opening a ramp comes up through, as high and thick as a parapet; the fence round the ground floor, how high and
 * thick, and how far in from the garage's edge (inside the columns along it, so it never meets them face to face).
 */
export const PARKING_GARAGE = {
  storey: 4,
  slab: 0.35,
  parapet: { height: 1, thickness: 0.3 },
  column: { size: 0.6, every: 12 },
  ramp: { width: 6, length: 30, thickness: 0.35 },
  fence: { height: 1.2, thickness: 0.12, inset: 0.24 },
};

/** How many decks a Parking Garage has over its ground floor: one under a roof, and the open roof deck over it. */
export const GARAGE_DECKS = 2;

/**
 * A ramp in the Parking Garage, straight along Z: from `west` to `east` across; from the deck (or ground) it starts on,
 * `bottom` high, at `low` along Z, up to the one over it, `top` high, at `high`.
 */
export interface GarageRamp {
  west: number;
  east: number;
  low: number;
  high: number;
  bottom: number;
  top: number;
}

/**
 * The Parking Garage as placed, all in metres: its ground floor, outside edges; each deck's top, the ground floor's
 * first; its ramps, the ground's up to the first deck along its east side rising north, then the first deck's up to the
 * roof deck along its west side rising south.
 */
export interface ParkingGarage {
  floor: number;
  west: number;
  east: number;
  north: number;
  south: number;
  /** The walkable top of each level: the ground floor, the deck under a roof, the open roof deck. */
  levels: number[];
  ramps: GarageRamp[];
}

const box = (west: number, east: number, north: number, south: number, bottom: number, top: number): Box => ({
  center: { x: (west + east) / 2, y: (bottom + top) / 2, z: (north + south) / 2 },
  halfExtents: { x: (east - west) / 2, y: (top - bottom) / 2, z: (south - north) / 2 },
});

/** The Parking Garage on the ground `floor` high, from `west` to `east` and from `north` to `south`. */
export function placeParkingGarage(west: number, east: number, north: number, south: number, floor: number): ParkingGarage {
  const { storey, parapet, ramp } = PARKING_GARAGE;
  const levels = Array.from({ length: GARAGE_DECKS + 1 }, (_, level) => floor + level * storey);
  const [z0, z1] = [(north + south) / 2 - ramp.length / 2, (north + south) / 2 + ramp.length / 2];
  return {
    floor,
    west,
    east,
    north,
    south,
    levels,
    ramps: [
      { west: east - parapet.thickness - ramp.width, east: east - parapet.thickness, low: z1, high: z0, bottom: levels[0]!, top: levels[1]! },
      { west: west + parapet.thickness, east: west + parapet.thickness + ramp.width, low: z0, high: z1, bottom: levels[1]!, top: levels[2]! },
    ],
  };
}

/**
 * The bays painted on every level (m): how wide and deep each is; how far the rows along the north and south sides
 * keep from the parapets (clear of the columns along them); and how far every row keeps from the ramps' strips.
 */
export const GARAGE_BAYS = { width: 3, depth: 6, fromSide: 1, clear: 0.3 };

/**
 * A row of bays side by side along X on one level: from `west` to `east`, `count` of them, from `north` to `south`;
 * which way a Vehicle parked nose-out in one faces (backed in from the aisle it opens onto).
 */
export interface GarageBayRow {
  level: number;
  west: number;
  east: number;
  north: number;
  south: number;
  count: number;
  facing: 'north' | 'south';
}

/** Where one bay of a row is: its middle, the way a Vehicle parked in it faces. */
export interface GarageBay {
  level: number;
  x: number;
  z: number;
  facing: 'north' | 'south';
}

/**
 * The rows of bays on each level, the same on all three: one along the north side and one along the south side, each
 * opening onto the aisle inside it; and a double row back to back down the middle, either side of its columns. All of
 * them between the strips along the east and west sides that the ramps run up (each kept free on every level).
 */
export function garageBayRows({ west, east, north, south, levels }: ParkingGarage): GarageBayRow[] {
  const { width, depth, fromSide, clear } = GARAGE_BAYS;
  const { parapet, ramp } = PARKING_GARAGE;
  const strip = parapet.thickness + ramp.width + clear;
  const count = Math.floor((east - west - 2 * strip) / width);
  const x0 = (west + east) / 2 - (count * width) / 2;
  const middle = (north + south) / 2;
  const rows: Omit<GarageBayRow, 'level'>[] = [
    { west: x0, east: x0 + count * width, north: north + fromSide, south: north + fromSide + depth, count, facing: 'south' },
    { west: x0, east: x0 + count * width, north: middle - depth, south: middle, count, facing: 'north' },
    { west: x0, east: x0 + count * width, north: middle, south: middle + depth, count, facing: 'south' },
    { west: x0, east: x0 + count * width, north: south - fromSide - depth, south: south - fromSide, count, facing: 'north' },
  ];
  return levels.flatMap((_, level) => rows.map((row) => ({ ...row, level })));
}

/** Every bay of every row (see garageBayRows). */
export const garageBays = (garage: ParkingGarage): GarageBay[] =>
  garageBayRows(garage).flatMap(({ level, west, east, north, south, count, facing }) =>
    Array.from({ length: count }, (_, i) => ({ level, x: west + ((east - west) * (i + 0.5)) / count, z: (north + south) / 2, facing })),
  );

/** The opening a ramp comes up through, in the deck it reaches. */
const opening = ({ west, east, low, high }: GarageRamp) => ({ west, east, north: Math.min(low, high), south: Math.max(low, high) });

/**
 * How high the walkable top of `level` (0 the ground floor) of the Parking Garage is at (x, z): under its roof or on
 * it, but not where a ramp comes up through it; undefined outside it.
 */
export function garageLevelTop({ west, east, north, south, levels, ramps }: ParkingGarage, x: number, z: number, level: number) {
  if (x <= west || x >= east || z <= north || z >= south || level < 0 || level >= levels.length) return undefined;
  const through = ramps.filter(({ top }) => top === levels[level]).map(opening);
  return through.some((o) => x > o.west && x < o.east && z > o.north && z < o.south) ? undefined : levels[level];
}

/** `outer` but for `hole` (if it lies inside it), as up to four boxes `bottom` to `top`. */
function around(
  outer: { west: number; east: number; north: number; south: number },
  hole: { west: number; east: number; north: number; south: number } | undefined,
  bottom: number,
  top: number,
): Box[] {
  if (!hole) return [box(outer.west, outer.east, outer.north, outer.south, bottom, top)];
  return [
    box(outer.west, outer.east, outer.north, hole.north, bottom, top),
    box(outer.west, outer.east, hole.south, outer.south, bottom, top),
    box(outer.west, hole.west, hole.north, hole.south, bottom, top),
    box(hole.east, outer.east, hole.north, hole.south, bottom, top),
  ].filter(({ halfExtents: h }) => h.x > 1e-6 && h.z > 1e-6);
}

/** A box sloping with a ramp, from `west` to `east` across it: `height` thick, its top `lift` over the ramp's surface. */
export interface SlopedBox {
  box: Box;
  rotation: Quat;
}

function sloped({ low, high, bottom, top }: GarageRamp, west: number, east: number, height: number, lift: number): SlopedBox {
  // As the Bridge's ramps: heights at the north and south ends, the tilt from north to south, the slab's own up axis.
  const [z0, z1] = [Math.min(low, high), Math.max(low, high)];
  const [atNorth, atSouth] = low < high ? [bottom, top] : [top, bottom];
  const tilt = -Math.atan2(atSouth - atNorth, z1 - z0);
  const up = { y: Math.cos(tilt), z: Math.sin(tilt) };
  const length = Math.hypot(z1 - z0, atSouth - atNorth);
  const middle = { y: (atNorth + atSouth) / 2, z: (z0 + z1) / 2 };
  return {
    box: {
      center: { x: (west + east) / 2, y: middle.y + (lift - height / 2) * up.y, z: middle.z + (lift - height / 2) * up.z },
      halfExtents: { x: (east - west) / 2, y: height / 2, z: length / 2 },
    },
    rotation: { x: Math.sin(tilt / 2), y: 0, z: 0, w: Math.cos(tilt / 2) },
  };
}

/** The Parking Garage's solid parts: see parkingGarageParts. */
export interface ParkingGarageParts {
  decks: Box[];
  columns: Box[];
  parapets: Box[];
  /** Each ramp's sloping roadway, and the railing along its inner side. */
  ramps: SlopedBox[];
  railings: SlopedBox[];
  /** Under each ramp, steps of solid fill it hides; along its outer side, a wall up to the parapet over it. */
  fill: Box[];
  walls: Box[];
  /** The fence round the ground floor: see groundFloorFence. */
  fences: Box[];
}

/** How long each step of the fill under a ramp is (m): short enough that each step's top stays inside the ramp's slab. */
const FILL_STEP = 1;

/**
 * The Parking Garage's solid parts: its decks, each but where a ramp comes up through it; its columns, round its edges
 * and across its interior, from each level to the deck over it (none on a ramp, nor in its opening); a parapet round each deck's
 * edges, and round the opening in it on the sides a Vehicle could fall from (its inner side and the end the ramp rises
 * from); its ramps, each with a railing along its inner side, solid fill under it, and a wall along its outer side;
 * the fence round the ground floor.
 */
export function parkingGarageParts(garage: ParkingGarage): ParkingGarageParts {
  const { west, east, north, south, levels, ramps } = garage;
  const { slab, parapet, column, ramp: rampSize } = PARKING_GARAGE;
  const edges = { west, east, north, south };
  const t = parapet.thickness;

  const decks = levels.slice(1).flatMap((top) => around(edges, ramps.filter((ramp) => ramp.top === top).map(opening)[0], top - slab, top));

  /** From `from` to `to`: both ends, and evenly between them no further apart than `every`. */
  const spread = (from: number, to: number, every: number) => {
    const count = Math.ceil((to - from) / every);
    return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
  };
  const half = column.size / 2;
  const xs = spread(west + half, east - half, column.every);
  const zs = spread(north + half, south - half, (south - north) / 2);
  const columns = levels.slice(0, -1).flatMap((bottom, level) => {
    const top = levels[level + 1]! - slab;
    // None on a ramp, nor standing in the opening it comes up through.
    const clashes = (x: number, z: number) =>
      ramps.some(
        (ramp) =>
          (ramp.bottom === bottom || ramp.top === bottom) &&
          x + half > ramp.west - t &&
          x - half < ramp.east + t &&
          z + half > Math.min(ramp.low, ramp.high) &&
          z - half < Math.max(ramp.low, ramp.high),
      );
    return xs.flatMap((x) => zs.filter((z) => !clashes(x, z)).map((z) => box(x - half, x + half, z - half, z + half, bottom, top)));
  });

  const parapets = levels.slice(1).flatMap((top) => {
    const up = top + parapet.height;
    const round = [
      box(west, east, north, north + t, top, up),
      box(west, east, south - t, south, top, up),
      box(west, west + t, north + t, south - t, top, up),
      box(east - t, east, north + t, south - t, top, up),
    ];
    // Round the opening a ramp comes up through: along its inner side, and across the end it rises from.
    const guards = ramps
      .filter((ramp) => ramp.top === top)
      .flatMap((ramp) => {
        const o = opening(ramp);
        const inner = ramp.west - west < east - ramp.east ? box(o.east, o.east + t, o.north, o.south, top, up) : box(o.west - t, o.west, o.north, o.south, top, up);
        const end = ramp.low > ramp.high ? box(o.west - t, o.east + t, o.south, o.south + t, top, up) : box(o.west - t, o.east + t, o.north - t, o.north, top, up);
        return [inner, end];
      });
    return [...round, ...guards];
  });

  const rampSlabs = ramps.map((ramp) => sloped(ramp, ramp.west, ramp.east, rampSize.thickness, 0));
  const railings = ramps.map((ramp) => {
    const innerEast = ramp.west - west < east - ramp.east;
    const [r0, r1] = innerEast ? [ramp.east - t, ramp.east] : [ramp.west, ramp.west + t];
    return sloped(ramp, r0, r1, parapet.height, parapet.height);
  });

  const fill = ramps.flatMap((ramp) => {
    const [z0, z1] = [Math.min(ramp.low, ramp.high), Math.max(ramp.low, ramp.high)];
    const height = (z: number) => ramp.bottom + ((ramp.top - ramp.bottom) * Math.abs(z - ramp.low)) / Math.abs(ramp.high - ramp.low);
    const cuts = spread(z0, z1, FILL_STEP);
    return cuts.slice(0, -1).map((from, i) => {
      const to = cuts[i + 1]!;
      const top = Math.min(height(from), height(to)) - 0.05;
      return box(ramp.west, ramp.east, from, to, ramp.bottom, Math.max(top, ramp.bottom + 0.01));
    });
  });
  const walls = ramps.map((ramp) => {
    const o = opening(ramp);
    const innerEast = ramp.west - west < east - ramp.east;
    const [w0, w1] = innerEast ? [west, west + t] : [east - t, east];
    return box(w0, w1, o.north, o.south, ramp.bottom, ramp.top + parapet.height);
  });

  return { decks, columns, parapets, ramps: rampSlabs, railings, fill, walls, fences: groundFloorFence(garage) };
}

/**
 * The fence round the ground floor: along all four sides, but open on the north and the south where the strips the
 * ramps run up meet them (the ways in and out, one each side, at each strip), and but where the wall of the ramp up
 * from the ground closes the side already.
 */
export function groundFloorFence({ west, east, north, south, levels, ramps }: ParkingGarage): Box[] {
  const { fence, parapet, ramp, column } = PARKING_GARAGE;
  const { height, thickness, inset } = fence;
  const [bottom, top] = [levels[0]!, levels[0]! + height];
  // The ways in: each strip, from inside the corner column to past the ramp's width.
  const strip = parapet.thickness + ramp.width + GARAGE_BAYS.clear;
  const [from, to] = [west + Math.max(strip, column.size), east - Math.max(strip, column.size)];
  const [inN, inS] = [north + inset, south - inset];
  const [inW, inE] = [west + inset, east - inset];
  const fences = [box(from, to, inN, inN + thickness, bottom, top), box(from, to, inS - thickness, inS, bottom, top)];
  /** Along the side at `x0`..`x1`, from north to south, but where a wall of a ramp up from the ground stands. */
  const side = (x0: number, x1: number, onWest: boolean) => {
    const walls = ramps
      .filter((r) => r.bottom === levels[0] && r.west - west < east - r.east === onWest)
      .map(({ low, high }) => [Math.min(low, high), Math.max(low, high)] as const)
      .sort((p, q) => p[0] - q[0]);
    let at = inN;
    for (const [w0, w1] of walls) {
      if (w0 > at) fences.push(box(x0, x1, at, w0, bottom, top));
      at = Math.max(at, w1);
    }
    if (inS > at) fences.push(box(x0, x1, at, inS, bottom, top));
  };
  side(inW, inW + thickness, true);
  side(inE - thickness, inE, false);
  return fences;
}
