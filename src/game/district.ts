import { groundDistance, slabBetween, type Box, type Quat, type Vec3 } from './geometry';
import {
  hillHeight,
  lighthouseSolids,
  ropeBridgeGround,
  ropeBridgeShape,
  ropeBridgeSolids,
  ROPE_BRIDGE,
  type Hill,
  type RopeBridge,
  type HillDefinition,
  type RopeBridgeDefinition,
} from './island';
import {
  baseBuildingSolids,
  baseFootprint,
  placeBaseBuilding,
  pylonSolids,
  type MilitaryBase,
  type MilitaryBaseDefinition,
} from './militaryBase';
import { inArea, type Area } from './designs';
import {
  barrierSolid,
  layBarriers,
  layGrid,
  layTrack,
  onTrack,
  placeSpeedwayBuilding,
  speedwayBuildingSolids,
  speedwayFootprint,
  type Speedway,
  type SpeedwayDefinition,
} from './speedway';
import { gardenPalm, PALM_KINDS, placeFixtures, type Fixture } from './fixtures';
import { homeSolids, placeHome, type Home, type HomeDefinition } from './home';
import { HOSPITAL, hospitalParts, placeHospital, type Hospital } from './hospital';
import { clubSolids, placeClub, type Club, type ClubDefinition } from './club';
import { MALL, mallParts, mallSolids, placeMall, type Mall, type MallDefinition } from './mall';
import { MANSION, mansionParts, mansionSolids, placeMansion, type Mansion, type MansionDefinition } from './mansion';
import { placePoliceStation, policeStationParts, type PoliceStation, type PoliceStationDefinition } from './policeStation';
import { gardenPalms, groveFootprint, groveSolids, inPool, isBoat, isHouseLot, placeGroveBuilding, waysOut, type GroveBuilding, type GroveBuildingDefinition } from './groveHouses';
import { placeTownBuilding, townBuildingFootprint, townBuildingSolids, type TownBuilding, type TownBuildingDefinition } from './townBuildings';
import { garageLevelTop, parkingGarageParts, placeParkingGarage, type ParkingGarage, type ParkingGarageDefinition } from './parkingGarage';
import { cranesWorking, placeShip, shipSolids, type Ship, type ShipDefinition } from './ship';
import { rockyShore, stretchesOfRock, type Rect, type RockyShore } from './rockyShore';
import { bollardBox, bollardFeet, BOLLARD, findQuaysides, type Quayside } from './quayside';
import { VEHICLE_KINDS, type VehicleKind } from './vehicleTypes';
import type { PickupKind } from './model';

/**
 * Tile codes of a District's tile grid, one character per tile.
 * Digits are buildings: the digit times BUILDING_STOREY_HEIGHT is the building's height; letters A to K are towers of
 * 10 to 20 storeys; * is part of a fountain; the Bridge's codes are in BRIDGE_BY_CODE. In the
 * harbour: w a warehouse, c and k stacks of containers two and three high, y a crane; h and n are houses of one and two
 * storeys.
 */
const SURFACE_BY_CODE = {
  '.': 'road',
  L: 'parking-lot',
  '-': 'sidewalk',
  p: 'park',
  l: 'lawn',
  b: 'pool',
  '=': 'promenade',
  o: 'plaza',
  f: 'field',
  ',': 'cornfield',
  q: 'quay',
  e: 'concrete',
  r: 'rocks',
  s: 'beach',
  P: 'pier',
  R: 'runway',
  T: 'apron',
  '~': 'shallow-water',
  W: 'deep-water',
} as const;

/**
 * The Bridge's tiles: over the water its deck (# roadway, | sidewalk, with the railing on its outer side), and on the
 * banks the ramps up to it (/ roadway, : sidewalk), which rise towards the deck in their column. The Great Bridge's,
 * which runs east to west and stands higher: its deck (M roadway, m sidewalk) and its ramps (Z roadway, z sidewalk),
 * which rise towards the deck along their row.
 */
const BRIDGE_BY_CODE = {
  '#': { bridge: 'road', deck: true },
  '|': { bridge: 'sidewalk', deck: true },
  '/': { bridge: 'road', deck: false },
  ':': { bridge: 'sidewalk', deck: false },
  M: { bridge: 'road', deck: true, eastWest: true },
  m: { bridge: 'sidewalk', deck: true, eastWest: true },
  Z: { bridge: 'road', deck: false, eastWest: true },
  z: { bridge: 'sidewalk', deck: false, eastWest: true },
} as const;

export type SurfaceKind = (typeof SURFACE_BY_CODE)[keyof typeof SURFACE_BY_CODE];
/** What the Bridge is made of: its roadway and sidewalks, the embankment under its ramps, and its railings. */
export type BridgeKind = 'bridge-road' | 'bridge-sidewalk' | 'embankment' | 'railing';
/** What stands solid on a tile, filling it: a building of some kind, or a stack of containers. */
export type BlockKind = 'building' | 'warehouse' | 'containers' | 'hangar' | 'hospital';
export type SolidKind =
  | SurfaceKind
  | BridgeKind
  | BlockKind
  | 'crane'
  | 'fountain'
  | 'fence'
  | 'metal-fence'
  | 'gate'
  | 'chain-link-fence'
  | 'barrier'
  | 'guard-booth'
  | 'park-fence'
  | 'bench'
  | 'bin'
  | 'flower-bed'
  | 'terrace-steps'
  | 'fountain-sculpture'
  | 'concrete-fence'
  | 'wooden-fence'
  | 'hospital-canopy'
  | 'home'
  | 'club'
  | 'mall'
  | 'mansion'
  | 'hedge'
  | 'military-base'
  | 'pylon'
  | 'speedway'
  | 'race-barrier'
  | 'police-station'
  | 'town-building'
  | 'house'
  | 'garden'
  | 'boat'
  | 'parking-garage'
  | 'pier-railing'
  | 'bollard'
  | 'lighthouse'
  | 'rope-bridge'
  | 'rope-net'
  | 'ship-hull'
  | 'ship-bridge'
  | 'ship-cargo'
  | 'edge';
/** What a single tile of the grid is: warehouses' and containers' tiles are 'building' too. */
export type TileKind = SurfaceKind | 'building' | 'crane' | 'fountain' | 'gate' | 'bridge-road' | 'bridge-sidewalk';

export type LandmarkKind =
  | 'player-start'
  /** Where the Player Respawns after Death (the nearest one), facing the way it faces: in front of a Hospital. */
  | 'player-respawn'
  /** Where the Player is brought after Busted (the nearest one), facing the way it faces: before a Police Station's doors. */
  | 'player-busted'
  | 'vehicle-parking'
  | 'target-dummy'
  | 'breakable-prop'
  /** A named place (pier, hotel, park) for missions to refer to. */
  | 'place'
  /** Where a Pickup lies. */
  | 'pickup';

/** What a Breakable Prop is. */
export type PropKind = 'crate' | 'hydrant' | 'lamp-post';

/** Landmarks the City (or a District alone) needs, and the ones it may have only one of. */
const CITY_LANDMARKS: LandmarkKind[] = ['player-start', 'vehicle-parking'];
const SINGLE_LANDMARKS: LandmarkKind[] = ['player-start'];

/** Which way a parked Vehicle faces, and its heading (rad; 0 faces north, -Z, and positive turns left). */
export type Facing = 'north' | 'east' | 'south' | 'west';
const HEADINGS: Record<Facing, number> = { north: 0, west: Math.PI / 2, south: Math.PI, east: -Math.PI / 2 };

/** Hand-authored, data-only description of a District. */
export interface DistrictDefinition {
  name: string;
  /** Edge length of one tile, in metres. */
  tileSize: number;
  /** The tile grid, north (−Z) row first; each character is a tile code. */
  rows: string[];
  landmarks: LandmarkDefinition[];
  /** Hills rising out of its sea: islands. */
  hills?: HillDefinition[];
  /** Rope bridges, from a platform over its ground (or a pier) to a hill. */
  ropeBridges?: RopeBridgeDefinition[];
  /** Ships moored in its deep water. */
  ships?: ShipDefinition[];
  /** The Player's Home, on open ground (see HOME). */
  home?: HomeDefinition;
  /** A Club, on open ground (see CLUB). */
  club?: ClubDefinition;
  /** The Mall, on open ground (see MALL). */
  mall?: MallDefinition;
  /** A Mansion in its grounds: its house and garage on paving, its pool on pool tiles (see MANSION). */
  mansion?: MansionDefinition;
  /** A Police Station on a whole block of open ground (see POLICE_STATION). */
  policeStation?: PoliceStationDefinition;
  /** Town Buildings, each on whole tiles of open ground, as big as its design's footprint (see TOWN_BUILDINGS). */
  townBuildings?: TownBuildingDefinition[];
  /** What stands in Palm Grove (see groveHouses.ts): House Lots, each on whole tiles of lawn, its pool on pool tiles; what stands on the greens; boats on deep water. */
  groveBuildings?: GroveBuildingDefinition[];
  /** A Military Base inside its chain-link fence (see militaryBase.ts). */
  militaryBase?: MilitaryBaseDefinition;
  /** A Speedway (see speedway.ts): its track laid over its Field's grass, its Barriers, its buildings on open ground. */
  speedway?: SpeedwayDefinition;
  /** Pylons of a Great Bridge, each over the middle of its deck, holding it up by their cables (see PYLON). */
  pylons?: { col: number; row: number }[];
  /** A Parking Garage over its parking lot (see PARKING_GARAGE). */
  parkingGarage?: ParkingGarageDefinition;
  /**
   * Rows of bays painted on its parking lot, side by side along the line from `from` to `to` (along a row for bays
   * facing north or south, down a column for east or west), as many as fit, centred on it; the way a Vehicle parked
   * in one faces.
   */
  parkingBays?: { from: { col: number; row: number }; to: { col: number; row: number }; facing: Facing }[];
  /** Chain-link fences across it, with a Checkpoint wherever a road comes through one. */
  chainLinkFences?: ChainLinkFenceDefinition[];
  /** Boulders set by hand, besides those strewn over its rocky shores. */
  boulders?: BoulderDefinition[];
  /** Big broadleaf trees set by hand on parks and lawns (a shade tree's size times `scale`): no palms grow where a concrete fence runs round. */
  trees?: { at: { col: number; row: number }; scale: number }[];
  /**
   * Concrete fences, each round a block of tiles from one corner to the other (whole tile units), along its edge just
   * inside it; open wherever a road or a path (sidewalk) inside meets it.
   */
  concreteFences?: { from: { col: number; row: number }; to: { col: number; row: number } }[];
  /** Wooden Fences round blocks of its tiles (cornfields), closed all round (see WOODEN_FENCE). */
  woodenFences?: { from: { col: number; row: number }; to: { col: number; row: number } }[];
  /**
   * Straight Wooden Fences along the north edge of `row`, from column `from` to column `to` (whole tile units), just
   * inside the tiles north of it: in line with the south side of a Wooden Fence round a block that ends at that row.
   */
  woodenFenceLines?: { row: number; from: number; to: number }[];
  /**
   * Hospitals, each its blocks of hospital tiles (x tall, u middle, v one storey): where on their walls its main
   * entrance and its emergency entrance are, and which way each faces out; and the passage (whole road tiles, from one
   * corner to the other) the drive takes right through its one-storey block, under its roof, past the emergency entrance.
   */
  hospitals?: { main: DoorwayDefinition; emergency: DoorwayDefinition; passage: { from: { col: number; row: number }; to: { col: number; row: number } } }[];
  /** Benches on its plazas, each with a bin beside it. */
  benches?: BenchDefinition[];
  /**
   * Terraces: blocks of tiles, from one corner to the other (whole tile units), raised so many steps over the ground
   * round them, with steps all round them on that ground.
   */
  terraces?: { from: { col: number; row: number }; to: { col: number; row: number }; steps: number }[];
  /** Flower beds on its plazas, from one corner to the other (tile units), each in a low granite kerb. */
  flowerBeds?: { from: { col: number; row: number }; to: { col: number; row: number } }[];
}

/** A doorway in a building's wall: the middle of it, on the wall (tile units), and which way it faces out. */
export interface DoorwayDefinition {
  at: { col: number; row: number };
  facing: Facing;
}

/** A doorway as placed: the middle of its foot, on the wall, and its heading out of the building (see HEADINGS). */
export interface Doorway {
  at: Vec3;
  heading: number;
}

/** A Bench: where the middle of its seat is (tile units), and which way whoever sits on it looks. */
export interface BenchDefinition {
  at: { col: number; row: number };
  facing: Facing;
}

/** A Bench as placed: its foot (the middle of the ground under its seat), its heading (see HEADINGS), its bin's foot. */
export interface Bench {
  at: Vec3;
  heading: number;
  bin: Vec3;
}

/**
 * A chain-link fence along the north edge of the tiles of `row`, from the west edge of column `from` to the west edge
 * of column `to`, closing off what lies south of it: open wherever a road crosses it (a road's tile on both sides),
 * and there a Checkpoint.
 */
export interface ChainLinkFenceDefinition {
  row: number;
  from: number;
  to: number;
}

/**
 * A boulder set by hand: where its foot is (tile units), how big it is (see FIXTURE_SHAPES), and how far it is sunk
 * into the ground or the seabed under it (m), besides the little every boulder is; boulders may run into each other,
 * to pile up into one heap.
 */
export interface BoulderDefinition {
  at: { col: number; row: number };
  scale: number;
  sunk?: number;
}

/**
 * A Checkpoint: an opening in a chain-link fence where a road comes through, from `west` to `east` along the fence's
 * line at `z` (m); on its `side` (east +1, west -1) its barrier's post, the arm raised, and the guard booth beside the
 * post, inside the fence (south of it), off the road. The booth is hollow, to walk into: `booth` is all of it, from
 * the ground to the top of its walls; its doorway is in its south wall, from `door.west` to `door.east` (m), its door
 * standing open; the desk inside runs along its wall to the road.
 */
export interface Checkpoint {
  west: number;
  east: number;
  z: number;
  side: 1 | -1;
  post: Box;
  booth: Box;
  door: { west: number; east: number };
  desk: Box;
}

export interface LandmarkDefinition {
  name: string;
  kind: LandmarkKind;
  /** Position in tile units: (0, 0) is the north-west corner of the grid, (0.5, 0.5) the centre of the first tile. */
  at: { col: number; row: number };
  /** What stands there: required on breakable-prop Landmarks, and only there. */
  prop?: PropKind;
  /**
   * What is parked there: required on vehicle-parking Landmarks, and only there; with which way it faces (north). The
   * way the Player faces where they Respawn (required) or start (north if not said).
   */
  vehicle?: VehicleKind;
  facing?: Facing;
  /** What the Map Screen calls it: only on place Landmarks. */
  label?: string;
  /** What lies there: required on pickup Landmarks, and only there. */
  pickup?: PickupKind;
  /** On which level of the Parking Garage over it: 0, the default, is the ground (floor); 1 its deck, 2 its roof deck. */
  level?: number;
}

export interface Landmark {
  name: string;
  kind: LandmarkKind;
  /** Point on the walkable surface. */
  position: Vec3;
  /** What stands there, on breakable-prop Landmarks. */
  prop?: PropKind;
  /** What is parked there, on vehicle-parking Landmarks. */
  vehicle?: VehicleKind;
  /** Which way (rad; 0 faces -Z, positive turns left) what is parked there, or the Respawning Player, faces. */
  heading?: number;
  /** What the Map Screen calls it, on place Landmarks. */
  label?: string;
  /** What lies there, on pickup Landmarks. */
  pickup?: PickupKind;
}

export interface Solid {
  kind: SolidKind;
  box: Box;
  /** How the box is turned about its centre: the Bridge's ramps, the shelf under the shallows, the Rope Bridge's planks. */
  rotation?: Quat;
}

/** Where on the ground, in metres. */
export interface GroundPoint {
  x: number;
  z: number;
}

