import type { Facing } from './district';
import { around, boxOver, turned, type Rect } from './floorPlan';
import type { Box, Vec3 } from './geometry';

/** Where a District's Police Station stands: from one corner to the other (whole tile units), a whole block; it faces north. */
export interface PoliceStationDefinition {
  from: { col: number; row: number };
  to: { col: number; row: number };
}

/**
 * The Police Station's build (m), from its grounds' north-west corner: the building (from west to east, north to south,
 * a storey, how many); its main entrance in the middle of its front, how wide and high; the Metal Fence round the
 * grounds (how high, how thick), the way in for vehicles and the gate for people in its north side (from west to east);
 * the path from the gate to the entrance (how wide); the parking bays in the yard (from west to east, north to south,
 * each so wide); the posts standing before the building, from the middle of its footprint (east, south, how thick, how
 * high): the canopy's two columns over the porch, and three flagpoles before the east wing.
 *
 * The rest is in the building's own frame (as tools/forma/police-station.forma has it, there with y northwards and z
 * up): x from the middle of its footprint eastwards, z from there southwards, y up from the ground. Its two wings (`wings`,
 * from west to east and north to south) with the entrance block in the middle of their front coming forward to the
 * building's front line (`bay`), rising to `top`; outer walls `wall` thick, those between the rooms `partition`. The
 * Player goes about both storeys: the ground floor's top is `ground` over the ground (flush with the porch), its ceiling
 * `groundCeiling`; the upper floor's top `upstairs`, its ceiling `ceiling`; over that the roof, as high as the storeys.
 * Railings `railing` high and thick. The stairs, in a stairwell at the back of the east wing, in two flights with a
 * landing between: `steps` steps each flight, `tread` deep, all the same rise. The canopy over the porch (from west to
 * east, from the building's front out to `north`, from `bottom` to `top`); the porch, of granite, before the doors.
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
    { east: -3.3, south: -8.6, thickness: 0.32, height: 3 },
    { east: 3.3, south: -8.6, thickness: 0.32, height: 3 },
    { east: 6, south: -9.5, thickness: 0.2, height: 8 },
    { east: 7.5, south: -9.5, thickness: 0.2, height: 8 },
    { east: 9, south: -9.5, thickness: 0.2, height: 8 },
  ],
  wings: { west: -12, east: 12, north: -6.1, south: 6.5 },
  bay: { west: -3.5, east: 3.5, north: -6.5, top: 8.8 },
  wall: 0.3,
  partition: 0.2,
  ground: 0.06,
  groundCeiling: 3.2,
  upstairs: 3.6,
  ceiling: 6.8,
  railing: { height: 1, thickness: 0.06 },
  stairs: { steps: 10, tread: 0.24 },
  canopy: { west: -3.8, east: 3.8, north: -9, bottom: 3, top: 3.3 },
  porch: { west: -3.9, east: 3.9, north: -9.3 },
};

/** A storey the Player goes about: the ground floor, the upper floor. */
export type PoliceStationStorey = 0 | 1;

/**
 * The Police Station's rooms, in its own frame (see POLICE_STATION), inside their walls.
 *
 * Downstairs: the lobby behind the main entrance, as wide as the entrance block; the duty room east of it, behind the
 * glass the duty officers look into the lobby through; west of it the room where statements are taken; the corridor
 * across the building behind them; off it, at the back, the cells, the interrogation room, the room it is watched from
 * through a one-way mirror, the armoury, the WC, the stairwell.
 * Upstairs: the hall behind the glass over the canopy; the detectives' office west of it, the chief's office east of it;
 * the same corridor; off it the briefing room, the locker room, the break room, the evidence room, the stairwell.
 */
