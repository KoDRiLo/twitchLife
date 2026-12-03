import { slabBetween, type Box, type Quat, type Vec3 } from './geometry';
import {
  hillHeight,
  lighthouseSolids,
  ropeBridgeGround,
  ropeBridgeSolids,
  type Hill,
  type RopeBridge,
  type HillDefinition,
  type RopeBridgeDefinition,
} from './island';
import { placeFixtures, type Fixture } from './fixtures';
import { placeShip, shipSolids, type Ship, type ShipDefinition } from './ship';
import { VEHICLE_KINDS, type VehicleKind } from './vehicleTypes';

/**
 * Tile codes of a District's tile grid, one character per tile.
 * Digits are buildings: the digit times BUILDING_STOREY_HEIGHT is the building's height; letters A to K are towers of
 * 10 to 20 storeys. M is part of the Mall, * part of a fountain; the Bridge's codes are in BRIDGE_BY_CODE. In the
 * harbour: w a warehouse, c and k stacks of containers two and three high, y a crane; h and n are houses of one and two
 * storeys.
 */
const SURFACE_BY_CODE = {
  '.': 'road',
  L: 'parking-lot',
  '-': 'sidewalk',
  p: 'park',
  '=': 'promenade',
  o: 'plaza',
  f: 'field',
  q: 'quay',
  e: 'concrete',
  r: 'rocks',
  s: 'beach',
  P: 'pier',
  '~': 'shallow-water',
  W: 'deep-water',
} as const;

/**
 * The Bridge's tiles: over the water its deck (# roadway, | sidewalk, with the railing on its outer side), and on the
 * banks the ramps up to it (/ roadway, : sidewalk), which rise towards the deck in their column.
 */
const BRIDGE_BY_CODE = {
  '#': { bridge: 'road', deck: true },
  '|': { bridge: 'sidewalk', deck: true },
  '/': { bridge: 'road', deck: false },
  ':': { bridge: 'sidewalk', deck: false },
} as const;

export type SurfaceKind = (typeof SURFACE_BY_CODE)[keyof typeof SURFACE_BY_CODE];
/** What the Bridge is made of: its roadway and sidewalks, the embankment under its ramps, and its railings. */
export type BridgeKind = 'bridge-road' | 'bridge-sidewalk' | 'embankment' | 'railing';
/** What stands solid on a tile, filling it: a building of some kind, or a stack of containers. */
export type BlockKind = 'building' | 'mall' | 'warehouse' | 'containers' | 'house' | 'hangar';
export type SolidKind =
  | SurfaceKind
  | BridgeKind
  | BlockKind
  | 'crane'
  | 'fountain'
  | 'fence'
  | 'metal-fence'
  | 'gate'
  | 'pier-railing'
  | 'lighthouse'
  | 'rope-bridge'
  | 'rope-net'
  | 'ship-hull'
  | 'ship-bridge'
  | 'ship-cargo'
  | 'edge';
/** What a single tile of the grid is: the Mall's, warehouses', containers' and houses' tiles are 'building' too. */
export type TileKind = SurfaceKind | 'building' | 'crane' | 'fountain' | 'gate' | 'bridge-road' | 'bridge-sidewalk';

export type LandmarkKind =
  | 'player-start'
  | 'vehicle-parking'
  | 'shore'
  | 'target-dummy'
  | 'breakable-prop'
  /** A named place (pier, hotel, park) for missions to refer to. */
  | 'place';

/** What a Breakable Prop is. */
export type PropKind = 'crate' | 'hydrant' | 'lamp-post';

/** Landmarks every District needs; and the ones the City (or a District alone) needs, and may have only one of. */
const DISTRICT_LANDMARKS: LandmarkKind[] = ['shore'];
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
}

export interface LandmarkDefinition {
  name: string;
  kind: LandmarkKind;
  /** Position in tile units: (0, 0) is the north-west corner of the grid, (0.5, 0.5) the centre of the first tile. */
  at: { col: number; row: number };
  /** What stands there: required on breakable-prop Landmarks, and only there. */
  prop?: PropKind;
  /** What is parked there: required on vehicle-parking Landmarks, and only there; with which way it faces (north). */
  vehicle?: VehicleKind;
  facing?: Facing;
  /** What the Map Screen calls it: only on place Landmarks. */
  label?: string;
}