/** Everything the simulation needs, in world coordinates: the whole City, or one District on its own (in tests). */
export interface WorldLayout {
  name: string;
  /** Everything solid: ground, curbs, buildings and the invisible walls at the outer edge. */
  solids: Solid[];
  /** Bodies of water, as boxes from the seabed up to the water surface. */
  water: Box[];
  waterLevel: number;
  landmarks: Landmark[];
  /** Palms and street lamps: solid, they stand in the way. */
  fixtures: Fixture[];
  /** Hills rising out of the sea, solid all over their surface (see hillMesh). */
  hills: Hill[];
  /** Rope bridges (see ropeBridgeShape). */
  ropeBridges: RopeBridge[];
  /** The ground of the Rocky Shores, solid all over its surface (see rockyShoreMesh). */
  rockyShores: RockyShore[];
  /** The quays' edges along the water, with mooring bollards along them (see bollardFeet). */
  quaysides: Quayside[];
  /** Ships moored in the water, solid (see shipSolids). */
  ships: Ship[];
  /** The openings in chain-link fences, each with its barrier and guard booth (see fenceSolids). */
  checkpoints: Checkpoint[];
  /** The benches, each with its bin (see benchSolids). */
  benches: Bench[];
  /** The flower beds: each the box inside its kerb, from the ground up to the kerb's top (see flowerBedSolids). */
  flowerBeds: Box[];
  /** The fountains: each its whole basin, from its floor up to its kerb's top (see fountainSolids). */
  fountains: Box[];
  /** The hospitals, with their entrances (see hospitalSolids). */
  hospitals: Hospital[];
  /** The grounds closed in by concrete fences (a Hospital's): no Traffic drives in. */
  grounds: Bounds[];
  /** The Player's Home, if there is one here (see homeSolids). */
  homes: Home[];
  /** The Club, if there is one here (see clubSolids). */
  clubs: Club[];
  /** The Mall, if there is one here (see mallParts). */
  malls: Mall[];
  /** The Mansion, if there is one here (see mansionParts). */
  mansions: Mansion[];
  /** The Police Station, if there is one here (see policeStationParts). */
  policeStations: PoliceStation[];
  /** The Town Buildings, a Shop on the ground floor of some (see townBuildingSolids). */
  townBuildings: TownBuilding[];
  /** Palm Grove's House Lots, what stands on its greens, its boats (see groveSolids). */
  groveBuildings: GroveBuilding[];
  /** The Military Bases, inside their fences. */
  militaryBases: MilitaryBase[];
  /** The Speedway, if there is one. */
  speedway?: Speedway;
  /** The Great Bridges' pylons: each one's middle, over the middle of its deck. */
  pylons: GroundPoint[];
  /** The Parking Garages (see parkingGarageParts). */
  parkingGarages: ParkingGarage[];
  /** Every bay painted on an open parking lot (see PARKING_BAY): its middle, the way a Vehicle parked in it faces. */
  parkingBays: ParkingBay[];
}

/** One bay painted on a parking lot (m): how wide, how long (along the Vehicle in it). */
export const PARKING_BAY = { width: 4.2, length: 6.4 };

export interface ParkingBay {
  position: Vec3;
  heading: number;
}

/** A District ready for the simulation and the renderer, in world coordinates. */
export interface DistrictLayout extends WorldLayout {
  /** Extent along X, in metres; the District spans centre.x ± width/2. */
  width: number;
  /** Extent along Z, in metres; the District spans centre.z ± depth/2. */
  depth: number;
  /** Where its middle is: at the origin for a District built on its own, at its place in the City otherwise. */
  centre: GroundPoint;
  /** What each tile is, row by row (north first); see tileCentre() for where a tile lies. */
  grid: {
    tileSize: number;
    columns: number;
    rows: number;
    kinds: TileKind[][];
    /** How far each tile is raised over its surface's usual height (m): on a terrace, say; none means none. */
    lifts?: number[][];
  };
}

/** Hand-authored, data-only description of the City: its Districts, each with where its middle is (m). */
export interface CityDefinition {
  name: string;
  districts: { district: DistrictDefinition; centre: GroundPoint }[];
}

/** The City ready for the simulation and the renderer: all its Districts in one world (ADR 0003). */
export interface CityLayout extends WorldLayout {
  /** Each District, in world coordinates, with its tile grid. */
  districts: DistrictLayout[];
  /** The box round all the Districts. */
  bounds: Bounds;
}

/** A box on the ground (m): x from west to east, z from north to south. */
export interface Bounds {
  west: number;
  east: number;
  north: number;
  south: number;
}

/** The middle of `bounds`. */
export const boundsCentre = ({ west, east, north, south }: Bounds): GroundPoint => ({
  x: (west + east) / 2,
  z: (north + south) / 2,
});

export class DistrictError extends Error {
  constructor(district: string, problem: string) {
    super(`District "${district}": ${problem}`);
    this.name = 'DistrictError';
  }
}

export class CityError extends Error {
  constructor(city: string, problem: string) {
    super(`City "${city}": ${problem}`);
    this.name = 'CityError';
  }
}

const BUILDING_STOREY_HEIGHT = 4;
/** The towers: code A has 10 storeys, and each letter after it one more, up to K with 20. */
const TOWERS = { firstCode: 'A', firstStoreys: 10 } as const;
const WATER_LEVEL = -0.1;
const GROUND_BOTTOM = -4;
const EDGE_WALL_HEIGHT = 40;
const EDGE_WALL_THICKNESS = 1;

/** The top of the Bridge's roadway (m): about 4 m over the water. */
export const BRIDGE_DECK_TOP = 4;
/** The same of the Great Bridge's, whose ramps are longer. */
export const GREAT_BRIDGE_DECK_TOP = 8;
const BRIDGE_DECK_THICKNESS = 1;
/** How thick the ramps are, across their slope (m): enough to hide the embankment's steps under them. */
const RAMP_THICKNESS = 1.2;
/** The railings: over the sidewalk (m), low enough for the Player to jump, solid enough to hold a Vehicle. */
export const RAILING_HEIGHT = 0.9;
const RAILING_THICKNESS = 0.4;
/**
 * The low wooden fence between the promenade and the beach (m): too high to step over, low enough to jump; every
 * other tile of it has an opening onto the sand.
 */
const BEACH_FENCE = { height: 0.7, thickness: 0.12, opening: 2.4 };
/**
 * The shelf of sand under the shallows: it slopes from the beach down to the shallows' foot (SURFACE_TOP), then over
 * the next tile of deep water down to its seabed; how thick its slabs are (m).
 */
const SHELF_THICKNESS = 1.5;
/** How close to the rope bridge's height the ground at its far end must be (m). */
const ROPE_BRIDGE_LANDING = 0.5;
/** A pier: its wooden deck's thickness, and the railings along its sides over the water (m). */
const PIER = { deck: 0.35, railing: 1, railingThickness: 0.15 };
/** Where a pier meets the beach its deck runs on down into the sand: this far (m), to this deep under it (m). */
const PIER_INTO_SAND = { run: 2.5, under: 0.12 };
/**
 * A fountain (m): its basin's floor this far under the plaza, in a kerb of light granite like a flower bed's; its
 * sculpture in the middle: a plinth so wide and high, and over it a column so wide up to the sculpture's top.
 */
export const FOUNTAIN = {
  depth: 0.3,
  sculpture: { plinth: 3.6, plinthHeight: 0.5, column: 1.1, height: 5.4 },
};
/** The harbour's warehouses, and one container of a stack (m). */
const WAREHOUSE_HEIGHT = 7;
/** A hangar in the Hangar Yard, to the top of its roof (m). */
export const HANGAR_HEIGHT = 16;
/** The Hangar Yard's metal fence and its gates (m): too high to climb or jump. */
export const YARD_FENCE = { height: 3.2, thickness: 0.2 };
/** The low railing round the lawns of a plaza and of a Hospital's grounds (m): too high to step over, low enough to jump. */
export const PARK_FENCE = { height: 0.55, thickness: 0.08 };
/**
 * A Bench (m): its seat (length, depth, height) and back (height over the ground, thickness), solid; and its bin, a
 * squat drum this far from the seat's end.
 */
export const BENCH = { length: 1.8, depth: 0.55, seat: 0.45, back: 0.9, backThickness: 0.08 };
export const BIN = { radius: 0.24, height: 0.85, gap: 0.35 };
/** A flower bed's granite kerb (m): how thick and how high, low enough to jump. */
export const FLOWER_BED = { kerb: 0.28, height: 0.42 };
/** How far (m) from a concrete fence no palm grows, inside it or out. */
const PALM_FREE_ROUND_FENCES = 25;
/** A concrete fence (m): precast panels too high to jump, between posts. */
export const CONCRETE_FENCE = { height: 2.4, thickness: 0.2 };
/** A Wooden Fence (m): boards nailed between posts, too high to jump. */
export const WOODEN_FENCE = { height: 2.4, thickness: 0.12 };
/** A terrace's steps (m): how high each rises, how deep each is. */
export const TERRACE = { rise: 0.17, tread: 0.45 };
/** How far from the middle of a Speedway’s track, from its buildings and before its big screens no palm grows (m). */
const SPEEDWAY_CLEAR = { track: 18, building: 9, screen: 24 };
/** A chain-link fence (m): too high to climb or jump, standing on the ground (its top's 0). */
export const CHAIN_LINK_FENCE = { height: 2.8, thickness: 0.2 };
/**
 * A Checkpoint (m): its guard booth (footprint, height, how far it stands off the road and south of the fence) and the
 * post its barrier arm turns on (how thick and tall, how far off the road), between the booth and the road.
 */
export const CHECKPOINT = {
  booth: {
    width: 2.8,
    depth: 2.8,
    height: 2.7,
    offRoad: 1,
    offFence: 0.8,
    /** Its walls' thickness and its roof's; the doorway, how wide and how far in from its back corner. */
    wall: 0.1,
    roof: 0.18,
    door: { width: 1, fromBack: 0.15 },
    desk: { depth: 0.6, height: 0.78 },
  },
  post: { size: 0.4, height: 1.1, offRoad: 0.35 },
};
export const CONTAINER_HEIGHT = 2.6;
/** A crane (m): how tall its legs stand, how thick they are, and how far in from its tile's corners. */
export const CRANE = { height: 26, leg: 0.8, inset: 0.4 };
/**
 * A crane's boom (m): how high it runs over the quay, how far it reaches from the crane's middle out over the water
 * and back over the quay, how deep its girders are.
 */
export const CRANE_BOOM = { height: 24, out: 28, back: 16, depth: 1.4 };

/** Height of the walkable top of each surface. Neighbouring walkable surfaces differ by less than a curb step. */
export const SURFACE_TOP: Record<SurfaceKind, number> = {
  road: 0,
  'parking-lot': 0,
  beach: 0,
  sidewalk: 0.15,
  park: 0.15,
  lawn: 0.15,
  // A swimming pool's floor, under the paving round it: its water stands to the Player's chest (see MANSION).
  pool: -1.25,
  promenade: 0.15,
  plaza: 0.15,
  field: 0,
  cornfield: 0,
  quay: 0.15,
  concrete: 0,
  rocks: 0.15,
  pier: 0.3,
  runway: 0,
  apron: 0,
  // The foot of the shelf of sand under the shallows, which slopes up from it to the beach (see shelfSolids).
  'shallow-water': -0.7,
  'deep-water': -3,
};

/** Whether a tile is plain ground: not a building, the fountain or the Bridge. */
export const isSurface = (kind: TileKind): kind is SurfaceKind => kind in SURFACE_TOP;

type BridgeTile = (typeof BRIDGE_BY_CODE)[keyof typeof BRIDGE_BY_CODE];
type WaterKind = 'shallow-water' | 'deep-water';
type Tile =
  /** A pier's deck stands over water: `under` is which (see piersOverWater). */
  | { surface: SurfaceKind; under?: WaterKind; lift?: number }
  | { building: number; block: BlockKind }
  | { fountain: true; lift?: number }
  | { crane: true }
  /** A gate in the Hangar Yard's fence, shut, on the concrete (see yardFences). */
  | { gate: true }
  | BridgeTile;

/** The tiles of solid blocks other than the numbered and lettered buildings, and how tall they are. */
const BLOCKS_BY_CODE: Record<string, { building: number; block: BlockKind }> = {
  w: { building: WAREHOUSE_HEIGHT, block: 'warehouse' },
  c: { building: 2 * CONTAINER_HEIGHT, block: 'containers' },
  k: { building: 3 * CONTAINER_HEIGHT, block: 'containers' },
  a: { building: HANGAR_HEIGHT, block: 'hangar' },
  x: { building: HOSPITAL.heights.tall, block: 'hospital' },
  u: { building: HOSPITAL.heights.middle, block: 'hospital' },
  v: { building: HOSPITAL.heights.low, block: 'hospital' },
};

function parseTile(code: string): Tile | undefined {
  if (code in SURFACE_BY_CODE) return { surface: SURFACE_BY_CODE[code as keyof typeof SURFACE_BY_CODE] };
  if (code in BRIDGE_BY_CODE) return BRIDGE_BY_CODE[code as keyof typeof BRIDGE_BY_CODE];
  if (/^[1-9]$/.test(code)) return { building: Number(code) * BUILDING_STOREY_HEIGHT, block: 'building' };
  if (/^[A-K]$/.test(code)) {
    const storeys = TOWERS.firstStoreys + code.charCodeAt(0) - TOWERS.firstCode.charCodeAt(0);
    return { building: storeys * BUILDING_STOREY_HEIGHT, block: 'building' };
  }
  if (code in BLOCKS_BY_CODE) return BLOCKS_BY_CODE[code]!;
  if (code === '*') return { fountain: true };
  if (code === 'y') return { crane: true };
  if (code === 'g') return { gate: true };
  return undefined;
}

const tileKind = (tile: Tile): TileKind =>
  'surface' in tile
    ? tile.surface
    : 'building' in tile
      ? 'building'
      : 'fountain' in tile
        ? 'fountain'
        : 'crane' in tile
          ? 'crane'
          : 'gate' in tile
            ? 'gate'
            : `bridge-${tile.bridge}`;

/** What a tile lays down, merged with its neighbours along a row: a ground slab, what stands on it, water over it. */
interface Ground {
  kind: SurfaceKind;
  top: number;
  on?: { kind: SolidKind; top: number };
  water: boolean;
}

function groundOf(tile: Tile): Ground | undefined {
  if ('surface' in tile && tile.under) return { kind: tile.under, top: SURFACE_TOP[tile.under], water: true };
  if ('surface' in tile) return { kind: tile.surface, top: SURFACE_TOP[tile.surface] + (tile.lift ?? 0), water: isWater(tile) };
  if ('building' in tile) {
    return { kind: 'sidewalk', top: 0, on: { kind: tile.block, top: tile.building }, water: false };
  }
  if ('fountain' in tile) {
    // Its basin's floor, under the plaza; its kerb and sculpture stand on it (see fountainSolids).
    return { kind: 'plaza', top: SURFACE_TOP.plaza + (tile.lift ?? 0) - FOUNTAIN.depth, water: false };
  }
  // A crane stands on the quay, on legs at its corners (see craneLegs).
  if ('crane' in tile) return { kind: 'quay', top: SURFACE_TOP.quay, water: false };
  // A gate stands on the concrete, along the yard's edge (see yardFences).
  if ('gate' in tile) return { kind: 'concrete', top: SURFACE_TOP.concrete, water: false };
  // The river runs on under the Bridge's deck; its ramps stand on their own embankment (see bridgeSolids).
  return tile.deck ? { kind: 'deep-water', top: SURFACE_TOP['deep-water'], water: true } : undefined;
}

const sameGround = (a: Ground | undefined, b: Ground | undefined) =>
  a === undefined || b === undefined
    ? a === b
    : a.kind === b.kind && a.top === b.top && a.on?.kind === b.on?.kind && a.on?.top === b.on?.top;

const isWater = (tile: Tile) =>
  'surface' in tile && (tile.surface === 'shallow-water' || tile.surface === 'deep-water');

/**
 * Validates a District definition and builds its layout on its own, centred on the origin and walled in all round;
 * throws DistrictError on invalid data.
 */
export function buildDistrict(definition: DistrictDefinition): DistrictLayout {
  const district = layDistrict(definition, { x: 0, z: 0 });
  const problem = cityLandmarksProblem([district]);
  if (problem?.missing) throw new DistrictError(definition.name, `needs a "${problem.missing}" Landmark`);
  if (problem?.extra) {
    throw new DistrictError(definition.name, `Landmark "${problem.landmark}": has more than one "${problem.extra}" Landmark`);
  }
  district.solids.push(...outerWalls([district]));
  return district;
}

/**
 * Validates a City definition and builds all its Districts into one world, walled in only along its outer edge;
 * throws DistrictError (naming the District and Landmark) or CityError on invalid data.
 */
