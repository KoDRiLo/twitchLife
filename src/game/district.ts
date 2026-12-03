import type { Box, Vec3 } from './geometry';
import { placeFixtures, type Fixture } from './fixtures';
import { VEHICLE_KINDS, type VehicleKind } from './vehicleTypes';

/**
 * Tile codes of a District's tile grid, one character per tile.
 * Digits are buildings: the digit times BUILDING_STOREY_HEIGHT is the building's height. M is part of the Mall.
 */
const SURFACE_BY_CODE = {
  '.': 'road',
  L: 'parking-lot',
  '-': 'sidewalk',
  p: 'park',
  '=': 'promenade',
  s: 'beach',
  P: 'pier',
  '~': 'shallow-water',
  W: 'deep-water',
} as const;

export type SurfaceKind = (typeof SURFACE_BY_CODE)[keyof typeof SURFACE_BY_CODE];
export type SolidKind = SurfaceKind | 'building' | 'mall' | 'edge';
/** What a single tile of the grid is: the Mall's tiles are 'building' too, solid and with nothing on them. */
export type TileKind = SurfaceKind | 'building';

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

/** Landmarks every District needs, and the ones it may have only one of. */
const REQUIRED_LANDMARKS: LandmarkKind[] = ['player-start', 'vehicle-parking', 'shore'];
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
}

/** A District ready for the simulation and the renderer, centred on the origin. */
export interface DistrictLayout {
  name: string;
  /** Extent along X, in metres; the District spans -width/2..width/2. */
  width: number;
  /** Extent along Z, in metres; the District spans -depth/2..depth/2. */
  depth: number;
  /** Everything solid: ground, curbs, buildings and the invisible walls at the District's edge. */
  solids: Solid[];
  /** Bodies of water, as boxes from the seabed up to the water surface. */
  water: Box[];
  waterLevel: number;
  landmarks: Landmark[];
  /** Palms and street lamps: solid, they stand in the way. */
  fixtures: Fixture[];
  /** What each tile is, row by row (north first); see tileCentre() for where a tile lies. */
  grid: {
    tileSize: number;
    columns: number;
    rows: number;
    kinds: TileKind[][];
  };
}

export class DistrictError extends Error {
  constructor(district: string, problem: string) {
    super(`District "${district}": ${problem}`);
    this.name = 'DistrictError';
  }
}

const BUILDING_STOREY_HEIGHT = 4;
/** How tall the Mall is (m), all over. */
export const MALL_HEIGHT = 14;
const WATER_LEVEL = -0.1;
const GROUND_BOTTOM = -4;
const EDGE_WALL_HEIGHT = 40;
const EDGE_WALL_THICKNESS = 1;

/** Height of the walkable top of each surface. Neighbouring walkable surfaces differ by less than a curb step. */
export const SURFACE_TOP: Record<SurfaceKind, number> = {
  road: 0,
  'parking-lot': 0,
  beach: 0,
  sidewalk: 0.15,
  park: 0.15,
  promenade: 0.15,
  pier: 0.3,
  'shallow-water': -0.3,
  'deep-water': -3,
};

type Tile = { surface: SurfaceKind } | { building: number; mall: boolean };

function parseTile(code: string): Tile | undefined {
  if (code in SURFACE_BY_CODE) return { surface: SURFACE_BY_CODE[code as keyof typeof SURFACE_BY_CODE] };
  if (/^[1-9]$/.test(code)) return { building: Number(code) * BUILDING_STOREY_HEIGHT, mall: false };
  if (code === 'M') return { building: MALL_HEIGHT, mall: true };
  return undefined;
}

function sameTile(a: Tile, b: Tile) {
  return 'surface' in a
    ? 'surface' in b && a.surface === b.surface
    : 'building' in b && a.building === b.building && a.mall === b.mall;
}

const isWater = (tile: Tile) =>
  'surface' in tile && (tile.surface === 'shallow-water' || tile.surface === 'deep-water');

