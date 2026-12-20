import type { Doorway, Facing } from './district';
import type { Box, Vec3 } from './geometry';

/**
 * The Hospital's build (m), in its own frame (as tools/forma/hospital.forma has it, there with y northwards and z up): x
 * from the middle of its middle block eastwards, z from there southwards, y up from the road.
 *
 * Its blocks, each to the top of its walls (`heights`): a tall one (`tall`, eight storeys), in front of it the middle one
 * (`middle`, four) with the main entrance in its east wall, and the one-storey emergency department in two parts (`north`
 * and `south`), the drive running between them under a roof `passageRoof` thick. Outer walls `wall` thick, the walls
 * between rooms `partition`.
 *
 * The Player goes about the middle block's two lower storeys and the emergency department's north part; the rest is
 * shut. The ground floor's top is `ground` over the road (flush with the plaza before the main entrance), its ceiling
 * `groundCeiling`; the upper floor's top `upstairs`, its ceiling `ceiling`: from there up the middle block is solid.
 * Railings `railing` high and thick.
 *
 * The grand stairs in the lobby, along its north wall, rise west to the gallery; the back stairs, in a stairwell in the
 * middle of the building, in two flights with a landing between: `steps` steps each flight, `tread` deep, all the same
 * rise. The canopy over the main entrance: how wide along the wall, how deep, how high it stands over the plaza, its two
 * posts' thickness and its roof's. Bollards before each entrance (`bollards`: how thick and high, how far apart from
 * middle to middle, how many, how far out from the wall), so close that no Vehicle gets through. The platform before
 * the emergency entrance, `width` along the wall, `depth` out from it, as high as the ground floor.
 */
export const HOSPITAL = {
  heights: { tall: 29, middle: 15, low: 5 },
  blocks: {
    tall: { west: -21, east: 9, north: -54, south: -12 },
    middle: { west: -21, east: 21, north: -12, south: 12 },
    north: { west: -15, east: 15, north: 12, south: 18 },
    south: { west: -15, east: 15, north: 30, south: 36 },
  },
  passageRoof: 0.6,
  wall: 0.4,
  partition: 0.2,
  ground: 0.15,
  groundCeiling: 3.95,
  upstairs: 4.35,
  ceiling: 7.55,
  railing: { height: 1.1, thickness: 0.1 },
  stairs: { steps: 24, tread: 0.3 },
  backStairs: { steps: 12, tread: 0.3 },
  canopy: { width: 11, depth: 5.2, height: 3.6, post: 0.36, roof: 0.4 },
  bollards: { size: 0.3, height: 1, every: 1.5, main: { count: 6, out: 1.5 }, emergency: { count: 4, out: 0.9 } },
  platform: { width: 12, depth: 1.2 },
};

/** A storey the Player goes about: the ground floor, the upper floor. */
export type HospitalStorey = 0 | 1;

/** From west to east and from north to south, in the Hospital's own frame. */
type Rect = [west: number, east: number, north: number, south: number];

/**
 * The Hospital's rooms, in its own frame (see HOSPITAL), inside their walls.
 *
 * Downstairs: the lobby, as high as both storeys but under the gallery and the cafe; two corridors west from it, either
 * side of the core (the lifts facing the lobby, the WC, the back stairs), joined at their west ends and by a way across;
 * off the north one the laboratory, the CT scanner with its control room, the doctor's office; off the south one the
 * procedure room and the emergency department: its curtained bays, the resuscitation room, and the hall before its
 * entrance, open to the lobby.
 * Upstairs: the gallery and the cafe over the lobby; the same corridors, round the nurses' station; off the north one
 * the intensive care, the scrub room, the operating theatre, the staff room; off the south one four wards, the third
 * the children's.
 */
const ROOMS = {
  lobby: { storey: 0, at: [6, 20.6, -11.6, 11.6] },
  'north-corridor': { storey: 0, at: [-20.6, 5.8, -4.6, -1.6] },
  'south-corridor': { storey: 0, at: [-20.6, 5.8, 1.6, 4.6] },
  'west-corridor': { storey: 0, at: [-20.6, -17.6, -4.6, 4.6] },
  crossing: { storey: 0, at: [-5.2, -2.4, -1.6, 1.6] },
  laboratory: { storey: 0, at: [-20.6, -13.1, -11.6, -4.8] },
  ct: { storey: 0, at: [-12.9, -5.5, -11.6, -4.8] },
  'ct-control': { storey: 0, at: [-5.3, -2.3, -11.6, -4.8] },
  office: { storey: 0, at: [-2.1, 5.8, -11.6, -4.8] },
  stairwell: { storey: 0, at: [-17.4, -11.4, -1.4, 1.4] },
  wc: { storey: 0, at: [-11.2, -5.4, -1.4, 1.4] },
  procedures: { storey: 0, at: [-20.6, -15.1, 4.8, 11.6] },
  bays: { storey: 0, at: [-14.9, -2.8, 4.8, 11.6] },
  resuscitation: { storey: 0, at: [-2.6, 5.8, 4.8, 11.6] },
  'emergency-hall': { storey: 0, at: [-14.6, 14.6, 12, 17.6] },
  gallery: { storey: 1, at: [6, 9, -11.6, 11.6] },
  cafe: { storey: 1, at: [9, 20.6, 7, 11.6] },
  'upper-north-corridor': { storey: 1, at: [-20.6, 5.8, -4.6, -1.6] },
  'upper-south-corridor': { storey: 1, at: [-20.6, 5.8, 1.6, 4.6] },
  'upper-west-corridor': { storey: 1, at: [-20.6, -17.6, -4.6, 4.6] },
  'nurses-station': { storey: 1, at: [-11.2, -2.4, -1.6, 1.6] },
  'upper-stairwell': { storey: 1, at: [-17.4, -11.4, -1.4, 1.4] },
  'intensive-care': { storey: 1, at: [-20.6, -11.9, -11.6, -4.8] },
  'scrub-room': { storey: 1, at: [-11.7, -8.7, -11.6, -4.8] },
  theatre: { storey: 1, at: [-8.5, 0.3, -11.6, -4.8] },
  'staff-room': { storey: 1, at: [0.5, 5.8, -11.6, -4.8] },
  'ward-1': { storey: 1, at: [-20.6, -14.1, 4.8, 11.6] },
  'ward-2': { storey: 1, at: [-13.9, -7.4, 4.8, 11.6] },
  'ward-3': { storey: 1, at: [-7.2, -0.7, 4.8, 11.6] },
  'ward-4': { storey: 1, at: [-0.5, 5.8, 4.8, 11.6] },
} satisfies Record<string, { storey: HospitalStorey; at: Rect }>;