const ROOMS = {
  lobby: { storey: 0, at: [-3.2, 3.2, -6.2, -0.8] },
  'duty-room': { storey: 0, at: [3.4, 11.7, -5.8, -0.8] },
  statements: { storey: 0, at: [-11.7, -3.4, -5.8, -0.8] },
  corridor: { storey: 0, at: [-11.7, 11.7, -0.6, 1.4] },
  cells: { storey: 0, at: [-11.7, -4.7, 1.6, 6.2] },
  interrogation: { storey: 0, at: [-4.5, 0, 1.6, 6.2] },
  observation: { storey: 0, at: [0.2, 2.8, 1.6, 6.2] },
  armoury: { storey: 0, at: [3, 6.6, 1.6, 6.2] },
  wc: { storey: 0, at: [6.8, 8.8, 1.6, 6.2] },
  stairwell: { storey: 0, at: [9, 11.7, 1.6, 6.2] },
  'upper-hall': { storey: 1, at: [-3.2, 3.2, -6.2, -0.8] },
  detectives: { storey: 1, at: [-11.7, -3.4, -5.8, -0.8] },
  chief: { storey: 1, at: [3.4, 11.7, -5.8, -0.8] },
  'upper-corridor': { storey: 1, at: [-11.7, 11.7, -0.6, 1.4] },
  briefing: { storey: 1, at: [-11.7, -4.7, 1.6, 6.2] },
  lockers: { storey: 1, at: [-4.5, -0.2, 1.6, 6.2] },
  'break-room': { storey: 1, at: [0, 4.6, 1.6, 6.2] },
  evidence: { storey: 1, at: [4.8, 8.8, 1.6, 6.2] },
  'upper-stairwell': { storey: 1, at: [9, 11.7, 1.6, 6.2] },
} satisfies Record<string, { storey: PoliceStationStorey; at: Rect }>;

export type PoliceStationRoomName = keyof typeof ROOMS;

/** The stairs' well in the upper floor's slab: the flights and the landing under it. */
const STAIRWELL: Rect = [9, 11.7, 2.6, 6.2];

/**
 * The Police Station's doorways, in its own frame: each the hole it leaves through its wall, from side to side of it, and
 * how high. None has a door in it that stops anyone: the doors stand open (the main entrance's slide open by themselves).
 */
const DOORWAYS = {
  main: { storey: 0, at: [-1.2, 1.2, -6.5, -6.2], height: 2.6 },
  lobby: { storey: 0, at: [-1, 1, -0.8, -0.6], height: 2.4 },
  statements: { storey: 0, at: [-3.4, -3.2, -2.4, -1.4], height: 2.2 },
  'duty-room': { storey: 0, at: [9.4, 10.4, -0.8, -0.6], height: 2.2 },
  cells: { storey: 0, at: [-6.6, -5.4, 1.4, 1.6], height: 2.2 },
  interrogation: { storey: 0, at: [-1.6, -0.6, 1.4, 1.6], height: 2.2 },
  observation: { storey: 0, at: [1.5, 2.5, 1.4, 1.6], height: 2.2 },
  armoury: { storey: 0, at: [4.3, 5.3, 1.4, 1.6], height: 2.2 },
  wc: { storey: 0, at: [7.3, 8.3, 1.4, 1.6], height: 2.2 },
  stairwell: { storey: 0, at: [9.2, 11.5, 1.4, 1.6], height: 2.3 },
  hall: { storey: 1, at: [-1, 1, -0.8, -0.6], height: 2.4 },
  detectives: { storey: 1, at: [-3.4, -3.2, -3, -1.6], height: 2.3 },
  'detectives-back': { storey: 1, at: [-5.6, -4.6, -0.8, -0.6], height: 2.2 },
  chief: { storey: 1, at: [3.2, 3.4, -3, -1.6], height: 2.3 },
  briefing: { storey: 1, at: [-6.6, -5.2, 1.4, 1.6], height: 2.3 },
  lockers: { storey: 1, at: [-1.6, -0.6, 1.4, 1.6], height: 2.2 },
  'break-room': { storey: 1, at: [1.5, 2.5, 1.4, 1.6], height: 2.2 },
  evidence: { storey: 1, at: [5.6, 6.6, 1.4, 1.6], height: 2.2 },
  'upper-stairwell': { storey: 1, at: [9.2, 11.5, 1.4, 1.6], height: 2.3 },
} satisfies Record<string, { storey: PoliceStationStorey; at: Rect; height: number }>;

export type PoliceStationDoorwayName = keyof typeof DOORWAYS;

/**
 * The cells, along the back of their room, behind bars `bars` deep from `front` southwards: their walls between them (from
 * west to east); each cell's door, as wide as `door`, at the east end of its bars, `doorBack` short of the cell's east
 * side; the third cell's door stands open, slid west before the bars, a hand's breadth (`slid`) out from them.
 */
