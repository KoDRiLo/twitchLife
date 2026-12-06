import type { Box } from './geometry';
import type { GarageDoorway } from './garageDoor';

/** Where a District's Mansion stands: its grounds, from one corner to the other (whole tile units); its front looks south. */
export interface MansionDefinition {
  from: { col: number; row: number };
  to: { col: number; row: number };
}

/** Which way a piece of furniture's front faces: its seat, the foot of a bed, a counter's cook's side. */
export type MansionSide = 'north' | 'east' | 'south' | 'west';

/**
 * The Mansion's build (m), all from its grounds' north-west corner (laid out for grounds 102 × 96 m): the house, two
 * storeys under a flat roof the Player walks on, and the garage wing at its east end, one storey under a roof terrace
 * of its own (each from west to east and north to south, outside its walls); a storey, floor to floor; how thick the
 * walls and slabs are; the parapet round the roof terraces, how high and thick. The front door and the back door (from
 * west to east along the front and back walls, how wide and high); the doorway from the house into the garage, from the
 * hall upstairs out onto the garage's roof (from north to south along the wall between them); the garage doors along
 * its front, each so wide and high, in the middle of a bay of `bay`. The two flights of stairs along the house's back
 * wall: the first going east from `west` up to the upper floor, the second beside it, coming back west up to the roof,
 * `width` wide each, of `steps` steps; the landing at their east end; the roof open over the second and `headroom`
 * beside it; the stair house over the top of the second, on
 * the roof, its door in its west wall (from north to south). The Hedge round the grounds (how thick, how high), its
 * gates in the south side (from west to east): for people, before the front door, and for vehicles, before the garage.
 * The pool behind the house (inside its walls, from west to east and north to south; how deep its water stands; its
 * steps down at its west end, how many, how deep each). The hedge maze in the garden east of the pool: where its
 * north-west corner is, how many cells across and down, how big each, how thick and high its hedges, and the seed it is
 * laid out by (see mazeCells).
 */
export const MANSION = {
  house: { west: 24, east: 60, north: 54, south: 78 },
  garage: { west: 60, east: 84, north: 54, south: 72 },
  storey: 3.6,
  wall: 0.3,
  slab: 0.3,
  parapet: { height: 1.1, thickness: 0.25 },
  frontDoor: { from: 40, to: 42.4, height: 2.8 },
  backDoor: { from: 44, to: 46.4, height: 2.8 },
  garageDoorway: { from: 69.8, to: 71.2, height: 2.4 },
  roofDoorway: { from: 59.6, to: 61, height: 2.4 },
  garageDoors: { width: 4.6, height: 2.8, bay: 6 },
  stairs: { west: 30, width: 1.3, steps: 20, tread: 0.3, landing: 1.5, headroom: 0.4 },
  stairHouse: { west: 28, height: 2.8, door: { from: 54.9, to: 57.1, height: 2.4 } },
  railing: { height: 1, thickness: 0.06 },
  partition: { thickness: 0.15 },
  hedge: { thickness: 1, height: 2.4, gates: [{ from: 40, to: 44 }, { from: 64, to: 80 }] },
  pool: { west: 30, east: 54, north: 36, south: 48, water: 1.25, steps: 5, tread: 0.5 },
  maze: { west: 62.5, north: 4.5, columns: 11, rows: 13, cell: 3, thickness: 0.6, height: 2.2, seed: 1987 },
};

/** A doorway through one of the Mansion's walls: from its west (or north) side to its east (or south) side, from its foot up. */
export interface MansionDoorway {
  from: number;
  to: number;
  bottom: number;
  height: number;
}

/**
 * The walls between the Mansion's rooms, in metres from its grounds' north-west corner: on which storey (0 the ground
 * floor), along X or Z, where across, from where to where along, and the doorways through them (from–to along, how high).
 * Downstairs the wall between the living room (west, the stairs along its back) and the kitchen and dining room (east),
 * a wide opening through it. Upstairs the hall along the back, round the stairs, and along the front the bedroom, the
 * gym, the study and the bathroom, a door from the hall into each.
 */
const PARTITIONS: { storey: 0 | 1; along: 'x' | 'z'; at: number; from: number; to: number; doors: [number, number, number][] }[] = [
  { storey: 0, along: 'z', at: 48, from: 54.3, to: 77.7, doors: [[62, 66, 2.8]] },
  { storey: 1, along: 'x', at: 64, from: 24.3, to: 59.7, doors: [[30.5, 31.7, 2.3], [41, 42.2, 2.3], [51.5, 52.7, 2.3], [55.6, 56.8, 2.3]] },
  { storey: 1, along: 'z', at: 36, from: 64.08, to: 77.7, doors: [] },
  { storey: 1, along: 'z', at: 48, from: 64.08, to: 77.7, doors: [] },
  { storey: 1, along: 'z', at: 54, from: 64.08, to: 77.7, doors: [] },
];

