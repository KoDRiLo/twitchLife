import type { Box } from './geometry';

/** Where a District's Club stands: from one corner to the other (whole tile units); its front, with the door, looks south. */
export interface ClubDefinition {
  from: { col: number; row: number };
  to: { col: number; row: number };
}

/**
 * The Club's build (m): the ground storey, floor to the upper floor (high, for the hall), and the upper one; how thick
 * its walls, the upper floor and the roof are; the door in the middle of its front, how wide and high; the stage along
 * the hall's back wall (from west to east, how deep, how high); the round dance floor in the middle of the hall (its
 * middle from the west and north walls' outsides, its radius); the stairs along the hall's east wall (where they
 * start, how wide, how many steps, how deep each); the railing along the gallery upstairs; the walls between rooms.
 */
export const CLUB = {
  storey: 4.4,
  upperStorey: 3.2,
  wall: 0.3,
  slab: 0.25,
  roof: 0.3,
  door: { width: 2.4, height: 2.8 },
  stage: { west: 8, east: 16, depth: 2.6, height: 0.3 },
  danceFloor: { x: 12, z: 7.3, radius: 3.6 },
  stairs: { x: 22.3, fromNorth: 4.4, width: 1.4, steps: 22, tread: 0.3 },
  gallery: { fromNorth: 11 },
  railing: { height: 1, thickness: 0.06 },
  partition: { thickness: 0.2 },
};

/** What stands in the Club. Rugs lie on the floor: walked over, not into. */
export type ClubPropKind =
  | 'dj-booth'
  | 'speaker'
  | 'bar'
  | 'bar-shelf'
  | 'bar-stool'
  | 'sofa'
  | 'table'
  | 'round-table'
  | 'coat-rack'
  | 'cloak-counter'
  | 'karaoke-screen'
  | 'mic-stand'
  | 'plant'
  | 'rug-round'
  | 'rug-long';

/** The props one walks over. */
export const FLAT_PROPS: ReadonlySet<ClubPropKind> = new Set(['rug-round', 'rug-long']);

/** Which way a prop's front faces: the DJ's side of the booth faces back, to the stage's wall; a sofa's seat; a bar's customers' side. */
export type ClubSide = 'north' | 'east' | 'south' | 'west';

/** A doorway (or a window to the floor) through a wall between rooms: along it from–to, from its foot up to `height`. */
export interface ClubDoorway {
  from: number;
  to: number;
  height: number;
}

/**
 * The walls between the Club's rooms, in metres from its north-west corner (outside its walls): on which storey, along
 * X or Z, where across, from where to where along, and the doorways through them (from–to along, how high).
 * Downstairs the hall's front wall, the doorway from the entrance corridor through it, and one into the lounge in the
 * south-east; the corridor's walls, the cloakroom's window in the west one. Upstairs the karaoke rooms' front wall
 * along the gallery, a door into each, and the walls between them.
 */
const PARTITIONS: { name: string; storey: 0 | 1; along: 'x' | 'z'; at: number; from: number; to: number; doors: [number, number, number][] }[] = [
  { name: 'hall-front', storey: 0, along: 'x', at: 13, from: 0.3, to: 23.7, doors: [[10.6, 13.4, 3], [17.2, 18.8, 2.4]] },
  { name: 'cloakroom', storey: 0, along: 'z', at: 10, from: 13.1, to: 17.7, doors: [[14, 16.4, 2.3]] },
  { name: 'corridor-east', storey: 0, along: 'z', at: 14, from: 13.1, to: 17.7, doors: [] },
  { name: 'karaoke-front', storey: 1, along: 'x', at: 13, from: 0.3, to: 23.7, doors: [[2.7, 3.7, 2.2], [8.6, 9.6, 2.2], [14.4, 15.4, 2.2], [20.3, 21.3, 2.2]] },
  { name: 'karaoke-1-2', storey: 1, along: 'z', at: 6.15, from: 13.1, to: 17.7, doors: [] },
  { name: 'karaoke-2-3', storey: 1, along: 'z', at: 12, from: 13.1, to: 17.7, doors: [] },
  { name: 'karaoke-3-4', storey: 1, along: 'z', at: 17.85, from: 13.1, to: 17.7, doors: [] },
];