export const CELLS = {
  front: 3.76,
  bars: 0.08,
  walls: [[-9.5, -9.3], [-7.1, -6.9]] as [number, number][],
  door: 1,
  doorBack: 0.2,
  open: 2,
  slid: 0.1,
};

/** The cells, from west to east, inside their walls. */
const CELL_SPANS: [number, number][] = [
  [ROOMS.cells.at[0], CELLS.walls[0]![0]],
  [CELLS.walls[0]![1], CELLS.walls[1]![0]],
  [CELLS.walls[1]![1], ROOMS.cells.at[1]],
];

/**
 * What stands about the Police Station, each kind's size (m): how wide across its front, how deep from front to back,
 * how high (each modelled once in tools/forma/police-station-props.forma, a part named after its kind, standing on its
 * floor). What the Player bumps into is that whole box, unless the kind lists the `parts` of it that are solid (each
 * from its left to its right as one faces its front, from its back to its front, and how high, from its middle on the
 * floor); none are for what hangs on a wall. A desk's front is where whoever works at it sits.
 */
export const POLICE_STATION_PROPS = {
  // The lobby, the duty room, the room where statements are taken, the corridors.
  counter: { width: 3, depth: 0.35, height: 1.05 },
  bench: { width: 1.8, depth: 0.55, height: 0.85 },
  'wanted-board': { width: 1.6, depth: 0.05, height: 2.1, parts: [] },
  'notice-board': { width: 1.2, depth: 0.05, height: 2, parts: [] },
  'duty-desk': { width: 3, depth: 0.8, height: 0.76 },
  'monitor-wall': { width: 2.4, depth: 0.5, height: 2.2 },
  'steel-cabinet': { width: 0.9, depth: 0.45, height: 1.9 },
  'filing-cabinet': { width: 0.5, depth: 0.6, height: 1.3 },
  desk: { width: 1.4, depth: 0.7, height: 0.76 },
  'office-chair': { width: 0.6, depth: 0.6, height: 1 },
  'visitor-chair': { width: 0.5, depth: 0.55, height: 0.9 },
  printer: { width: 0.6, depth: 0.55, height: 1 },
  planter: { width: 0.6, depth: 0.6, height: 1.6 },
  'water-cooler': { width: 0.36, depth: 0.36, height: 1.25 },
  bin: { width: 0.36, depth: 0.36, height: 0.68 },
  // The cells, the interrogation room and the room it is watched from.
  'cell-bunk': { width: 1.95, depth: 0.75, height: 0.5 },
  'cell-toilet': { width: 0.5, depth: 0.6, height: 1 },
  'interrogation-table': { width: 1.4, depth: 0.8, height: 0.75 },
  'observation-desk': { width: 2.2, depth: 0.55, height: 0.76 },
  // The armoury, the WC.
  'gun-rack': { width: 1.6, depth: 0.45, height: 1.9 },
  'vest-rack': { width: 1.6, depth: 0.5, height: 1.9 },
  workbench: { width: 1.8, depth: 0.7, height: 0.92 },
  'toilet-cubicle': { width: 1.1, depth: 1.5, height: 2.1, parts: [[-0.55, -0.5, -0.75, 0.75, 2.1], [0.5, 0.55, -0.75, 0.75, 2.1], [-0.22, 0.22, -0.75, -0.1, 0.8]] },
  washbasin: { width: 0.6, depth: 0.5, height: 0.9 },
  // Upstairs: the hall, the offices, the briefing room.
  'honour-board': { width: 2, depth: 0.05, height: 2.2, parts: [] },
  'trophy-cabinet': { width: 1.6, depth: 0.45, height: 1.9 },
  'flag-stand': { width: 0.5, depth: 0.5, height: 2.4 },
  sofa: { width: 2, depth: 0.85, height: 0.8 },
  'low-table': { width: 1, depth: 0.6, height: 0.42 },
  'case-board': { width: 2.4, depth: 0.05, height: 2.2, parts: [] },
  'coffee-station': { width: 1, depth: 0.55, height: 0.9 },
  'chief-desk': { width: 2, depth: 0.95, height: 0.78 },
  'executive-chair': { width: 0.7, depth: 0.7, height: 1.25 },
  bookcase: { width: 1, depth: 0.36, height: 1.95 },
  'meeting-table': { width: 2.4, depth: 1.1, height: 0.76 },
  'projector-screen': { width: 2.4, depth: 0.08, height: 2.6, parts: [] },
  lectern: { width: 0.6, depth: 0.5, height: 1.15 },
  'briefing-chair': { width: 0.6, depth: 0.6, height: 0.85 },
  // The locker room, the break room, the evidence room.
  lockers: { width: 1.8, depth: 0.5, height: 1.9 },
  'locker-bench': { width: 1.8, depth: 0.4, height: 0.45 },
  kitchenette: { width: 2.4, depth: 0.62, height: 0.92 },
  fridge: { width: 0.7, depth: 0.7, height: 1.85 },
  'break-table': { width: 1.2, depth: 0.8, height: 0.75 },
  television: { width: 1.3, depth: 0.1, height: 2.2, parts: [] },
  'vending-machine': { width: 0.95, depth: 0.8, height: 1.9 },
  'evidence-shelf': { width: 2, depth: 0.6, height: 2.2 },
} satisfies Record<string, { width: number; depth: number; height: number; parts?: [number, number, number, number, number][] }>;