export type HospitalRoomName = keyof typeof ROOMS;

/** Where the lobby is open to the upper storey (the slab ends there), and the back stairs' well in the slab. */
const LOBBY_VOID: Rect = [9, 20.6, -11.6, 7];
const STAIRWELL: Rect = [-16.3, -11.4, -1.4, 1.4];

/**
 * The Hospital's doorways, in its own frame: each the hole it leaves through its wall, from side to side of it, and how
 * high. None has a door in it that stops anyone: the doors stand open (the two entrances' slide open by themselves).
 */
const DOORWAYS = {
  main: { storey: 0, at: [20.6, 21, -2, 2], height: 2.8 },
  emergency: { storey: 0, at: [-1.5, 1.5, 17.6, 18], height: 2.8 },
  'lobby-north': { storey: 0, at: [5.8, 6, -4.6, -1.6], height: 2.9 },
  'lobby-south': { storey: 0, at: [5.8, 6, 1.6, 4.6], height: 2.9 },
  'lobby-hall': { storey: 0, at: [10, 13, 11.6, 12], height: 2.9 },
  laboratory: { storey: 0, at: [-15.6, -14.2, -4.8, -4.6], height: 2.3 },
  ct: { storey: 0, at: [-11.5, -9.9, -4.8, -4.6], height: 2.3 },
  'ct-control': { storey: 0, at: [-4.5, -3.1, -4.8, -4.6], height: 2.3 },
  office: { storey: 0, at: [1.2, 2.6, -4.8, -4.6], height: 2.3 },
  procedures: { storey: 0, at: [-19, -17.6, 4.6, 4.8], height: 2.3 },
  bays: { storey: 0, at: [-8.3, -5.9, 4.6, 4.8], height: 2.4 },
  resuscitation: { storey: 0, at: [-1.2, 1.2, 11.6, 12], height: 2.4 },
  'resuscitation-back': { storey: 0, at: [1, 2.6, 4.6, 4.8], height: 2.3 },
  'bays-west': { storey: 0, at: [-14.3, -9.1, 11.6, 12], height: 3.2 },
  'bays-east': { storey: 0, at: [-8.6, -3.4, 11.6, 12], height: 3.2 },
  wc: { storey: 0, at: [-8.9, -7.6, 1.4, 1.6], height: 2.3 },
  stairwell: { storey: 0, at: [-17.6, -17.4, -1.4, -0.1], height: 2.3 },
  'gallery-north': { storey: 1, at: [5.8, 6, -4.6, -1.6], height: 2.7 },
  'gallery-south': { storey: 1, at: [5.8, 6, 1.6, 4.6], height: 2.7 },
  'intensive-care': { storey: 1, at: [-13.9, -12.3, -4.8, -4.6], height: 2.3 },
  'scrub-room': { storey: 1, at: [-10.9, -9.5, -4.8, -4.6], height: 2.3 },
  'theatre-scrub': { storey: 1, at: [-8.7, -8.5, -8.9, -7.4], height: 2.3 },
  theatre: { storey: 1, at: [-5.3, -2.9, -4.8, -4.6], height: 2.4 },
  'staff-room': { storey: 1, at: [2.4, 3.8, -4.8, -4.6], height: 2.3 },
  'ward-1': { storey: 1, at: [-18.1, -16.5, 4.6, 4.8], height: 2.3 },
  'ward-2': { storey: 1, at: [-11.5, -9.9, 4.6, 4.8], height: 2.3 },
  'ward-3': { storey: 1, at: [-4.8, -3.2, 4.6, 4.8], height: 2.3 },
  'ward-4': { storey: 1, at: [1.8, 3.2, 4.6, 4.8], height: 2.3 },
  'upper-stairwell': { storey: 1, at: [-17.6, -17.4, 0.1, 1.4], height: 2.3 },
} satisfies Record<string, { storey: HospitalStorey; at: Rect; height: number }>;

export type HospitalDoorwayName = keyof typeof DOORWAYS;

/**
 * What stands about the Hospital, each kind's size (m): how wide across its front, how deep from front to back, how high
 * (each modelled once in tools/forma/hospital-props.forma, a part named after its kind, standing on its floor). What the
 * Player bumps into is that whole box, unless the kind lists the `parts` of it that are solid (each from its left to its
 * right as one faces its front, from its back to its front, and how high, from its middle on the floor); none are for
 * what hangs on a wall or from the ceiling, or lies flat.
 */