/** The karaoke rooms upstairs, from west to east (inside their walls), north to south. */
const KARAOKE_ROOMS: [number, number][] = [[0.3, 6.05], [6.25, 11.9], [12.1, 17.75], [17.95, 23.7]];
const KARAOKE_NORTH = 13.1;
const KARAOKE_SOUTH = 17.7;

type PropSpec = { kind: ClubPropKind; storey?: 0 | 1; x: [number, number]; z: [number, number]; height: number; onStage?: boolean; facing: ClubSide };

/** A sofa facing `facing` and a round table before it. */
const loungeSeat = (sofa: Omit<PropSpec, 'kind' | 'height'>, table: [number, number, number]): PropSpec[] => {
  const [cx, cz, r] = table;
  return [
    { kind: 'sofa', height: 0.85, ...sofa },
    { kind: 'round-table', x: [cx - r, cx + r], z: [cz - r, cz + r], height: 0.75, facing: 'south' },
  ];
};

/**
 * Each karaoke room's furnishings: the screen on its back (south) wall, a sofa along either side wall facing across a
 * low table, two microphones on their stands before the screen, a round rug in the middle.
 */
const karaokeRoom = ([west, east]: [number, number]): PropSpec[] => {
  const c = (west + east) / 2;
  return [
    { kind: 'rug-round', storey: 1, x: [c - 1.6, c + 1.6], z: [13.5, 16.3], height: 0.016, facing: 'south' },
    { kind: 'karaoke-screen', storey: 1, x: [c - 1.2, c + 1.2], z: [KARAOKE_SOUTH - 0.42, KARAOKE_SOUTH - 0.02], height: 2.2, facing: 'north' },
    { kind: 'sofa', storey: 1, x: [west + 0.05, west + 0.95], z: [13.6, 16], height: 0.85, facing: 'east' },
    { kind: 'sofa', storey: 1, x: [east - 0.95, east - 0.05], z: [13.6, 16], height: 0.85, facing: 'west' },
    { kind: 'table', storey: 1, x: [c - 0.5, c + 0.5], z: [14.5, 15.1], height: 0.45, facing: 'south' },
    { kind: 'mic-stand', storey: 1, x: [c - 0.95, c - 0.6], z: [16.3, 16.65], height: 1.5, facing: 'north' },
    { kind: 'mic-stand', storey: 1, x: [c + 0.6, c + 0.95], z: [16.3, 16.65], height: 1.5, facing: 'north' },
  ];
};

/**
 * The Club's props, in metres from its north-west corner (outside its walls): what, on which storey, from west to east
 * and north to south, how high, whether it stands on the stage, which way it faces.
 *
 * The hall: on the stage the DJ's booth between two tall speakers; along the west wall the bar, its shelf of bottles
 * against the wall behind it, stools before it; round the dance floor sofas with round tables, on rugs, two in each
 * back corner, two on either side; round tables under the gallery, speakers in its corners, plants by the stage.
 * The cloakroom: its counter in the window to the corridor, racks of coats behind it. The corridor: a long rug, plants
 * by the door. The lounge in the south-east: sofas round a low table and a round one, on a rug; plants. Upstairs: plants
 * at the gallery's ends; the four karaoke rooms.
 */