/** Validates a District definition and builds its layout; throws DistrictError on invalid data. */
export function buildDistrict(definition: DistrictDefinition): DistrictLayout {
  const fail = (problem: string): never => {
    throw new DistrictError(definition.name, problem);
  };

  const { rows, tileSize } = definition;
  if (!(tileSize > 0)) fail('tile size must be positive');
  const columns = rows[0]?.length ?? 0;
  if (columns === 0) fail('the tile grid has no tiles');

  const tiles: Tile[][] = rows.map((row, rowIndex) => {
    if (row.length !== columns) fail(`row ${rowIndex} has ${row.length} tiles, expected ${columns}`);
    return [...row].map(
      (code, column) => parseTile(code) ?? fail(`unknown tile "${code}" at row ${rowIndex}, column ${column}`),
    );
  });

  const width = columns * tileSize;
  const depth = rows.length * tileSize;
  const toX = (col: number) => col * tileSize - width / 2;
  const toZ = (row: number) => row * tileSize - depth / 2;

  const solids: Solid[] = [];
  const water: Box[] = [];

  // Ground and buildings, merging runs of identical tiles within a row.
  tiles.forEach((row, rowIndex) => {
    let start = 0;
    for (let col = 1; col <= row.length; col++) {
      const current = row[start]!;
      const next = row[col];
      if (next && sameTile(next, current)) continue;

      const x0 = toX(start);
      const x1 = toX(col);
      const z0 = toZ(rowIndex);
      const z1 = toZ(rowIndex + 1);
      const slab = (bottom: number, top: number): Box => ({
        center: { x: (x0 + x1) / 2, y: (bottom + top) / 2, z: (z0 + z1) / 2 },
        halfExtents: { x: (x1 - x0) / 2, y: (top - bottom) / 2, z: (z1 - z0) / 2 },
      });

      if ('building' in current) {
        solids.push({ kind: 'sidewalk', box: slab(GROUND_BOTTOM, 0) });
        solids.push({ kind: current.mall ? 'mall' : 'building', box: slab(0, current.building) });
      } else {
        solids.push({ kind: current.surface, box: slab(GROUND_BOTTOM, SURFACE_TOP[current.surface]) });
        if (isWater(current)) water.push(slab(SURFACE_TOP[current.surface], WATER_LEVEL));
      }
      start = col;
    }
  });

  solids.push(...edgeWalls(width, depth));

  const landmarks = buildLandmarks(definition.landmarks, fail, (at) => {
    const tile = tiles[Math.floor(at.row)]?.[Math.floor(at.col)];
    return at.row < 0 || at.col < 0 ? undefined : tile;
  });
  const placeLandmark = (landmark: LandmarkDefinition, tile: Tile & { surface: SurfaceKind }): Landmark => ({
    name: landmark.name,
    kind: landmark.kind,
    position: { x: toX(landmark.at.col), y: SURFACE_TOP[tile.surface], z: toZ(landmark.at.row) },
    ...(landmark.prop && { prop: landmark.prop }),
    ...(landmark.vehicle && { vehicle: landmark.vehicle, heading: HEADINGS[landmark.facing ?? 'north'] }),
    ...(landmark.label !== undefined && { label: landmark.label }),
  });

  const layout = {
    name: definition.name,
    width,
    depth,
    solids,
    water,
    waterLevel: WATER_LEVEL,
    landmarks: landmarks.map(({ landmark, tile }) => placeLandmark(landmark, tile)),
    grid: {
      tileSize,
      columns,
      rows: rows.length,
      kinds: tiles.map((row) => row.map((tile) => ('building' in tile ? 'building' : tile.surface))),
    },
  };
  return { ...layout, fixtures: placeFixtures(layout) };
}

/** Invisible walls around the District, so nothing leaves it. */
function edgeWalls(width: number, depth: number): Solid[] {
  const y = EDGE_WALL_HEIGHT / 2 + GROUND_BOTTOM;
  const half = EDGE_WALL_THICKNESS / 2;
  const wall = (center: Vec3, halfX: number, halfZ: number): Solid => ({
    kind: 'edge',
    box: { center, halfExtents: { x: halfX, y: EDGE_WALL_HEIGHT / 2, z: halfZ } },
  });
  return [
    wall({ x: -width / 2 - half, y, z: 0 }, half, depth / 2 + EDGE_WALL_THICKNESS),
    wall({ x: width / 2 + half, y, z: 0 }, half, depth / 2 + EDGE_WALL_THICKNESS),
    wall({ x: 0, y, z: -depth / 2 - half }, width / 2 + EDGE_WALL_THICKNESS, half),
    wall({ x: 0, y, z: depth / 2 + half }, width / 2 + EDGE_WALL_THICKNESS, half),
  ];
}

/** Checks the Landmarks against each other and the tiles they stand on. */
function buildLandmarks(
  definitions: LandmarkDefinition[],
  fail: (problem: string) => never,
  tileAt: (at: LandmarkDefinition['at']) => Tile | undefined,
) {
  const names = new Set<string>();
  const placed = definitions.map((landmark) => {
    if (names.has(landmark.name)) fail(`Landmark name "${landmark.name}" is used twice`);
    names.add(landmark.name);

    const tile = tileAt(landmark.at);
    if (!tile) return fail(`Landmark "${landmark.name}" is outside the District`);
    if ('building' in tile) return fail(`Landmark "${landmark.name}" is inside a building`);
    if (isWater(tile)) return fail(`Landmark "${landmark.name}" is in the water`);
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
    return { landmark, tile };
  });

  for (const kind of REQUIRED_LANDMARKS) {
    if (!definitions.some((landmark) => landmark.kind === kind)) fail(`needs a "${kind}" Landmark`);
  }
  for (const kind of SINGLE_LANDMARKS) {
    if (definitions.filter((landmark) => landmark.kind === kind).length > 1) {
      fail(`has more than one "${kind}" Landmark`);
    }
  }
  return placed;
}

/** World position (on the ground plane) of the centre of the tile at (row, col). */
export function tileCentre(layout: Pick<DistrictLayout, 'grid' | 'width' | 'depth'>, row: number, col: number) {
  return {
    x: (col + 0.5) * layout.grid.tileSize - layout.width / 2,
    z: (row + 0.5) * layout.grid.tileSize - layout.depth / 2,
  };
}

function onlyLandmark(layout: DistrictLayout, kind: LandmarkKind): Landmark {
  const landmark = layout.landmarks.find((candidate) => candidate.kind === kind);
  if (!landmark) throw new DistrictError(layout.name, `needs a "${kind}" Landmark`);
  return landmark;
}

/** The Landmark the Player starts on. */
export const playerStart = (layout: DistrictLayout) => onlyLandmark(layout, 'player-start');

/** The Landmarks Vehicles are parked on, each with what is parked there and its heading. */
export const vehicleParkings = (layout: DistrictLayout) =>
  layout.landmarks
    .filter((landmark) => landmark.kind === 'vehicle-parking')
    .map((landmark) => ({ ...landmark, vehicle: landmark.vehicle!, heading: landmark.heading ?? 0 }));