export type PoliceStationPropKind = keyof typeof POLICE_STATION_PROPS;

type Spot = [kind: PoliceStationPropKind, x: number, z: number, facing: Facing];

/** The seats in the briefing room: rows of four, facing the screen on its west wall. */
const BRIEFING_SEATS: Spot[] = [-9.5, -8.5, -7.5].flatMap((x) => [2.9, 3.6, 4.3, 5].map((z): Spot => ['briefing-chair', x, z, 'west']));

/**
 * Where everything stands, by storey, in the Police Station's own frame: each its middle, and which way its front faces.
 *
 * Downstairs, the lobby: the counter under the duty room's glass, benches, the wanted board, plants; the duty room: the
 * duty officers' desk at the glass, the wall of monitors; three desks where statements are taken, a chair for whoever
 * makes one before each; benches along the corridor; a bunk and a toilet in each cell, a bench before them; a table and
 * chairs in the interrogation room, a desk along the mirror next door; racks of guns and vests in the armoury.
 * Upstairs: sofas, the trophies and the honour board in the hall; the detectives' four desks and the board of their case;
 * the chief's desk with the flag behind it, a table to meet at; seats in rows before the screen in the briefing room;
 * lockers, a kitchen, shelves of evidence.
 */
const FURNISHINGS: Record<PoliceStationStorey, Spot[]> = {
  0: [
    // The lobby.
    ['counter', 3.02, -3.5, 'west'],
    ['bench', -2.9, -4.4, 'east'],
    ['bench', 2, -1.1, 'north'],
    ['wanted-board', -2, -0.83, 'north'],
    ['planter', -2.85, -5.85, 'south'],
    ['planter', 2.85, -5.85, 'south'],
    ['water-cooler', -2.98, -2.95, 'east'],
    ['bin', -1.85, -5.95, 'south'],
    // The duty room.
    ['duty-desk', 3.82, -3.5, 'east'],
    ['office-chair', 4.7, -4.1, 'west'],
    ['office-chair', 4.7, -2.9, 'west'],
    ['steel-cabinet', 4, -1.05, 'north'],
    ['monitor-wall', 6.2, -1.07, 'north'],
    ['filing-cabinet', 7.95, -1.12, 'north'],
    ['filing-cabinet', 8.5, -1.12, 'north'],
    ['desk', 6.2, -2.45, 'north'],
    ['office-chair', 6.2, -3.3, 'south'],
    ['water-cooler', 11.48, -1.05, 'west'],
    ['planter', 11.35, -3.3, 'west'],
    ['bin', 5.3, -5.55, 'south'],
    // Where statements are taken.
    ['desk', -10, -4.3, 'west'],
    ['office-chair', -10.85, -4.3, 'east'],
    ['visitor-chair', -9.15, -4.3, 'west'],
    ['desk', -10, -1.9, 'west'],
    ['office-chair', -10.85, -1.9, 'east'],
    ['visitor-chair', -9.15, -1.9, 'west'],
    ['desk', -6.3, -4.3, 'west'],
    ['office-chair', -7.15, -4.3, 'east'],
    ['visitor-chair', -5.45, -4.3, 'west'],
    ['filing-cabinet', -8, -1.12, 'north'],
    ['filing-cabinet', -7.45, -1.12, 'north'],
    ['filing-cabinet', -6.9, -1.12, 'north'],
    ['printer', -5.2, -1.1, 'north'],
    ['water-cooler', -3.62, -5.55, 'west'],
    ['planter', -3.75, -3.3, 'west'],
    ['bin', -11.45, -3.2, 'east'],
    // The corridor.
    ['bench', -3, -0.31, 'south'],
    ['bench', -8.6, -0.31, 'south'],
    ['notice-board', 4.6, -0.57, 'south'],
    ['water-cooler', 6.6, -0.4, 'south'],
    ['planter', 0.45, 1.08, 'north'],
    ['bin', 3.2, 1.2, 'north'],
    // The cells.
    ...CELL_SPANS.flatMap(([west, east]): Spot[] => [
      ['cell-bunk', west + POLICE_STATION_PROPS['cell-bunk'].depth / 2 + 0.025, 5.1, 'east'],
      ['cell-toilet', east - 0.3, 5.88, 'north'],
    ]),
    ['bench', -9.2, 1.9, 'south'],
    // The interrogation room, and the room it is watched from.
    ['interrogation-table', -2.25, 4.2, 'south'],
    ['visitor-chair', -2.25, 4.95, 'north'],
    ['visitor-chair', -2.65, 3.45, 'south'],
    ['visitor-chair', -1.85, 3.45, 'south'],
    ['bin', -4.2, 2, 'east'],
    ['observation-desk', 0.5, 3.9, 'east'],
    ['office-chair', 1.3, 3.4, 'west'],
    ['office-chair', 1.3, 4.4, 'west'],
    ['steel-cabinet', 2, 5.95, 'north'],
    // The armoury.
    ['gun-rack', 3.95, 5.95, 'north'],
    ['gun-rack', 5.65, 5.95, 'north'],
    ['vest-rack', 6.33, 3.5, 'west'],
    ['workbench', 3.37, 4.3, 'east'],
    ['steel-cabinet', 3.25, 2.5, 'east'],
    // The WC.
    ['toilet-cubicle', 8.03, 5.63, 'west'],
    ['toilet-cubicle', 8.03, 4.53, 'west'],
    ['washbasin', 7.07, 2.6, 'east'],
    ['washbasin', 7.07, 3.4, 'east'],
    ['bin', 7, 1.95, 'east'],
  ],
  1: [
    // The hall.
    ['flag-stand', -2.85, -5.85, 'south'],
    ['planter', 2.85, -5.85, 'south'],
    ['sofa', -2.75, -3.9, 'east'],
    ['low-table', -1.8, -3.9, 'east'],
    ['sofa', 2.75, -3.9, 'west'],
    ['low-table', 1.8, -3.9, 'west'],
    ['honour-board', -2.1, -0.83, 'north'],
    ['trophy-cabinet', 2.1, -1.05, 'north'],
    // The detectives' office.
    ['desk', -8.2, -3.66, 'north'],
    ['desk', -8.2, -2.94, 'south'],
    ['desk', -6.75, -3.66, 'north'],
    ['desk', -6.75, -2.94, 'south'],
    ['office-chair', -8.2, -4.5, 'south'],
    ['office-chair', -6.75, -4.5, 'south'],
    ['office-chair', -8.2, -2.1, 'north'],
    ['office-chair', -6.75, -2.1, 'north'],
    ['case-board', -10.2, -0.83, 'north'],
    ['filing-cabinet', -3.72, -5.35, 'west'],
    ['filing-cabinet', -3.72, -4.8, 'west'],
    ['printer', -3.7, -3.7, 'west'],
    ['coffee-station', -6.5, -1.1, 'north'],
    ['water-cooler', -3.62, -1, 'west'],
    ['planter', -11.35, -3.3, 'east'],
    // The chief's office.
    ['chief-desk', 9.6, -3.3, 'east'],
    ['executive-chair', 10.6, -3.3, 'west'],
    ['visitor-chair', 8.6, -3.85, 'east'],
    ['visitor-chair', 8.6, -2.75, 'east'],
    ['flag-stand', 11.4, -3.3, 'west'],
    ['bookcase', 10, -1, 'north'],
    ['bookcase', 11.05, -1, 'north'],
    ['meeting-table', 5.9, -4.4, 'south'],
    ['visitor-chair', 5.1, -5.35, 'south'],
    ['visitor-chair', 5.9, -5.35, 'south'],
    ['visitor-chair', 6.7, -5.35, 'south'],
    ['visitor-chair', 5.1, -3.45, 'north'],
    ['visitor-chair', 5.9, -3.45, 'north'],
    ['visitor-chair', 6.7, -3.45, 'north'],
    ['sofa', 5.3, -1.25, 'north'],
    ['planter', 6.75, -1.15, 'north'],
    ['steel-cabinet', 8.4, -1.05, 'north'],
    // The corridor.
    ['bench', -8.6, -0.31, 'south'],
    ['bench', 3.9, -0.31, 'south'],
    ['notice-board', -2.6, -0.57, 'south'],
    ['planter', 8.3, -0.28, 'south'],
    ['water-cooler', 0.45, 1.2, 'north'],
    // The briefing room.
    ['projector-screen', -11.655, 3.4, 'east'],
    ['lectern', -10.75, 2.2, 'east'],
    ...BRIEFING_SEATS,
    ['planter', -5.02, 5.88, 'south'],
    ['bin', -4.95, 2.75, 'south'],
    // The locker room.
    ['lockers', -4.23, 3.2, 'east'],
    ['lockers', -4.23, 5.02, 'east'],
    ['lockers', -0.47, 3.4, 'west'],
    ['lockers', -0.47, 5.22, 'west'],
    ['locker-bench', -2.35, 4.2, 'east'],
    // The break room.
    ['television', 0.06, 3.9, 'east'],
    ['break-table', 1.9, 3.9, 'east'],
    ['visitor-chair', 1.08, 3.6, 'east'],
    ['visitor-chair', 1.08, 4.2, 'east'],
    ['visitor-chair', 2.72, 3.6, 'west'],
    ['visitor-chair', 2.72, 4.2, 'west'],
    ['kitchenette', 4.27, 3.9, 'west'],
    ['fridge', 4.23, 2.25, 'west'],
    ['coffee-station', 4.31, 5.66, 'west'],
    ['vending-machine', 0.42, 2.12, 'east'],
    ['bin', 0.25, 5.95, 'east'],
    // The evidence room.
    ['evidence-shelf', 8.48, 3.15, 'west'],
    ['evidence-shelf', 8.48, 5.17, 'west'],
    ['evidence-shelf', 5.12, 4.4, 'east'],
    ['desk', 7.35, 2, 'south'],
    ['office-chair', 7.35, 2.85, 'north'],
  ],
};