export const HOSPITAL_PROPS = {
  // The lobby, the corridors, the emergency hall.
  reception: {
    width: 5.4, depth: 2.2, height: 1.15,
    parts: [[-2.7, 2.7, 0.3, 1.1, 1.15], [-2.7, -2.1, -1.1, 0.3, 1.15], [2.1, 2.7, -1.1, 0.3, 1.15], [-2.1, 2.1, 0.04, 0.3, 0.76]],
  },
  'triage-desk': { width: 3.2, depth: 1.6, height: 1.1, parts: [[-1.6, 1.6, 0.1, 0.8, 1.1], [-1.6, -1, -0.8, 0.1, 1.1], [-1, 1.56, -0.14, 0.1, 0.76]] },
  'nurses-desk': {
    width: 5, depth: 2.4, height: 1.1,
    parts: [[-2.5, 2.5, 0.65, 1.2, 1.1], [-2.5, -0.6, -1.2, -0.65, 1.1], [0.6, 2.5, -1.2, -0.65, 1.1], [-2.5, -1.95, -0.65, 0.65, 1.1], [1.95, 2.5, -0.65, 0.65, 1.1]],
  },
  'waiting-seats': { width: 2.3, depth: 0.65, height: 0.85 },
  'office-chair': { width: 0.6, depth: 0.6, height: 1 },
  planter: { width: 0.7, depth: 0.7, height: 1.8 },
  'vending-machine': { width: 0.95, depth: 0.8, height: 1.9 },
  'water-cooler': { width: 0.36, depth: 0.36, height: 1.25 },
  'info-board': { width: 1.3, depth: 0.3, height: 2.2 },
  gurney: { width: 0.75, depth: 2.1, height: 0.95 },
  wheelchair: { width: 0.65, depth: 1, height: 0.95 },
  'cleaning-cart': { width: 0.95, depth: 0.55, height: 1.15 },
  bin: { width: 0.36, depth: 0.36, height: 0.68 },
  // Beds and what stands by them.
  'hospital-bed': { width: 1, depth: 2.2, height: 1.1 },
  cot: { width: 0.85, depth: 1.6, height: 1.05 },
  'bedside-table': { width: 0.5, depth: 0.45, height: 0.85 },
  'bed-panel': { width: 1.7, depth: 0.14, height: 2.05, parts: [] },
  'patient-monitor': { width: 0.5, depth: 0.5, height: 1.5 },
  'iv-stand': { width: 0.45, depth: 0.45, height: 2 },
  ventilator: { width: 0.55, depth: 0.6, height: 1.4 },
  curtain: { width: 3.2, depth: 0.12, height: 2.5 },
  'curtain-open': { width: 0.8, depth: 0.24, height: 2.5, parts: [] },
  // Consulting, tests, scans.
  desk: { width: 1.5, depth: 0.75, height: 0.76 },
  'visitor-chair': { width: 0.5, depth: 0.55, height: 0.9 },
  'exam-couch': { width: 0.7, depth: 1.9, height: 0.8 },
  'medicine-cabinet': { width: 0.95, depth: 0.42, height: 1.95 },
  bookcase: { width: 1, depth: 0.36, height: 1.95 },
  washbasin: { width: 0.6, depth: 0.5, height: 0.9 },
  'lab-bench': { width: 2.4, depth: 0.7, height: 0.92 },
  'lab-analyser': { width: 1.3, depth: 0.75, height: 1.5 },
  'lab-fridge': { width: 0.8, depth: 0.7, height: 1.95 },
  'ct-scanner': { width: 2.3, depth: 4.4, height: 2.05, parts: [[-1.15, 1.15, -2.2, -1, 2.05], [-0.36, 0.36, -1, 2.2, 0.95]] },
  'control-console': { width: 2, depth: 0.8, height: 0.78 },
  'toilet-cubicle': { width: 1.1, depth: 1.5, height: 2.1, parts: [[-0.55, -0.5, -0.75, 0.75, 2.1], [0.5, 0.55, -0.75, 0.75, 2.1], [-0.22, 0.22, -0.75, -0.1, 0.8]] },
  'crash-cart': { width: 0.75, depth: 0.5, height: 1.05 },
  'instrument-table': { width: 0.9, depth: 0.5, height: 0.9 },
  // The operating theatre and the scrub room.
  'operating-table': { width: 0.65, depth: 2, height: 0.95 },
  'surgical-lights': { width: 2.4, depth: 1.4, height: 3.8, parts: [] },
  'anaesthesia-machine': { width: 0.8, depth: 0.7, height: 1.6 },
  'scrub-sink': { width: 2.2, depth: 0.6, height: 1 },
  lockers: { width: 1.8, depth: 0.5, height: 1.9 },
  // Sitting about: the staff room, the single ward, the cafe, the children's corner.
  sofa: { width: 2, depth: 0.85, height: 0.8 },
  'low-table': { width: 1, depth: 0.6, height: 0.42 },
  kitchenette: { width: 2.4, depth: 0.62, height: 0.92 },
  'cafe-counter': { width: 3.2, depth: 0.8, height: 1.2 },
  'cafe-shelves': { width: 3.2, depth: 0.42, height: 2.2 },
  'cafe-table': { width: 0.8, depth: 0.8, height: 0.75 },
  'cafe-chair': { width: 0.45, depth: 0.5, height: 0.85 },
  'play-mat': { width: 2, depth: 1.6, height: 0.5, parts: [] },
  television: { width: 1.3, depth: 0.1, height: 2.4, parts: [] },
  // Outside, on the plaza before the main entrance.
  'hedge-box': { width: 3, depth: 0.8, height: 1 },
  'garden-bench': { width: 1.8, depth: 0.6, height: 0.85 },
  totem: { width: 1.3, depth: 0.35, height: 3.4 },
  flagpole: { width: 0.5, depth: 0.5, height: 8 },
} satisfies Record<string, { width: number; depth: number; height: number; parts?: [number, number, number, number, number][] }>;

export type HospitalPropKind = keyof typeof HOSPITAL_PROPS;

type PropSpec = { kind: HospitalPropKind; storey: HospitalStorey; x: number; z: number; facing: Facing };
type Spot = [kind: HospitalPropKind, x: number, z: number, facing: Facing];

/** A patient's place: the bed (or whatever lies there) with its head against the wall at (x, z), its foot to `facing`. */
const bedside = (kind: HospitalPropKind, x: number, z: number, facing: Facing, around: [kind: HospitalPropKind, aside: number, out: number][]): Spot[] => {
  const [out, left] = ({ north: [[0, -1], [-1, 0]], south: [[0, 1], [1, 0]], east: [[1, 0], [0, -1]], west: [[-1, 0], [0, 1]] } as const)[facing];
  // `aside` goes to the left hand of whoever lies there on their back (looking to the foot).
  const spot = (what: HospitalPropKind, aside: number, along: number): Spot => [what, x + left[0] * aside + out[0] * along, z + left[1] * aside + out[1] * along, facing];
  return [
    spot('bed-panel', 0, HOSPITAL_PROPS['bed-panel'].depth / 2),
    spot(kind, 0, 0.2 + HOSPITAL_PROPS[kind].depth / 2),
    ...around.map(([what, aside, along]) => spot(what, aside, along)),
  ];
};

/** A cafe table with its middle at (x, z), and a chair on each of its `sides`, facing it. */
const cafeTable = (x: number, z: number, sides: Facing[]): Spot[] => [
  ['cafe-table', x, z, 'south'],
  ...sides.map((side): Spot => {
    const { dx, dz, facing } = {
      north: { dx: 0, dz: -0.72, facing: 'south' },
      south: { dx: 0, dz: 0.72, facing: 'north' },
      west: { dx: -0.72, dz: 0, facing: 'east' },
      east: { dx: 0.72, dz: 0, facing: 'west' },
    }[side] as { dx: number; dz: number; facing: Facing };
    return ['cafe-chair', x + dx, z + dz, facing];
  }),
];