/** What stands in the Mansion and on its terraces. */
export type MansionFurnitureKind =
  | 'sofa'
  | 'armchair'
  | 'coffee-table'
  | 'tv-stand'
  | 'dining-table'
  | 'dining-chair'
  | 'kitchen-counter'
  | 'kitchen-island'
  | 'fridge'
  | 'double-bed'
  | 'nightstand'
  | 'wardrobe'
  | 'desk'
  | 'bathtub'
  | 'shower'
  | 'toilet'
  | 'sink'
  | 'mirror'
  | 'bar'
  | 'bar-shelf'
  | 'bar-stool'
  | 'floor-lamp'
  | 'painting'
  | 'bookcase'
  | 'rug'
  | 'treadmill'
  | 'exercise-bike'
  | 'power-rack'
  | 'weight-bench'
  | 'dumbbell-rack'
  | 'punching-bag'
  | 'gym-mirror'
  | 'gym-mat'
  | 'plant'
  | 'patio-table'
  | 'patio-chair'
  | 'sun-lounger'
  | 'outdoor-sofa';

/** The furniture one walks over, not into: it is not solid. */
export const FLAT_FURNITURE: ReadonlySet<MansionFurnitureKind> = new Set(['rug', 'gym-mat']);

/** Where a piece of furniture stands: on which level (0 the ground floor and the gardens, 1 the upper floor and the garage's roof, 2 the house's roof). */
type Level = 0 | 1 | 2;
type FurnitureSpec = { kind: MansionFurnitureKind; level: Level; x: [number, number]; z: [number, number]; height: number; facing: MansionSide };

/** How high each kind stands (m): what the Player bumps into. A patio table's sunshade stands over it, out of reach. */
const HEIGHTS: Record<MansionFurnitureKind, number> = {
  sofa: 0.85,
  armchair: 0.85,
  'coffee-table': 0.42,
  'tv-stand': 1.5,
  'dining-table': 0.76,
  'dining-chair': 0.95,
  'kitchen-counter': 0.92,
  'kitchen-island': 0.92,
  fridge: 2.1,
  'double-bed': 1,
  nightstand: 0.55,
  wardrobe: 2.3,
  desk: 0.76,
  bathtub: 0.6,
  shower: 2.2,
  toilet: 0.8,
  sink: 0.9,
  // Hung on the wall over the basin (see the model): its solid is a sliver against the wall, up to its top.
  mirror: 2,
  bar: 1.1,
  'bar-shelf': 2,
  'bar-stool': 0.78,
  'floor-lamp': 1.7,
  // Hung on the wall, likewise.
  painting: 2.3,
  bookcase: 2.2,
  rug: 0.015,
  treadmill: 1.4,
  'exercise-bike': 1.3,
  'power-rack': 2.3,
  'weight-bench': 0.5,
  'dumbbell-rack': 0.9,
  // Hung from the ceiling on its chain: its solid is the bag, from the floor up to its bottom's height and over.
  'punching-bag': 1.7,
  // A mirror the whole wall along, on the wall.
  'gym-mirror': 2.3,
  'gym-mat': 0.015,
  plant: 1.5,
  'patio-table': 0.74,
  'patio-chair': 0.85,
  'sun-lounger': 0.45,
  'outdoor-sofa': 0.75,
};

const piece = (kind: MansionFurnitureKind, level: Level, x0: number, z0: number, width: number, depth: number, facing: MansionSide): FurnitureSpec => ({
  kind,
  level,
  x: [x0, x0 + width],
  z: [z0, z0 + depth],
  height: HEIGHTS[kind],
  facing,
});

/** A patio table (1.2 across) with its middle at (x, z), and a chair on each side, facing it. */
const patioSet = (level: Level, x: number, z: number): FurnitureSpec[] => [
  piece('patio-table', level, x - 0.6, z - 0.6, 1.2, 1.2, 'south'),
  piece('patio-chair', level, x - 0.28, z - 1.35, 0.56, 0.56, 'south'),
  piece('patio-chair', level, x - 0.28, z + 0.79, 0.56, 0.56, 'north'),
  piece('patio-chair', level, x - 1.35, z - 0.28, 0.56, 0.56, 'east'),
  piece('patio-chair', level, x + 0.79, z - 0.28, 0.56, 0.56, 'west'),
];

/** A sun lounger (0.75 × 2) with its foot towards `facing`, its middle at (x, z). */
const lounger = (level: Level, x: number, z: number, facing: MansionSide): FurnitureSpec =>
  facing === 'north' || facing === 'south'
    ? piece('sun-lounger', level, x - 0.375, z - 1, 0.75, 2, facing)
    : piece('sun-lounger', level, x - 1, z - 0.375, 2, 0.75, facing);