/** A rectangle on the ground (m). */
export interface GroundArea {
  west: number;
  east: number;
  north: number;
  south: number;
}

/** A piece of the Police Station's furnishing as placed: the box it fills, from what it stands on to its top; which way its front faces. */
export interface PoliceStationProp {
  kind: PoliceStationPropKind;
  storey: PoliceStationStorey;
  box: Box;
  facing: Facing;
}

/** A room of the Police Station as placed: its storey; the box inside its walls, from its floor to its ceiling. */
export interface PoliceStationRoom {
  name: PoliceStationRoomName;
  storey: PoliceStationStorey;
  box: Box;
}

/** A doorway of the Police Station as placed: the hole through its wall, from its foot up. */
export interface PoliceStationDoorway {
  name: PoliceStationDoorwayName;
  storey: PoliceStationStorey;
  box: Box;
}

/**
 * The Police Station as placed, all in metres: the ground it stands on; its grounds (the whole block); the building,
 * from the ground to the top of its roof; its main entrance (from west to east along its front, how high); the ways
 * through the north fence (the driveway, the gate); the path from the gate to the entrance; the parking bays; the
 * Metal Fence's pieces; its own frame's origin in the world (see POLICE_STATION); its two floors' tops; its rooms, the
 * doorways between them, its furnishings.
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
  /** The canopy's columns (up to it) and the flagpoles. */
  posts: Box[];
  origin: Vec3;
  floors: [ground: number, upstairs: number];
  rooms: PoliceStationRoom[];
  doorways: PoliceStationDoorway[];
  props: PoliceStationProp[];
}

