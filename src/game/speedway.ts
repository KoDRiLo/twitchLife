import { box, designSolids, footprintOf, placeDesign, post, slab, type Area, type DesignBuild, type Placed } from './designs';
import type { Facing, GroundPoint } from './district';
import type { Box, Quat, Vec3 } from './geometry';
import { clamp } from './numbers';

/**
 * The Speedway: a race track, closed on itself, with its Barriers, its starting grid and what stands round it (each drawn
 * by the part of tools/forma/speedway.forma named after it). The Race run on it is in race.ts.
 */

/** A corner of the track (tile units): where the straights before and after it would meet, and how wide it goes round (m). */
export interface TrackCorner {
  col: number;
  row: number;
  radius: number;
}

/** What stands at a Speedway. */
export type SpeedwayDesign =
  | 'grandstand'
  | 'pit-building'
  | 'race-control'
  | 'start-gantry'
  | 'footbridge'
  | 'big-screen'
  | 'podium'
  | 'entrance-arch'
  | 'flamingo'
  | 'tent'
  | 'floodlight-mast';

/** A grandstand's build (m; see speedway.forma): its first row's floor and its top one's (along z, and up), its back wall and its roof. */
export const GRANDSTAND = { width: 48, depth: 19, rows: 14, tread: 0.9, rise: 0.42, first: { z: 7.1, y: 1.2 }, back: 8.6, roof: 13 };
const STAND_TOP = { z: GRANDSTAND.first.z - GRANDSTAND.rows * GRANDSTAND.tread, y: GRANDSTAND.first.y + GRANDSTAND.rows * GRANDSTAND.rise };

/** The pit building's build (m): so many garages, each so wide, its doorway this wide and high; its walls and its floors. */
export const PIT_BUILDING = { width: 90, depth: 14, garages: 9, bay: 9.2, door: { width: 7, height: 3.6 }, wall: 0.3, floor: 4.4, top: 8.6 };
/** The footbridge over the track (m): how wide, how high its deck's top is, how much of it runs level, how far its stairs reach. */
export const FOOTBRIDGE = { width: 4, deck: 6.4, level: 25, stairs: 11.5 };
/** The start gantry's lamps (m): how many red ones, how far apart, how high; and its posts, how far either side of the track's middle. */
export const GANTRY = { lamps: 5, apart: 1.1, height: 6.6, post: 11.6 };

const HALF_STAND = GRANDSTAND.width / 2;