/**
 * The Mansion's furniture, in metres from its grounds' north-west corner. Downstairs: the living room, two sofas and an
 * armchair round a low table before the television, plants; the kitchen along the east wall (the fridge at its end), an
 * island before it with stools at its far side, the dining table with eight chairs. Upstairs: the hall along the back, sofas by the door onto the garage's roof; the
 * master bedroom in the west, the gym in the middle, the study and the bathroom in the east. On the roof: four patio tables
 * with their chairs and sunshades, an outdoor sofa, sun loungers; on the garage's roof two more tables and loungers. Round
 * the pool: loungers along its sides (but before the back door), patio tables at its ends.
 */
const FURNITURE: FurnitureSpec[] = [
  // The living room.
  piece('tv-stand', 0, 25.2, 63.5, 0.5, 2.6, 'east'),
  piece('sofa', 0, 31, 62.3, 0.95, 2.8, 'west'),
  piece('sofa', 0, 27, 67.3, 2.8, 0.95, 'north'),
  piece('armchair', 0, 27.4, 60, 0.95, 0.95, 'south'),
  piece('coffee-table', 0, 27.6, 63.6, 1.6, 0.9, 'south'),
  piece('plant', 0, 24.5, 77, 0.6, 0.6, 'east'),
  piece('plant', 0, 46.9, 77, 0.6, 0.6, 'west'),
  piece('plant', 0, 38.5, 57.4, 0.6, 0.6, 'south'),
  piece('rug', 0, 26.3, 61.6, 4.4, 5.4, 'south'),
  piece('floor-lamp', 0, 30.6, 66.4, 0.4, 0.4, 'west'),
  piece('floor-lamp', 0, 25.2, 61.8, 0.4, 0.4, 'east'),
  piece('painting', 0, 25.6, 54.3, 2, 0.04, 'south'),
  piece('painting', 0, 47.885, 72, 0.04, 2, 'west'),
  piece('bookcase', 0, 47.4, 56, 0.5, 3.5, 'west'),
  // The kitchen and the dining room.
  piece('kitchen-counter', 0, 59.0, 55.5, 0.7, 7.5, 'west'),
  piece('kitchen-island', 0, 54.5, 57.5, 1, 3.5, 'east'),
  piece('fridge', 0, 59.0, 63.4, 0.7, 1, 'west'),
  ...[58.1, 59.25, 60.4].map((z) => piece('bar-stool', 0, 53.6, z - 0.2, 0.4, 0.4, 'east')),
  piece('dining-table', 0, 51, 68.5, 4, 1.4, 'south'),
  ...[51.4, 52.6, 53.8].flatMap((x) => [piece('dining-chair', 0, x, 67.7, 0.5, 0.5, 'south'), piece('dining-chair', 0, x, 70.2, 0.5, 0.5, 'north')]),
  piece('dining-chair', 0, 50.3, 68.95, 0.5, 0.5, 'east'),
  piece('dining-chair', 0, 55.2, 68.95, 0.5, 0.5, 'west'),
  piece('plant', 0, 59, 77, 0.6, 0.6, 'west'),
  // The hall upstairs: the bar along its back wall, sofas round a low table.
  piece('bar-shelf', 1, 39.4, 54.3, 5.6, 0.4, 'south'),
  piece('bar', 1, 39.4, 55.9, 5.6, 0.6, 'south'),
  ...[40.2, 41.6, 43, 44.4].map((x) => piece('bar-stool', 1, x, 56.9, 0.4, 0.4, 'north')),
  piece('sofa', 1, 50, 57.2, 2.8, 0.95, 'south'),
  piece('coffee-table', 1, 50.6, 59.4, 1.6, 0.9, 'south'),
  piece('rug', 1, 49.4, 56.9, 4, 4, 'south'),
  piece('painting', 1, 33, 63.885, 2, 0.04, 'north'),
  piece('plant', 1, 24.5, 54.5, 0.6, 0.6, 'east'),
  piece('plant', 1, 59, 62.8, 0.6, 0.6, 'west'),
  // The master bedroom, the second bedroom, the study, the bathroom: a bath, a shower, a toilet, a basin under a mirror.
  piece('double-bed', 1, 27.5, 69, 2.1, 2.3, 'south'),
  piece('nightstand', 1, 26.8, 69.1, 0.5, 0.45, 'south'),
  piece('nightstand', 1, 29.7, 69.1, 0.5, 0.45, 'south'),
  piece('wardrobe', 1, 35.1, 70, 0.6, 3.5, 'west'),
  // The gym: treadmills and a bike at the front windows, a power rack and a bench, dumbbells, a punching bag, mats, a
  // mirror along its west wall.
  piece('treadmill', 1, 37, 74.8, 0.8, 2, 'south'),
  piece('treadmill', 1, 38.6, 74.8, 0.8, 2, 'south'),
  piece('exercise-bike', 1, 40.4, 75.4, 0.6, 1.3, 'south'),
  piece('exercise-bike', 1, 41.6, 75.4, 0.6, 1.3, 'south'),
  piece('power-rack', 1, 46.4, 69, 1.4, 1.6, 'west'),
  piece('weight-bench', 1, 44.6, 69.55, 1.3, 0.5, 'west'),
  piece('dumbbell-rack', 1, 47.4, 72.5, 0.5, 1.6, 'west'),
  piece('punching-bag', 1, 38.5, 67.5, 0.6, 0.6, 'south'),
  piece('gym-mirror', 1, 36.075, 66, 0.02, 4, 'east'),
  piece('gym-mat', 1, 37, 69, 4, 3, 'south'),
  piece('plant', 1, 47.2, 64.3, 0.6, 0.6, 'west'),
  piece('rug', 1, 26.6, 68.4, 3.9, 4.2, 'south'),
  piece('painting', 1, 35.885, 66, 0.04, 1.6, 'west'),
  piece('desk', 1, 50.2, 76.4, 1.6, 0.7, 'north'),
  piece('bookcase', 1, 48.2, 69.5, 0.5, 3.5, 'east'),
  piece('floor-lamp', 1, 53.2, 76.9, 0.4, 0.4, 'west'),
  piece('plant', 1, 48.4, 77, 0.6, 0.6, 'east'),
  piece('bathtub', 1, 56.8, 76.4, 2.6, 1.1, 'north'),
  piece('shower', 1, 58.5, 64.3, 1.2, 1.2, 'west'),
  piece('toilet', 1, 59.0, 67.2, 0.7, 0.5, 'west'),
  piece('sink', 1, 59.1, 69.2, 0.55, 1.2, 'west'),
  piece('mirror', 1, 59.68, 69.2, 0.02, 1.2, 'west'),
  piece('plant', 1, 54.3, 77, 0.6, 0.6, 'east'),
  // The house's roof.
  ...patioSet(2, 42, 60),
  ...patioSet(2, 50, 60),
  ...patioSet(2, 42, 70),
  ...patioSet(2, 50, 70),
  piece('outdoor-sofa', 2, 27, 73.5, 3, 1, 'north'),
  piece('coffee-table', 2, 27.7, 71.4, 1.6, 0.9, 'south'),
  lounger(2, 26.5, 63, 'east'),
  lounger(2, 26.5, 65.5, 'east'),
  lounger(2, 34, 63, 'west'),
  lounger(2, 34, 65.5, 'west'),
  // The garage's roof.
  ...patioSet(1, 66, 60),
  ...patioSet(1, 74, 60),
  lounger(1, 70, 67.8, 'south'),
  lounger(1, 72, 67.8, 'south'),
  lounger(1, 79, 67.8, 'south'),
  lounger(1, 81, 67.8, 'south'),
  // Round the pool.
  ...[33, 36, 39, 49, 52].map((x) => lounger(0, x, 51.5, 'north')),
  ...[36, 42, 48].map((x) => lounger(0, x, 32.5, 'south')),
  ...patioSet(0, 27, 42),
  ...patioSet(0, 57, 42),
];

