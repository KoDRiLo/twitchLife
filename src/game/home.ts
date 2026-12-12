import type { Box } from './geometry';

/** Where a District's Home stands: from one corner to the other (whole tile units); its front looks south. */
export interface HomeDefinition {
  from: { col: number; row: number };
  to: { col: number; row: number };
}

/**
 * The Home's build (m): a storey, floor to floor; how thick its walls, the upper floor and the roofs are; how wide its
 * garage is, at its east end; its front door (how far from the house's west end, how wide, how high), the garage
 * door's opening and the doorway from the house into the garage (how far from the front); the stairs along the
 * house's north wall up to the upper floor (how far from its west end they start, how wide, how many steps, how
 * deep each); the railing round the stairwell upstairs.
 */
export const HOME = {
  storey: 3.2,
  wall: 0.25,
  slab: 0.25,
  roof: 0.3,
  garageWidth: 7,
  door: { fromWest: 4, width: 1.4, height: 2.4 },
  garageDoor: { width: 5, height: 2.7 },
  innerDoor: { fromSouth: 2, width: 1.1, height: 2.3 },
  stairs: { fromWest: 6, width: 1.2, steps: 20, tread: 0.3 },
  railing: { height: 1, thickness: 0.06, inset: 0.1 },
  partition: { thickness: 0.12, door: { height: 2.1 } },
};

/** Which way a piece of furniture's front faces: its seat, its doors, the foot of a bed. */
export type Side = 'north' | 'east' | 'south' | 'west';

export type FurnitureKind =
  | 'sofa'
  | 'coffee-table'
  | 'wardrobe'
  | 'shower'
  | 'toilet'
  | 'sink'
  | 'billiards'
  | 'bar'
  | 'bar-shelf'
  | 'bar-stool'
  | 'double-bed'
  | 'single-bed'
  | 'nightstand'
  | 'desk'
  | 'desk-chair'
  | 'plant'
  | 'laundry-basket'
  | 'cue-rack'
  | 'tv-stand'
  | 'arcade';

/**
 * The walls between the Home's rooms, all in metres from the house's north-west corner (outside its walls): on which
 * storey (0 the ground floor), along X or Z, where across, from where to where along, and the doorways through them
 * (from–to along). Set between the windows, so none runs into one; where two meet, one stops at the other's face.
 */
const PARTITIONS: { name: string; storey: 0 | 1; along: 'x' | 'z'; at: number; from: number; to: number; doors: [number, number][] }[] = [
  // Downstairs: the dressing room in the north-west corner, the bathroom in the north-east; the hall all along the front.
  { name: 'dressing-room-side', storey: 0, along: 'z', at: 3.9, from: 0.25, to: 4.44, doors: [] },
  { name: 'dressing-room-front', storey: 0, along: 'x', at: 4.5, from: 0.25, to: 3.96, doors: [[1.4, 2.5]] },
  { name: 'bathroom-side', storey: 0, along: 'z', at: 13, from: 0.25, to: 4.44, doors: [] },
  { name: 'bathroom-front', storey: 0, along: 'x', at: 4.5, from: 12.94, to: 16.75, doors: [[13.6, 14.7]] },
  // Upstairs: the two bedrooms along the front, the hall behind them, round the stairwell, and in the south-east corner.
  { name: 'bedrooms-back', storey: 1, along: 'x', at: 7.8, from: 0.25, to: 13.26, doors: [[4.9, 6], [7.5, 8.6]] },
  { name: 'bedrooms-between', storey: 1, along: 'z', at: 6.9, from: 7.86, to: 11.75, doors: [] },
  { name: 'second-bedroom-side', storey: 1, along: 'z', at: 13.2, from: 7.86, to: 11.75, doors: [] },
];

/**
 * The Home's furniture, likewise: what, on which storey, from west to east and north to south, how high, which way it
 * faces. Downstairs a closet and a laundry basket in the dressing room; a shower, a toilet and a washbasin in the
 * bathroom; two sofas facing across a low table in the hall, plants in its corners. Upstairs, in the hall: a full-size
 * billiard table at its west end with room all round it to play, the cues' rack on the wall beside it; a sofa and a low
 * table before a television in its middle; two arcade machines on its east wall, between the windows; a bar in its
 * corner, a shelf behind it and three stools before it; plants in its back corners. A double bed, a nightstand and a
 * plant in the first bedroom; a single bed, a wardrobe and a desk with its chair in the second.
 */