/** Each design's build (m): the ground it takes up, how wide across its front and how deep; and what of it is solid. */
export const SPEEDWAY_DESIGNS: Record<SpeedwayDesign, DesignBuild> = {
  grandstand: {
    width: GRANDSTAND.width,
    depth: GRANDSTAND.depth,
    solids: [
      // Its rows, to be walked up as a slope; what is under them, in steps; the platform along its top, its back wall and its roof.
      slab(-HALF_STAND, HALF_STAND, [GRANDSTAND.first.z, GRANDSTAND.first.y], [STAND_TOP.z, STAND_TOP.y], 0.5),
      box(-HALF_STAND, HALF_STAND, 0, GRANDSTAND.first.y - 0.05, -9, GRANDSTAND.first.z),
      box(-HALF_STAND, HALF_STAND, 1, 3, -9, 2.4),
      box(-HALF_STAND, HALF_STAND, 3, 5, -9, -1.8),
      box(-HALF_STAND, HALF_STAND, 5, STAND_TOP.y, -9, STAND_TOP.z),
      box(-HALF_STAND, HALF_STAND, STAND_TOP.y, 11.4, -9, -GRANDSTAND.back),
      box(-HALF_STAND, HALF_STAND, 11.4, GRANDSTAND.roof + 0.3, -9.3, 6.5),
      // The stairs up to the first row, at its ends and in its middle.
      ...[-1, 0, 1].map((side) => slab(side * 22 - 1, side * 22 + 1, [9.5, 0], [GRANDSTAND.first.z, GRANDSTAND.first.y])),
    ],
  },
  'pit-building': {
    width: PIT_BUILDING.width,
    depth: PIT_BUILDING.depth,
    solids: (() => {
      const { width, depth, garages, bay, door, wall, floor, top } = PIT_BUILDING;
      const [w, d] = [width / 2, depth / 2];
      const at = (i: number) => (i - garages / 2) * bay;
      return [
        // Behind the garages, a wall; between them, partitions; at the ends, rooms of their own.
        box(-w, w, 0, floor, -d, -d + wall),
        box(-w, at(0) + wall / 2, 0, floor, -d + wall, d),
        box(at(garages) - wall / 2, w, 0, floor, -d + wall, d),
        ...Array.from({ length: garages - 1 }, (_, i) => box(at(i + 1) - wall / 2, at(i + 1) + wall / 2, 0, floor, -d + wall, d)),
        // Over and either side of each doorway.
        ...Array.from({ length: garages }, (_, i) => {
          const middle = (at(i) + at(i + 1)) / 2;
          return [
            box(at(i) + wall / 2, middle - door.width / 2, 0, floor, d - wall, d),
            box(middle + door.width / 2, at(i + 1) - wall / 2, 0, floor, d - wall, d),
            box(middle - door.width / 2, middle + door.width / 2, door.height, floor, d - wall, d),
          ];
        }).flat(),
        // The storey over them, and its roof.
        box(-w, w, floor, floor + 0.4, -d, d),
        box(-w, w, floor + 0.4, top, -d, d - 3),
        box(-w - 0.5, w + 0.5, top, top + 0.4, -d, d),
      ];
    })(),
  },
  'race-control': { width: 9, depth: 9, solids: [post(0, 0, 8, 8, 0, 18), post(0, 0, 10, 10, 18, 23)] },
  'start-gantry': {
    width: 25,
    depth: 1.6,
    solids: [post(-GANTRY.post, 0, 1, 1, 0, 9), post(GANTRY.post, 0, 1, 1, 0, 9), box(-GANTRY.post, GANTRY.post, 7.4, 9, -0.6, 0.6)],
  },
  // Its level part over the track runs along z, its front stairs come down towards the front.
  footbridge: {
    width: FOOTBRIDGE.width,
    depth: FOOTBRIDGE.level + 2 * FOOTBRIDGE.stairs,
    solids: (() => {
      const [w, deck, half, far] = [FOOTBRIDGE.width / 2, FOOTBRIDGE.deck, FOOTBRIDGE.level / 2, FOOTBRIDGE.level / 2 + FOOTBRIDGE.stairs];
      return [
        box(-w, w, deck - 0.4, deck, -half, half),
        slab(-w, w, [half, deck], [far, 0]),
        slab(-w, w, [-far, 0], [-half, deck]),
        // Its railings, and the posts that carry it.
        ...[-1, 1].flatMap((side) => [
          box(side * w - 0.08, side * w + 0.08, deck, deck + 1.15, -half, half),
          ...[-1, 1].map((end) => post(side * (w - 0.3), end * (half - 0.4), 0.5, 0.5, 0, deck - 0.4)),
        ]),
      ];
    })(),
  },
  'big-screen': { width: 14, depth: 2, solids: [post(-4.5, 0, 0.8, 0.8, 0, 5), post(4.5, 0, 0.8, 0.8, 0, 5), box(-7, 7, 5, 13, -0.6, 0.6)] },
  podium: {
    width: 10,
    depth: 5,
    solids: [box(-5, 5, 0, 0.4, -2.5, 2.5), box(-1.2, 1.2, 0.4, 1.3, -1.4, 0.8), box(-3.7, -1.25, 0.4, 1.0, -1.4, 0.8), box(1.25, 3.7, 0.4, 0.8, -1.4, 0.8), box(-5, 5, 0.4, 4.6, -2.4, -2.1)],
  },
  // Over a way in 24 m wide.
  'entrance-arch': { width: 30, depth: 2.4, solids: [post(-13.6, 0, 2, 2, 0, 11), post(13.6, 0, 2, 2, 0, 11), box(-12.6, 12.6, 7.6, 10.4, -0.5, 0.5)] },
  flamingo: { width: 6, depth: 6, solids: [post(0, 0, 5.4, 5.4, 0, 0.8), post(0, 0.4, 0.7, 0.7, 0.8, 5.2), post(0, 0, 2.2, 3.6, 5.2, 7.6)] },
  tent: { width: 8, depth: 8, solids: [-1, 1].flatMap((x) => [-1, 1].map((z) => post(x * 3.8, z * 3.8, 0.2, 0.2, 0, 2.7))).concat(box(-1.8, 1.8, 0, 1.05, -2.9, -2.2)) },
  'floodlight-mast': { width: 1.4, depth: 1.4, solids: [post(0, 0, 1.3, 1.3, 0, 0.7), post(0, 0, 0.6, 0.6, 0.7, 26)] },
};