const PROPS: PropSpec[] = [
  // The stage.
  { kind: 'dj-booth', x: [10.9, 13.1], z: [1.0, 1.7], height: 1.1, onStage: true, facing: 'south' },
  { kind: 'speaker', x: [8.3, 9.05], z: [0.5, 1.25], height: 2.2, onStage: true, facing: 'south' },
  { kind: 'speaker', x: [14.95, 15.7], z: [0.5, 1.25], height: 2.2, onStage: true, facing: 'south' },
  { kind: 'plant', x: [7.1, 7.7], z: [0.4, 1.0], height: 1.6, facing: 'south' },
  { kind: 'plant', x: [16.3, 16.9], z: [0.4, 1.0], height: 1.6, facing: 'south' },
  // The bar.
  { kind: 'bar-shelf', x: [0.3, 0.7], z: [3.2, 10.2], height: 2.2, facing: 'east' },
  { kind: 'bar', x: [1.6, 2.2], z: [3.2, 10.2], height: 1.1, facing: 'east' },
  ...[3.8, 5.2, 6.6, 8.0, 9.4].map((z): PropSpec => ({ kind: 'bar-stool', x: [2.55, 2.95], z: [z - 0.2, z + 0.2], height: 0.75, facing: 'west' })),
  // Round the dance floor: the back corners, the west side, the east side.
  { kind: 'rug-round', x: [3.2, 6.0], z: [0.4, 3.1], height: 0.016, facing: 'south' },
  ...loungeSeat({ x: [3.4, 5.8], z: [0.45, 1.35], facing: 'south' }, [4.6, 2.3, 0.4]),
  { kind: 'rug-round', x: [18.0, 20.8], z: [0.4, 3.1], height: 0.016, facing: 'south' },
  ...loungeSeat({ x: [18.2, 20.6], z: [0.45, 1.35], facing: 'south' }, [19.4, 2.3, 0.4]),
  { kind: 'rug-long', x: [4.1, 6.9], z: [4.4, 10.6], height: 0.016, facing: 'east' },
  ...loungeSeat({ x: [4.3, 5.2], z: [4.6, 7.0], facing: 'east' }, [6.1, 5.8, 0.4]),
  ...loungeSeat({ x: [4.3, 5.2], z: [8.0, 10.4], facing: 'east' }, [6.1, 9.2, 0.4]),
  { kind: 'rug-long', x: [17.1, 19.9], z: [4.4, 10.6], height: 0.016, facing: 'west' },
  ...loungeSeat({ x: [18.8, 19.7], z: [4.6, 7.0], facing: 'west' }, [17.9, 5.8, 0.4]),
  ...loungeSeat({ x: [18.8, 19.7], z: [8.0, 10.4], facing: 'west' }, [17.9, 9.2, 0.4]),
  // Under the gallery.
  ...[3.4, 7.0, 15.6, 20.0].map((x): PropSpec => ({ kind: 'round-table', x: [x - 0.4, x + 0.4], z: [11.6, 12.4], height: 0.75, facing: 'south' })),
  { kind: 'speaker', x: [0.4, 1.1], z: [11.4, 12.1], height: 1.8, facing: 'east' },
  { kind: 'speaker', x: [21.3, 22.0], z: [11.4, 12.1], height: 1.8, facing: 'west' },
  // The cloakroom.
  { kind: 'cloak-counter', x: [9.5, 10.5], z: [14, 16.4], height: 1.1, facing: 'east' },
  { kind: 'coat-rack', x: [1.0, 4.0], z: [14.0, 14.6], height: 1.8, facing: 'south' },
  { kind: 'coat-rack', x: [4.6, 7.6], z: [14.0, 14.6], height: 1.8, facing: 'south' },
  { kind: 'coat-rack', x: [1.0, 4.0], z: [16.4, 17.0], height: 1.8, facing: 'north' },
  { kind: 'coat-rack', x: [4.6, 7.6], z: [16.4, 17.0], height: 1.8, facing: 'north' },
  // The corridor.
  { kind: 'rug-long', x: [10.7, 13.3], z: [13.3, 17.5], height: 0.016, facing: 'south' },
  { kind: 'plant', x: [10.15, 10.65], z: [17.0, 17.6], height: 1.4, facing: 'north' },
  { kind: 'plant', x: [13.35, 13.85], z: [17.0, 17.6], height: 1.4, facing: 'north' },
  // The lounge.
  { kind: 'rug-round', x: [15.6, 21.6], z: [13.7, 17.4], height: 0.016, facing: 'south' },
  { kind: 'sofa', x: [16.5, 18.9], z: [16.75, 17.65], height: 0.85, facing: 'north' },
  { kind: 'sofa', x: [14.15, 15.05], z: [14.2, 16.6], height: 0.85, facing: 'east' },
  { kind: 'sofa', x: [22.75, 23.65], z: [13.9, 16.3], height: 0.85, facing: 'west' },
  { kind: 'table', x: [17.2, 18.2], z: [15.2, 15.8], height: 0.45, facing: 'south' },
  { kind: 'round-table', x: [21.4, 22.2], z: [14.7, 15.5], height: 0.75, facing: 'south' },
  { kind: 'plant', x: [14.2, 14.8], z: [13.2, 13.8], height: 1.5, facing: 'south' },
  { kind: 'plant', x: [23.0, 23.6], z: [17.0, 17.6], height: 1.5, facing: 'west' },
  // Upstairs.
  { kind: 'plant', storey: 1, x: [0.4, 1.0], z: [12.2, 12.8], height: 1.4, facing: 'south' },
  ...KARAOKE_ROOMS.flatMap(karaokeRoom),
];