const FURNITURE: { kind: FurnitureKind; storey: 0 | 1; x: [number, number]; z: [number, number]; height: number; facing: Side }[] = [
  { kind: 'wardrobe', storey: 0, x: [3.24, 3.84], z: [0.35, 4.3], height: 2.3, facing: 'west' },
  { kind: 'shower', storey: 0, x: [15.75, 16.75], z: [0.25, 1.25], height: 2.1, facing: 'west' },
  { kind: 'toilet', storey: 0, x: [16.1, 16.75], z: [2.3, 2.8], height: 0.8, facing: 'west' },
  { kind: 'sink', storey: 0, x: [13.06, 13.56], z: [1.2, 2.3], height: 0.85, facing: 'east' },
  { kind: 'sofa', storey: 0, x: [8.9, 11.1], z: [4.9, 5.8], height: 0.85, facing: 'south' },
  { kind: 'coffee-table', storey: 0, x: [9.4, 10.6], z: [6.3, 7], height: 0.4, facing: 'south' },
  { kind: 'sofa', storey: 0, x: [8.9, 11.1], z: [7.5, 8.4], height: 0.85, facing: 'north' },
  { kind: 'billiards', storey: 1, x: [2.1, 3.8], z: [2.7, 5.7], height: 0.8, facing: 'east' },
  { kind: 'cue-rack', storey: 1, x: [0.25, 0.5], z: [3.6, 4.8], height: 1.6, facing: 'east' },
  { kind: 'tv-stand', storey: 1, x: [7.7, 9.9], z: [1.6, 2.05], height: 1.4, facing: 'south' },
  { kind: 'coffee-table', storey: 1, x: [8.2, 9.4], z: [3.4, 4], height: 0.4, facing: 'south' },
  { kind: 'sofa', storey: 1, x: [7.7, 9.9], z: [4.9, 5.8], height: 0.85, facing: 'north' },
  { kind: 'arcade', storey: 1, x: [16.05, 16.75], z: [3.35, 4.1], height: 1.85, facing: 'west' },
  { kind: 'arcade', storey: 1, x: [16.05, 16.75], z: [4.35, 5.1], height: 1.85, facing: 'west' },
  { kind: 'bar', storey: 1, x: [15, 15.6], z: [8.6, 11.2], height: 1.1, facing: 'west' },
  { kind: 'bar-shelf', storey: 1, x: [16.35, 16.75], z: [8.6, 11.2], height: 0.85, facing: 'west' },
  { kind: 'bar-stool', storey: 1, x: [14.3, 14.7], z: [8.8, 9.2], height: 0.75, facing: 'east' },
  { kind: 'bar-stool', storey: 1, x: [14.3, 14.7], z: [9.7, 10.1], height: 0.75, facing: 'east' },
  { kind: 'bar-stool', storey: 1, x: [14.3, 14.7], z: [10.6, 11], height: 0.75, facing: 'east' },
  { kind: 'double-bed', storey: 1, x: [4.74, 6.84], z: [8.9, 10.7], height: 1, facing: 'west' },
  { kind: 'nightstand', storey: 1, x: [6.34, 6.84], z: [10.8, 11.25], height: 0.55, facing: 'west' },
  { kind: 'single-bed', storey: 1, x: [11.04, 13.14], z: [10.65, 11.65], height: 0.9, facing: 'west' },
  { kind: 'wardrobe', storey: 1, x: [6.96, 7.56], z: [9, 11], height: 2.2, facing: 'east' },
  { kind: 'laundry-basket', storey: 0, x: [0.4, 0.9], z: [0.4, 0.9], height: 0.6, facing: 'south' },
  { kind: 'plant', storey: 0, x: [0.35, 0.95], z: [11.05, 11.65], height: 1.4, facing: 'east' },
  { kind: 'plant', storey: 0, x: [16.1, 16.7], z: [4.66, 5.26], height: 1.4, facing: 'west' },
  { kind: 'plant', storey: 1, x: [0.35, 0.95], z: [0.35, 0.95], height: 1.3, facing: 'south' },
  { kind: 'plant', storey: 1, x: [16.1, 16.7], z: [0.35, 0.95], height: 1.3, facing: 'south' },
  { kind: 'plant', storey: 1, x: [0.35, 0.95], z: [11.05, 11.65], height: 1.1, facing: 'east' },
  { kind: 'desk', storey: 1, x: [10.4, 11.8], z: [7.86, 8.5], height: 0.75, facing: 'south' },
  { kind: 'desk-chair', storey: 1, x: [10.85, 11.35], z: [8.6, 9.1], height: 0.95, facing: 'north' },
];