/** A stretch of the track, on one side of it (driving on), from where it passes nearest `from` to where it passes nearest `to` (tile units). */
interface Stretch {
  side: 'left' | 'right';
  from: { col: number; row: number };
  to: { col: number; row: number };
}

/** A Speedway in a District. */
export interface SpeedwayDefinition {
  name: string;
  /** The track's corners in the order they are driven, and how wide it is (m). */
  track: { corners: readonly TrackCorner[]; width: number };
  /** Where the line is that a lap starts and ends at: across the track where it passes nearest here. */
  line: { col: number; row: number };
  /** The Barriers' distance from the track's middle (m), and other distances along some stretches of it; and where there is none, to drive on and off. */
  barriers: { off: number; nearer: readonly (Stretch & { off: number })[]; openings: readonly Stretch[] };
  buildings: readonly { design: SpeedwayDesign; at: { col: number; row: number }; facing: Facing }[];
}

/** A point of the track's middle: which way the track runs there (one metre of it), and how it bends (1/m; positive turns left). */
export interface TrackPoint extends GroundPoint {
  dx: number;
  dz: number;
  bend: number;
}

/** The track: points along its middle `step` apart (m) from the line round to it, its length and its width. */
export interface Track {
  points: readonly TrackPoint[];
  step: number;
  length: number;
  width: number;
}

/** A length of a Barrier: the middle of its foot, its heading along the track (rad), half its length (m), and whether it is of tyres: outside a sharp corner. */
export interface Barrier extends GroundPoint {
  heading: number;
  half: number;
  tyres: boolean;
}

/** A place on the starting grid: how far before the line (m), how far left of the track's middle (m), and where that is. */
export interface GridBox extends GroundPoint {
  along: number;
  left: number;
  heading: number;
}

export type SpeedwayBuilding = Placed<SpeedwayDesign>;

export interface Speedway {
  name: string;
  track: Track;
  barriers: Barrier[];
  /** The places on the grid, the first one at the front; the last one is the Player's. */
  grid: GridBox[];
  buildings: SpeedwayBuilding[];
  /** The ground its track takes up, its Barriers and all. */
  area: Area;
}

/** The starting grid (m): so many places, the front one so far behind the line, each so much further back than the one before, to the track's other side. */
export const GRID = { places: 6, first: 6, apart: 9, left: 3.4 };
/** A Barrier (m): how high and thick, how long a length of it is; a corner sharper than `sharp` (its radius) has one of tyres outside it. */
export const BARRIER = { height: 1.1, thickness: 0.7, length: 4, sharp: 45 };

/** The point of a track `along` it (m, from the line on, round and round). */
export function trackPoint({ points, step }: Track, along: number): TrackPoint {
  const at = along / step;
  const whole = Math.floor(at);
  const [a, b] = [points[wrap(whole, points.length)]!, points[wrap(whole + 1, points.length)]!];
  const t = at - whole;
  const mix = (from: number, to: number) => from + (to - from) * t;
  const [dx, dz] = [mix(a.dx, b.dx), mix(a.dz, b.dz)];
  const size = Math.hypot(dx, dz);
  return { x: mix(a.x, b.x), z: mix(a.z, b.z), dx: dx / size, dz: dz / size, bend: mix(a.bend, b.bend) };
}