const box = (west: number, east: number, north: number, south: number, bottom: number, top: number): Box => ({
  center: { x: (west + east) / 2, y: (bottom + top) / 2, z: (north + south) / 2 },
  halfExtents: { x: (east - west) / 2, y: (top - bottom) / 2, z: (south - north) / 2 },
});

/** How high each storey's floor is, and its ceiling. */
const FLOORS = [POLICE_STATION.ground, POLICE_STATION.upstairs] as const;
const CEILINGS = [POLICE_STATION.groundCeiling, POLICE_STATION.ceiling] as const;

const PROPS = ([0, 1] as const).flatMap((storey) => FURNISHINGS[storey].map(([kind, x, z, facing]) => ({ kind, storey, x, z, facing })));

/** The Police Station on the ground `floor` high, its grounds from `west` to `east` and `north` to `south` (laid out for 36 × 36 m). */
export function placePoliceStation(west: number, east: number, north: number, south: number, floor: number): PoliceStation {
  const { building: b, entrance, fence, driveway, gate, path, bays, posts } = POLICE_STATION;
  const middle = west + (b.west + b.east) / 2;
  const centre = north + (b.north + b.south) / 2;
  const origin: Vec3 = { x: middle, y: floor, z: centre };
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
    posts: posts.map(({ east: e, south: s, thickness, height }) =>
      box(middle + e - thickness / 2, middle + e + thickness / 2, centre + s - thickness / 2, centre + s + thickness / 2, floor, floor + height),
    ),
    fence: [
      ...northFence.map(([a, c]) => box(a, c, north, north + t, floor, fenceTop)),
      box(west, east, south - t, south, floor, fenceTop),
      box(west, west + t, north + t, south - t, floor, fenceTop),
      box(east - t, east, north + t, south - t, floor, fenceTop),
    ],
    origin,
    floors: [floor + FLOORS[0], floor + FLOORS[1]],
    rooms: (Object.entries(ROOMS) as [PoliceStationRoomName, { storey: PoliceStationStorey; at: Rect }][]).map(([name, { storey, at }]) => ({
      name,
      storey,
      box: boxOver(origin, at, FLOORS[storey], CEILINGS[storey]),
    })),
    doorways: (Object.entries(DOORWAYS) as [PoliceStationDoorwayName, { storey: PoliceStationStorey; at: Rect; height: number }][]).map(([name, { storey, at, height }]) => ({
      name,
      storey,
      box: boxOver(origin, at, FLOORS[storey], FLOORS[storey] + height),
    })),
    props: PROPS.map(({ kind, storey, x, z, facing }) => {
      const { width, depth, height } = POLICE_STATION_PROPS[kind];
      return { kind, storey, facing, box: boxOver(origin, turned([-width / 2, width / 2, -depth / 2, depth / 2], x, z, facing), FLOORS[storey], FLOORS[storey] + height) };
    }),
  };
}