export function buildCity(definition: CityDefinition): CityLayout {
  const districts = definition.districts.map(({ district, centre }) => layDistrict(district, centre));
  const cityFail = (problem: string): never => {
    throw new CityError(definition.name, problem);
  };

  const rectangles = districts.map(rectangleOf);
  rectangles.forEach((a, i) =>
    rectangles.slice(i + 1).forEach((b, j) => {
      const overlap = (lo1: number, hi1: number, lo2: number, hi2: number) => Math.min(hi1, hi2) - Math.max(lo1, lo2) > EPSILON;
      if (overlap(a.west, a.east, b.west, b.east) && overlap(a.north, a.south, b.north, b.south)) {
        cityFail(`Districts "${districts[i]!.name}" and "${districts[i + 1 + j]!.name}" overlap`);
      }
    }),
  );

  const usedIn = new Map<string, string>();
  for (const district of districts) {
    for (const { name } of district.landmarks) {
      const other = usedIn.get(name);
      if (other !== undefined) {
        throw new DistrictError(district.name, `Landmark name "${name}" is already used in District "${other}"`);
      }
      usedIn.set(name, district.name);
    }
  }
  const problem = cityLandmarksProblem(districts);
  if (problem?.missing) cityFail(`needs a "${problem.missing}" Landmark`);
  if (problem?.extra) {
    const { district, landmark, extra } = problem;
    throw new DistrictError(district, `Landmark "${landmark}": the City may have only one "${extra}" Landmark`);
  }

  const speedways = districts.flatMap(({ speedway }) => speedway ?? []);
  if (speedways.length > 1) cityFail('may have only one Speedway');

  // No palms grow near a concrete fence, whichever District they are in: round the hospital only its own trees grow.
  const fences = districts.flatMap(({ solids }) => solids.filter(({ kind }) => kind === 'concrete-fence').map(({ box }) => box));
  return {
    name: definition.name,
    districts,
    solids: [...districts.flatMap(({ solids }) => solids), ...outerWalls(districts)],
    water: districts.flatMap(({ water }) => water),
    waterLevel: WATER_LEVEL,
    landmarks: districts.flatMap(({ landmarks }) => landmarks),
    fixtures: districts.flatMap(({ fixtures }) => fixtures).filter(({ kind, position }) => !((PALM_KINDS as readonly string[]).includes(kind) && fences.some((box) => nearBox(box, position, PALM_FREE_ROUND_FENCES)))),
    hills: districts.flatMap(({ hills }) => hills),
    rockyShores: districts.flatMap(({ rockyShores }) => rockyShores),
    quaysides: districts.flatMap(({ quaysides }) => quaysides),
    ropeBridges: districts.flatMap(({ ropeBridges }) => ropeBridges),
    ships: districts.flatMap(({ ships }) => ships),
    checkpoints: districts.flatMap(({ checkpoints }) => checkpoints),
    benches: districts.flatMap(({ benches }) => benches),
    flowerBeds: districts.flatMap(({ flowerBeds }) => flowerBeds),
    fountains: districts.flatMap(({ fountains }) => fountains),
    hospitals: districts.flatMap(({ hospitals }) => hospitals),
    grounds: districts.flatMap(({ grounds }) => grounds),
    homes: districts.flatMap(({ homes }) => homes),
    clubs: districts.flatMap(({ clubs }) => clubs),
    malls: districts.flatMap(({ malls }) => malls),
    mansions: districts.flatMap(({ mansions }) => mansions),
    policeStations: districts.flatMap(({ policeStations }) => policeStations),
    townBuildings: districts.flatMap(({ townBuildings }) => townBuildings),
    groveBuildings: districts.flatMap(({ groveBuildings }) => groveBuildings),
    militaryBases: districts.flatMap(({ militaryBases }) => militaryBases),
    ...(speedways[0] && { speedway: speedways[0] }),
    pylons: districts.flatMap(({ pylons }) => pylons),
    parkingGarages: districts.flatMap(({ parkingGarages }) => parkingGarages),
    parkingBays: districts.flatMap(({ parkingBays }) => parkingBays),
    bounds: {
      west: Math.min(...rectangles.map(({ west }) => west)),
      east: Math.max(...rectangles.map(({ east }) => east)),
      north: Math.min(...rectangles.map(({ north }) => north)),
      south: Math.max(...rectangles.map(({ south }) => south)),
    },
  };
}

/** What is wrong with the Landmarks of a whole City: a kind it lacks, or one Landmark too many of a kind. */
type CityLandmarksProblem =
  | { missing: LandmarkKind; extra?: undefined }
  | { extra: LandmarkKind; missing?: undefined; landmark: string; district: string };

/** Checks the Landmarks a whole City needs, across `districts`: one player-start, and a parked Vehicle somewhere. */
function cityLandmarksProblem(districts: DistrictLayout[]): CityLandmarksProblem | undefined {
  const all = districts.flatMap((district) => district.landmarks.map((landmark) => ({ landmark, district })));
  for (const kind of CITY_LANDMARKS) {
    if (!all.some(({ landmark }) => landmark.kind === kind)) return { missing: kind };
  }
  for (const kind of SINGLE_LANDMARKS) {
    const extra = all.filter(({ landmark }) => landmark.kind === kind)[1];
    if (extra) return { extra: kind, landmark: extra.landmark.name, district: extra.district.name };
  }
  return undefined;
}