/** The point `left` metres left of the track's middle, `along` it. */
export function besideTrack(track: Track, along: number, left: number): GroundPoint {
  const { x, z, dx, dz } = trackPoint(track, along);
  return { x: x + dz * left, z: z - dx * left };
}

/** The heading (rad; 0 faces -Z, positive turns left) of a way run along (dx, dz). */
export const headingAlong = ({ dx, dz }: Pick<TrackPoint, 'dx' | 'dz'>) => Math.atan2(-dx, -dz);

/** Where on a track `point` is: how far along it (m, 0 up to its length), and how far left of its middle (m). */
export function onTrack(track: Track, point: GroundPoint): { along: number; left: number } {
  const { points, step, length } = track;
  let nearest = 0;
  let least = Infinity;
  points.forEach(({ x, z }, i) => {
    const distance = (x - point.x) ** 2 + (z - point.z) ** 2;
    if (distance < least) [least, nearest] = [distance, i];
  });
  const { x, z, dx, dz } = points[nearest]!;
  const [ox, oz] = [point.x - x, point.z - z];
  return { along: wrap(nearest * step + clamp(ox * dx + oz * dz, -step, step), length), left: ox * dz - oz * dx };
}

const wrap = (value: number, round: number) => ((value % round) + round) % round;
/** The way round from `from` to `to` (m), the shorter one: positive on, negative back. */
export const alongTrack = ({ length }: Track, from: number, to: number) => wrap(to - from + length / 2, length) - length / 2;

/**
 * The track through `corners` (m): straights, and arcs of the corners' radii between them, starting where it passes
 * nearest `line`; `fail`s if a corner has no room for its arc.
 */
export function layTrack(corners: readonly { x: number; z: number; radius: number }[], width: number, line: GroundPoint, fail: (problem: string) => never): Track {
  const count = corners.length;
  const unit = (a: GroundPoint, b: GroundPoint) => {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    return { x: (b.x - a.x) / length, z: (b.z - a.z) / length, length };
  };
  const arcs = corners.map((corner, i) => {
    const [into, out] = [unit(corners[wrap(i - 1, count)]!, corner), unit(corner, corners[(i + 1) % count]!)];
    // Positive turning left (z runs south).
    const turn = Math.atan2(into.z * out.x - into.x * out.z, into.x * out.x + into.z * out.z);
    return { corner, into, turn, off: corner.radius * Math.tan(Math.abs(turn) / 2) };
  });
  /** The track piece by piece: each from a point, a way and a bend, so long. */
  const pieces: { x: number; z: number; angle: number; bend: number; length: number }[] = [];
  arcs.forEach(({ corner, into, turn, off }, i) => {
    const before = arcs[wrap(i - 1, count)]!;
    const straight = into.length - off - before.off;
    if (straight < 0) fail(`the track has no room to turn at its corner ${i}`);
    const angle = Math.atan2(into.x, into.z);
    pieces.push({ x: corner.x - into.x * (off + straight), z: corner.z - into.z * (off + straight), angle, bend: 0, length: straight });
    pieces.push({ x: corner.x - into.x * off, z: corner.z - into.z * off, angle, bend: Math.sign(turn) / corner.radius, length: Math.abs(turn) * corner.radius });
  });
  const length = pieces.reduce((sum, piece) => sum + piece.length, 0);
  const steps = Math.round(length / 2);
  const step = length / steps;
  const at = (along: number): TrackPoint => {
    let left = wrap(along, length);
    for (const piece of pieces) {
      if (left > piece.length) {
        left -= piece.length;
        continue;
      }
      const { x, z, angle, bend } = piece;
      const now = angle + bend * left;
      const [dx, dz] = [Math.sin(now), Math.cos(now)];
      if (bend === 0) return { x: x + dx * left, z: z + dz * left, dx, dz, bend };
      return { x: x - (Math.cos(now) - Math.cos(angle)) / bend, z: z + (Math.sin(now) - Math.sin(angle)) / bend, dx, dz, bend };
    }
    return at(0);
  };
  const sample = (from: number): TrackPoint[] => Array.from({ length: steps }, (_, i) => at(from + i * step));
  const { along } = onTrack({ points: sample(0), step, length, width }, line);
  return { points: sample(along), step, length, width };
}