/** The Home's rooms: downstairs a hall, a dressing room and a bathroom; upstairs a hall and two bedrooms. */
export type HomeRoomName = 'downstairs-hall' | 'dressing-room' | 'bathroom' | 'upstairs-hall' | 'first-bedroom' | 'second-bedroom';

/**
 * The floor of each of the Home's rooms, likewise: on which storey, and the rectangles it covers (from west to east and
 * north to south), out to the outer walls' inner faces and to the middle of the walls between the rooms, so the floors
 * of two rooms meet under the wall between them. Downstairs the hall is all but the dressing room and the bathroom;
 * upstairs, all but the two bedrooms (but its stairwell: see placeHome).
 */
const ROOMS: { name: HomeRoomName; storey: 0 | 1; areas: { x: [number, number]; z: [number, number] }[] }[] = [
  { name: 'dressing-room', storey: 0, areas: [{ x: [0.25, 3.9], z: [0.25, 4.5] }] },
  { name: 'bathroom', storey: 0, areas: [{ x: [13, 16.75], z: [0.25, 4.5] }] },
  { name: 'downstairs-hall', storey: 0, areas: [{ x: [3.9, 13], z: [0.25, 4.5] }, { x: [0.25, 16.75], z: [4.5, 11.75] }] },
  { name: 'first-bedroom', storey: 1, areas: [{ x: [0.25, 6.9], z: [7.8, 11.75] }] },
  { name: 'second-bedroom', storey: 1, areas: [{ x: [6.9, 13.2], z: [7.8, 11.75] }] },
  { name: 'upstairs-hall', storey: 1, areas: [{ x: [0.25, 16.75], z: [0.25, 7.8] }, { x: [13.2, 16.75], z: [7.8, 11.75] }] },
];

/** A rectangle on the ground (m), from west to east and north to south. */
export interface HomeArea {
  west: number;
  east: number;
  north: number;
  south: number;
}

/** A room of the Home as placed: on which storey, and the rectangles of floor it covers (see ROOMS). */
export interface HomeRoom {
  name: HomeRoomName;
  storey: 0 | 1;
  areas: HomeArea[];
}

/** What is left of `area` round `hole`: as many as four rectangles, north and south of the hole, west and east of it. */
function around(area: HomeArea, hole: HomeArea): HomeArea[] {
  const [north, south] = [Math.max(area.north, hole.north), Math.min(area.south, hole.south)];
  const [west, east] = [Math.max(area.west, hole.west), Math.min(area.east, hole.east)];
  if (west >= east || north >= south) return [area];
  return [
    { ...area, south: north },
    { ...area, north: south },
    { west: area.west, east: west, north, south },
    { west: east, east: area.east, north, south },
  ].filter((piece) => piece.east - piece.west > 1e-6 && piece.south - piece.north > 1e-6);
}

/** A doorway through one of the Home's walls: from its west (or north) side to its east (or south) side, and how high. */
export interface HomeDoorway {
  from: number;
  to: number;
  height: number;
}

/**
 * A wall between two of the Home's rooms, as placed: along X or Z, from `a0` to `a1` along it, `t0` to `t1` across it,
 * `bottom` to `top`; its doorways (along it); and its solid pieces, round its doorways.
 */
export interface HomePartition {
  name: string;
  axis: 'x' | 'z';
  a0: number;
  a1: number;
  t0: number;
  t1: number;
  bottom: number;
  top: number;
  doors: HomeDoorway[];
  pieces: Box[];
}

/** A piece of the Home's furniture as placed: solid, from the floor to its top; the way its front faces. */
export interface HomeFurniture {
  kind: FurnitureKind;
  box: Box;
  facing: Side;
}