/** A wall between two of the Mansion's rooms, as placed: along X or Z, from–to along it and across, from its foot up; its doorways and solid pieces. */
export interface MansionPartition {
  axis: 'x' | 'z';
  a0: number;
  a1: number;
  t0: number;
  t1: number;
  bottom: number;
  top: number;
  doors: MansionDoorway[];
  pieces: Box[];
}

/** A piece of the Mansion's furniture as placed: solid, from its floor to its top; the way its front faces. */
export interface MansionFurniture {
  kind: MansionFurnitureKind;
  box: Box;
  facing: MansionSide;
}

/**
 * The Mansion as placed, all in metres: its grounds and their floor (the ground it stands on); the house and the garage,
 * each outside its walls from the floor to the top of its walls; the floor of the upper storey (and the garage's roof
 * terrace) and of the house's roof terrace; the doorways (along the walls, see MANSION); the garage doors; the stairs,
 * each step from its floor up; the pool, from its floor to the paving round it; its water's surface.
 */
export interface Mansion {
  grounds: { west: number; east: number; north: number; south: number };
  floor: number;
  house: Box;
  garage: Box;
  levels: [number, number, number];
  frontDoor: MansionDoorway;
  backDoor: MansionDoorway;
  garageDoorway: MansionDoorway;
  roofDoorway: MansionDoorway;
  stairHouseDoor: MansionDoorway;
  stairHouse: Box;
  garageDoors: GarageDoorway[];
  stairs: Box[];
  pool: Box;
  water: number;
  /** Where in the grounds the Hedge leaves the way open: the gates (from west to east along its south side). */
  gates: { from: number; to: number }[];
  partitions: MansionPartition[];
  furniture: MansionFurniture[];
  /** The hedge maze: its hedges, each from the ground up. */
  maze: Box[];
}