/** The Barriers either side of a track, `off` its middle there; none where there is none. */
export function layBarriers(track: Track, offAt: (along: number, side: 'left' | 'right') => number | undefined): Barrier[] {
  const barriers: Barrier[] = [];
  for (const side of ['left', 'right'] as const) {
    const sign = side === 'left' ? 1 : -1;
    /** The Barrier's line, broken (undefined) where there is none; where the track's inside is too tight for it, cut short. */
    const line = track.points.map((point, i) => {
      const off = offAt(i * track.step, side);
      if (off === undefined) return undefined;
      const at = { x: point.x + point.dz * sign * off, z: point.z - point.dx * sign * off };
      const clear = track.points.every(({ x, z }) => Math.hypot(x - at.x, z - at.z) > off - 0.25);
      return clear ? { ...at, i } : 'inside';
    });
    const first = line.findIndex((point) => typeof point === 'object');
    if (first < 0) continue;
    let from = line[first] as { x: number; z: number; i: number };
    let broken = false;
    for (let n = 1; n <= line.length; n++) {
      const point = line[(first + n) % line.length];
      if (point === undefined) broken = true;
      if (typeof point !== 'object') continue;
      const length = Math.hypot(point.x - from.x, point.z - from.z);
      if (broken) [from, broken] = [point, false];
      else if (length >= BARRIER.length - track.step / 2 || n === line.length) {
        const [dx, dz] = [point.x - from.x, point.z - from.z];
        // Of tyres outside a sharp corner, a little before it and after.
        const tyres = [-8, -4, 0, 4, 8].some((off) => track.points[wrap(from.i + off, track.points.length)]!.bend * -sign > 1 / BARRIER.sharp);
        if (length > 0.05) barriers.push({ x: (from.x + point.x) / 2, z: (from.z + point.z) / 2, heading: Math.atan2(-dx, -dz), half: length / 2, tyres });
        from = point;
      }
    }
  }
  return barriers;
}

/** The solid part of a length of a Barrier: a little longer than it is, so that no gap is left where the Barrier bends. */
export const barrierSolid = ({ x, z, heading, half }: Barrier): { box: Box; rotation: Quat } => ({
  box: { center: { x, y: BARRIER.height / 2, z }, halfExtents: { x: BARRIER.thickness / 2, y: BARRIER.height / 2, z: half + 0.1 } },
  rotation: { x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) },
});

/** The places on the starting grid of `track`, behind its line. */
export const layGrid = (track: Track): GridBox[] =>
  Array.from({ length: GRID.places }, (_, i) => {
    const along = track.length - GRID.first - i * GRID.apart;
    const left = i % 2 === 0 ? GRID.left : -GRID.left;
    return { along, left, ...besideTrack(track, along, left), heading: headingAlong(trackPoint(track, along)) };
  });

export const placeSpeedwayBuilding = (design: SpeedwayDesign, facing: Facing, centre: Vec3): SpeedwayBuilding => placeDesign(design, facing, centre);
/** The ground a building takes up. */
export const speedwayFootprint = (building: SpeedwayBuilding): Area => footprintOf(building, SPEEDWAY_DESIGNS[building.design]);
/** What of a building is solid, in the world. */
export const speedwayBuildingSolids = (building: SpeedwayBuilding) => designSolids(building, SPEEDWAY_DESIGNS[building.design]);