/** Lays a District out with its middle at `centre`: its tiles, solids, water and Landmarks; no walls round it. */
function layDistrict(definition: DistrictDefinition, centre: GroundPoint): DistrictLayout {
  const fail = (problem: string): never => {
    throw new DistrictError(definition.name, problem);
  };

  const { rows, tileSize } = definition;
  if (!(tileSize > 0)) fail('tile size must be positive');
  const columns = rows[0]?.length ?? 0;
  if (columns === 0) fail('the tile grid has no tiles');

  const tiles: Tile[][] = piersOverWater(
    rows.map((row, rowIndex) => {
      if (row.length !== columns) fail(`row ${rowIndex} has ${row.length} tiles, expected ${columns}`);
      return [...row].map(
        (code, column) => parseTile(code) ?? fail(`unknown tile "${code}" at row ${rowIndex}, column ${column}`),
      );
    }),
  );

  const width = columns * tileSize;
  const depth = rows.length * tileSize;
  const toX = (col: number) => col * tileSize - width / 2 + centre.x;
  const toZ = (row: number) => row * tileSize - depth / 2 + centre.z;

  const solids: Solid[] = [];
  solids.push(...(definition.terraces ?? []).flatMap((terrace, index) => raiseTerrace(terrace, index, tiles, { toX, toZ }, fail)));
  const water: Box[] = [];

  // Ground and buildings, merging runs of identical tiles within a row.
  tiles.forEach((row, rowIndex) => {
    let start = 0;
    for (let col = 1; col <= row.length; col++) {
      const current = groundOf(row[start]!);
      const next = row[col];
      if (next && sameGround(groundOf(next), current)) continue;
      if (!current) {
        start = col;
        continue;
      }

      const x0 = toX(start);
      const x1 = toX(col);
      const z0 = toZ(rowIndex);
      const z1 = toZ(rowIndex + 1);
      const slab = (bottom: number, top: number): Box => ({
        center: { x: (x0 + x1) / 2, y: (bottom + top) / 2, z: (z0 + z1) / 2 },
        halfExtents: { x: (x1 - x0) / 2, y: (top - bottom) / 2, z: (z1 - z0) / 2 },
      });

      solids.push({ kind: current.kind, box: slab(GROUND_BOTTOM, current.top) });
      // A hospital's blocks are not solid through and through: its walls, floors and the like are added below.
      const hollow = current.on?.kind === 'hospital' && definition.hospitals?.length;
      if (current.on && !hollow) solids.push({ kind: current.on.kind, box: slab(current.top, current.on.top) });
      if (current.water) water.push(slab(current.top, WATER_LEVEL));
      start = col;
    }
  });

  solids.push(...shelfSolids(tiles, { toX, toZ }));
  solids.push(...pierSolids(tiles, { toX, toZ }));
  solids.push(...bridgeSolids(tiles, { toX, toZ }, fail));
  solids.push(...beachFences(tiles, { toX, toZ }));
  solids.push(...yardFences(tiles, { toX, toZ }));
  solids.push(...lawnFences(tiles, definition.concreteFences ?? [], { toX, toZ }));
  solids.push(...craneLegs(tiles, { toX, toZ }));

  const hills: Hill[] = (definition.hills ?? []).map(({ name, at, height, top, foot, lighthouse }) => ({
    name,
    centre: { x: toX(at.col), z: toZ(at.row) },
    base: SURFACE_TOP['deep-water'],
    height,
    top,
    foot,
    lighthouse: lighthouse ?? false,
  }));
  /** How high a hill's surface stands out of the water at `point`, if one does. */
  const hillTop = (point: GroundPoint) => {
    const heights = hills.map((hill) => hillHeight(hill, point) ?? -Infinity);
    const highest = Math.max(-Infinity, ...heights);
    return highest > WATER_LEVEL ? highest : undefined;
  };
  const tileUnder = ({ x, z }: GroundPoint) =>
    tiles[Math.floor((z - toZ(0)) / tileSize)]?.[Math.floor((x - toX(0)) / tileSize)];
  solids.push(...hills.filter(({ lighthouse }) => lighthouse).flatMap(lighthouseSolids));
  const ropeBridges: RopeBridge[] = (definition.ropeBridges ?? []).map(({ name, height, ...ends }) => {
    const [from, to] = [ends.from, ends.to].map((at) => ({ x: toX(at.col), z: toZ(at.row) })) as [GroundPoint, GroundPoint];
    const far = hillTop(to);
    if (far === undefined || Math.abs(far - height) > ROPE_BRIDGE_LANDING) {
      fail(`the rope bridge "${name}" must reach the ground at its far end, ${height} m up`);
    }
    const ground = ropeBridgeGround(from, to, height, (point) => {
      const tile = tileUnder(point);
      if (tile && 'surface' in tile && tile.surface === 'pier') return SURFACE_TOP.pier;
      const below = tile && groundOf(tile);
      if (!below || below.water || below.on) {
        return fail(`the stairs of the rope bridge "${name}" must come down onto open ground or a pier`);
      }
      return below.top;
    });
    return { name, from, to, height, ground };
  });
  solids.push(...ropeBridges.flatMap(ropeBridgeSolids));

  // The quays' edges, where the quay or the yard's concrete meets open water (not a pier).
  const tileAtGrid = (row: number, col: number) => tiles[row]?.[col];
  const quaysides = findQuaysides(
    tiles.length,
    columns,
    (row, col) => {
      const ground = tileAtGrid(row, col) && groundOf(tileAtGrid(row, col)!);
      return !!ground && !ground.water && !ground.on && (ground.kind === 'quay' || ground.kind === 'concrete');
    },
    (row, col) => {
      const tile = tileAtGrid(row, col);
      return !!tile && isWater(tile);
    },
    (row, col) => ({ x0: toX(col), z0: toZ(row), x1: toX(col + 1), z1: toZ(row + 1) }),
    (row, col) => groundOf(tileAtGrid(row, col)!)!.top,
  );

  // The rocks' ground, out into the water off them; level where a rope bridge's stairs come down onto it.
  const rects = (wanted: (tile: Tile) => boolean): Rect[] =>
    tiles.flatMap((row, rowIndex) =>
      row.flatMap((tile, col) => (wanted(tile) ? [{ x0: toX(col), z0: toZ(rowIndex), x1: toX(col + 1), z1: toZ(rowIndex + 1) }] : [])),
    );
  const isRock = (tile: Tile) => 'surface' in tile && tile.surface === 'rocks';
  const rock = rects(isRock);
  // A shore for each stretch of rock on its own: one over all of them would span the whole District.
  const rockyShores: RockyShore[] = stretchesOfRock(rock).map((stretch) =>
    rockyShore(
      stretch,
      rects(isWater),
      rects((tile) => !isRock(tile) && !isWater(tile)),
      ropeBridges.map((bridge) => {
        const { at, stairsFoot } = ropeBridgeShape(bridge);
        return { a: at(stairsFoot - 1.5, 0, 0), b: at(ROPE_BRIDGE.platform / 2, 0, 0), radius: ROPE_BRIDGE.platform / 2 + 0.8 };
      }),
    ),
  );

  // The cranes' middles: those abreast of a ship work it.
  const craneSites = tiles.flatMap((tileRow, row) => tileRow.flatMap((tile, col) => ('crane' in tile ? [{ x: toX(col + 0.5), z: toZ(row + 0.5) }] : [])));
  const ships: Ship[] = (definition.ships ?? []).map((ship) => {
    const moored = placeShip(ship, { x: toX(ship.at.col), z: toZ(ship.at.row) }, WATER_LEVEL);
    const placed = { ...moored, cranes: cranesWorking(moored, craneSites, CRANE_BOOM.out) };
    // Every tile under it must be open deep water: not shallows, nor a pier, nor land.
    const [west, east] = [placed.centre.x - ship.beam / 2, placed.centre.x + ship.beam / 2];
    const [north, south] = [placed.centre.z - ship.length / 2, placed.centre.z + ship.length / 2];
    /** From `from` to `to` in steps of under half a tile, both ends included. */
    const across = (from: number, to: number) => {
      const count = Math.ceil((to - from) / (tileSize / 2));
      return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
    };
    for (const z of across(north, south)) {
      for (const x of across(west, east)) {
        const tile = tileUnder({ x, z });
        if (!tile || !('surface' in tile) || tile.surface !== 'deep-water') fail(`the ship "${ship.name}" must lie in deep water`);
      }
    }
    return placed;
  });
  solids.push(...ships.flatMap((ship) => shipSolids(ship, WATER_LEVEL)));

  const homes = definition.home ? [placeDistrictHome(definition.home, tiles, { toX, toZ }, fail)] : [];
  solids.push(...homes.flatMap(homeSolids).map((box): Solid => ({ kind: 'home', box })));
  const clubs = definition.club ? [placeDistrictClub(definition.club, tiles, { toX, toZ }, fail)] : [];
  solids.push(...clubs.flatMap(clubSolids).map((box): Solid => ({ kind: 'club', box })));
  const malls = definition.mall ? [placeDistrictMall(definition.mall, tiles, { toX, toZ }, fail)] : [];
  solids.push(...malls.flatMap(mallSolids).map((box): Solid => ({ kind: 'mall', box })));
  const mansions = definition.mansion ? [placeDistrictMansion(definition.mansion, tiles, { toX, toZ }, fail)] : [];
  for (const mansion of mansions) {
    solids.push(...mansionSolids(mansion).map((box): Solid => ({ kind: 'mansion', box })));
    const { hedge, maze } = mansionParts(mansion);
    solids.push(...[...hedge, ...maze].map((box): Solid => ({ kind: 'hedge', box })));
  }
  const policeStations = definition.policeStation ? [placeDistrictPoliceStation(definition.policeStation, tiles, { toX, toZ }, fail)] : [];
  solids.push(...policeStations.flatMap(policeStationSolids));
  const townBuildings = (definition.townBuildings ?? []).map((town, index) => placeDistrictTownBuilding(town, index, tiles, { toX, toZ }, fail));
  solids.push(...townBuildings.flatMap(townBuildingSolids).map((box): Solid => ({ kind: 'town-building', box })));
  const groveBuildings = (definition.groveBuildings ?? []).map((building, index) => placeDistrictGroveBuilding(building, index, tiles, { toX, toZ }, fail));
  solids.push(...groveBuildings.flatMap(groveSolids));
  const militaryBases = definition.militaryBase ? [placeDistrictBase(definition.militaryBase, tiles, { toX, toZ }, fail)] : [];
  solids.push(...militaryBases.flatMap(({ solids }) => solids));
  const speedway = definition.speedway && placeDistrictSpeedway(definition.speedway, tiles, { toX, toZ }, fail);
  if (speedway) {
    solids.push(...speedway.buildings.flatMap(speedwayBuildingSolids).map((solid): Solid => ({ kind: 'speedway', ...solid })));
    solids.push(...speedway.barriers.map((barrier): Solid => ({ kind: 'race-barrier', ...barrierSolid(barrier) })));
  }
  const pylons = (definition.pylons ?? []).map(({ col, row }): GroundPoint => ({ x: toX(col), z: toZ(row) }));
  solids.push(...pylons.flatMap(pylonSolids).map((box): Solid => ({ kind: 'pylon', box })));
  const parkingGarages = definition.parkingGarage ? [placeDistrictParkingGarage(definition.parkingGarage, tiles, { toX, toZ }, fail)] : [];
  solids.push(...parkingGarages.flatMap(parkingGarageSolids));
  const parkingBays = (definition.parkingBays ?? []).flatMap((row, index) => placeParkingBays(row, index, tiles, { toX, toZ }, fail));

  const benches = (definition.benches ?? []).map((bench, index) => placeBench(bench, index, tiles, { toX, toZ }, fail));
  solids.push(...benches.flatMap(benchSolids));
  const flowerBeds = (definition.flowerBeds ?? []).map(({ from, to }, index): Box => {
    const [c0, c1, r0, r1] = [Math.min(from.col, to.col), Math.max(from.col, to.col), Math.min(from.row, to.row), Math.max(from.row, to.row)];
    const corners = [[r0, c0], [r0, c1 - 1e-6], [r1 - 1e-6, c0], [r1 - 1e-6, c1 - 1e-6]] as const;
    const grounds = corners.map(([r, c]) => {
      const tile = tiles[Math.floor(r)]?.[Math.floor(c)];
      const ground = tile && groundOf(tile);
      return ground && !ground.water && !ground.on && ground.kind !== 'road' ? ground.top : undefined;
    });
    if (grounds.some((top) => top === undefined) || new Set(grounds).size > 1) {
      fail(`flower bed ${index} must lie on open ground, all at one height, off the road`);
    }
    const bottom = grounds[0]!;
    const [x0, x1, z0, z1] = [toX(c0), toX(c1), toZ(r0), toZ(r1)];
    return {
      center: { x: (x0 + x1) / 2, y: bottom + FLOWER_BED.height / 2, z: (z0 + z1) / 2 },
      halfExtents: { x: (x1 - x0) / 2, y: FLOWER_BED.height / 2, z: (z1 - z0) / 2 },
    };
  });
  solids.push(...flowerBeds.flatMap(flowerBedSolids));
  const fountains = fountainBasins(tiles, { toX, toZ }, fail);
  solids.push(...fountains.flatMap(fountainSolids));
  const fenced = (definition.concreteFences ?? []).map((fence, index) => concreteFence(fence, index, tiles, { toX, toZ }, fail));
  solids.push(...fenced.flatMap(({ solids }) => solids));
  const woodenFenced = (definition.woodenFences ?? []).map((fence, index) =>
    concreteFence(fence, index, tiles, { toX, toZ }, fail, { kind: 'wooden-fence', ...WOODEN_FENCE }),
  );
  solids.push(...woodenFenced.flatMap(({ solids }) => solids));
  (definition.woodenFenceLines ?? []).forEach(({ row, from, to }, index) => {
    if (![row, from, to].every(Number.isInteger) || row < 1 || row >= rows.length || from < 0 || to > columns || to <= from) {
      fail(`wooden fence line ${index} must run along a tile edge inside the District`);
    }
    // Each tile's length of it stands on that tile's ground, just north of the edge.
    for (let col = from; col < to; col++) {
      const bottom = groundOf(tiles[row - 1]![col]!)?.top ?? 0;
      const [x0, x1, z] = [toX(col), toX(col + 1), toZ(row)];
      solids.push({
        kind: 'wooden-fence',
        box: {
          center: { x: (x0 + x1) / 2, y: bottom + WOODEN_FENCE.height / 2, z: z - WOODEN_FENCE.thickness / 2 },
          halfExtents: { x: (x1 - x0) / 2, y: WOODEN_FENCE.height / 2, z: WOODEN_FENCE.thickness / 2 },
        },
      });
    }
  });
  const hospitals = (definition.hospitals ?? []).map((hospital, index) => placeDistrictHospital(hospital, index, tiles, { toX, toZ }, fail));
  solids.push(...hospitals.flatMap(hospitalSolids));

  const fences = (definition.chainLinkFences ?? []).map((fence) => chainLinkFence(fence, tiles, { toX, toZ }, fail));
  const checkpoints = fences.flatMap(({ checkpoints }) => checkpoints);
  solids.push(...fences.flatMap(({ solids }) => solids));

  const landmarks = buildLandmarks(definition.landmarks, fail, (at) => {
    const tile = tiles[Math.floor(at.row)]?.[Math.floor(at.col)];
    return at.row < 0 || at.col < 0 ? undefined : tile;
  }, (at) => hillTop({ x: toX(at.col), z: toZ(at.row) }));
  /** How high a Landmark stands: on the ground, or on the level of the Parking Garage over it it says. */
  const landmarkTop = ({ name, at, level }: LandmarkDefinition, ground: number) => {
    if (!level) return ground;
    const [x, z] = [toX(at.col), toZ(at.row)];
    const top = parkingGarages.map((garage) => garageLevelTop(garage, x, z, level)).find((top) => top !== undefined);
    return top ?? fail(`Landmark "${name}" must stand on level ${level} of a Parking Garage`);
  };
  const placeLandmark = (landmark: LandmarkDefinition, top: number): Landmark => ({
    name: landmark.name,
    kind: landmark.kind,
    position: { x: toX(landmark.at.col), y: landmarkTop(landmark, top), z: toZ(landmark.at.row) },
    ...(landmark.prop && { prop: landmark.prop }),
    ...(landmark.vehicle && { vehicle: landmark.vehicle, heading: HEADINGS[landmark.facing ?? 'north'] }),
    ...((landmark.kind === 'player-respawn' || landmark.kind === 'player-busted') && { heading: HEADINGS[landmark.facing!] }),
    ...(landmark.kind === 'player-start' && { heading: HEADINGS[landmark.facing ?? 'north'] }),
    ...(landmark.label !== undefined && { label: landmark.label }),
    ...(landmark.pickup && { pickup: landmark.pickup }),
  });

  const layout = {
    name: definition.name,
    width,
    depth,
    centre,
    solids,
    water,
    waterLevel: WATER_LEVEL,
    landmarks: landmarks.map(({ landmark, top }) => placeLandmark(landmark, top)),
    hills,
    ropeBridges,
    rockyShores,
    quaysides,
    ships,
    checkpoints,
    benches,
    flowerBeds,
    fountains,
    hospitals,
    grounds: fenced.map(({ area }) => area),
    homes,
    clubs,
    malls,
    mansions,
    policeStations,
    townBuildings,
    groveBuildings,
    militaryBases: militaryBases.map(({ base }) => base),
    ...(speedway && { speedway }),
    pylons,
    parkingGarages,
    parkingBays,
    grid: {
      tileSize,
      columns,
      rows: rows.length,
      kinds: tiles.map((row) => row.map(tileKind)),
      lifts: tiles.map((row) => row.map((tile) => ('lift' in tile ? (tile.lift ?? 0) : 0))),
    },
  };
  // Nothing grows in a guard booth, by a barrier's post or on a bench; the boulders set by hand go where they are put.
  const inTheWay = [
    ...checkpoints.flatMap(({ post, booth }) => [post, booth]),
    ...benches.flatMap((bench) => benchSolids(bench).map(({ box }) => box)),
    ...flowerBeds,
    ...solids.filter(({ kind }) => kind === 'terrace-steps' || kind === 'hospital-canopy').map(({ box }) => box),
    ...homes.flatMap(({ house, garage }) => [house, garage]),
    ...clubs.map(({ building }) => building),
    ...malls.flatMap((mall) => [mall.building, ...mallParts(mall).bollards]),
    ...townBuildings.map(({ building }) => building),
    // Nor before a House Lot's drive or its path.
    ...groveBuildings.flatMap((lot) => waysOut(lot, FIXTURE_CLEARANCE - WAY_OUT_CLEARANCE)),
    ...solids.filter(({ kind }) => kind === 'house' || kind === 'garden').map(({ box }) => box),
    // Nothing of the street's stands in a Police Station's grounds.
    ...policeStations.map(({ grounds: { west, east, north, south } }) => ({
      center: { x: (west + east) / 2, y: 0, z: (north + south) / 2 },
      halfExtents: { x: (east - west) / 2, y: 50, z: (south - north) / 2 },
    })),
    ...parkingGarages.map(({ west, east, north, south, levels }) => ({
      center: { x: (west + east) / 2, y: levels[levels.length - 1]! / 2, z: (north + south) / 2 },
      halfExtents: { x: (east - west) / 2, y: levels[levels.length - 1]! / 2, z: (south - north) / 2 },
    })),
  ];
  // Inside a concrete fence only the trees set by hand grow.
  const inGrounds = (point: GroundPoint) => [...fenced.map(({ area }) => area), ...militaryBases.map(({ base }) => base.area)].some((area) => inArea(area, point));
  /** On the Speedway's track, by it, or by one of its buildings: nothing of the City's own grows there. */
  const atSpeedway = (point: GroundPoint) =>
    speedway !== undefined &&
    (Math.abs(onTrack(speedway.track, point).left) < SPEEDWAY_CLEAR.track || speedway.buildings.some((building) => inArea(speedwayFootprint(building), point, building.design === 'big-screen' ? SPEEDWAY_CLEAR.screen : SPEEDWAY_CLEAR.building)));
  const fixtures = placeFixtures(layout).filter(
    ({ kind, position }) =>
      !atSpeedway(position) &&
      inTheWay.every((box) => !nearBox(box, position, FIXTURE_CLEARANCE)) && !((PALM_KINDS as readonly string[]).includes(kind) && inGrounds(position)),
  );
  const trees = (definition.trees ?? []).map(({ at, scale }, index): Fixture => {
    const tile = tiles[Math.floor(at.row)]?.[Math.floor(at.col)];
    const ground = tile && groundOf(tile);
    if (!ground || ground.on || ground.water || (ground.kind !== 'park' && ground.kind !== 'lawn')) return fail(`tree ${index} must stand on a park or a lawn`);
    const yaw = ((at.col * 5.7 + at.row * 2.3) % 1) * Math.PI * 2;
    return { kind: 'shade-tree', position: { x: toX(at.col), y: ground.top, z: toZ(at.row) }, yaw, tilt: 0, scale };
  });
  const palms = groveBuildings.flatMap((lot) => gardenPalms(lot).map((at): Fixture => gardenPalm({ ...at, y: lot.centre.y })));
  const boulders = (definition.boulders ?? []).map(({ at, scale, sunk = 0 }, index): Fixture => {
    const tile = tiles[Math.floor(at.row)]?.[Math.floor(at.col)];
    const ground = tile && groundOf(tile);
    if (!ground || ground.on || 'bridge' in tile!) return fail(`boulder ${index} must stand on open ground or in the water`);
    // Turned its own way, the same every time.
    const yaw = ((at.col * 7.3 + at.row * 3.1) % 1) * Math.PI * 2;
    return { kind: 'boulder', position: { x: toX(at.col), y: ground.top - sunk, z: toZ(at.row) }, yaw, tilt: 0, scale };
  });
  // Bollards along the quays' edges, clear of the cranes' legs, the piers, the boulders and the Landmarks.
  const { clear } = BOLLARD;
  const cranes = solids.filter(({ kind }) => kind === 'crane').map(({ box }) => box);
  const piers = tiles.flatMap((row, r) =>
    row.flatMap((tile, c): Box[] =>
      'surface' in tile && tile.surface === 'pier'
        ? [{ center: { x: (toX(c) + toX(c + 1)) / 2, y: 0, z: (toZ(r) + toZ(r + 1)) / 2 }, halfExtents: { x: tileSize / 2, y: 0, z: tileSize / 2 } }]
        : [],
    ),
  );
  const standing = [...fixtures, ...boulders, ...trees].map(({ position }) => position);
  const bollards = bollardFeet(
    quaysides,
    (point) =>
      [...cranes, ...piers].some((box) => nearBox(box, point, clear)) ||
      [...standing, ...layout.landmarks.map(({ position }) => position)].some((at) => groundDistance(at, { ...point, y: 0 }) < clear),
  );
  solids.push(...bollards.map((foot): Solid => ({ kind: 'bollard', box: bollardBox(foot) })));
  return { ...layout, fixtures: [...fixtures, ...boulders, ...trees, ...palms] };
}

/**
 * A concrete fence (or a Wooden Fence, as `build` says) round a block of tiles, along its edge just inside it: a run of
 * solid panels along each side, open wherever the tile inside is a road or a path (a sidewalk). Gives its solids and
 * the area it closes in.
 */
function concreteFence(
  { from, to }: NonNullable<DistrictDefinition['concreteFences']>[number],
  index: number,
  tiles: Tile[][],
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
  fail: (problem: string) => never,
  build: { kind: 'concrete-fence' | 'wooden-fence' | 'chain-link-fence'; height: number; thickness: number } = { kind: 'concrete-fence', ...CONCRETE_FENCE },
): { solids: Solid[]; area: { west: number; east: number; north: number; south: number } } {
  const [c0, c1, r0, r1] = [Math.min(from.col, to.col), Math.max(from.col, to.col), Math.min(from.row, to.row), Math.max(from.row, to.row)];
  if (![c0, c1, r0, r1].every(Number.isInteger) || c0 < 0 || r0 < 0 || c1 > (tiles[0]?.length ?? 0) || r1 > tiles.length || c1 - c0 < 2 || r1 - r0 < 2) {
    fail(`${build.kind} ${index} must run round whole tiles inside the District`);
  }
  const { height, thickness } = build;
  const isWay = (row: number, col: number) => {
    const tile = tiles[row]![col]!;
    return 'surface' in tile && (tile.surface === 'road' || tile.surface === 'sidewalk');
  };
  const solids: Solid[] = [];
  /** One side: the tiles along it (inside), and how a run of them from `a` to `b` (tile units along it) becomes a box. */
  const side = (count: number, tileAt: (i: number) => [number, number], box: (a: number, b: number) => Box) => {
    let start: number | undefined;
    for (let i = 0; i <= count; i++) {
      const open = i === count || isWay(...tileAt(i));
      if (!open && start === undefined) start = i;
      if (open && start !== undefined) {
        solids.push({ kind: build.kind, box: box(start, i) });
        start = undefined;
      }
    }
  };
  const bottomAt = (row: number, col: number) => groundOf(tiles[row]![col]!)?.top ?? 0;
  const panel = (x0: number, x1: number, z0: number, z1: number, bottom: number): Box => ({
    center: { x: (x0 + x1) / 2, y: bottom + height / 2, z: (z0 + z1) / 2 },
    halfExtents: { x: (x1 - x0) / 2, y: height / 2, z: (z1 - z0) / 2 },
  });
  const [west, east, north, south] = [toX(c0), toX(c1), toZ(r0), toZ(r1)];
  // North and south sides run the whole width; west and east between them.
  side(c1 - c0, (i) => [r0, c0 + i], (a, b) => panel(toX(c0 + a), toX(c0 + b), north, north + thickness, bottomAt(r0, c0 + a)));
  side(c1 - c0, (i) => [r1 - 1, c0 + i], (a, b) => panel(toX(c0 + a), toX(c0 + b), south - thickness, south, bottomAt(r1 - 1, c0 + a)));
  side(r1 - r0, (i) => [r0 + i, c0], (a, b) =>
    panel(west, west + thickness, Math.max(north + thickness, toZ(r0 + a)), Math.min(south - thickness, toZ(r0 + b)), bottomAt(r0 + a, c0)),
  );
  side(r1 - r0, (i) => [r0 + i, c1 - 1], (a, b) =>
    panel(east - thickness, east, Math.max(north + thickness, toZ(r0 + a)), Math.min(south - thickness, toZ(r0 + b)), bottomAt(r0 + a, c1 - 1)),
  );
  return { solids, area: { west, east, north, south } };
}

/**
 * A hospital: its blocks of hospital tiles, its two entrances, each on a wall of a block that faces open ground, and
 * the passage through it: road, a block along each side of it, all of them one height, its roof that height; laid out
 * inside as HOSPITAL has it.
 */