/**
 * Where everything stands, by storey, in the Hospital's own frame: each its middle, and which way its front faces.
 *
 * Downstairs, the lobby: the reception facing the main door, the lifts behind it; seats along the grand stairs' side and
 * under the cafe, machines by the way into the emergency hall, a board with the plan, plants, wheelchairs by the door;
 * then the rooms, as their names have it. Outside on the plaza, clear of the path: hedges before the glass, benches, the
 * board with the Hospital's name, three flagpoles; on the emergency entrance's platform a gurney.
 */
const FURNISHINGS: Record<HospitalStorey, Spot[]> = {
  0: [
    // The lobby.
    ['reception', 11.2, 0, 'east'],
    ['office-chair', 10.6, -1.1, 'east'],
    ['office-chair', 10.6, 1.1, 'east'],
    ['waiting-seats', 10.8, -9.02, 'south'],
    ['waiting-seats', 13.6, -9.02, 'south'],
    ['planter', 15.5, -9.0, 'south'],
    ['planter', 20.1, -3.2, 'south'],
    ['planter', 20.1, 3.2, 'south'],
    ['info-board', 16.6, -4.7, 'east'],
    ['waiting-seats', 15.6, 7.9, 'south'],
    ['waiting-seats', 18.2, 7.9, 'south'],
    ['waiting-seats', 15.6, 11.2, 'north'],
    ['waiting-seats', 18.2, 11.2, 'north'],
    ['low-table', 16.9, 9.55, 'south'],
    ['planter', 20.15, 11.15, 'south'],
    ['planter', 13.75, 11.15, 'south'],
    ['television', 20.55, 9.6, 'west'],
    ['vending-machine', 6.9, 11.15, 'north'],
    ['vending-machine', 7.95, 11.15, 'north'],
    ['water-cooler', 8.8, 11.35, 'north'],
    ['bin', 9.35, 11.35, 'north'],
    ['wheelchair', 20, 5.3, 'west'],
    ['wheelchair', 20, 6.2, 'west'],
    ['planter', 6.45, -6.2, 'south'],
    ['waiting-seats', 6.4, -8.4, 'east'],
    ['planter', 6.45, 6, 'south'],
    // The corridors.
    ['gurney', -8, -2.02, 'east'],
    ['waiting-seats', 0.6, -1.95, 'north'],
    ['waiting-seats', 3.3, -1.95, 'north'],
    ['cleaning-cart', -13.5, -1.9, 'north'],
    ['waiting-seats', 0.6, 1.95, 'south'],
    ['waiting-seats', 3.3, 1.95, 'south'],
    ['waiting-seats', -13, 1.95, 'south'],
    ['wheelchair', -10.4, 2.15, 'south'],
    ['water-cooler', -5.6, 1.82, 'south'],
    ['planter', -20.2, 0, 'east'],
    // The laboratory.
    ['lab-bench', -19.35, -11.22, 'south'],
    ['lab-bench', -16.9, -11.22, 'south'],
    ['lab-bench', -14.45, -11.22, 'south'],
    ['lab-bench', -17.2, -8.45, 'north'],
    ['lab-bench', -17.2, -7.7, 'south'],
    ['office-chair', -16.9, -10.2, 'north'],
    ['office-chair', -17.6, -6.9, 'north'],
    ['lab-analyser', -19.8, -5.2, 'north'],
    ['lab-fridge', -18.6, -5.17, 'north'],
    ['lab-fridge', -17.75, -5.17, 'north'],
    ['lockers', -13.37, -8.6, 'west'],
    ['bin', -16.95, -5, 'north'],
    // The CT scanner, and the room it is run from.
    ['ct-scanner', -9.3, -9.2, 'south'],
    ['medicine-cabinet', -12.67, -9.6, 'east'],
    ['washbasin', -12.63, -7.4, 'east'],
    ['iv-stand', -7.9, -6.5, 'south'],
    ['visitor-chair', -5.85, -5.2, 'west'],
    ['bin', -12.7, -5.05, 'east'],
    ['control-console', -4.88, -8.1, 'east'],
    ['office-chair', -4.1, -7.6, 'west'],
    ['office-chair', -4.1, -8.7, 'west'],
    ['bookcase', -3.9, -11.4, 'south'],
    ['lockers', -2.57, -8.2, 'west'],
    // The doctor's office.
    ['desk', 0.4, -9.3, 'north'],
    ['office-chair', 0.4, -10.15, 'south'],
    ['visitor-chair', -0.1, -8.4, 'north'],
    ['visitor-chair', 0.9, -8.4, 'north'],
    ['bookcase', -1, -11.4, 'south'],
    ['bookcase', 0.05, -11.4, 'south'],
    ['medicine-cabinet', -1.87, -7.4, 'east'],
    ['exam-couch', 5.4, -10.5, 'south'],
    ['washbasin', 5.53, -6.4, 'west'],
    ['bin', 5.6, -7.3, 'west'],
    ['planter', -1.7, -5.2, 'south'],
    ['iv-stand', 4.6, -11.2, 'south'],
    // The WC.
    ['toilet-cubicle', -10.6, -0.65, 'south'],
    ['toilet-cubicle', -9.5, -0.65, 'south'],
    ['washbasin', -7.6, -1.15, 'south'],
    ['washbasin', -6.6, -1.15, 'south'],
    ['bin', -5.65, 1.15, 'west'],
    // The procedure room.
    ['exam-couch', -15.5, 10.4, 'north'],
    ['desk', -20.2, 8, 'east'],
    ['office-chair', -19.35, 8, 'west'],
    ['visitor-chair', -19.9, 9.4, 'north'],
    ['medicine-cabinet', -15.35, 5.7, 'west'],
    ['medicine-cabinet', -15.35, 6.75, 'west'],
    ['instrument-table', -16.7, 11.2, 'north'],
    ['washbasin', -20.33, 5.5, 'east'],
    ['bin', -20.4, 6.3, 'east'],
    ['iv-stand', -15.4, 9.1, 'north'],
    // The emergency department's bays, curtains between them.
    ...bedside('hospital-bed', -13.3, 4.8, 'south', [['patient-monitor', 0.95, 0.35], ['iv-stand', -0.9, 0.4], ['bedside-table', -1.15, 1.1]]),
    ...bedside('hospital-bed', -10, 4.8, 'south', [['patient-monitor', 0.95, 0.35], ['iv-stand', -0.9, 0.4], ['bedside-table', -1.15, 1.1]]),
    ...bedside('hospital-bed', -4.2, 4.8, 'south', [['patient-monitor', 0.95, 0.35], ['iv-stand', -0.9, 0.4], ['bedside-table', 1.1, 1.1]]),
    ['curtain', -11.65, 6.4, 'east'],
    ['curtain', -8.5, 6.4, 'east'],
    ['curtain', -5.7, 6.4, 'east'],
    ['curtain-open', -14.45, 8.05, 'south'],
    ['curtain-open', -8.95, 8.05, 'south'],
    ['curtain-open', -3.25, 8.05, 'south'],
    ['crash-cart', -8.85, 11.3, 'north'],
    ['cleaning-cart', -14.6, 10.4, 'east'],
    // The resuscitation room.
    ...bedside('gurney', -1.3, 4.8, 'south', [['ventilator', -0.85, 0.5], ['patient-monitor', 0.85, 0.35], ['iv-stand', -0.7, 1.2]]),
    ...bedside('gurney', 4.3, 4.8, 'south', [['ventilator', 0.95, 0.5], ['patient-monitor', -0.85, 0.35], ['iv-stand', 0.75, 1.2]]),
    ['surgical-lights', -1.3, 6.3, 'south'],
    ['surgical-lights', 4.3, 6.3, 'south'],
    ['crash-cart', 5.52, 8.6, 'west'],
    ['medicine-cabinet', 5.57, 10.2, 'west'],
    ['instrument-table', -2.33, 8.4, 'east'],
    ['washbasin', -2.33, 10, 'east'],
    ['bin', -2.4, 10.8, 'east'],
    // The emergency hall.
    ['triage-desk', 5.2, 13.1, 'south'],
    ['office-chair', 5.4, 12.65, 'south'],
    ['waiting-seats', 5.6, 17.25, 'north'],
    ['waiting-seats', 8.3, 17.25, 'north'],
    ['waiting-seats', 11, 17.25, 'north'],
    ['low-table', 9.6, 15.2, 'south'],
    ['vending-machine', 14.18, 12.6, 'west'],
    ['water-cooler', 14.4, 13.35, 'west'],
    ['planter', 14.2, 17.2, 'south'],
    ['television', 14.55, 15.2, 'west'],
    ['gurney', -4.1, 17.18, 'east'],
    ['gurney', -6.6, 17.18, 'east'],
    ['wheelchair', -9.6, 17, 'north'],
    ['wheelchair', -10.5, 17, 'north'],
    ['cleaning-cart', -13.9, 17.2, 'north'],
    ['planter', -14.2, 12.5, 'south'],
    ['bin', 3.3, 17.35, 'north'],
    // Outside: on the plaza, and on the platform before the emergency entrance.
    ['hedge-box', 21.75, 7.8, 'east'],
    ['hedge-box', 21.75, 10.9, 'east'],
    ['hedge-box', 21.75, -7.8, 'east'],
    ['hedge-box', 21.75, -10.95, 'east'],
    ['garden-bench', 27.4, 8.2, 'north'],
    ['garden-bench', 30, 8.2, 'north'],
    ['garden-bench', 27.4, -8.2, 'south'],
    ['hedge-box', 28.7, 9.2, 'north'],
    ['totem', 31.6, 4.6, 'east'],
    ['flagpole', 29.6, -9.6, 'south'],
    ['flagpole', 30.9, -9.6, 'south'],
    ['flagpole', 32.2, -9.6, 'south'],
    ['gurney', -4.4, 18.5, 'east'],
    ['wheelchair', 4.2, 18.56, 'south'],
    ['bin', 5.4, 18.25, 'south'],
  ],
  1: [
    // The gallery and the cafe.
    ['waiting-seats', 6.4, -7.8, 'east'],
    ['planter', 6.45, -5.3, 'south'],
    ['planter', 6.45, 5.3, 'south'],
    ['planter', 6.45, -11.1, 'south'],
    ['cafe-counter', 8.2, 9.8, 'north'],
    ['cafe-shelves', 8.2, 11.35, 'north'],
    ...cafeTable(12.6, 8.8, ['west', 'east']),
    ...cafeTable(13.6, 10.6, ['west', 'east']),
    ...cafeTable(16.2, 9, ['west', 'east', 'south']),
    ...cafeTable(18.9, 10.4, ['north', 'west', 'south']),
    ...cafeTable(19.2, 8, ['west']),
    ['planter', 20.15, 11.2, 'south'],
    ['bin', 10.6, 11.35, 'north'],
    // The corridors and the nurses' station between them.
    ['nurses-desk', -7.4, 0, 'south'],
    ['office-chair', -8.4, 0.2, 'south'],
    ['office-chair', -6.2, 0.2, 'south'],
    ['medicine-cabinet', -10.97, 0, 'east'],
    ['water-cooler', -2.6, 1, 'west'],
    ['bin', -2.6, 0.4, 'west'],
    ['crash-cart', -2.67, -0.8, 'west'],
    ['waiting-seats', 1.6, -1.95, 'north'],
    ['gurney', -13.2, -2.02, 'east'],
    ['waiting-seats', 1.6, 1.95, 'south'],
    ['waiting-seats', -14, 1.95, 'south'],
    ['wheelchair', 4.6, 2.15, 'south'],
    ['planter', -20.2, 0, 'east'],
    ['cleaning-cart', -16.2, -1.9, 'north'],
    // The intensive care: three beds, curtains between them.
    ...bedside('hospital-bed', -19, -11.6, 'south', [['ventilator', -0.95, 0.5], ['patient-monitor', 0.9, 0.4], ['iv-stand', 0.85, 1.1]]),
    ...bedside('hospital-bed', -16.2, -11.6, 'south', [['ventilator', -0.95, 0.5], ['patient-monitor', 0.9, 0.4], ['iv-stand', 0.85, 1.1]]),
    ...bedside('hospital-bed', -13.4, -11.6, 'south', [['ventilator', -0.95, 0.5], ['patient-monitor', 0.9, 0.4], ['iv-stand', 0.85, 1.1]]),
    ['curtain', -17.6, -10, 'east'],
    ['curtain', -14.8, -10, 'east'],
    ['desk', -17.6, -6.7, 'south'],
    ['office-chair', -17.6, -5.9, 'north'],
    ['crash-cart', -12.2, -7.2, 'west'],
    ['medicine-cabinet', -20.37, -5.28, 'east'],
    ['washbasin', -15, -5.07, 'north'],
    // The scrub room.
    ['scrub-sink', -11.38, -8.2, 'east'],
    ['lockers', -10.2, -11.33, 'south'],
    ['cleaning-cart', -9, -10.6, 'west'],
    ['bin', -11.5, -6.4, 'east'],
    // The operating theatre.
    ['operating-table', -4.2, -8.6, 'south'],
    ['surgical-lights', -4.2, -8.4, 'south'],
    ['anaesthesia-machine', -3, -10.5, 'south'],
    ['patient-monitor', -5.3, -10.4, 'south'],
    ['iv-stand', -3.4, -9.4, 'south'],
    ['instrument-table', -5.6, -8.4, 'east'],
    ['instrument-table', -2.9, -7.4, 'west'],
    ['medicine-cabinet', -7.6, -11.37, 'south'],
    ['medicine-cabinet', -6.6, -11.37, 'south'],
    ['medicine-cabinet', -0.7, -11.37, 'south'],
    ['crash-cart', 0.02, -8.4, 'west'],
    ['ventilator', -0.05, -6.6, 'west'],
    ['bin', -8.2, -5.1, 'north'],
    ['bin', -7.75, -5.1, 'north'],
    // The staff room.
    ['kitchenette', 2, -11.28, 'south'],
    ['lab-fridge', 3.75, -11.22, 'south'],
    ['sofa', 5.35, -8.4, 'west'],
    ['low-table', 4.2, -8.4, 'east'],
    ['lockers', 0.77, -7.4, 'east'],
    ...cafeTable(2, -9.3, ['west', 'east']),
    ['television', 0.55, -9.4, 'east'],
    ['planter', 5.4, -5.2, 'south'],
    // The wards: the first two with three beds and four, the children's, the single one.
    ...bedside('hospital-bed', -14.1, 7.2, 'west', [['bedside-table', -0.85, 0.35], ['iv-stand', 0.8, 0.4]]),
    ...bedside('hospital-bed', -14.1, 10, 'west', [['bedside-table', -0.85, 0.35], ['patient-monitor', 0.85, 0.35]]),
    ...bedside('hospital-bed', -20.6, 10, 'east', [['bedside-table', 0.85, 0.35], ['iv-stand', -0.8, 0.4]]),
    ['sofa', -20.15, 6.8, 'east'],
    ['lockers', -15.05, 5.07, 'south'],
    ...bedside('hospital-bed', -7.4, 7.2, 'west', [['bedside-table', -0.85, 0.35], ['iv-stand', 0.8, 0.4]]),
    ...bedside('hospital-bed', -7.4, 10, 'west', [['bedside-table', -0.85, 0.35], ['patient-monitor', 0.85, 0.35]]),
    ...bedside('hospital-bed', -13.9, 7.2, 'east', [['bedside-table', 0.85, 0.35], ['iv-stand', -0.8, 0.4]]),
    ...bedside('hospital-bed', -13.9, 10, 'east', [['bedside-table', 0.85, 0.35], ['patient-monitor', -0.85, 0.35]]),
    ['lockers', -8.4, 5.07, 'south'],
    ...bedside('cot', -7.2, 7.4, 'east', [['bedside-table', 0.8, 0.35]]),
    ...bedside('cot', -7.2, 10, 'east', [['bedside-table', 0.8, 0.35]]),
    ...bedside('cot', -0.7, 10, 'west', [['bedside-table', -0.8, 0.35]]),
    ['play-mat', -1.9, 6.9, 'west'],
    ['visitor-chair', -0.98, 8.4, 'west'],
    ['lockers', -6.2, 5.07, 'south'],
    ...bedside('hospital-bed', 5.8, 8.4, 'west', [['bedside-table', -0.85, 0.35], ['patient-monitor', 0.85, 0.35]]),
    ['sofa', -0.05, 9.4, 'east'],
    ['low-table', 1.05, 9.4, 'east'],
    ['television', -0.45, 7, 'east'],
    ['planter', 5.4, 11.2, 'south'],
    ['washbasin', 5.2, 5.07, 'south'],
  ],
};