/**
 * The Home as placed, all in metres: its floor (the ground it stands on); the two-storey house and the one-storey garage
 * at its east end, each outside its walls from the floor to the top of its roof; the front door and the garage door
 * (from west to east along the south wall), the doorway between them (from north to south along the wall between);
 * the stairs, each step from the floor up, from the bottom one; the upper floor's height, and the stairwell in it; the
 * walls between its rooms, its furniture, and its rooms' floors.
 */
export interface Home {
  floor: number;
  house: Box;
  garage: Box;
  door: HomeDoorway;
  garageDoor: HomeDoorway;
  innerDoor: HomeDoorway;
  stairs: Box[];
  upstairs: number;
  stairwell: HomeArea;
  partitions: HomePartition[];
  furniture: HomeFurniture[];
  rooms: HomeRoom[];
}

const box = (west: number, east: number, north: number, south: number, bottom: number, top: number): Box => ({
  center: { x: (west + east) / 2, y: (bottom + top) / 2, z: (north + south) / 2 },
  halfExtents: { x: (east - west) / 2, y: (top - bottom) / 2, z: (south - north) / 2 },
});

/** The Home on the ground `floor` high, from `west` to `east` and from `north` to `south`. */
export function placeHome(west: number, east: number, north: number, south: number, floor: number): Home {
  const { storey, wall, roof, garageWidth, door, garageDoor, innerDoor, stairs } = HOME;
  const split = east - garageWidth;
  const upstairs = floor + storey;
  const garageMiddle = (split + east) / 2;
  const rise = storey / stairs.steps;
  const [stairsWest, stairsNorth] = [west + stairs.fromWest, north + wall];
  const stairsEast = stairsWest + stairs.steps * stairs.tread;
  const ceiling = (storey: 0 | 1) => (storey === 0 ? [floor, upstairs - HOME.slab] : [upstairs, floor + 2 * HOME.storey]) as [number, number];
  const partitions = PARTITIONS.map(({ name, storey, along, at, from, to, doors }): HomePartition => {
    const [bottom, top] = ceiling(storey);
    const half = HOME.partition.thickness / 2;
    const [a0, a1] = along === 'x' ? [west + from, west + to] : [north + from, north + to];
    const [t0, t1] = along === 'x' ? [north + at - half, north + at + half] : [west + at - half, west + at + half];
    const doorways = doors.map(([d0, d1]) => {
      const origin = along === 'x' ? west : north;
      return { from: origin + d0, to: origin + d1, height: HOME.partition.door.height };
    });
    // Along it, round each doorway and over it.
    const span = (p: number, q: number, y0: number, y1: number) => (along === 'x' ? box(p, q, t0, t1, y0, y1) : box(t0, t1, p, q, y0, y1));
    const edges = [a0, ...doorways.flatMap(({ from, to }) => [from, to]), a1];
    const pieces = [
      ...Array.from({ length: edges.length / 2 }, (_, i) => span(edges[2 * i]!, edges[2 * i + 1]!, bottom, top)),
      ...doorways.map(({ from, to, height }) => span(from, to, bottom + height, top)),
    ].filter(({ halfExtents }) => halfExtents.x > 1e-6 && halfExtents.z > 1e-6);
    return { name, axis: along, a0, a1, t0, t1, bottom, top, doors: doorways, pieces };
  });
  const furniture = FURNITURE.map(({ kind, storey, x, z, height, facing }): HomeFurniture => {
    const bottom = ceiling(storey)[0];
    return { kind, box: box(west + x[0], west + x[1], north + z[0], north + z[1], bottom, bottom + height), facing };
  });
  // Open over all the stairs and a little before them, so no one climbing them knocks their head.
  const stairwell = { west: stairsWest - 0.3, east: stairsEast, north: stairsNorth, south: stairsNorth + stairs.width };
  const rooms = ROOMS.map(({ name, storey, areas }): HomeRoom => {
    const placed = areas.map(({ x, z }) => ({ west: west + x[0], east: west + x[1], north: north + z[0], south: north + z[1] }));
    // Upstairs, no floor over the stairwell.
    return { name, storey, areas: storey === 1 ? placed.flatMap((area) => around(area, stairwell)) : placed };
  });
  return {
    floor,
    house: box(west, split, north, south, floor, floor + 2 * storey + roof),
    garage: box(split, east, north, south, floor, upstairs + roof),
    door: { from: west + door.fromWest, to: west + door.fromWest + door.width, height: door.height },
    garageDoor: { from: garageMiddle - garageDoor.width / 2, to: garageMiddle + garageDoor.width / 2, height: garageDoor.height },
    innerDoor: { from: south - innerDoor.fromSouth - innerDoor.width, to: south - innerDoor.fromSouth, height: innerDoor.height },
    stairs: Array.from({ length: stairs.steps }, (_, step) =>
      box(stairsWest + step * stairs.tread, stairsEast, stairsNorth, stairsNorth + stairs.width, floor, floor + (step + 1) * rise),
    ),
    upstairs,
    stairwell,
    partitions,
    furniture,
    rooms,
  };
}