function placeDistrictHospital(
  { main, emergency, passage }: NonNullable<DistrictDefinition['hospitals']>[number],
  index: number,
  tiles: Tile[][],
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
  fail: (problem: string) => never,
): Hospital {
  const heightAt = (row: number, col: number) => {
    const tile = tiles[row]?.[col];
    return tile && 'block' in tile && tile.block === 'hospital' ? tile.building : undefined;
  };
  // Its blocks: hospital tiles joined to their neighbours of the same height, each a rectangle.
  const seen = new Set<string>();
  const blocks: Box[] = [];
  tiles.forEach((tileRow, row) =>
    tileRow.forEach((_, col) => {
      const height = heightAt(row, col);
      if (height === undefined || seen.has(`${row},${col}`)) return;
      const part: [number, number][] = [];
      const queue: [number, number][] = [[row, col]];
      while (queue.length > 0) {
        const [r, c] = queue.pop()!;
        if (seen.has(`${r},${c}`) || heightAt(r, c) !== height) continue;
        seen.add(`${r},${c}`);
        part.push([r, c]);
        queue.push([r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]);
      }
      const [r0, r1] = [Math.min(...part.map(([r]) => r)), Math.max(...part.map(([r]) => r)) + 1];
      const [c0, c1] = [Math.min(...part.map(([, c]) => c)), Math.max(...part.map(([, c]) => c)) + 1];
      if (part.length !== (r1 - r0) * (c1 - c0)) fail(`hospital ${index}'s block at row ${row}, column ${col} must be a rectangle of tiles`);
      const [x0, x1, z0, z1] = [toX(c0), toX(c1), toZ(r0), toZ(r1)];
      blocks.push({
        center: { x: (x0 + x1) / 2, y: height / 2, z: (z0 + z1) / 2 },
        halfExtents: { x: (x1 - x0) / 2, y: height / 2, z: (z1 - z0) / 2 },
      });
    }),
  );
  if (blocks.length === 0) fail(`hospital ${index} needs a block of hospital tiles`);
  blocks.sort((a, b) => b.halfExtents.y - a.halfExtents.y);

  const doorway = ({ at, facing }: DoorwayDefinition, which: string): Doorway => {
    const heading = HEADINGS[facing];
    const out = { col: -Math.sin(heading), row: -Math.cos(heading) };
    const inside = heightAt(Math.floor(at.row - out.row * 0.5), Math.floor(at.col - out.col * 0.5));
    const outside = tiles[Math.floor(at.row + out.row * 0.5)]?.[Math.floor(at.col + out.col * 0.5)];
    const ground = outside && groundOf(outside);
    const onWall = Math.abs(out.col) > 0.5 ? Number.isInteger(at.col) : Number.isInteger(at.row);
    if (!onWall || inside === undefined || !ground || ground.on || ground.water) {
      fail(`hospital ${index}'s ${which} must be on its wall, facing open ground`);
    }
    return { at: { x: toX(at.col), y: ground!.top, z: toZ(at.row) }, heading };
  };

  // The passage: road all along, a block of one height along both its long sides.
  const [c0, c1, r0, r1] = [Math.min(passage.from.col, passage.to.col), Math.max(passage.from.col, passage.to.col), Math.min(passage.from.row, passage.to.row), Math.max(passage.from.row, passage.to.row)];
  const roads: boolean[] = [];
  for (let row = r0; row < r1; row++) {
    for (let col = c0; col < c1; col++) {
      const tile = tiles[row]?.[col];
      roads.push(!!tile && 'surface' in tile && tile.surface === 'road');
    }
  }
  const alongX = c1 - c0 >= r1 - r0;
  const sides: (number | undefined)[] = [];
  for (let i = alongX ? c0 : r0; i < (alongX ? c1 : r1); i++) {
    sides.push(...(alongX ? [heightAt(r0 - 1, i), heightAt(r1, i)] : [heightAt(i, c0 - 1), heightAt(i, c1)]));
  }
  const roof = sides[0];
  if (![c0, c1, r0, r1].every(Number.isInteger) || roads.length === 0 || roads.some((road) => !road) || roof === undefined || sides.some((height) => height !== roof)) {
    fail(`hospital ${index}'s passage must be road, with one block of the hospital along each side of it, all one height`);
  }
  const [x0, x1, z0, z1] = [toX(c0), toX(c1), toZ(r0), toZ(r1)];
  const floor = SURFACE_TOP.road;
  const ceiling = roof! - HOSPITAL.passageRoof;
  return placeHospital(
    {
      blocks,
      main: doorway(main, 'main entrance'),
      emergency: doorway(emergency, 'emergency entrance'),
      passage: {
        center: { x: (x0 + x1) / 2, y: (floor + ceiling) / 2, z: (z0 + z1) / 2 },
        halfExtents: { x: (x1 - x0) / 2, y: (ceiling - floor) / 2, z: (z1 - z0) / 2 },
      },
    },
    (problem) => fail(`hospital ${index} ${problem}`),
  );
}

/**
 * Where a building (`what`: the Home, the Club, a Town Building) stands on its tiles, from `from` to `to`: whole ones
 * inside the District, of open dry ground off the road, all at one height; its sides (m) and that height.
 */
function openGround(
  what: string,
  { from, to }: { from: { col: number; row: number }; to: { col: number; row: number } },
  tiles: Tile[][],
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
  fail: (problem: string) => never,
) {
  const [c0, c1, r0, r1] = [Math.min(from.col, to.col), Math.max(from.col, to.col), Math.min(from.row, to.row), Math.max(from.row, to.row)];
  const columns = tiles[0]?.length ?? 0;
  if (![c0, c1, r0, r1].every(Number.isInteger) || c0 < 0 || r0 < 0 || c1 > columns || r1 > tiles.length || c0 === c1 || r0 === r1) {
    fail(`the ${what} must stand on whole tiles inside the District`);
  }
  const tops = new Set<number>();
  for (let row = r0; row < r1; row++) {
    for (let col = c0; col < c1; col++) {
      const ground = groundOf(tiles[row]![col]!);
      if (!ground || ground.water || ground.on || ground.kind === 'road') fail(`the ${what} must stand on open ground, off the road`);
      tops.add(ground!.top);
    }
  }
  if (tops.size > 1) fail(`the ${what} must stand on ground all at one height`);
  return { west: toX(c0), east: toX(c1), north: toZ(r0), south: toZ(r1), floor: [...tops][0]! };
}

/** The Mall on its tiles (see openGround), as big as MALL has it. */
function placeDistrictMall(definition: MallDefinition, tiles: Tile[][], at: { toX: (col: number) => number; toZ: (row: number) => number }, fail: (problem: string) => never): Mall {
  const { west, east, north, south, floor } = openGround('Mall', definition, tiles, at, fail);
  if (Math.abs(east - west - MALL.width) > 1e-6 || Math.abs(south - north - MALL.depth) > 1e-6) fail(`the Mall must stand on ${MALL.width} × ${MALL.depth} m`);
  return placeMall(west, east, north, south, floor);
}

/** The Home on its tiles (see openGround). */
function placeDistrictHome(definition: HomeDefinition, tiles: Tile[][], at: { toX: (col: number) => number; toZ: (row: number) => number }, fail: (problem: string) => never): Home {
  const { west, east, north, south, floor } = openGround('Home', definition, tiles, at, fail);
  return placeHome(west, east, north, south, floor);
}

/** A Town Building on its tiles (see openGround), as big as its design's footprint turned to its facing. */
function placeDistrictTownBuilding(
  definition: TownBuildingDefinition,
  index: number,
  tiles: Tile[][],
  at: { toX: (col: number) => number; toZ: (row: number) => number },
  fail: (problem: string) => never,
): TownBuilding {
  const what = `Town Building ${index} (${definition.design})`;
  const { west, east, north, south, floor } = openGround(what, definition, tiles, at, fail);
  const footprint = townBuildingFootprint(definition.design, definition.facing);
  if (Math.abs(east - west - footprint.x) > EPSILON || Math.abs(south - north - footprint.z) > EPSILON) {
    fail(`the ${what} must stand on ${footprint.x} × ${footprint.z} m facing ${definition.facing}`);
  }
  return placeTownBuilding(definition.design, definition.facing, west, east, north, south, floor);
}

/**
 * One of Palm Grove's buildings: a House Lot on whole tiles, its pool on pool tiles and all the rest of it on lawn; a
 * gazebo or a playground on open ground off the road; a boat on deep water, all of it.
 */
function placeDistrictGroveBuilding(
  definition: GroveBuildingDefinition,
  index: number,
  tiles: Tile[][],
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
  fail: (problem: string) => never,
): GroveBuilding {
  const { design, at } = definition;
  const what = `the ${design} (${index})`;
  if (!isBoat(definition) && !isHouseLot({ design })) return openFloor(tiles, { toX, toZ }, fail).stand(what, at, (floor) => placeGroveBuilding(definition, floor), groveFootprint);
  const boat = isBoat(definition);
  const placed = placeGroveBuilding(definition, { x: toX(at.col), y: boat ? WATER_LEVEL : SURFACE_TOP.lawn, z: toZ(at.row) });
  const size = toX(1) - toX(0);
  const { west, east, north, south } = groveFootprint(placed);
  const [c0, c1, r0, r1] = [(west - toX(0)) / size, (east - toX(0)) / size, (north - toZ(0)) / size, (south - toZ(0)) / size];
  if (!boat && [c0, c1, r0, r1].some((edge) => Math.abs(edge - Math.round(edge)) > EPSILON)) fail(`${what} must stand on whole tiles`);
  for (let row = Math.floor(r0 + EPSILON); row < r1 - EPSILON; row++) {
    for (let col = Math.floor(c0 + EPSILON); col < c1 - EPSILON; col++) {
      const tile = tiles[row]?.[col];
      const wanted = boat ? 'deep-water' : inPool(placed, { x: toX(col + 0.5), z: toZ(row + 0.5) }) ? 'pool' : 'lawn';
      if (!tile || !('surface' in tile) || tile.surface !== wanted) fail(`${what} must have ${wanted} at row ${row}, column ${col}`);
    }
  }
  return placed;
}

/** The Club on its tiles (see openGround). */
function placeDistrictClub(definition: ClubDefinition, tiles: Tile[][], at: { toX: (col: number) => number; toZ: (row: number) => number }, fail: (problem: string) => never): Club {
  const { west, east, north, south, floor } = openGround('Club', definition, tiles, at, fail);
  return placeClub(west, east, north, south, floor);
}

/**
 * The Mansion on its tiles: its grounds whole tiles inside the District, its house and garage on paving (plaza), its pool
 * on pool tiles exactly, all of them; nothing of it on the road or in water.
 */
function placeDistrictMansion(
  definition: MansionDefinition,
  tiles: Tile[][],
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
  fail: (problem: string) => never,
): Mansion {
  const { from, to } = definition;
  const [c0, c1, r0, r1] = [Math.min(from.col, to.col), Math.max(from.col, to.col), Math.min(from.row, to.row), Math.max(from.row, to.row)];
  if (![c0, c1, r0, r1].every(Number.isInteger) || c0 < 0 || r0 < 0 || c1 > (tiles[0]?.length ?? 0) || r1 > tiles.length) {
    fail('the Mansion must stand on whole tiles inside the District');
  }
  const tileSize = toX(1) - toX(0);
  const kindAt = (x: number, z: number) => {
    const tile = tiles[r0 + Math.floor(z / tileSize)]?.[c0 + Math.floor(x / tileSize)];
    return tile && 'surface' in tile ? tile.surface : undefined;
  };
  for (let z = tileSize / 2; z < (r1 - r0) * tileSize; z += tileSize) {
    for (let x = tileSize / 2; x < (c1 - c0) * tileSize; x += tileSize) {
      const kind = kindAt(x, z);
      const inside = (area: { west: number; east: number; north: number; south: number }) => x > area.west && x < area.east && z > area.north && z < area.south;
      const { pool, house, garage } = MANSION;
      if (kind === undefined || kind === 'road' || kind === 'shallow-water' || kind === 'deep-water') fail("the Mansion's grounds must be open ground, off the road");
      if ((kind === 'pool') !== inside(pool)) fail("the Mansion's pool must lie on pool tiles, and only there");
      if ((inside(house) || inside(garage)) && kind !== 'plaza') fail("the Mansion's house and garage must stand on paving");
    }
  }
  return placeMansion(toX(c0), toX(c1), toZ(r0), toZ(r1), SURFACE_TOP.plaza, SURFACE_TOP.pool);
}

/** The Police Station on its tiles (see openGround). */
function placeDistrictPoliceStation(
  definition: PoliceStationDefinition,
  tiles: Tile[][],
  at: { toX: (col: number) => number; toZ: (row: number) => number },
  fail: (problem: string) => never,
): PoliceStation {
  const { west, east, north, south, floor } = openGround('Police Station', definition, tiles, at, fail);
  return placePoliceStation(west, east, north, south, floor);
}

/** The open ground of `tiles` for things to stand on: how high it is at a point; and a thing stood there, on ground all at one height under all of it. */
function openFloor(tiles: Tile[][], { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number }, fail: (problem: string) => never) {
  /** The ground at a point (tile units): open ground, how high; none (water, something standing), undefined. */
  const floorAt = (col: number, row: number) => {
    const tile = tiles[Math.floor(row)]?.[Math.floor(col)];
    const ground = tile && groundOf(tile);
    return ground && !ground.water && !ground.on ? ground : undefined;
  };
  const size = toX(1) - toX(0);
  const stand = <T>(what: string, at: { col: number; row: number }, place: (floor: Vec3) => T, footprint: (placed: T) => Area): T => {
    const floor = floorAt(at.col, at.row) ?? fail(`${what} must stand on open ground`);
    const placed = place({ x: toX(at.col), y: floor.top, z: toZ(at.row) });
    const { west, east, north, south } = footprint(placed);
    const [c0, c1, r0, r1] = [(west - toX(0)) / size, (east - toX(0)) / size, (north - toZ(0)) / size, (south - toZ(0)) / size];
    for (let row = Math.floor(r0 + EPSILON); row < r1 - EPSILON; row++) {
      for (let col = Math.floor(c0 + EPSILON); col < c1 - EPSILON; col++) {
        const under = floorAt(col, row);
        if (!under || under.kind === 'road' || under.top !== floor.top) fail(`${what} must stand on open ground all at one height, off the road (row ${row}, column ${col})`);
      }
    }
    return placed;
  };
  return { floorAt, stand };
}

/**
 * The Speedway in `tiles`: its track laid over open ground at 0 m, all of it as far out as its Barriers; its Barriers,
 * its starting grid; and its buildings, each on open ground all at one height.
 */
function placeDistrictSpeedway(
  { name, track: { corners, width }, line, barriers, buildings }: SpeedwayDefinition,
  tiles: Tile[][],
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
  fail: (problem: string) => never,
): Speedway {
  const point = ({ col, row }: { col: number; row: number }): GroundPoint => ({ x: toX(col), z: toZ(row) });
  const track = layTrack(corners.map(({ radius, ...at }) => ({ ...point(at), radius })), width, point(line), fail);
  const { floorAt, stand } = openFloor(tiles, { toX, toZ }, fail);
  const size = toX(1) - toX(0);
  for (const { x, z, dx, dz } of track.points) {
    for (const left of [-barriers.off, 0, barriers.off]) {
      const [col, row] = [(x + dz * left - toX(0)) / size, (z - dx * left - toZ(0)) / size];
      const ground = floorAt(col, row);
      if (!ground || ground.top !== 0) fail(`the track of the Speedway must lie on open ground at 0 m, out to its Barriers (row ${Math.floor(row)}, column ${Math.floor(col)})`);
    }
  }
  const stretch = <T extends { side: 'left' | 'right'; from: { col: number; row: number }; to: { col: number; row: number } }>(given: T) => {
    const [from, to] = [onTrack(track, point(given.from)).along, onTrack(track, point(given.to)).along];
    return { given, has: (along: number, side: 'left' | 'right') => side === given.side && (from <= to ? along >= from && along <= to : along >= from || along <= to) };
  };
  const openings = barriers.openings.map(stretch);
  const nearer = barriers.nearer.map(stretch);
  const laid = layBarriers(track, (along, side) =>
    openings.some(({ has }) => has(along, side)) ? undefined : (nearer.find(({ has }) => has(along, side))?.given.off ?? barriers.off),
  );
  const [xs, zs] = [track.points.map(({ x }) => x), track.points.map(({ z }) => z)];
  return {
    name,
    track,
    barriers: laid,
    grid: layGrid(track),
    buildings: buildings.map(({ design, at, facing }, index) =>
      stand(`the ${design} (${index}) of the Speedway`, at, (floor) => placeSpeedwayBuilding(design, facing, floor), speedwayFootprint),
    ),
    area: { west: Math.min(...xs) - barriers.off, east: Math.max(...xs) + barriers.off, north: Math.min(...zs) - barriers.off, south: Math.max(...zs) + barriers.off },
  };
}