const box = (west: number, east: number, north: number, south: number, bottom: number, top: number): Box => ({
  center: { x: (west + east) / 2, y: (bottom + top) / 2, z: (north + south) / 2 },
  halfExtents: { x: (east - west) / 2, y: (top - bottom) / 2, z: (south - north) / 2 },
});

/** The edges along a wall from `a0` to `a1` round its doorways: the solid stretches between them. */
const between = (a0: number, a1: number, doors: { from: number; to: number }[]): [number, number][] => {
  const edges = [a0, ...[...doors].sort((p, q) => p.from - q.from).flatMap(({ from, to }) => [from, to]), a1];
  return Array.from({ length: edges.length / 2 }, (_, i) => [edges[2 * i]!, edges[2 * i + 1]!] as [number, number]).filter(([p, q]) => q - p > 1e-6);
};

/** The Mansion with its grounds from `west` to `east` and `north` to `south`, its house on ground `floor` high, its pool's floor `poolFloor` high. */
export function placeMansion(west: number, east: number, north: number, south: number, floor: number, poolFloor: number): Mansion {
  const { house: h, garage: g, storey, stairs, stairHouse, pool, garageDoors, hedge } = MANSION;
  const [x, z] = [(local: number) => west + local, (local: number) => north + local];
  const levels: [number, number, number] = [floor, floor + storey, floor + 2 * storey];
  const doorway = ({ from, to, height }: { from: number; to: number; height: number }, along: (local: number) => number, bottom: number): MansionDoorway => ({
    from: along(from),
    to: along(to),
    bottom,
    height,
  });
  const rise = storey / stairs.steps;
  const [flightNorth, flightSouth] = [z(h.north) + MANSION.wall, z(h.north) + MANSION.wall + stairs.width];
  const [stairsWest, stairsEast] = [x(stairs.west), x(stairs.west) + stairs.steps * stairs.tread];
  const flights = [
    // Up from the ground floor, going east along the back wall…
    ...Array.from({ length: stairs.steps }, (_, step) =>
      box(stairsWest + step * stairs.tread, stairsEast, flightNorth, flightSouth, levels[0], levels[0] + (step + 1) * rise),
    ),
    // …and beside it, from the landing at its top, back west up to the roof.
    ...Array.from({ length: stairs.steps }, (_, step) =>
      box(stairsWest, stairsEast - step * stairs.tread, flightSouth, flightSouth + stairs.width, levels[1], levels[1] + (step + 1) * rise),
    ),
  ];
  const garageWest = x(g.west);
  const ceiling = (storey: 0 | 1) => [levels[storey], (storey === 0 ? levels[1] : levels[2]) - MANSION.slab] as const;
  const partitions = PARTITIONS.map(({ storey, along, at, from, to, doors }): MansionPartition => {
    const [bottom, top] = ceiling(storey);
    const half = MANSION.partition.thickness / 2;
    const [a0, a1] = along === 'x' ? [x(from), x(to)] : [z(from), z(to)];
    const [t0, t1] = along === 'x' ? [z(at) - half, z(at) + half] : [x(at) - half, x(at) + half];
    const doorways = doors.map(([d0, d1, height]) => ({ from: (along === 'x' ? x : z)(d0), to: (along === 'x' ? x : z)(d1), bottom, height }));
    const span = (p: number, q: number, y0: number, y1: number) => (along === 'x' ? box(p, q, t0, t1, y0, y1) : box(t0, t1, p, q, y0, y1));
    const pieces = [
      ...between(a0, a1, doorways).map(([p, q]) => span(p, q, bottom, top)),
      ...doorways.map(({ from, to, height }) => span(from, to, bottom + height, top)),
    ];
    return { axis: along, a0, a1, t0, t1, bottom, top, doors: doorways, pieces };
  });
  const furniture = FURNITURE.map(({ kind, level, x: [x0, x1], z: [z0, z1], height, facing }): MansionFurniture => {
    const bottom = levels[level];
    return { kind, box: box(x(x0), x(x1), z(z0), z(z1), bottom, bottom + height), facing };
  });
  const bays = Math.round((g.east - g.west) / garageDoors.bay);
  return {
    grounds: { west, east, north, south },
    floor,
    house: box(x(h.west), x(h.east), z(h.north), z(h.south), floor, levels[2]),
    garage: box(garageWest, x(g.east), z(g.north), z(g.south), floor, levels[1]),
    levels,
    frontDoor: doorway(MANSION.frontDoor, x, floor),
    backDoor: doorway(MANSION.backDoor, x, floor),
    garageDoorway: doorway(MANSION.garageDoorway, z, floor),
    roofDoorway: doorway(MANSION.roofDoorway, z, levels[1]),
    stairHouseDoor: doorway(stairHouse.door, z, levels[2]),
    stairHouse: box(x(stairHouse.west), stairsEast + stairs.landing, z(h.north), flightSouth + stairs.width + stairs.headroom + MANSION.wall, levels[2], levels[2] + stairHouse.height + MANSION.slab),
    garageDoors: Array.from({ length: bays }, (_, bay) => {
      const middle = garageWest + (bay + 0.5) * garageDoors.bay;
      return { x: middle, y: floor, z: z(g.south), width: garageDoors.width, height: garageDoors.height };
    }),
    stairs: flights,
    pool: box(x(pool.west), x(pool.east), z(pool.north), z(pool.south), poolFloor, floor),
    water: poolFloor + pool.water,
    gates: hedge.gates.map(({ from, to }) => ({ from: x(from), to: x(to) })),
    partitions,
    furniture,
    maze: mazeHedges(x(MANSION.maze.west), z(MANSION.maze.north), floor),
  };
}