export interface Landmark {
  name: string;
  kind: LandmarkKind;
  /** Point on the walkable surface. */
  position: Vec3;
  /** What stands there, on breakable-prop Landmarks. */
  prop?: PropKind;
  /** What is parked there and its heading (rad; 0 faces -Z, positive turns left), on vehicle-parking Landmarks. */
  vehicle?: VehicleKind;
  heading?: number;
  /** What the Map Screen calls it, on place Landmarks. */
  label?: string;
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
  /** Ships moored in the water, solid (see shipSolids). */
  ships: Ship[];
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
/** How tall the Mall is (m), all over. */
export const MALL_HEIGHT = 14;
const WATER_LEVEL = -0.1;
const GROUND_BOTTOM = -4;
const EDGE_WALL_HEIGHT = 40;
const EDGE_WALL_THICKNESS = 1;

/** The top of the Bridge's roadway (m): about 4 m over the water. */
export const BRIDGE_DECK_TOP = 4;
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
/** How high the fountain's basin rim stands over the plaza (m). */
const FOUNTAIN_RIM = 0.6;
/** The harbour's warehouses, and one container of a stack (m). */
const WAREHOUSE_HEIGHT = 7;
/** A hangar in the Hangar Yard, to the top of its roof (m). */
export const HANGAR_HEIGHT = 16;
/** The Hangar Yard's metal fence and its gates (m): too high to climb or jump. */
export const YARD_FENCE = { height: 3.2, thickness: 0.2 };
export const CONTAINER_HEIGHT = 2.6;
/** A crane (m): how tall its legs stand, how thick they are, and how far in from its tile's corners. */
export const CRANE = { height: 26, leg: 0.8, inset: 0.4 };
/** One storey of a house in Palm Grove (m). */
export const HOUSE_STOREY = 3.5;

/** Height of the walkable top of each surface. Neighbouring walkable surfaces differ by less than a curb step. */
export const SURFACE_TOP: Record<SurfaceKind, number> = {
  road: 0,
  'parking-lot': 0,
  beach: 0,
  sidewalk: 0.15,
  park: 0.15,
  promenade: 0.15,
  plaza: 0.15,
  field: 0,
  quay: 0.15,
  concrete: 0,
  rocks: 0.15,
  pier: 0.3,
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
  | { surface: SurfaceKind; under?: WaterKind }
  | { building: number; block: BlockKind }
  | { fountain: true }
  | { crane: true }
  /** A gate in the Hangar Yard's fence, shut, on the concrete (see yardFences). */
  | { gate: true }
  | BridgeTile;

/** The tiles of solid blocks other than the numbered and lettered buildings, and how tall they are. */
const BLOCKS_BY_CODE: Record<string, { building: number; block: BlockKind }> = {
  M: { building: MALL_HEIGHT, block: 'mall' },
  w: { building: WAREHOUSE_HEIGHT, block: 'warehouse' },
  c: { building: 2 * CONTAINER_HEIGHT, block: 'containers' },
  k: { building: 3 * CONTAINER_HEIGHT, block: 'containers' },
  h: { building: HOUSE_STOREY, block: 'house' },
  n: { building: 2 * HOUSE_STOREY, block: 'house' },
  a: { building: HANGAR_HEIGHT, block: 'hangar' },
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
  if ('surface' in tile) return { kind: tile.surface, top: SURFACE_TOP[tile.surface], water: isWater(tile) };
  if ('building' in tile) {
    return { kind: 'sidewalk', top: 0, on: { kind: tile.block, top: tile.building }, water: false };
  }
  if ('fountain' in tile) {
    const top = SURFACE_TOP.plaza;
    return { kind: 'plaza', top, on: { kind: 'fountain', top: top + FOUNTAIN_RIM }, water: false };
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

  return {
    name: definition.name,
    districts,
    solids: [...districts.flatMap(({ solids }) => solids), ...outerWalls(districts)],
    water: districts.flatMap(({ water }) => water),
    waterLevel: WATER_LEVEL,
    landmarks: districts.flatMap(({ landmarks }) => landmarks),
    fixtures: districts.flatMap(({ fixtures }) => fixtures),
    hills: districts.flatMap(({ hills }) => hills),
    ropeBridges: districts.flatMap(({ ropeBridges }) => ropeBridges),
    ships: districts.flatMap(({ ships }) => ships),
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
      if (current.on) solids.push({ kind: current.on.kind, box: slab(current.top, current.on.top) });
      if (current.water) water.push(slab(current.top, WATER_LEVEL));
      start = col;
    }
  });

  solids.push(...shelfSolids(tiles, { toX, toZ }));
  solids.push(...pierSolids(tiles, { toX, toZ }));
  solids.push(...bridgeSolids(tiles, { toX, toZ }, fail));
  solids.push(...beachFences(tiles, { toX, toZ }));
  solids.push(...yardFences(tiles, { toX, toZ }));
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

  const ships: Ship[] = (definition.ships ?? []).map((ship) => {
    const placed = placeShip(ship, { x: toX(ship.at.col), z: toZ(ship.at.row) }, WATER_LEVEL);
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

  const landmarks = buildLandmarks(definition.landmarks, fail, (at) => {
    const tile = tiles[Math.floor(at.row)]?.[Math.floor(at.col)];
    return at.row < 0 || at.col < 0 ? undefined : tile;
  }, (at) => hillTop({ x: toX(at.col), z: toZ(at.row) }));
  const placeLandmark = (landmark: LandmarkDefinition, top: number): Landmark => ({
    name: landmark.name,
    kind: landmark.kind,
    position: { x: toX(landmark.at.col), y: top, z: toZ(landmark.at.row) },
    ...(landmark.prop && { prop: landmark.prop }),
    ...(landmark.vehicle && { vehicle: landmark.vehicle, heading: HEADINGS[landmark.facing ?? 'north'] }),
    ...(landmark.label !== undefined && { label: landmark.label }),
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
    ships,
    grid: {
      tileSize,
      columns,
      rows: rows.length,
      kinds: tiles.map((row) => row.map(tileKind)),
    },
  };
  return { ...layout, fixtures: placeFixtures(layout) };
}

/**
 * The Bridge, column by column: each run of its deck a slab at BRIDGE_DECK_TOP over the water, each run of a ramp a
 * slab sloping up from its bank to the deck, on an embankment of steps that it hides; and a railing along the outer
 * side of every sidewalk run.
 */
function bridgeSolids(
  tiles: Tile[][],
  { toX, toZ }: { toX: (col: number) => number; toZ: (row: number) => number },
  fail: (problem: string) => never,
): Solid[] {
  const solids: Solid[] = [];
  const bridgeAt = (row: number, col: number) => {
    const tile = tiles[row]?.[col];
    return tile && 'bridge' in tile ? tile : undefined;
  };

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
      const deck = BRIDGE_DECK_TOP + kerb;
      const [x0, x1, z0, z1] = [toX(col), toX(col + 1), toZ(start), toZ(end)];
      let north = deck;
      let south = deck;
      if (!tile.deck) {
        const deckNorth = bridgeAt(start - 1, col)?.deck === true;
        const deckSouth = bridgeAt(end, col)?.deck === true;
        if (deckNorth === deckSouth) fail(`the ramp at row ${start}, column ${col} must lead up to the Bridge's deck at one end`);
        [north, south] = deckNorth ? [deck, kerb] : [kerb, deck];
      }
      // The slope from north to south, and the slab's own up and along axes once turned to it.
      const tilt = -Math.atan2(south - north, z1 - z0);
      const rotation: Quat = { x: Math.sin(tilt / 2), y: 0, z: 0, w: Math.cos(tilt / 2) };
      const up = { y: Math.cos(tilt), z: Math.sin(tilt) };
      const length = Math.hypot(z1 - z0, south - north);
      const middle = { y: (north + south) / 2, z: (z0 + z1) / 2 };
      /** A slab `width` wide along the run at x, `height` thick, its top `lift` above the run's surface. */
      const along = (kind: SolidKind, x: number, width: number, height: number, lift: number): Solid => ({
        kind,
        box: {
          center: { x, y: middle.y + (lift - height / 2) * up.y, z: middle.z + (lift - height / 2) * up.z },
          halfExtents: { x: width / 2, y: height / 2, z: length / 2 },
        },
        ...(tile.deck ? {} : { rotation }),
      });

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
          solids.push(along('railing', x, RAILING_THICKNESS, RAILING_HEIGHT, RAILING_HEIGHT));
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
    if (landmark.label !== undefined && landmark.kind !== 'place') {
      return fail(`Landmark "${landmark.name}": only place Landmarks carry a label`);
    }
    if (landmark.facing && landmark.kind !== 'vehicle-parking') {
      return fail(`Landmark "${landmark.name}": only a parked Vehicle faces a way`);
    }
    return { landmark, top: onHill ?? SURFACE_TOP[(tile as { surface: SurfaceKind }).surface] };
  });

  for (const kind of DISTRICT_LANDMARKS) {
    if (!definitions.some((landmark) => landmark.kind === kind)) fail(`needs a "${kind}" Landmark`);
  }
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

/** The Landmarks Vehicles are parked on, each with what is parked there and its heading. */
export const vehicleParkings = (layout: WorldLayout) =>
  layout.landmarks
    .filter((landmark) => landmark.kind === 'vehicle-parking')
    .map((landmark) => ({ ...landmark, vehicle: landmark.vehicle!, heading: landmark.heading ?? 0 }));