/** A piece of the Hospital's furnishing as placed: the box it fills, from what it stands on to its top; which way its front faces. */
export interface HospitalProp {
  kind: HospitalPropKind;
  storey: HospitalStorey;
  box: Box;
  facing: Facing;
}

/** A room of the Hospital as placed: its storey; the box inside its walls, from its floor to its ceiling. */
export interface HospitalRoom {
  name: HospitalRoomName;
  storey: HospitalStorey;
  box: Box;
}

/** A doorway inside the Hospital as placed: the hole through its wall, from its foot up. */
export interface HospitalDoorway {
  name: HospitalDoorwayName;
  storey: HospitalStorey;
  box: Box;
}

/**
 * The Hospital as placed, all in metres: its blocks (tallest first); its main entrance and its emergency entrance; the
 * passage through it, the room under its roof from the road up; its own frame's origin in the world (see HOSPITAL); its
 * two floors' tops; its rooms, the doorways between them, its furnishings.
 */
export interface Hospital {
  blocks: Box[];
  main: Doorway;
  emergency: Doorway;
  passage: Box;
  origin: Vec3;
  floors: [ground: number, upstairs: number];
  rooms: HospitalRoom[];
  doorways: HospitalDoorway[];
  props: HospitalProp[];
}

/** The box over `at` (the Hospital's own frame) from `bottom` to `top`, its origin at `origin` in the world. */
const boxOver = (origin: Vec3, [west, east, north, south]: Rect, bottom: number, top: number): Box => ({
  center: { x: origin.x + (west + east) / 2, y: origin.y + (bottom + top) / 2, z: origin.z + (north + south) / 2 },
  halfExtents: { x: (east - west) / 2, y: (top - bottom) / 2, z: (south - north) / 2 },
});

