import type { Box, Vec3 } from './geometry';

/**
 * Tile codes of a District map, one character per tile.
 * Digits are buildings: the digit times BUILDING_STOREY_HEIGHT is the building's height.
 */
const SURFACE_BY_CODE = {
  '.': 'road',
  '-': 'sidewalk',
  p: 'park',
  '=': 'promenade',
  s: 'beach',
  P: 'pier',
  '~': 'shallow-water',
  W: 'deep-water',
} as const;

export type SurfaceKind = (typeof SURFACE_BY_CODE)[keyof typeof SURFACE_BY_CODE];
export type SolidKind = SurfaceKind | 'building' | 'edge';

export type LandmarkKind =
  | 'player-start'
  | 'vehicle-parking'
  | 'shore'
  | 'target-dummy'
  | 'breakable-prop'
  /** A named place (pier, hotel, park) for missions to refer to. */
  | 'place';

const REQUIRED_LANDMARKS: LandmarkKind[] = ['player-start', 'vehicle-parking', 'shore'];

/** Hand-authored, data-only description of a District. */
export interface DistrictDefinition {
  name: string;
  /** Edge length of one tile, in metres. */
  tileSize: number;
  /** The map, north (−Z) row first; each character is a tile code. */
  rows: string[];
  landmarks: LandmarkDefinition[];
}

export interface LandmarkDefinition {
  name: string;
  kind: LandmarkKind;
  /** Position in tile units: (0, 0) is the north-west corner of the map, (0.5, 0.5) the centre of the first tile. */
  at: { col: number; row: number };
}

export interface Landmark {
  name: string;
  kind: LandmarkKind;
  /** Point on the walkable surface. */
  position: Vec3;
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
  /** Areas covered by water, as boxes from the seabed up to the water surface. */
  water: Box[];
  waterLevel: number;
  landmarks: Landmark[];
}

export class DistrictError extends Error {
  constructor(district: string, problem: string) {
    super(`District "${district}": ${problem}`);
    this.name = 'DistrictError';
  }
}

const BUILDING_STOREY_HEIGHT = 4;
const WATER_LEVEL = -0.1;
const GROUND_BOTTOM = -4;
const EDGE_WALL_HEIGHT = 40;

/** Height of the walkable top of each surface. */
const SURFACE_TOP: Record<SurfaceKind, number> = {
  road: 0,
  beach: 0,
  sidewalk: 0.15,
  park: 0.15,
  promenade: 0.15,
  pier: 0.3,
  'shallow-water': -0.5,
  'deep-water': -3,
};

type Tile = { surface: SurfaceKind } | { building: number };

function parseTile(code: string): Tile | undefined {
  if (code in SURFACE_BY_CODE) return { surface: SURFACE_BY_CODE[code as keyof typeof SURFACE_BY_CODE] };
  if (/^[1-9]$/.test(code)) return { building: Number(code) * BUILDING_STOREY_HEIGHT };
  return undefined;
}

const isWater = (tile: Tile) =>
  'surface' in tile && (tile.surface === 'shallow-water' || tile.surface === 'deep-water');

/** Validates a District definition and builds its layout; throws DistrictError on invalid data. */
export function buildDistrict(definition: DistrictDefinition): DistrictLayout {
  const fail = (problem: string): never => {
    throw new DistrictError(definition.name, problem);
  };

  const { rows, tileSize } = definition;
  if (rows.length === 0) fail('the map has no rows');
  const columns = rows[0]!.length;

  const tiles: Tile[][] = rows.map((row, rowIndex) => {
    if (row.length !== columns) fail(`row ${rowIndex} has ${row.length} tiles, expected ${columns}`);
    return [...row].map((code, column) => {
      return parseTile(code) ?? fail(`unknown tile "${code}" at row ${rowIndex}, column ${column}`);
    });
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
      if (next && JSON.stringify(next) === JSON.stringify(current)) continue;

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
        solids.push({ kind: 'building', box: slab(0, current.building) });
      } else {
        solids.push({ kind: current.surface, box: slab(GROUND_BOTTOM, SURFACE_TOP[current.surface]) });
        if (isWater(current)) water.push(slab(SURFACE_TOP[current.surface], WATER_LEVEL));
      }
      start = col;
    }
  });

  // Invisible walls around the District.
  const wallThickness = 1;
  const wall = (center: Vec3, halfX: number, halfZ: number): Solid => ({
    kind: 'edge',
    box: { center, halfExtents: { x: halfX, y: EDGE_WALL_HEIGHT / 2, z: halfZ } },
  });
  const wallY = EDGE_WALL_HEIGHT / 2 + GROUND_BOTTOM;
  solids.push(
    wall({ x: -width / 2 - wallThickness / 2, y: wallY, z: 0 }, wallThickness / 2, depth / 2 + wallThickness),
    wall({ x: width / 2 + wallThickness / 2, y: wallY, z: 0 }, wallThickness / 2, depth / 2 + wallThickness),
    wall({ x: 0, y: wallY, z: -depth / 2 - wallThickness / 2 }, width / 2 + wallThickness, wallThickness / 2),
    wall({ x: 0, y: wallY, z: depth / 2 + wallThickness / 2 }, width / 2 + wallThickness, wallThickness / 2),
  );

  // Landmarks.
  const seen = new Set<string>();
  const landmarks = definition.landmarks.map(({ name, kind, at }): Landmark => {
    if (seen.has(name)) fail(`Landmark name "${name}" is used twice`);
    seen.add(name);

    const tile = tiles[Math.floor(at.row)]?.[Math.floor(at.col)];
    if (!tile || at.row < 0 || at.col < 0) return fail(`Landmark "${name}" is outside the District`);
    if ('building' in tile) return fail(`Landmark "${name}" is inside a building`);
    if (isWater(tile)) return fail(`Landmark "${name}" is in the water`);

    return { name, kind, position: { x: toX(at.col), y: SURFACE_TOP[tile.surface], z: toZ(at.row) } };
  });

  for (const kind of REQUIRED_LANDMARKS) {
    if (!landmarks.some((landmark) => landmark.kind === kind)) fail(`needs a "${kind}" Landmark`);
  }

  return { name: definition.name, width, depth, solids, water, waterLevel: WATER_LEVEL, landmarks };
}