/** A piece of the Club's furnishing as placed: from what it stands on to its top; the way its front faces. */
export interface ClubProp {
  kind: ClubPropKind;
  box: Box;
  facing: ClubSide;
}

/** A wall between two of the Club's rooms, as placed (see HomePartition): along X or Z, its extent, doorways, solid pieces. */
export interface ClubPartition {
  name: string;
  axis: 'x' | 'z';
  a0: number;
  a1: number;
  t0: number;
  t1: number;
  bottom: number;
  top: number;
  doors: ClubDoorway[];
  pieces: Box[];
}

/** A rectangle on the ground (m). */
export interface Area {
  west: number;
  east: number;
  north: number;
  south: number;
}

/**
 * The Club as placed, all in metres: its floor (the ground it stands on); its building, outside its walls from the
 * floor to the top of its roof; the ceiling over the upper floor; its door (from west to east along the front wall);
 * its stage; its round dance floor (on the floor, nothing on it); the upper floor's height, its slab and the gallery's
 * edge; the stairs up to it, each step from the floor up, from the bottom one; the walls between rooms; the karaoke
 * rooms; the cloakroom, the corridor and the lounge downstairs; its props.
 */
export interface Club {
  floor: number;
  building: Box;
  ceiling: number;
  door: { from: number; to: number; height: number };
  stage: Box;
  danceFloor: { x: number; z: number; radius: number };
  upstairs: number;
  gallery: number;
  stairs: Box[];
  partitions: ClubPartition[];
  karaoke: Area[];
  cloakroom: Area;
  corridor: Area;
  lounge: Area;
  props: ClubProp[];
}

const box = (west: number, east: number, north: number, south: number, bottom: number, top: number): Box => ({
  center: { x: (west + east) / 2, y: (bottom + top) / 2, z: (north + south) / 2 },
  halfExtents: { x: (east - west) / 2, y: (top - bottom) / 2, z: (south - north) / 2 },
});

/** The Club on the ground `floor` high, from `west` to `east` and from `north` to `south` (laid out for 24 × 18 m). */
export function placeClub(west: number, east: number, north: number, south: number, floor: number): Club {
  const { storey, upperStorey, wall, roof, door, stage, danceFloor, stairs } = CLUB;
  const middle = (west + east) / 2;
  const upstairs = floor + storey;
  const ceiling = upstairs + upperStorey;
  const bottomOf = (level: 0 | 1) => (level === 0 ? floor : upstairs);
  const topOf = (level: 0 | 1) => (level === 0 ? upstairs - CLUB.slab : ceiling);
  const partitions = PARTITIONS.map(({ name, storey: level, along, at, from, to, doors }): ClubPartition => {
    const [bottom, top] = [bottomOf(level), topOf(level)];
    const half = CLUB.partition.thickness / 2;
    const [a0, a1] = along === 'x' ? [west + from, west + to] : [north + from, north + to];
    const [t0, t1] = along === 'x' ? [north + at - half, north + at + half] : [west + at - half, west + at + half];
    const origin = along === 'x' ? west : north;
    const doorways = doors.map(([d0, d1, height]) => ({ from: origin + d0, to: origin + d1, height }));
    const span = (p: number, q: number, y0: number, y1: number) => (along === 'x' ? box(p, q, t0, t1, y0, y1) : box(t0, t1, p, q, y0, y1));
    const edges = [a0, ...doorways.flatMap(({ from: d0, to: d1 }) => [d0, d1]), a1];
    const pieces = [
      ...Array.from({ length: edges.length / 2 }, (_, i) => span(edges[2 * i]!, edges[2 * i + 1]!, bottom, top)),
      ...doorways.map(({ from: d0, to: d1, height }) => span(d0, d1, bottom + height, top)),
    ].filter(({ halfExtents }) => halfExtents.x > 1e-6 && halfExtents.z > 1e-6);
    return { name, axis: along, a0, a1, t0, t1, bottom, top, doors: doorways, pieces };
  });
  const rise = storey / stairs.steps;
  const [stairsWest, stairsNorth] = [west + stairs.x, north + stairs.fromNorth];
  const stairsSouth = stairsNorth + stairs.steps * stairs.tread;
  const area = (w: number, e: number, n: number, s: number): Area => ({ west: west + w, east: west + e, north: north + n, south: north + s });
  return {
    floor,
    building: box(west, east, north, south, floor, ceiling + roof),
    ceiling,
    door: { from: middle - door.width / 2, to: middle + door.width / 2, height: door.height },
    stage: box(west + stage.west, west + stage.east, north + wall, north + wall + stage.depth, floor, floor + stage.height),
    danceFloor: { x: west + danceFloor.x, z: north + danceFloor.z, radius: danceFloor.radius },
    upstairs,
    gallery: north + CLUB.gallery.fromNorth,
    // Up along the hall's east wall, from north to south, the top step at the gallery's edge.
    stairs: Array.from({ length: stairs.steps }, (_, step) =>
      box(stairsWest, stairsWest + stairs.width, stairsNorth + step * stairs.tread, stairsSouth, floor, floor + (step + 1) * rise),
    ),
    partitions,
    karaoke: KARAOKE_ROOMS.map(([w, e]) => area(w, e, KARAOKE_NORTH, KARAOKE_SOUTH)),
    cloakroom: area(wall, 9.9, 13.1, 17.7),
    corridor: area(10.1, 13.9, 13.1, 17.7),
    lounge: area(14.1, 23.7, 13.1, 17.7),
    props: PROPS.map(({ kind, storey: level = 0, x, z, height: tall, onStage, facing }) => {
      const bottom = bottomOf(level) + (onStage ? stage.height : 0);
      return { kind, box: box(west + x[0], west + x[1], north + z[0], north + z[1], bottom, bottom + tall), facing };
    }),
  };
}