/**
 * The hedge maze's cells, `columns` across and `rows` down, and which way from each one is open: carved out by a walk
 * that goes on to a cell it has not been to yet, at random by `seed`, and goes back when it has none, so every cell is
 * reached from every other by one way only. The way in is from the south, into the middle of the bottom row; the way
 * out to the north, from the middle of the top row.
 */
export function mazeCells({ columns, rows, seed } = MANSION.maze) {
  /** open[row][col]: whether the way east, and the way south, from that cell are open. */
  const east = Array.from({ length: rows }, () => Array<boolean>(columns).fill(false));
  const south = Array.from({ length: rows }, () => Array<boolean>(columns).fill(false));
  let state = seed;
  const random = () => ((state = (state * 16807) % 2147483647) - 1) / 2147483646;
  const seen = new Set<string>([`${rows - 1},${Math.floor(columns / 2)}`]);
  const path: [number, number][] = [[rows - 1, Math.floor(columns / 2)]];
  while (path.length > 0) {
    const [r, c] = path[path.length - 1]!;
    const next = ([[-1, 0], [1, 0], [0, -1], [0, 1]] as const)
      .map(([dr, dc]) => [r + dr, c + dc] as [number, number])
      .filter(([nr, nc]) => nr >= 0 && nr < rows && nc >= 0 && nc < columns && !seen.has(`${nr},${nc}`));
    if (next.length === 0) {
      path.pop();
      continue;
    }
    const [nr, nc] = next[Math.floor(random() * next.length)]!;
    if (nr === r) east[r]![Math.min(c, nc)] = true;
    else south[Math.min(r, nr)]![c] = true;
    seen.add(`${nr},${nc}`);
    path.push([nr, nc]);
  }
  return { east, south, entrance: Math.floor(columns / 2), exit: Math.floor(columns / 2) };
}

/** The hedge maze's hedges, its north-west corner at (`west`, `north`), on the ground `floor` high: runs of hedge along the cells' sides where they are not open. */
function mazeHedges(west: number, north: number, floor: number): Box[] {
  const { columns, rows, cell, thickness: t, height } = MANSION.maze;
  const { east, south, entrance, exit } = mazeCells();
  const hedges: Box[] = [];
  /** Runs of `wall(i)` true along `count` cells, each a box from `from(start)` to `from(end)`. */
  const runs = (count: number, wall: (i: number) => boolean, make: (a: number, b: number) => Box) => {
    let start: number | undefined;
    for (let i = 0; i <= count; i++) {
      if (i < count && wall(i)) start ??= i;
      else if (start !== undefined) {
        hedges.push(make(start, i));
        start = undefined;
      }
    }
  };
  // Along X: the north edge, then under each row; along Z: the west edge, then east of each column.
  for (let line = 0; line <= rows; line++) {
    const z = north + line * cell;
    const wall = (c: number) =>
      line === 0 ? c !== exit : line === rows ? c !== entrance : !south[line - 1]![c];
    runs(columns, wall, (a, b) => box(west + a * cell - t / 2, west + b * cell + t / 2, z - t / 2, z + t / 2, floor, floor + height));
  }
  for (let line = 0; line <= columns; line++) {
    const x = west + line * cell;
    const wall = (r: number) => (line === 0 || line === columns ? true : !east[r]![line - 1]);
    runs(rows, wall, (a, b) => box(x - t / 2, x + t / 2, north + a * cell - t / 2, north + b * cell + t / 2, floor, floor + height));
  }
  return hedges;
}