/** The ground a prop's part takes up (`at`, from the prop's middle, its front towards +z) when it stands at (x, z) facing `facing`. */
function turned([x0, x1, z0, z1]: Rect, x: number, z: number, facing: Facing): Rect {
  if (facing === 'south') return [x + x0, x + x1, z + z0, z + z1];
  if (facing === 'north') return [x - x1, x - x0, z - z1, z - z0];
  if (facing === 'east') return [x + z0, x + z1, z - x1, z - x0];
  return [x - z1, x - z0, z + x0, z + x1];
}

const PROPS: PropSpec[] = ([0, 1] as const).flatMap((storey) => FURNISHINGS[storey].map(([kind, x, z, facing]): PropSpec => ({ kind, storey, x, z, facing })));

/** How high each storey's floor is, and its ceiling. */
const FLOORS = [HOSPITAL.ground, HOSPITAL.upstairs] as const;
const CEILINGS = [HOSPITAL.groundCeiling, HOSPITAL.ceiling] as const;

/**
 * The Hospital laid out about its blocks, entrances and passage, as the District has placed them: they must be as HOSPITAL
 * has them, its main entrance looking east; `fail` says what is not.
 */
export function placeHospital(placed: Pick<Hospital, 'blocks' | 'main' | 'emergency' | 'passage'>, fail: (problem: string) => never): Hospital {
  const { blocks: plan, heights, ground } = HOSPITAL;
  const { main, emergency, passage, blocks } = placed;
  // Its frame's origin: the road under the middle of its middle block, which the main entrance is in the east wall of.
  const origin: Vec3 = { x: main.at.x - plan.middle.east, y: main.at.y - ground, z: main.at.z };
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  const onGround = (a: Box, b: Box) => (['x', 'z'] as const).every((axis) => near(a.center[axis], b.center[axis]) && near(a.halfExtents[axis], b.halfExtents[axis]));
  const wanted = [
    boxOver(origin, rectOf(plan.tall), 0, heights.tall),
    boxOver(origin, rectOf(plan.middle), 0, heights.middle),
    boxOver(origin, rectOf(plan.north), 0, heights.low),
    boxOver(origin, rectOf(plan.south), 0, heights.low),
  ];
  const asLaidOut = wanted.every((block) => blocks.some((other) => onGround(block, other) && near(block.halfExtents.y, other.halfExtents.y)));
  if (!asLaidOut || blocks.length !== wanted.length) fail('must have its blocks as it is laid out');
  if (!near(main.heading, -Math.PI / 2)) fail('must have its main entrance in the east wall of its middle block');
  if (!near(emergency.at.x, origin.x) || !near(emergency.at.z, origin.z + plan.north.south)) fail('must have its emergency entrance in the middle of its side of the passage');
  if (!onGround(passage, boxOver(origin, [plan.north.west, plan.north.east, plan.north.south, plan.south.north], 0, 1))) fail('must have its passage between its one-storey blocks');
  return {
    ...placed,
    origin,
    floors: [origin.y + FLOORS[0], origin.y + FLOORS[1]],
    rooms: (Object.entries(ROOMS) as [HospitalRoomName, { storey: HospitalStorey; at: Rect }][]).map(([name, { storey, at }]) => ({
      name,
      storey,
      box: boxOver(origin, at, FLOORS[storey], CEILINGS[storey]),
    })),
    doorways: (Object.entries(DOORWAYS) as [HospitalDoorwayName, { storey: HospitalStorey; at: Rect; height: number }][]).map(([name, { storey, at, height }]) => ({
      name,
      storey,
      box: boxOver(origin, at, FLOORS[storey], FLOORS[storey] + height),
    })),
    props: PROPS.map(({ kind, storey, x, z, facing }) => {
      const { width, depth, height } = HOSPITAL_PROPS[kind];
      return { kind, storey, facing, box: boxOver(origin, turned([-width / 2, width / 2, -depth / 2, depth / 2], x, z, facing), FLOORS[storey], FLOORS[storey] + height) };
    }),
  };
}