/** The Police Station's solid parts, each a list of boxes: see policeStationParts. */
export interface PoliceStationParts {
  closed: Box[];
  walls: Box[];
  floors: Box[];
  stairs: Box[];
  railings: Box[];
  cells: Box[];
  props: Box[];
  posts: Box[];
  canopy: Box[];
  porch: Box[];
  fence: Box[];
}

/**
 * The Police Station's solid parts: what is shut (the roof over the upper floor's ceiling, the entrance block up to its
 * top); the walls of both storeys round their rooms and doorways (the windows, the duty room's glass and the one-way
 * mirror are glass in them, solid too); the ground floor, and the upper floor round the stairs' well; the stairs; the
 * railing at their head; the cells' walls and bars, and the open cell's door; the furnishings (their solid parts); the
 * posts before the building; the canopy over the porch; the porch; the Metal Fence's pieces.
 */
export function policeStationParts(station: PoliceStation): PoliceStationParts {
  const { origin, posts, fence } = station;
  const { wings: w, bay: b, wall, ground, groundCeiling, upstairs, ceiling, railing, stairs, canopy: c, porch: p } = POLICE_STATION;
  const at = (rect: Rect, bottom: number, top: number) => boxOver(origin, rect, bottom, top);
  const wings: Rect = [w.west, w.east, w.north, w.south];
  const bay: Rect = [b.west, b.east, b.north, w.north];
  const roof = POLICE_STATION.building.storey * POLICE_STATION.building.storeys;
  const rooms = (storey: PoliceStationStorey) => Object.values(ROOMS).flatMap((room): Rect[] => (room.storey === storey ? [room.at as Rect] : []));
  const doorways = (storey: PoliceStationStorey) => Object.values(DOORWAYS).filter((doorway) => doorway.storey === storey) as { at: Rect; height: number }[];
  /** The walls of `storey` within `block`, from `bottom` to `top`: round its rooms and doorways, and over each doorway. */
  const walls = (block: Rect, storey: PoliceStationStorey, bottom: number, top: number) => {
    const doors = doorways(storey).filter(({ at: [west, east, n, s] }) => west < block[1] && east > block[0] && n < block[3] && s > block[2]);
    return [
      ...around(block, [...rooms(storey), ...doors.map((door) => door.at)]).map((piece) => at(piece, bottom, top)),
      ...doors.map((door) => at(door.at, FLOORS[storey] + door.height, top)),
    ];
  };
  const t = railing.thickness / 2;
  const over = upstairs + railing.height;

  // The stairs: south up the west half of their well to the landing at its end, back north up the east half, a wall
  // between the two.
  const [wellWest, wellEast, wellNorth, wellSouth] = STAIRWELL;
  const half = (wellWest + wellEast) / 2;
  const middleWall = 0.1;
  const rise = (upstairs - ground) / (2 * stairs.steps);
  const flight = (i: number): [number, number] => [wellNorth + i * stairs.tread, wellNorth + (i + 1) * stairs.tread];
  const landing = wellNorth + stairs.steps * stairs.tread;
  const halfway = ground + stairs.steps * rise;
  const steps = [
    ...Array.from({ length: stairs.steps }, (_, i) => at([wellWest, half - middleWall, ...flight(i)], 0, ground + (i + 1) * rise)),
    at([wellWest, wellEast, landing, wellSouth], 0, halfway),
    ...Array.from({ length: stairs.steps }, (_, i) => at([half + middleWall, wellEast, ...flight(stairs.steps - 1 - i)], 0, halfway + (i + 1) * rise)),
    at([half - middleWall, half + middleWall, wellNorth, landing], 0, over),
  ];

  // The cells: their walls back from the bars, the bars but for the open door, that door slid before them.
  const { front, bars, walls: cellWalls, door, doorBack, open, slid } = CELLS;
  const back = ROOMS.cells.at[3];
  const doorOf = (east: number): [number, number] => [east - doorBack - door, east - doorBack];
  const [openWest, openEast] = doorOf(CELL_SPANS[open]![1]);
  const cells = [
    ...cellWalls.map(([west, east]) => at([west, east, front, back], ground, groundCeiling)),
    at([ROOMS.cells.at[0], openWest, front, front + bars], ground, groundCeiling),
    at([openEast, ROOMS.cells.at[1], front, front + bars], ground, groundCeiling),
    at([openWest - door, openWest, front - slid - bars / 2, front - slid + bars / 2], ground, ground + 2.2),
  ];

  return {
    closed: [at(wings, ceiling, roof), at([b.west, b.east, b.north, w.north + 0.8], ceiling, b.top)],
    walls: [...walls(wings, 0, ground, groundCeiling), ...walls(bay, 0, ground, groundCeiling), ...walls(wings, 1, groundCeiling, ceiling), ...walls(bay, 1, groundCeiling, ceiling)],
    floors: [
      at(wings, 0, ground),
      at(bay, 0, ground),
      ...around([w.west + wall, w.east - wall, b.north + wall, w.south - wall], [STAIRWELL]).map((piece) => at(piece, groundCeiling, upstairs)),
    ],
    stairs: steps,
    railings: [at([wellWest, half - middleWall, wellNorth - t, wellNorth + t], upstairs, over)],
    cells,
    props: PROPS.flatMap(({ kind, storey, x, z, facing }) => {
      const prop: { width: number; depth: number; height: number; parts?: [number, number, number, number, number][] } = POLICE_STATION_PROPS[kind];
      const parts = prop.parts ?? [[-prop.width / 2, prop.width / 2, -prop.depth / 2, prop.depth / 2, prop.height]];
      return parts.map(([x0, x1, z0, z1, high]) => at(turned([x0, x1, z0, z1], x, z, facing), FLOORS[storey], FLOORS[storey] + high));
    }),
    posts,
    canopy: [at([c.west, c.east, c.north, b.north], c.bottom, c.top)],
    porch: [at([p.west, p.east, p.north, b.north], 0, ground)],
    fence,
  };
}