/**
 * The Military Base in `tiles`, and what of it is solid: its chain-link fence just inside the block it runs round, open
 * where a road comes in, and all that stands in it, each on open ground all at one height; its garrison on their beats.
 */
function placeDistrictBase(
  { fence, buildings, runway, sentries }: MilitaryBaseDefinition,
  tiles: Tile[][],
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
  fail: (problem: string) => never,
): { base: MilitaryBase; solids: Solid[] } {
  const fenced = concreteFence(fence, 0, tiles, { toX, toZ }, fail, { kind: 'chain-link-fence', ...CHAIN_LINK_FENCE });
  const { floorAt, stand } = openFloor(tiles, { toX, toZ }, fail);
  const placed = buildings.map(({ design, at, facing }, index) =>
    stand(`the ${design} (${index}) of the Military Base`, at, (floor) => placeBaseBuilding(design, facing, floor), baseFootprint),
  );
  const area = (from: { col: number; row: number }, to: { col: number; row: number }) => ({
    west: toX(Math.min(from.col, to.col)),
    east: toX(Math.max(from.col, to.col)),
    north: toZ(Math.min(from.row, to.row)),
    south: toZ(Math.max(from.row, to.row)),
  });
  return {
    base: {
      area: fenced.area,
      buildings: placed,
      runway: area(runway.from, runway.to),
      sentries: sentries.map(({ at, facing, beat }, index) => ({
        beat: [at, ...(beat ?? [])].map(({ col, row }) => {
          const floor = floorAt(col, row) ?? fail(`sentry ${index} of the Military Base must keep to open ground`);
          return { x: toX(col), y: floor.top, z: toZ(row) };
        }),
        facing: HEADINGS[facing ?? 'south'],
      })),
    },
    solids: [...fenced.solids, ...placed.flatMap(baseBuildingSolids).map((box): Solid => ({ kind: 'military-base', box }))],
  };
}