const rectOf = ({ west, east, north, south }: { west: number; east: number; north: number; south: number }): Rect => [west, east, north, south];

/**
 * What is left of `bounds` round `holes`, as rectangles: whole runs from west to east between the holes, carried on
 * southwards for as long as they stay the same. (The walls of a storey, round its rooms and doorways; a slab, round the
 * openings in it.)
 */
function around(bounds: Rect, holes: Rect[]): Rect[] {
  const cuts = (from: number, to: number, sides: number[]) => [...new Set([from, to, ...sides.filter((side) => side > from && side < to)])].sort((a, b) => a - b);
  const xs = cuts(bounds[0], bounds[1], holes.flatMap(([west, east]) => [west, east]));
  const zs = cuts(bounds[2], bounds[3], holes.flatMap(([, , north, south]) => [north, south]));
  const pieces: Rect[] = [];
  /** The pieces that reach the row's north side. */
  let reaching: Rect[] = [];
  for (let row = 0; row + 1 < zs.length; row++) {
    const [z0, z1] = [zs[row]!, zs[row + 1]!];
    const z = (z0 + z1) / 2;
    const runs: [number, number][] = [];
    for (let i = 0; i + 1 < xs.length; i++) {
      const x = (xs[i]! + xs[i + 1]!) / 2;
      if (holes.some(([west, east, north, south]) => x > west && x < east && z > north && z < south)) continue;
      const last = runs[runs.length - 1];
      if (last && last[1] === xs[i]) last[1] = xs[i + 1]!;
      else runs.push([xs[i]!, xs[i + 1]!]);
    }
    reaching = runs.map(([x0, x1]) => {
      const carriedOn = reaching.find(([west, east]) => west === x0 && east === x1);
      if (carriedOn) {
        carriedOn[3] = z1;
        return carriedOn;
      }
      const piece: Rect = [x0, x1, z0, z1];
      pieces.push(piece);
      return piece;
    });
  }
  return pieces;
}

/** The Hospital's solid parts, each a list of boxes: see hospitalParts. */
export interface HospitalParts {
  closed: Box[];
  walls: Box[];
  floors: Box[];
  stairs: Box[];
  railings: Box[];
  bollards: Box[];
  platform: Box[];
  props: Box[];
  canopy: Box[];
  passageRoof: Box[];
}

/**
 * The Hospital's solid parts: what is shut (`closed`: the tall block and the emergency department's south part whole,
 * the middle block over the upper floor's ceiling, the roof over the emergency hall); the walls of both storeys round
 * their rooms and doorways (its windows are glass in them, solid too); the ground floor, and the upper floor round the
 * lobby and the back stairs; both stairs; the railings along the stairs, the gallery and the cafe; the bollards before
 * the two entrances; the emergency entrance's platform; the furnishings (their solid parts); the canopy over the main
 * entrance on its posts; the roof over the passage.
 */