/** The Mansion's solid parts, each a list of boxes: see mansionParts. */
export interface MansionParts {
  walls: Box[];
  partitions: Box[];
  furniture: Box[];
  floors: Box[];
  stairs: Box[];
  railings: Box[];
  parapets: Box[];
  stairHouse: Box[];
  poolSteps: Box[];
  hedge: Box[];
  maze: Box[];
}

/**
 * The Mansion's solid parts: the house's and the garage's walls, but their doorways (the garage doors' openings stay
 * open here: see garageDoor.ts); the upper floor and the roofs, but over the stairs; the stairs; the railing at the
 * stairwell's west end upstairs and the handrail between the two flights; the parapets round the roof terraces; the
 * stair house on the roof, its door open; the pool's steps; the Hedge round the grounds, but its gates; the maze's
 * hedges. Rugs are not solid (see FLAT_FURNITURE). The windows are
 * glass in the walls: solid.
 */
export function mansionParts(mansion: Mansion): MansionParts {
  const { floor, house, garage, levels, frontDoor, backDoor, garageDoorway, roofDoorway, stairHouseDoor, stairHouse, garageDoors, stairs, pool, grounds } = mansion;
  const { wall, slab, parapet, railing, stairs: flight, hedge } = MANSION;
  const edges = (b: Box) => [b.center.x - b.halfExtents.x, b.center.x + b.halfExtents.x, b.center.z - b.halfExtents.z, b.center.z + b.halfExtents.z] as const;
  const [west, split, north, south] = edges(house);
  const [, east, , garageSouth] = edges(garage);
  /** A wall along X at `t0`–`t1` across, from `a0` to `a1`, from `bottom` to `top`, but for `doors`. */
  const alongX = (a0: number, a1: number, t0: number, t1: number, bottom: number, top: number, doors: MansionDoorway[]) => [
    ...between(a0, a1, doors).map(([p, q]) => box(p, q, t0, t1, bottom, top)),
    ...doors.map(({ from, to, bottom: b, height }) => box(from, to, t0, t1, b + height, top)),
    ...doors.filter(({ bottom: b }) => b > bottom).map(({ from, to, bottom: b }) => box(from, to, t0, t1, bottom, b)),
  ];
  const alongZ = (a0: number, a1: number, t0: number, t1: number, bottom: number, top: number, doors: MansionDoorway[]) =>
    alongX(a0, a1, t0, t1, bottom, top, doors).map(({ center: c, halfExtents: h }) => ({ center: { x: (t0 + t1) / 2, y: c.y, z: c.x }, halfExtents: { x: (t1 - t0) / 2, y: h.y, z: h.x } }));
  const garageOpenings: MansionDoorway[] = garageDoors.map(({ x, width, height }) => ({ from: x - width / 2, to: x + width / 2, bottom: floor, height }));
  const [flightNorth, flightSouth] = [north + wall, north + wall + flight.width];
  const [stairsWest, stairsEast] = [stairs[0]!.center.x - stairs[0]!.halfExtents.x, stairs[0]!.center.x + stairs[0]!.halfExtents.x];
  const [l1, l2] = [levels[1], levels[2]];
  const [shWest, shEast, shNorth, shSouth] = edges(stairHouse);
  const shTop = stairHouse.center.y + stairHouse.halfExtents.y;
  return {
    walls: [
      // The house: the front door in its front, the back door in its back, up to the roof.
      ...alongX(west, split, south - wall, south, floor, l2, [frontDoor]),
      ...alongX(west, split, north, north + wall, floor, l2, [backDoor]),
      box(west, west + wall, north + wall, south - wall, floor, l2),
      // Between the house and the garage: the doorway into it downstairs, out onto its roof upstairs; on south of the garage, the house's own wall.
      ...alongZ(north + wall, south - wall, split - wall, split, floor, l2, [garageDoorway, roofDoorway]),
      // The garage: its back and east walls, its front with the garage doors.
      box(split, east, north, north + wall, floor, l1 - slab),
      box(east - wall, east, north + wall, garageSouth, floor, l1 - slab),
      ...alongX(split, east - wall, garageSouth - wall, garageSouth, floor, l1 - slab, garageOpenings),
    ],
    partitions: mansion.partitions.flatMap(({ pieces }) => pieces),
    furniture: mansion.furniture.filter(({ kind }) => !FLAT_FURNITURE.has(kind)).map(({ box }) => box),
    floors: [
      // The upper floor, but over the first flight of stairs.
      box(west + wall, split - wall, flightSouth, south - wall, l1 - slab, l1),
      box(west + wall, stairsWest, flightNorth, flightSouth, l1 - slab, l1),
      box(stairsEast, split - wall, flightNorth, flightSouth, l1 - slab, l1),
      // The garage's roof, a terrace.
      box(split, east, north, garageSouth, l1 - slab, l1),
      // The house's roof, but over the second flight and a little beside it, so no one climbing it knocks their head.
      box(west, split, north, flightSouth, l2 - slab, l2),
      box(west, split, flightSouth + flight.width + flight.headroom, south, l2 - slab, l2),
      box(west, stairsWest, flightSouth, flightSouth + flight.width + flight.headroom, l2 - slab, l2),
      box(stairsEast, split, flightSouth, flightSouth + flight.width + flight.headroom, l2 - slab, l2),
    ],
    stairs,
    railings: [
      // Upstairs, across the stairwell's west end.
      box(stairsWest - railing.thickness, stairsWest, flightNorth, flightSouth, l1, l1 + railing.height),
      // Along both sides of the second flight, over each of its steps: between the flights, and over the hall below.
      ...stairs.slice(flight.steps).flatMap(({ center: c, halfExtents: h }) => {
        const top = c.y + h.y;
        const tread = flight.tread;
        return [flightSouth, flightSouth + flight.width - railing.thickness].map((z0) =>
          box(c.x + h.x - tread, c.x + h.x, z0, z0 + railing.thickness, top, top + railing.height),
        );
      }),
      // On the roof, in the stair house, round the stairwell but where the second flight comes up.
      box(stairsWest, stairsEast, flightSouth - railing.thickness, flightSouth, l2, l2 + railing.height),
      box(stairsEast, stairsEast + railing.thickness, flightSouth - railing.thickness, flightSouth + flight.width + flight.headroom, l2, l2 + railing.height),
    ],
    parapets: [
      // Round the house's roof, but where the stair house stands on its back edge.
      box(west, shWest, north, north + parapet.thickness, l2, l2 + parapet.height),
      box(shEast, split, north, north + parapet.thickness, l2, l2 + parapet.height),
      box(west, split, south - parapet.thickness, south, l2, l2 + parapet.height),
      box(west, west + parapet.thickness, north, south, l2, l2 + parapet.height),
      box(split - parapet.thickness, split, garageSouth, south, l2, l2 + parapet.height),
      // Round the garage's roof: the house's wall closes its west side.
      box(split, east, north, north + parapet.thickness, l1, l1 + parapet.height),
      box(split, east, garageSouth - parapet.thickness, garageSouth, l1, l1 + parapet.height),
      box(east - parapet.thickness, east, north, garageSouth, l1, l1 + parapet.height),
      // The house's wall over the garage's roof, up to its own parapet's top.
      box(split - wall, split, north, garageSouth, l2, l2 + parapet.height),
    ],
    stairHouse: [
      box(shWest, shEast, shNorth, shNorth + wall, l2, shTop),
      box(shWest, shEast, shSouth - wall, shSouth, l2, shTop),
      box(shEast - wall, shEast, shNorth + wall, shSouth - wall, l2, shTop),
      ...alongZ(shNorth + wall, shSouth - wall, shWest, shWest + wall, l2, shTop - slab, [stairHouseDoor]),
      box(shWest, shEast, shNorth, shSouth, shTop - slab, shTop),
    ],
    poolSteps: Array.from({ length: MANSION.pool.steps }, (_, step) => {
      const [poolWest, , poolNorth, poolSouth] = edges(pool);
      const bottom = pool.center.y - pool.halfExtents.y;
      const top = bottom + ((step + 1) * (floor - bottom)) / (MANSION.pool.steps + 1);
      return box(poolWest, poolWest + (MANSION.pool.steps - step) * MANSION.pool.tread, poolNorth, poolSouth, bottom, top);
    }),
    maze: mansion.maze,
    hedge: [
      box(grounds.west, grounds.east, grounds.north, grounds.north + hedge.thickness, floor, floor + hedge.height),
      box(grounds.west, grounds.west + hedge.thickness, grounds.north, grounds.south, floor, floor + hedge.height),
      box(grounds.east - hedge.thickness, grounds.east, grounds.north, grounds.south, floor, floor + hedge.height),
      ...between(grounds.west, grounds.east, mansion.gates).map(([p, q]) => box(p, q, grounds.south - hedge.thickness, grounds.south, floor, floor + hedge.height)),
    ],
  };
}

/** All the Mansion's solids but its hedges: the Hedge round it and the maze's (see mansionParts). */
export const mansionSolids = (mansion: Mansion): Box[] => {
  const { hedge, maze, ...rest } = mansionParts(mansion);
  return Object.values(rest).flat();
};