/** A row of bays on a parking lot (see DistrictDefinition.parkingBays): every one of them all on parking lot. */
function placeParkingBays(
  { from, to, facing }: NonNullable<DistrictDefinition['parkingBays']>[number],
  index: number,
  tiles: Tile[][],
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
  fail: (message: string) => never,
): ParkingBay[] {
  const acrossX = facing === 'north' || facing === 'south';
  if (acrossX ? from.row !== to.row : from.col !== to.col) fail(`parking bay row ${index} must run straight across the way its bays face`);
  const [a, b] = acrossX ? [toX(from.col), toX(to.col)] : [toZ(from.row), toZ(to.row)];
  const [start, end] = [Math.min(a, b), Math.max(a, b)];
  const count = Math.floor((end - start) / PARKING_BAY.width + 1e-9);
  if (count < 1) fail(`parking bay row ${index} is too short for a bay`);
  const first = (start + end) / 2 - ((count - 1) * PARKING_BAY.width) / 2;
  const line = acrossX ? toZ(from.row) : toX(from.col);
  const tileSize = toX(1) - toX(0);
  const tileAt = (x: number, z: number) => tiles[Math.floor((z - toZ(0)) / tileSize)]?.[Math.floor((x - toX(0)) / tileSize)];
  return Array.from({ length: count }, (_, i) => {
    const along = first + i * PARKING_BAY.width;
    const [x, z] = acrossX ? [along, line] : [line, along];
    const [halfX, halfZ] = acrossX ? [PARKING_BAY.width / 2, PARKING_BAY.length / 2] : [PARKING_BAY.length / 2, PARKING_BAY.width / 2];
    for (const [dx, dz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const) {
      const tile = tileAt(x + dx * (halfX - 0.01), z + dz * (halfZ - 0.01));
      if (!tile || !('surface' in tile) || tile.surface !== 'parking-lot') fail(`parking bay row ${index} must lie all on parking lot`);
    }
    return { position: { x, y: SURFACE_TOP['parking-lot'], z }, heading: HEADINGS[facing] };
  });
}

/** The Parking Garage over the parking lot from `from` to `to`: on whole tiles of parking lot, all at one height. */
function placeDistrictParkingGarage(
  { from, to }: ParkingGarageDefinition,
  tiles: Tile[][],
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
  fail: (problem: string) => never,
): ParkingGarage {
  const [c0, c1, r0, r1] = [Math.min(from.col, to.col), Math.max(from.col, to.col), Math.min(from.row, to.row), Math.max(from.row, to.row)];
  const columns = tiles[0]?.length ?? 0;
  if (![c0, c1, r0, r1].every(Number.isInteger) || c0 < 0 || r0 < 0 || c1 > columns || r1 > tiles.length || c0 === c1 || r0 === r1) {
    fail('the Parking Garage must stand on whole tiles inside the District');
  }
  for (let row = r0; row < r1; row++) {
    for (let col = c0; col < c1; col++) {
      const tile = tiles[row]![col]!;
      if (!('surface' in tile) || tile.surface !== 'parking-lot' || tile.lift) fail('the Parking Garage must stand on its parking lot, all of it level');
    }
  }
  return placeParkingGarage(toX(c0), toX(c1), toZ(r0), toZ(r1), SURFACE_TOP['parking-lot']);
}

/** All a Parking Garage's solids (see parkingGarageParts). */
export function parkingGarageSolids(garage: ParkingGarage): Solid[] {
  const { ramps, railings, ...boxes } = parkingGarageParts(garage);
  return [
    ...Object.values(boxes).flat().map((box): Solid => ({ kind: 'parking-garage', box })),
    ...[...ramps, ...railings].map(({ box, rotation }): Solid => ({ kind: 'parking-garage', box, rotation })),
  ];
}

/** A Police Station's solids: the building with all in it and before it (see policeStationParts), the Metal Fence round its grounds. */
function policeStationSolids(station: PoliceStation): Solid[] {
  const { fence, ...building } = policeStationParts(station);
  return [...Object.values(building).flat().map((box): Solid => ({ kind: 'police-station', box })), ...fence.map((box): Solid => ({ kind: 'metal-fence', box }))];
}

/** All a hospital's solids (see hospitalParts): the canopy over its main entrance and the roof over its passage apart. */
function hospitalSolids(hospital: Hospital): Solid[] {
  const { canopy, passageRoof, ...building } = hospitalParts(hospital);
  return [
    ...Object.values(building).flat().map((box): Solid => ({ kind: 'hospital', box })),
    ...[...canopy, ...passageRoof].map((box): Solid => ({ kind: 'hospital-canopy', box })),
  ];
}

/**
 * A Bench on a plaza (or other open ground) at its place, turned its way, with its bin beside the end of its seat on
 * the sitter's left.
 */
function placeBench(
  { at, facing }: BenchDefinition,
  index: number,
  tiles: Tile[][],
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
  fail: (problem: string) => never,
): Bench {
  const tile = tiles[Math.floor(at.row)]?.[Math.floor(at.col)];
  const ground = tile && groundOf(tile);
  if (!ground || ground.water || ground.on || ground.kind === 'road' || !('surface' in tile!)) {
    fail(`bench ${index} must stand on open ground, off the road`);
  }
  const heading = HEADINGS[facing];
  const foot = { x: toX(at.col), y: ground!.top, z: toZ(at.row) };
  // Facing -Z at heading 0, the sitter's left is -X; turned by the heading (positive turns left).
  const left = { x: -Math.cos(heading), z: Math.sin(heading) };
  const out = BENCH.length / 2 + BIN.gap + BIN.radius;
  return { at: foot, heading, bin: { x: foot.x + left.x * out, y: foot.y, z: foot.z + left.z * out } };
}

/**
 * Raises a terrace's tiles (marking each with its lift) and lays its steps on the ground round it: bands, each a tread
 * deep and a rise higher than the one outside it, the topmost a rise under the terrace.
 */
function raiseTerrace(
  { from, to, steps }: NonNullable<DistrictDefinition['terraces']>[number],
  index: number,
  tiles: Tile[][],
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
  fail: (problem: string) => never,
): Solid[] {
  const { rise, tread } = TERRACE;
  const [c0, c1, r0, r1] = [Math.min(from.col, to.col), Math.max(from.col, to.col), Math.min(from.row, to.row), Math.max(from.row, to.row)];
  const columns = tiles[0]?.length ?? 0;
  if (![c0, c1, r0, r1].every(Number.isInteger) || c0 < 1 || r0 < 1 || c1 >= columns || r1 >= tiles.length || c0 === c1 || r0 === r1) {
    fail(`terrace ${index} must run along whole tiles, with a tile of ground all round it inside the District`);
  }
  if (!(Number.isInteger(steps) && steps >= 1) || (steps - 1) * tread > (toX(1) - toX(0)) / 2) {
    fail(`terrace ${index} must have a whole number of steps, fitting on the ground round it`);
  }
  // The ground round it, where the steps go: open, dry, off the road, all at one height.
  const ring: number[] = [];
  for (let row = r0 - 1; row <= r1; row++) {
    for (let col = c0 - 1; col <= c1; col++) {
      const tile = tiles[row]![col]!;
      const inside = row >= r0 && row < r1 && col >= c0 && col < c1;
      if (inside) {
        if (!('surface' in tile || 'fountain' in tile) || isWater(tile)) fail(`terrace ${index} can raise only open ground and fountains`);
        (tile as { lift?: number }).lift = steps * rise;
        continue;
      }
      const ground = groundOf(tile);
      if (!ground || ground.water || ground.on || ground.kind === 'road') fail(`terrace ${index}'s steps must lie on open ground, off the road`);
      ring.push(ground!.top);
    }
  }
  if (new Set(ring).size > 1) fail(`terrace ${index}'s steps must lie on ground all at one height`);
  const base = ring[0]!;
  const [x0, x1, z0, z1] = [toX(c0), toX(c1), toZ(r0), toZ(r1)];
  const box = (west: number, east: number, north: number, south: number, top: number): Solid => ({
    kind: 'terrace-steps',
    box: {
      center: { x: (west + east) / 2, y: (base + top) / 2, z: (north + south) / 2 },
      halfExtents: { x: (east - west) / 2, y: (top - base) / 2, z: (south - north) / 2 },
    },
  });
  const solids: Solid[] = [];
  for (let step = 1; step < steps; step++) {
    // From the terrace's edge out: the topmost step first.
    const inner = (steps - 1 - step) * tread;
    const outer = inner + tread;
    const top = base + step * rise;
    solids.push(
      box(x0 - outer, x1 + outer, z0 - outer, z0 - inner, top),
      box(x0 - outer, x1 + outer, z1 + inner, z1 + outer, top),
      box(x0 - outer, x0 - inner, z0 - inner, z1 + inner, top),
      box(x1 + inner, x1 + outer, z0 - inner, z1 + inner, top),
    );
  }
  return solids;
}

/**
 * Each fountain's basin: its tiles, joined where they touch, from its floor (under the plaza) up to its kerb's top, a
 * flower bed's height over the plaza. Its tiles must make a rectangle.
 */
function fountainBasins(
  tiles: Tile[][],
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
  fail: (problem: string) => never,
): Box[] {
  const seen = new Set<string>();
  const basins: Box[] = [];
  tiles.forEach((tileRow, row) =>
    tileRow.forEach((tile, col) => {
      if (!('fountain' in tile) || seen.has(`${row},${col}`)) return;
      const part: [number, number][] = [];
      const queue: [number, number][] = [[row, col]];
      while (queue.length > 0) {
        const [r, c] = queue.pop()!;
        if (seen.has(`${r},${c}`) || !(tiles[r]?.[c] && 'fountain' in tiles[r]![c]!)) continue;
        seen.add(`${r},${c}`);
        part.push([r, c]);
        queue.push([r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]);
      }
      const rows = part.map(([r]) => r);
      const cols = part.map(([, c]) => c);
      const [r0, r1, c0, c1] = [Math.min(...rows), Math.max(...rows) + 1, Math.min(...cols), Math.max(...cols) + 1];
      if (part.length !== (r1 - r0) * (c1 - c0)) fail(`the fountain at row ${row}, column ${col} must be a rectangle of tiles`);
      const floor = groundOf(tile)!.top;
      const top = floor + FOUNTAIN.depth + FLOWER_BED.height;
      const [x0, x1, z0, z1] = [toX(c0), toX(c1), toZ(r0), toZ(r1)];
      basins.push({
        center: { x: (x0 + x1) / 2, y: (floor + top) / 2, z: (z0 + z1) / 2 },
        halfExtents: { x: (x1 - x0) / 2, y: (top - floor) / 2, z: (z1 - z0) / 2 },
      });
    }),
  );
  return basins;
}

/** A fountain's solids: its kerb, down to its floor inside; and its sculpture in the middle: a plinth, a column on it. */
export function fountainSolids(basin: Box): Solid[] {
  const { center, halfExtents: half } = basin;
  const floor = center.y - half.y;
  const { plinth, plinthHeight, column, height } = FOUNTAIN.sculpture;
  const upright = (size: number, bottom: number, top: number): Solid => ({
    kind: 'fountain-sculpture',
    box: { center: { x: center.x, y: (bottom + top) / 2, z: center.z }, halfExtents: { x: size / 2, y: (top - bottom) / 2, z: size / 2 } },
  });
  return [
    ...kerbSolids(basin, 'fountain'),
    upright(plinth, floor, floor + plinthHeight),
    upright(column, floor + plinthHeight, floor + height),
  ];
}

/** A flower bed's kerb: four low granite sides round it; the soil and flowers inside can be walked through. */
export function flowerBedSolids(bed: Box): Solid[] {
  return kerbSolids(bed, 'flower-bed');
}

/** A kerb of light granite round `box`: four sides, its full height, a flower bed's kerb thick. */
export function kerbSolids({ center, halfExtents: half }: Box, kind: SolidKind): Solid[] {
  const { kerb } = FLOWER_BED;
  const side = (x: number, z: number, hx: number, hz: number): Solid => ({
    kind,
    box: { center: { x, y: center.y, z }, halfExtents: { x: hx, y: half.y, z: hz } },
  });
  return [
    side(center.x, center.z - half.z + kerb / 2, half.x, kerb / 2),
    side(center.x, center.z + half.z - kerb / 2, half.x, kerb / 2),
    side(center.x - half.x + kerb / 2, center.z, kerb / 2, half.z - kerb),
    side(center.x + half.x - kerb / 2, center.z, kerb / 2, half.z - kerb),
  ];
}

/** A Bench's solids: its seat and its back, behind it; and its bin. */
export function benchSolids({ at, heading, bin }: Bench): Solid[] {
  const alongX = Math.abs(Math.sin(heading)) < 0.5;
  const back = { x: Math.sin(heading), z: Math.cos(heading) };
  const box = (x: number, z: number, along: number, across: number, bottom: number, top: number): Box => ({
    center: { x, y: (bottom + top) / 2, z },
    halfExtents: alongX ? { x: along / 2, y: (top - bottom) / 2, z: across / 2 } : { x: across / 2, y: (top - bottom) / 2, z: along / 2 },
  });
  const behind = (BENCH.depth - BENCH.backThickness) / 2;
  return [
    { kind: 'bench', box: box(at.x, at.z, BENCH.length, BENCH.depth, at.y, at.y + BENCH.seat) },
    { kind: 'bench', box: box(at.x + back.x * behind, at.z + back.z * behind, BENCH.length, BENCH.backThickness, at.y + BENCH.seat, at.y + BENCH.back) },
    { kind: 'bin', box: box(bin.x, bin.z, BIN.radius * 2, BIN.radius * 2, bin.y, bin.y + BIN.height) },
  ];
}

/**
 * The railing round lawns: every park that touches a plaza (and the park joined to it) is railed in along each edge
 * where it meets the plaza or a sidewalk, just inside the park; and every park in `grounds` closed in by a concrete
 * fence, along each edge where it meets a path, a road or a parking lot in there (along their edge that fence stands).
 */
function lawnFences(
  tiles: Tile[][],
  grounds: NonNullable<DistrictDefinition['concreteFences']>,
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
): Solid[] {
  const surfaceAt = (row: number, col: number) => {
    const tile = tiles[row]?.[col];
    return tile && 'surface' in tile ? tile.surface : undefined;
  };
  const groundsAt = (row: number, col: number) =>
    grounds.find(({ from, to }) => row >= Math.min(from.row, to.row) && row < Math.max(from.row, to.row) && col >= Math.min(from.col, to.col) && col < Math.max(from.col, to.col));
  const sides = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
  // The lawns: park tiles in the grounds or beside the plaza, and the park tiles joined to them.
  const lawn = new Set<string>();
  const queue: [number, number][] = [];
  tiles.forEach((tileRow, row) =>
    tileRow.forEach((_, col) => {
      if (surfaceAt(row, col) !== 'park') return;
      if (groundsAt(row, col) || sides.some(([dr, dc]) => surfaceAt(row + dr, col + dc) === 'plaza')) queue.push([row, col]);
    }),
  );
  while (queue.length > 0) {
    const [row, col] = queue.pop()!;
    if (lawn.has(`${row},${col}`)) continue;
    lawn.add(`${row},${col}`);
    for (const [dr, dc] of sides) if (surfaceAt(row + dr, col + dc) === 'park') queue.push([row + dr, col + dc]);
  }
  const { height, thickness } = PARK_FENCE;
  const fences: Solid[] = [];
  for (const key of lawn) {
    const [row, col] = key.split(',').map(Number) as [number, number];
    const bottom = groundOf(tiles[row]![col]!)!.top;
    for (const [dr, dc] of sides) {
      const beside = surfaceAt(row + dr, col + dc);
      const within = groundsAt(row, col);
      if (within && groundsAt(row + dr, col + dc) !== within) continue;
      if (beside !== 'plaza' && beside !== 'sidewalk' && !(within && (beside === 'road' || beside === 'parking-lot'))) continue;
      // A north or south edge runs along x; an east or west edge along z.
      const alongX = dr !== 0;
      const [from, to] = alongX ? [toX(col), toX(col + 1)] : [toZ(row), toZ(row + 1)];
      const edge = alongX ? (dr < 0 ? toZ(row) : toZ(row + 1)) : dc < 0 ? toX(col) : toX(col + 1);
      const across = edge - (Math.sign(dr + dc) * thickness) / 2;
      const middle = (from + to) / 2;
      const half = { along: (to - from) / 2, across: thickness / 2, up: height / 2 };
      fences.push({
        kind: 'park-fence',
        box: {
          center: alongX ? { x: middle, y: bottom + half.up, z: across } : { x: across, y: bottom + half.up, z: middle },
          halfExtents: alongX ? { x: half.along, y: half.up, z: half.across } : { x: half.across, y: half.up, z: half.along },
        },
      });
    }
  }
  return fences;
}

/** How far (m) a Fixture's foot keeps from a guard booth or a barrier's post. */
const FIXTURE_CLEARANCE = 1.5;
/** …and this far off the ways out of a House Lot. */
const WAY_OUT_CLEARANCE = 0.4;

/** Whether `point` is within `margin` of `box`, on the ground. */
const nearBox = ({ center, halfExtents: half }: Box, point: GroundPoint, margin: number) =>
  Math.abs(point.x - center.x) < half.x + margin && Math.abs(point.z - center.z) < half.z + margin;

/**
 * A chain-link fence: its pieces along the north edge of its row, just inside it, and wherever a road comes through, a
 * Checkpoint in the opening: its barrier's post on one side of the road, a guard booth beside it on open ground inside.
 */
function chainLinkFence(
  { row, from, to }: ChainLinkFenceDefinition,
  tiles: Tile[][],
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
  fail: (problem: string) => never,
): { solids: Solid[]; checkpoints: Checkpoint[] } {
  const columns = tiles[0]?.length ?? 0;
  if (!(row >= 1 && row < tiles.length && from >= 0 && from < to && to <= columns)) {
    fail(`the chain-link fence along row ${row}, from column ${from} to ${to}, must lie inside the District`);
  }
  const isRoad = (r: number, c: number) => {
    const tile = tiles[r]?.[c];
    return tile !== undefined && 'surface' in tile && tile.surface === 'road';
  };
  const open = (col: number) => isRoad(row - 1, col) && isRoad(row, col);
  const z = toZ(row);
  const { height, thickness } = CHAIN_LINK_FENCE;
  const solids: Solid[] = [];
  const checkpoints: Checkpoint[] = [];
  const box = (x0: number, x1: number, z0: number, z1: number, bottom: number, top: number): Box => ({
    center: { x: (x0 + x1) / 2, y: (bottom + top) / 2, z: (z0 + z1) / 2 },
    halfExtents: { x: (x1 - x0) / 2, y: (top - bottom) / 2, z: (z1 - z0) / 2 },
  });
  for (let start = from; start < to; ) {
    let end = start + 1;
    while (end < to && open(end) === open(start)) end++;
    const [west, east] = [toX(start), toX(end)];
    if (!open(start)) {
      solids.push({ kind: 'chain-link-fence', box: box(west, east, z, z + thickness, 0, height) });
    } else {
      // The booth stands inside the fence, on the tile east of the road if that is open ground, else west of it.
      const openGround = (col: number) => {
        const tile = tiles[row]![col];
        const ground = tile && groundOf(tile);
        return ground && !ground.water && !ground.on && ground.kind !== 'road' ? ground : undefined;
      };
      const side: 1 | -1 = openGround(end) ? 1 : -1;
      const ground = openGround(side > 0 ? end : start - 1);
      if (!ground) {
        fail(`the guard booth at the opening in the chain-link fence at row ${row}, column ${start} must stand on open ground beside the road`);
      }
      const { booth: b, post: p } = CHECKPOINT;
      const roadEdge = side > 0 ? east : west;
      const [near, far] = [roadEdge + side * b.offRoad, roadEdge + side * (b.offRoad + b.width)];
      const [bottom, top] = [ground!.top, ground!.top + b.height];
      const booth = box(Math.min(near, far), Math.max(near, far), z + b.offFence, z + b.offFence + b.depth, bottom, top);
      const postX = roadEdge + side * p.offRoad;
      const post = box(postX - p.size / 2, postX + p.size / 2, booth.center.z - p.size / 2, booth.center.z + p.size / 2, bottom, bottom + p.height);
      // Hollow: four walls, the doorway in the south one at the back (away from the road), a roof, a desk inside.
      const [bx0, bx1, bz0, bz1] = [booth.center.x - booth.halfExtents.x, booth.center.x + booth.halfExtents.x, z + b.offFence, z + b.offFence + b.depth];
      const back = side > 0 ? bx1 : bx0;
      const doorNear = back - side * (b.wall + b.door.fromBack);
      const door = { west: Math.min(doorNear, doorNear - side * b.door.width), east: Math.max(doorNear, doorNear - side * b.door.width) };
      const roadWall = side > 0 ? bx0 : bx1;
      const deskFar = roadWall + side * (b.wall + b.desk.depth);
      const desk = box(Math.min(roadWall, deskFar), Math.max(roadWall, deskFar), bz0 + b.wall, bz1 - b.wall, bottom, bottom + b.desk.height);
      const walls: Box[] = [
        box(bx0, bx1, bz0, bz0 + b.wall, bottom, top),
        box(bx0, bx0 + b.wall, bz0, bz1, bottom, top),
        box(bx1 - b.wall, bx1, bz0, bz1, bottom, top),
        box(bx0, door.west, bz1 - b.wall, bz1, bottom, top),
        box(door.east, bx1, bz1 - b.wall, bz1, bottom, top),
        box(bx0, bx1, bz0, bz1, top, top + b.roof),
        desk,
      ];
      solids.push(...walls.map((wall): Solid => ({ kind: 'guard-booth', box: wall })), { kind: 'barrier', box: post });
      checkpoints.push({ west, east, z, side, post, booth, door, desk });
    }
    start = end;
  }
  return { solids, checkpoints };
}

/**
 * The Bridge, column by column: each run of its deck a slab at BRIDGE_DECK_TOP over the water, each run of a ramp a
 * slab sloping up from its bank to the deck, on an embankment of steps that it hides; and a railing along the outer
 * side of every sidewalk run. The Great Bridge's the same, row by row, higher.
 */
function bridgeSolids(
  tiles: Tile[][],
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
  fail: (problem: string) => never,
): Solid[] {
  const bridge = (tile: Tile | undefined, eastWest: boolean) => (tile && 'bridge' in tile && 'eastWest' in tile === eastWest ? tile : undefined);
  const northSouth = tiles.map((row) => row.map((tile) => bridge(tile, false)));
  // The Great Bridge as if it ran north to south, its rows for columns; and then turned back, x and z changing places.
  const turned = (tiles[0] ?? []).map((_, col) => tiles.map((row) => bridge(row[col], true)));
  const swap = ({ x, y, z }: Vec3): Vec3 => ({ x: z, y, z: x });
  return [
    ...bridgeRuns(northSouth, toX, toZ, BRIDGE_DECK_TOP, (along, across) => fail(`the ramp at row ${along}, column ${across} must lead up to the Bridge's deck at one end`)),
    ...bridgeRuns(turned, toZ, toX, GREAT_BRIDGE_DECK_TOP, (along, across) => fail(`the ramp at row ${across}, column ${along} must lead up to the Bridge's deck at one end`)).map(
      ({ kind, box, rotation }): Solid => ({
        kind,
        box: { center: swap(box.center), halfExtents: swap(box.halfExtents) },
        ...(rotation && { rotation: { x: 0, y: 0, z: -rotation.x, w: rotation.w } }),
      }),
    ),
  ];
}

/** The solids of a Bridge along its columns (see bridgeSolids), its deck's top at `deckTop`. */
function bridgeRuns(
  tiles: (BridgeTile | undefined)[][],
  toX: (col: number) => number,
  toZ: (row: number) => number,
  deckTop: number,
  noDeck: (row: number, col: number) => never,
): Solid[] {
  const solids: Solid[] = [];
  const bridgeAt = (row: number, col: number) => tiles[row]?.[col];

  for (let col = 0; col < (tiles[0]?.length ?? 0); col++) {
    for (let start = 0; start < tiles.length; ) {
      const tile = bridgeAt(start, col);
      if (!tile) {
        start++;
        continue;
      }
      let end = start + 1;
      while (bridgeAt(end, col) === tile) end++;

      const kerb = tile.bridge === 'sidewalk' ? SURFACE_TOP.sidewalk : 0;
      const deck = deckTop + kerb;
      const [x0, x1, z0, z1] = [toX(col), toX(col + 1), toZ(start), toZ(end)];
      let north = deck;
      let south = deck;
      if (!tile.deck) {
        const deckNorth = bridgeAt(start - 1, col)?.deck === true;
        const deckSouth = bridgeAt(end, col)?.deck === true;
        if (deckNorth === deckSouth) noDeck(start, col);
        [north, south] = deckNorth ? [deck, kerb] : [kerb, deck];
      }
      // The slope from north to south, and the slab's own up and along axes once turned to it.
      const tilt = -Math.atan2(south - north, z1 - z0);
      const rotation: Quat = { x: Math.sin(tilt / 2), y: 0, z: 0, w: Math.cos(tilt / 2) };
      const up = { y: Math.cos(tilt), z: Math.sin(tilt) };
      const length = Math.hypot(z1 - z0, south - north);
      const middle = { y: (north + south) / 2, z: (z0 + z1) / 2 };
      /** Which way along the slab its deck end lies (+1 south, -1 north), and the slab's own along axis. */
      const towardsDeck = south > north ? 1 : -1;
      const alongAxis = { y: -Math.sin(tilt), z: Math.cos(tilt) };
      /**
       * A slab `width` wide along the run at x, `height` thick, its top `lift` above the run's surface; on a ramp, run
       * on past its deck end by `onwards` (m along it).
       */
      const along = (kind: SolidKind, x: number, width: number, height: number, lift: number, onwards = 0): Solid => {
        const shift = tile.deck ? 0 : (towardsDeck * onwards) / 2;
        return {
          kind,
          box: {
            center: {
              x,
              y: middle.y + (lift - height / 2) * up.y + shift * alongAxis.y,
              z: middle.z + (lift - height / 2) * up.z + shift * alongAxis.z,
            },
            halfExtents: { x: width / 2, y: height / 2, z: (length + (tile.deck ? 0 : onwards)) / 2 },
          },
          ...(tile.deck ? {} : { rotation }),
        };
      };

      solids.push(along(`bridge-${tile.bridge}`, (x0 + x1) / 2, x1 - x0, tile.deck ? BRIDGE_DECK_THICKNESS : RAMP_THICKNESS, 0));
      if (!tile.deck) {
        // Steps under the ramp, each just below the slope at the tile's lower edge.
        for (let row = start; row < end; row++) {
          const height = (z: number) => north + ((south - north) * (z - z0)) / (z1 - z0);
          const top = Math.min(height(toZ(row)), height(toZ(row + 1))) - 0.05;
          solids.push({
            kind: 'embankment',
            box: {
              center: { x: (x0 + x1) / 2, y: (GROUND_BOTTOM + top) / 2, z: (toZ(row) + toZ(row + 1)) / 2 },
              halfExtents: { x: (x1 - x0) / 2, y: (top - GROUND_BOTTOM) / 2, z: (toZ(row + 1) - toZ(row)) / 2 },
            },
          });
        }
      }
      if (tile.bridge === 'sidewalk') {
        for (const side of [-1, 1] as const) {
          if (bridgeAt(start, col + side)) continue;
          const x = side < 0 ? x0 + RAILING_THICKNESS / 2 : x1 - RAILING_THICKNESS / 2;
          // Square to its slope, a ramp's railing ends short of the deck's at the top: run on until its top meets it
          // (the rest of its end hidden inside the deck's railing).
          solids.push(along('railing', x, RAILING_THICKNESS, RAILING_HEIGHT, RAILING_HEIGHT, RAILING_HEIGHT * Math.abs(Math.tan(tilt))));
        }
      }
      start = end;
    }
  }
  return solids;
}

/** What the seabed under a tile is, if the tile is water or a pier over it. */
const seabedOf = (tile: Tile | undefined): WaterKind | undefined =>
  tile && 'surface' in tile ? (tile.under ?? (isWater(tile) ? (tile.surface as WaterKind) : undefined)) : undefined;

/**
 * `tiles` with each pier standing over the water its neighbours along it stand in (north, else south; deep water if
 * neither is water), so the seabed runs on under it.
 */
function piersOverWater(tiles: Tile[][]): Tile[][] {
  return tiles.map((row, r) =>
    row.map((tile, c) => {
      if (!('surface' in tile) || tile.surface !== 'pier') return tile;
      const under = seabedOf(tiles[r - 1]?.[c]) ?? seabedOf(tiles[r + 1]?.[c]) ?? 'deep-water';
      return { surface: 'pier', under };
    }),
  );
}

/**
 * The shelf of sand under the shallows: along each row, every run of shallows slopes from the land beside it down to
 * its foot, and on over the next tile of deep water down to the seabed.
 */
function shelfSolids(
  tiles: Tile[][],
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
): Solid[] {
  const solids: Solid[] = [];
  const landTop = (tile: Tile | undefined) => {
    const ground = tile && groundOf(tile);
    return ground && !ground.water ? (ground.on?.top ?? ground.top) : undefined;
  };
  tiles.forEach((row, r) => {
    const z = (toZ(r) + toZ(r + 1)) / 2;
    const width = toZ(r + 1) - toZ(r);
    const slope = (kind: SolidKind, from: Vec3, to: Vec3) => ({ kind, ...slabBetween(from, to, width, SHELF_THICKNESS) });
    for (let start = 0; start < row.length; ) {
      if (seabedOf(row[start]) !== 'shallow-water') {
        start++;
        continue;
      }
      let end = start + 1;
      while (seabedOf(row[end]) === 'shallow-water') end++;
      const [west, east] = [landTop(row[start - 1]), landTop(row[end])];
      // Down from the land, towards the sea: a run with land on both sides, or neither, lies flat at its foot.
      if ((west === undefined) !== (east === undefined)) {
        const fromWest = west !== undefined;
        const [shore, foot] = fromWest ? [toX(start), toX(end)] : [toX(end), toX(start)];
        const seaward = fromWest ? 1 : -1;
        const bottom = SURFACE_TOP['shallow-water'];
        solids.push(slope('shallow-water', { x: shore, y: (west ?? east)!, z }, { x: foot, y: bottom, z }));
        if (seabedOf(row[fromWest ? end : start - 1]) === 'deep-water') {
          const seabed = SURFACE_TOP['deep-water'];
          solids.push(slope('deep-water', { x: foot, y: bottom, z }, { x: foot + seaward * width, y: seabed, z }));
        }
      }
      start = end;
    }
  });
  return solids;
}

/**
 * Each pier's wooden deck over the water, and its railings along every side that looks out over the water; where it
 * meets the beach, its deck slopes on down into the sand, so it has no end to see or step up.
 */
function pierSolids(
  tiles: Tile[][],
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
): Solid[] {
  const top = SURFACE_TOP.pier;
  const { deck, railing, railingThickness: thick } = PIER;
  const box = (x0: number, x1: number, z0: number, z1: number, bottom: number, height: number): Box => ({
    center: { x: (x0 + x1) / 2, y: bottom + height / 2, z: (z0 + z1) / 2 },
    halfExtents: { x: (x1 - x0) / 2, y: height / 2, z: (z1 - z0) / 2 },
  });
  const isPier = (tile: Tile | undefined) => tile !== undefined && 'surface' in tile && tile.surface === 'pier';
  const overWater = (tile: Tile | undefined) => tile === undefined || isWater(tile);
  const isBeach = (tile: Tile | undefined) => tile !== undefined && 'surface' in tile && tile.surface === 'beach';
  return tiles.flatMap((row, r) =>
    row.flatMap((tile, c): Solid[] => {
      if (!isPier(tile)) return [];
      const [x0, x1, z0, z1] = [toX(c), toX(c + 1), toZ(r), toZ(r + 1)];
      const solids: Solid[] = [{ kind: 'pier', box: box(x0, x1, z0, z1, top - deck, deck) }];
      const rail = (bounds: [number, number, number, number]) =>
        solids.push({ kind: 'pier-railing', box: box(...bounds, top, railing) });
      if (overWater(tiles[r - 1]?.[c])) rail([x0, x1, z0, z0 + thick]);
      if (overWater(tiles[r + 1]?.[c])) rail([x0, x1, z1 - thick, z1]);
      if (overWater(row[c - 1])) rail([x0, x0 + thick, z0, z1]);
      if (overWater(row[c + 1])) rail([x1 - thick, x1, z0, z1]);
      const into = (edge: Vec3, along: Vec3, width: number) => {
        const { run, under } = PIER_INTO_SAND;
        const end = { x: edge.x + along.x * run, y: SURFACE_TOP.beach - under, z: edge.z + along.z * run };
        solids.push({ kind: 'pier', ...slabBetween(edge, end, width, deck) });
      };
      const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
      if (isBeach(tiles[r - 1]?.[c])) into({ x: mx, y: top, z: z0 }, { x: 0, y: 0, z: -1 }, x1 - x0);
      if (isBeach(tiles[r + 1]?.[c])) into({ x: mx, y: top, z: z1 }, { x: 0, y: 0, z: 1 }, x1 - x0);
      if (isBeach(row[c - 1])) into({ x: x0, y: top, z: mz }, { x: -1, y: 0, z: 0 }, z1 - z0);
      if (isBeach(row[c + 1])) into({ x: x1, y: top, z: mz }, { x: 1, y: 0, z: 0 }, z1 - z0);
      return solids;
    }),
  );
}

/**
 * The Hangar Yard's fence: along every edge where the yard (its concrete, hangars and gates) meets anything else in
 * the District, just inside the yard; where a gate's tile is, a shut gate in its place.
 */
function yardFences(
  tiles: Tile[][],
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
): Solid[] {
  const inYard = (tile: Tile | undefined) =>
    tile !== undefined &&
    ('gate' in tile || ('surface' in tile && tile.surface === 'concrete') || ('block' in tile && tile.block === 'hangar'));
  const { height, thickness } = YARD_FENCE;
  const bottom = SURFACE_TOP.concrete;
  return tiles.flatMap((tileRow, row) =>
    tileRow.flatMap((tile, col): Solid[] => {
      if (!inYard(tile)) return [];
      return ([[-1, 0], [1, 0], [0, -1], [0, 1]] as const).flatMap(([dr, dc]): Solid[] => {
        const beside = tiles[row + dr]?.[col + dc];
        if (beside === undefined || inYard(beside)) return [];
        // A north or south edge runs along x; an east or west edge along z.
        const alongX = dr !== 0;
        const [from, to] = alongX ? [toX(col), toX(col + 1)] : [toZ(row), toZ(row + 1)];
        const edge = alongX ? (dr < 0 ? toZ(row) : toZ(row + 1)) : dc < 0 ? toX(col) : toX(col + 1);
        const across = edge - (Math.sign(dr + dc) * thickness) / 2;
        const middle = (from + to) / 2;
        const half = { along: (to - from) / 2, across: thickness / 2, up: height / 2 };
        return [
          {
            kind: 'gate' in tile ? 'gate' : 'metal-fence',
            box: {
              center: alongX ? { x: middle, y: bottom + half.up, z: across } : { x: across, y: bottom + half.up, z: middle },
              halfExtents: alongX ? { x: half.along, y: half.up, z: half.across } : { x: half.across, y: half.up, z: half.along },
            },
          },
        ];
      });
    }),
  );
}

/** Each crane's four legs, square posts standing on the quay just inside its tile's corners. */
function craneLegs(
  tiles: Tile[][],
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
): Solid[] {
  const { height, leg, inset } = CRANE;
  const bottom = SURFACE_TOP.quay;
  return tiles.flatMap((tileRow, row) =>
    tileRow.flatMap((tile, col): Solid[] => {
      if (!('crane' in tile)) return [];
      const xs = [toX(col) + inset + leg / 2, toX(col + 1) - inset - leg / 2];
      const zs = [toZ(row) + inset + leg / 2, toZ(row + 1) - inset - leg / 2];
      return xs.flatMap((x) =>
        zs.map((z) => ({
          kind: 'crane' as const,
          box: { center: { x, y: bottom + height / 2, z }, halfExtents: { x: leg / 2, y: height / 2, z: leg / 2 } },
        })),
      );
    }),
  );
}

/**
 * The beach fence: along every edge where a promenade tile meets a beach tile, on the promenade's side, with an
 * opening in the middle of every other tile.
 */
function beachFences(
  tiles: Tile[][],
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
): Solid[] {
  const fences: Solid[] = [];
  const surfaceAt = (row: number, col: number) => {
    const tile = tiles[row]?.[col];
    return tile && 'surface' in tile ? tile.surface : undefined;
  };
  const { height, thickness, opening } = BEACH_FENCE;
  const bottom = SURFACE_TOP.promenade;
  tiles.forEach((tileRow, row) =>
    tileRow.forEach((_, col) => {
      if (surfaceAt(row, col) !== 'promenade') return;
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
        if (surfaceAt(row + dr, col + dc) !== 'beach') continue;
        // A north or south edge runs along x; an east or west edge along z.
        const alongX = dr !== 0;
        const [from, to] = alongX ? [toX(col), toX(col + 1)] : [toZ(row), toZ(row + 1)];
        const edge = alongX ? (dr < 0 ? toZ(row) : toZ(row + 1)) : dc < 0 ? toX(col) : toX(col + 1);
        const across = edge - (Math.sign(dr + dc) * thickness) / 2;
        const middle = (from + to) / 2;
        const pieces = (row + col) % 2 === 1 ? [[from, middle - opening / 2], [middle + opening / 2, to]] : [[from, to]];
        for (const [a, b] of pieces as [number, number][]) {
          const along = { centre: (a + b) / 2, half: (b - a) / 2 };
          fences.push({
            kind: 'fence',
            box: {
              center: alongX
                ? { x: along.centre, y: bottom + height / 2, z: across }
                : { x: across, y: bottom + height / 2, z: along.centre },
              halfExtents: alongX
                ? { x: along.half, y: height / 2, z: thickness / 2 }
                : { x: thickness / 2, y: height / 2, z: along.half },
            },
          });
        }
      }
    }),
  );
  return fences;
}