/** The Home's solid parts, each a list of boxes: see homeParts. */
export interface HomeParts {
  walls: Box[];
  partitions: Box[];
  furniture: Box[];
  floors: Box[];
  stairs: Box[];
  railing: Box[];
  handrail: Box[];
  roofs: Box[];
}

/**
 * The Home's solid parts: its walls, but its doorways; the upper floor, but the stairwell; the stairs; the railing round
 * the stairwell upstairs, open only at the top of the stairs, and the handrail up the stairs' open side; the roofs. The windows are glass in the walls: solid.
 */
export function homeParts({ floor, house, garage, door, garageDoor, innerDoor, stairs, upstairs, stairwell, partitions, furniture }: Home): HomeParts {
  const { wall, slab, storey, roof, railing } = HOME;
  const [west, split, east] = [house.center.x - house.halfExtents.x, garage.center.x - garage.halfExtents.x, garage.center.x + garage.halfExtents.x];
  const [north, south] = [house.center.z - house.halfExtents.z, house.center.z + house.halfExtents.z];
  const [houseTop, garageTop] = [floor + 2 * storey, upstairs];
  /** A wall along the south side, from `a` to `b`, `top` high, but for `doorway`. */
  const southWall = (a: number, b: number, top: number, doorway: HomeDoorway) => [
    box(a, doorway.from, south - wall, south, floor, top),
    box(doorway.to, b, south - wall, south, floor, top),
    box(doorway.from, doorway.to, south - wall, south, floor + doorway.height, top),
  ];
  const { west: sw, east: se, north: sn, south: ss } = stairwell;
  const r = railing.thickness;
  return {
    walls: [
      // The house: north and west walls whole, the front door in the south one, the doorway into the garage in the east.
      box(west, split, north, north + wall, floor, houseTop),
      box(west, west + wall, north, south, floor, houseTop),
      ...southWall(west, split, houseTop, door),
      box(split - wall, split, north, innerDoor.from, floor, houseTop),
      box(split - wall, split, innerDoor.to, south, floor, houseTop),
      box(split - wall, split, innerDoor.from, innerDoor.to, floor + innerDoor.height, houseTop),
      // The garage: north and east walls, the wide garage door in the south one.
      box(split, east, north, north + wall, floor, garageTop),
      box(east - wall, east, north, south, floor, garageTop),
      ...southWall(split, east, garageTop, garageDoor),
    ],
    partitions: partitions.flatMap(({ pieces }) => pieces),
    furniture: furniture.map(({ box }) => box),
    // The upper floor round the stairwell.
    floors: [
      box(west, split, ss, south, upstairs - slab, upstairs),
      box(west, sw, north, ss, upstairs - slab, upstairs),
      box(se, split, north, ss, upstairs - slab, upstairs),
    ],
    stairs,
    // Along the stairwell's south side and across its west end, open at its east end, where the stairs come up.
    railing: [box(sw, se, ss, ss + r, upstairs, upstairs + railing.height), box(sw - r, sw, sn, ss + r, upstairs, upstairs + railing.height)],
    // Up the stairs' open side, a little in from the upper floor's edge and the railing on it: as high over each step.
    handrail: stairs.map(({ center: c, halfExtents: h }) => {
      const tread = 2 * stairs[stairs.length - 1]!.halfExtents.x;
      const top = c.y + h.y;
      return box(c.x - h.x, c.x - h.x + tread, ss - railing.inset - r, ss - railing.inset, top, top + railing.height);
    }),
    roofs: [box(west, split, north, south, houseTop, houseTop + roof), box(split, east, north, south, garageTop, garageTop + roof)],
  };
}

/** All the Home's solids (see homeParts). */
export const homeSolids = (home: Home): Box[] => Object.values(homeParts(home)).flat();