/** The Club's solid parts, each a list of boxes: see clubParts. */
export interface ClubParts {
  walls: Box[];
  partitions: Box[];
  floors: Box[];
  stairs: Box[];
  railing: Box[];
  handrail: Box[];
  roof: Box[];
  stage: Box[];
  props: Box[];
}

/**
 * The Club's solid parts: its walls, but its door; the walls between its rooms, but their doorways; the upper floor
 * over the front of the building, its edge the gallery's, a railing along it, open only at the top of the stairs; the
 * stairs and the handrail up their open side; the roof; the stage; its props, but the rugs.
 */
export function clubParts({ floor, building, ceiling, door, stage, upstairs, gallery, stairs, partitions, props }: Club): ClubParts {
  const { wall, slab, railing } = CLUB;
  const [west, east] = [building.center.x - building.halfExtents.x, building.center.x + building.halfExtents.x];
  const [north, south] = [building.center.z - building.halfExtents.z, building.center.z + building.halfExtents.z];
  const stairsWest = stairs[0]!.center.x - stairs[0]!.halfExtents.x;
  const r = railing.thickness;
  return {
    walls: [
      box(west, east, north, north + wall, floor, ceiling),
      box(west, west + wall, north, south, floor, ceiling),
      box(east - wall, east, north, south, floor, ceiling),
      box(west, door.from, south - wall, south, floor, ceiling),
      box(door.to, east, south - wall, south, floor, ceiling),
      box(door.from, door.to, south - wall, south, floor + door.height, ceiling),
    ],
    partitions: partitions.flatMap(({ pieces }) => pieces),
    floors: [box(west + wall, east - wall, gallery, south - wall, upstairs - slab, upstairs)],
    stairs,
    railing: [box(west + wall, stairsWest, gallery, gallery + r, upstairs, upstairs + railing.height)],
    handrail: stairs.map(({ center: c, halfExtents: h }) => {
      const top = c.y + h.y;
      const tread = 2 * stairs[stairs.length - 1]!.halfExtents.z;
      return box(stairsWest - r, stairsWest, c.z - h.z, c.z - h.z + tread, top, top + railing.height);
    }),
    roof: [box(west, east, north, south, ceiling, ceiling + CLUB.roof)],
    stage: [stage],
    props: props.filter(({ kind }) => !FLAT_PROPS.has(kind)).map(({ box: b }) => b),
  };
}

/** All the Club's solids (see clubParts). */
export const clubSolids = (club: Club): Box[] => Object.values(clubParts(club)).flat();