export function hospitalParts({ origin, passage }: Hospital): HospitalParts {
  const { blocks, heights, passageRoof, ground, groundCeiling, upstairs, ceiling, railing, stairs, backStairs, canopy, bollards, platform } = HOSPITAL;
  const at = (rect: Rect, bottom: number, top: number) => boxOver(origin, rect, bottom, top);
  const [tall, middle, north, south] = [blocks.tall, blocks.middle, blocks.north, blocks.south].map(rectOf) as [Rect, Rect, Rect, Rect];
  const rooms = (storey: HospitalStorey) => Object.values(ROOMS).flatMap((room): Rect[] => (room.storey === storey ? [room.at as Rect] : []));
  const doorways = (storey: HospitalStorey) => Object.values(DOORWAYS).filter((doorway) => doorway.storey === storey) as { at: Rect; height: number }[];
  /** The walls of `storey` within `block`, from `bottom` to `top`: round its rooms and doorways, and over each doorway. */
  const walls = (block: Rect, storey: HospitalStorey, open: Rect[], bottom: number, top: number) => {
    const doors = doorways(storey).filter(({ at: [west, east, n, s] }) => west < block[1] && east > block[0] && n < block[3] && s > block[2]);
    return [
      ...around(block, [...rooms(storey), ...open, ...doors.map((door) => door.at)]).map((piece) => at(piece, bottom, top)),
      ...doors.map((door) => at(door.at, FLOORS[storey] + door.height, top)),
    ];
  };
  const t = railing.thickness / 2;
  const over = upstairs + railing.height;

  // The grand stairs: from the lobby's floor west up to the gallery's edge, solid underneath, a railing down their side.
  const [voidWest, voidEast, voidNorth, voidSouth] = LOBBY_VOID;
  const rise = (upstairs - ground) / stairs.steps;
  const stairsSouth = voidNorth + 2.2;
  const bottomStep = voidWest + stairs.steps * stairs.tread;
  const grand = Array.from({ length: stairs.steps }, (_, i) => {
    const east = bottomStep - i * stairs.tread;
    const top = ground + (i + 1) * rise;
    return { tread: at([voidWest, east, voidNorth, stairsSouth], 0, top), side: at([east - stairs.tread, east, stairsSouth - railing.thickness, stairsSouth], 0, top + railing.height) };
  });

  // The back stairs: east up the north half of their well to the landing at its end, back west up the south half, a
  // wall between the two.
  const [wellWest, wellEast, wellNorth, wellSouth] = STAIRWELL;
  const middleWall = 0.1;
  const flight = (i: number): [number, number] => [wellWest + i * backStairs.tread, wellWest + (i + 1) * backStairs.tread];
  const landing = wellWest + backStairs.steps * backStairs.tread;
  const half = ground + backStairs.steps * rise;
  const back = [
    ...Array.from({ length: backStairs.steps }, (_, i) => at([...flight(i), wellNorth, -middleWall], 0, ground + (i + 1) * rise)),
    at([landing, wellEast, wellNorth, wellSouth], 0, half),
    ...Array.from({ length: backStairs.steps }, (_, i) => at([...flight(backStairs.steps - 1 - i), middleWall, wellSouth], 0, half + (i + 1) * rise)),
    at([wellWest, landing, -middleWall, middleWall], 0, over),
  ];

  const size = bollards.size / 2;
  const row = (count: number) => Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * bollards.every);
  const top = ground + canopy.height;
  const reach = middle[1] + canopy.depth;
  return {
    closed: [at(tall, 0, heights.tall), at(middle, ceiling, heights.middle), at(north, groundCeiling, heights.low), at(south, 0, heights.low)],
    walls: [...walls(middle, 0, [], ground, groundCeiling), ...walls(north, 0, [], ground, groundCeiling), ...walls(middle, 1, [LOBBY_VOID], groundCeiling, ceiling)],
    floors: [
      at(middle, 0, ground),
      at(north, 0, ground),
      ...around([middle[0] + HOSPITAL.wall, middle[1] - HOSPITAL.wall, middle[2] + HOSPITAL.wall, middle[3] - HOSPITAL.wall], [LOBBY_VOID, STAIRWELL]).map((piece) => at(piece, groundCeiling, upstairs)),
    ],
    stairs: [...grand.map(({ tread }) => tread), ...back],
    railings: [
      ...grand.map(({ side }) => side),
      at([voidWest - t, voidWest + t, stairsSouth - railing.thickness, voidSouth + t], upstairs, over),
      at([voidWest + t, voidEast, voidSouth - t, voidSouth + t], upstairs, over),
      at([wellWest - t, wellWest + t, wellNorth, -middleWall], upstairs, over),
    ],
    bollards: [
      ...row(bollards.main.count).map((z) => at([middle[1] + bollards.main.out - size, middle[1] + bollards.main.out + size, z - size, z + size], ground, ground + bollards.height)),
      ...row(bollards.emergency.count).map((x) => at([x - size, x + size, north[3] + bollards.emergency.out - size, north[3] + bollards.emergency.out + size], ground, ground + bollards.height)),
    ],
    platform: [at([-platform.width / 2, platform.width / 2, north[3], north[3] + platform.depth], 0, ground)],
    props: PROPS.flatMap(({ kind, storey, x, z, facing }) => {
      const prop: { width: number; depth: number; height: number; parts?: [number, number, number, number, number][] } = HOSPITAL_PROPS[kind];
      const parts = prop.parts ?? [[-prop.width / 2, prop.width / 2, -prop.depth / 2, prop.depth / 2, prop.height]];
      return parts.map(([x0, x1, z0, z1, high]) => at(turned([x0, x1, z0, z1], x, z, facing), FLOORS[storey], FLOORS[storey] + high));
    }),
    canopy: [
      at([middle[1], reach, -canopy.width / 2, canopy.width / 2], top, top + canopy.roof),
      ...[-1, 1].map((side) => {
        const [x, z] = [reach - 0.5, side * (canopy.width / 2 - 0.5)];
        return at([x - canopy.post / 2, x + canopy.post / 2, z - canopy.post / 2, z + canopy.post / 2], ground, top);
      }),
    ],
    passageRoof: [
      {
        center: { x: passage.center.x, y: passage.center.y + passage.halfExtents.y + passageRoof / 2, z: passage.center.z },
        halfExtents: { x: passage.halfExtents.x, y: passageRoof / 2, z: passage.halfExtents.z },
      },
    ],
  };
}