/** How close two edges must be (m) to count as the same line. */
const EPSILON = 1e-6;

const rectangleOf = ({ centre, width, depth }: DistrictLayout): Bounds => ({
  west: centre.x - width / 2,
  east: centre.x + width / 2,
  north: centre.z - depth / 2,
  south: centre.z + depth / 2,
});

/** The parts of [from, to] that no interval in `cuts` covers. */
function uncovered(from: number, to: number, cuts: [number, number][]): [number, number][] {
  let pieces: [number, number][] = [[from, to]];
  for (const [lo, hi] of cuts) {
    pieces = pieces.flatMap(([a, b]): [number, number][] =>
      hi <= a || lo >= b ? [[a, b]] : ([[a, Math.max(a, lo)], [Math.min(b, hi), b]] as [number, number][]),
    );
    pieces = pieces.filter(([a, b]) => b - a > EPSILON);
  }
  return pieces;
}

/**
 * Invisible walls along the outer edge of `districts` together, so nothing leaves the City: along every stretch of a
 * District's side that no neighbouring District touches. The walls run a wall's thickness past each end, to close the
 * corners.
 */
function outerWalls(districts: DistrictLayout[]): Solid[] {
  const rectangles = districts.map(rectangleOf);
  const y = EDGE_WALL_HEIGHT / 2 + GROUND_BOTTOM;
  const thickness = EDGE_WALL_THICKNESS;
  const walls: Solid[] = [];
  const wall = (x0: number, x1: number, z0: number, z1: number) =>
    walls.push({
      kind: 'edge',
      box: {
        center: { x: (x0 + x1) / 2, y, z: (z0 + z1) / 2 },
        halfExtents: { x: (x1 - x0) / 2, y: EDGE_WALL_HEIGHT / 2, z: (z1 - z0) / 2 },
      },
    });
  const touching = (line: number, side: (r: Bounds) => number, span: (r: Bounds) => [number, number]) =>
    rectangles.filter((r) => Math.abs(side(r) - line) < EPSILON).map(span);

  for (const r of rectangles) {
    const alongX = (r2: Bounds): [number, number] => [r2.west, r2.east];
    const alongZ = (r2: Bounds): [number, number] => [r2.north, r2.south];
    for (const [a, b] of uncovered(r.west, r.east, touching(r.north, (o) => o.south, alongX))) {
      wall(a - thickness, b + thickness, r.north - thickness, r.north);
    }
    for (const [a, b] of uncovered(r.west, r.east, touching(r.south, (o) => o.north, alongX))) {
      wall(a - thickness, b + thickness, r.south, r.south + thickness);
    }
    for (const [a, b] of uncovered(r.north, r.south, touching(r.west, (o) => o.east, alongZ))) {
      wall(r.west - thickness, r.west, a - thickness, b + thickness);
    }
    for (const [a, b] of uncovered(r.north, r.south, touching(r.east, (o) => o.west, alongZ))) {
      wall(r.east, r.east + thickness, a - thickness, b + thickness);
    }
  }
  return walls;
}

/** Checks the Landmarks against each other and the tiles they stand on. */
function buildLandmarks(
  definitions: LandmarkDefinition[],
  fail: (problem: string) => never,
  tileAt: (at: LandmarkDefinition['at']) => Tile | undefined,
  hillTopAt: (at: LandmarkDefinition['at']) => number | undefined,
) {
  const names = new Set<string>();
  const placed = definitions.map((landmark) => {
    if (names.has(landmark.name)) fail(`Landmark name "${landmark.name}" is used twice`);
    names.add(landmark.name);

    const tile = tileAt(landmark.at);
    if (!tile) return fail(`Landmark "${landmark.name}" is outside the District`);
    if ('building' in tile) return fail(`Landmark "${landmark.name}" is inside a building`);
    if ('fountain' in tile) return fail(`Landmark "${landmark.name}" is in the fountain`);
    if ('crane' in tile) return fail(`Landmark "${landmark.name}" is under a crane`);
    if ('bridge' in tile) return fail(`Landmark "${landmark.name}" is on the Bridge`);
    const onHill = hillTopAt(landmark.at);
    if (isWater(tile) && onHill === undefined) return fail(`Landmark "${landmark.name}" is in the water`);
    if ((landmark.kind === 'breakable-prop') !== (landmark.prop !== undefined)) {
      return fail(`Landmark "${landmark.name}": only breakable-prop Landmarks say which prop stands there, and they must`);
    }
    if ((landmark.kind === 'vehicle-parking') !== (landmark.vehicle !== undefined)) {
      return fail(`Landmark "${landmark.name}": only vehicle-parking Landmarks say which Vehicle is parked there, and they must`);
    }
    if (landmark.vehicle && !VEHICLE_KINDS.includes(landmark.vehicle)) {
      return fail(`Landmark "${landmark.name}": unknown Vehicle "${landmark.vehicle}"`);
    }
    if ((landmark.kind === 'pickup') !== (landmark.pickup !== undefined)) {
      return fail(`Landmark "${landmark.name}": only pickup Landmarks say what lies there, and they must`);
    }
    if (landmark.label !== undefined && landmark.kind !== 'place') {
      return fail(`Landmark "${landmark.name}": only place Landmarks carry a label`);
    }
    if (landmark.facing && !(['vehicle-parking', 'player-respawn', 'player-busted', 'player-start'] as LandmarkKind[]).includes(landmark.kind)) {
      return fail(`Landmark "${landmark.name}": only a parked Vehicle, or the Player starting or Respawning, faces a way`);
    }
    if ((landmark.kind === 'player-respawn' || landmark.kind === 'player-busted') && !landmark.facing) {
      return fail(`Landmark "${landmark.name}": say which way the Player faces when they Respawn there`);
    }
    const { surface, lift } = tile as { surface: SurfaceKind; lift?: number };
    return { landmark, top: onHill ?? SURFACE_TOP[surface] + (lift ?? 0) };
  });

  return placed;
}

type GridPlacement = Pick<DistrictLayout, 'grid' | 'width' | 'depth' | 'centre'>;

/** World position (on the ground plane) of the centre of the tile at (row, col). */
export function tileCentre(layout: GridPlacement, row: number, col: number): GroundPoint {
  return {
    x: (col + 0.5) * layout.grid.tileSize - layout.width / 2 + layout.centre.x,
    z: (row + 0.5) * layout.grid.tileSize - layout.depth / 2 + layout.centre.z,
  };
}

/** The tile (row, col) of `layout` that `point` is on; it may lie outside the grid. */
export const tileAt = (layout: GridPlacement, { x, z }: GroundPoint) => ({
  row: Math.floor((z - layout.centre.z + layout.depth / 2) / layout.grid.tileSize),
  col: Math.floor((x - layout.centre.x + layout.width / 2) / layout.grid.tileSize),
});

/** What the City's ground is at `point`: the kind of the tile of whichever District it is in. */
export function tileKindAt(city: Pick<CityLayout, 'districts'>, point: GroundPoint): TileKind | undefined {
  for (const district of city.districts) {
    const { row, col } = tileAt(district, point);
    const kind = district.grid.kinds[row]?.[col];
    if (kind) return kind;
  }
  return undefined;
}

function onlyLandmark(layout: WorldLayout, kind: LandmarkKind): Landmark {
  const landmark = layout.landmarks.find((candidate) => candidate.kind === kind);
  if (!landmark) throw new DistrictError(layout.name, `needs a "${kind}" Landmark`);
  return landmark;
}

/** The Landmark the Player starts on. */
export const playerStart = (layout: WorldLayout) => onlyLandmark(layout, 'player-start');

/**
 * Where the Player Respawns after a Death at `point` (or, with `kind` player-busted, is brought after Busted there), and
 * which way they face: the nearest Landmark of that kind; where there is none, where they started.
 */
export function playerRespawn(
  layout: WorldLayout,
  point: GroundPoint,
  kind: Extract<LandmarkKind, 'player-respawn' | 'player-busted'> = 'player-respawn',
): { name: string; position: Vec3; heading: number } {
  let best: Landmark | undefined;
  for (const landmark of layout.landmarks) {
    if (landmark.kind !== kind) continue;
    const from = { ...point, y: 0 };
    if (!best || groundDistance(landmark.position, from) < groundDistance(best.position, from)) best = landmark;
  }
  const { name, position, heading } = best ?? playerStart(layout);
  return { name, position, heading: heading ?? 0 };
}

/** The named places: the Landmarks with a name to show on the Map Screen, any of which may be the Destination. */
export const namedPlaces = (world: WorldLayout) =>
  world.landmarks.filter((landmark): landmark is Landmark & { label: string } => landmark.label !== undefined);

/** The Landmarks Vehicles are parked on, each with what is parked there and its heading. */
export const vehicleParkings = (layout: WorldLayout) =>
  layout.landmarks
    .filter((landmark) => landmark.kind === 'vehicle-parking')
    .map((landmark) => ({ ...landmark, vehicle: landmark.vehicle!, heading: landmark.heading ?? 0 }));
