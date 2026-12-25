import type { GroundPoint } from './district';

/** A rectangle on the ground (m), west to east and north to south. */
export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/**
 * A Rocky Shore's ground: one surface over its tiles of rock and out into the water off them, solid all over (see
 * rockyShoreMesh), the same shape drawn as is solid.
 */
export interface RockyShore {
  /** Its tiles of rock, the water tiles round them and the other ground beside them. */
  rock: Rect[];
  water: Rect[];
  land: Rect[];
  /** Ways kept level, so what stands on them stands on the plain floor: a rope bridge's stairs. */
  level: { a: GroundPoint; b: GroundPoint; radius: number }[];
  /** How far out its surface reaches: the rock, and as far out into the water as its coast can go. */
  bounds: Rect;
}

/**
 * The shore's shape (m). Its floor stands `floor` high where it meets other ground and on its level ways, and rises
 * over the rest: in broad swells (`swell`, each `swellSize` across), rough all over (`grain`, `grainSize`), and in a
 * ridge of rock along the water (`rim` high, falling away over `rimWidth` inland). Calm within `calm` of other ground.
 * Out over the water it goes on for between `coast` metres (varying every `coastSize` along it, so its edge is never
 * straight and has no corners), then falls over `drop` metres in a broken face to `bottom`, under the seabed. Its
 * surface is cut into triangles `step` apart.
 */
export const ROCKY_SHORE = {
  floor: 0.15,
  swell: 0.5,
  swellSize: 9,
  grain: 0.14,
  grainSize: 1.6,
  rim: 0.7,
  rimWidth: 4,
  calm: 1.6,
  coast: [0.3, 3.5],
  coastSize: 7,
  drop: 3,
  bottom: -3.6,
  step: 1,
} as const;

/**
 * `rock` in stretches so far apart that no point off the shore of one is within reach of another's: each a shore of its
 * own, of the same shape as if they were all one.
 */
export function stretchesOfRock(rock: Rect[]): Rect[][] {
  const apart = 2 * (ROCKY_SHORE.coast[1] + ROCKY_SHORE.drop);
  const near = (a: Rect, b: Rect) => Math.hypot(Math.max(a.x0 - b.x1, 0, b.x0 - a.x1), Math.max(a.z0 - b.z1, 0, b.z0 - a.z1)) <= apart;
  const stretches: Rect[][] = [];
  for (const rect of rock) {
    const joined = stretches.filter((stretch) => stretch.some((other) => near(rect, other)));
    for (const stretch of joined) stretches.splice(stretches.indexOf(stretch), 1);
    stretches.push([...joined.flat(), rect]);
  }
  return stretches;
}

/** The shore over `rock`, out into `water`, calm by `land` and along `level`. */
export function rockyShore(rock: Rect[], water: Rect[], land: Rect[], level: RockyShore['level']): RockyShore {
  // A whole number of steps, so the grid's lines fall on the tiles' edges and the surface meets the ground beside it.
  const reach = Math.ceil((ROCKY_SHORE.coast[1] + ROCKY_SHORE.drop) / ROCKY_SHORE.step) * ROCKY_SHORE.step;
  const bounds = {
    x0: Math.min(...rock.map(({ x0 }) => x0)) - reach,
    z0: Math.min(...rock.map(({ z0 }) => z0)) - reach,
    x1: Math.max(...rock.map(({ x1 }) => x1)) + reach,
    z1: Math.max(...rock.map(({ z1 }) => z1)) + reach,
  };
  const near = (rect: Rect) => rect.x1 > bounds.x0 && rect.x0 < bounds.x1 && rect.z1 > bounds.z0 && rect.z0 < bounds.z1;
  return { rock, water: water.filter(near), land: land.filter(near), level, bounds };
}

/** How high a rocky shore's surface is at `point`, or undefined where it does not reach (over other ground, or past its edge). */
export function rockyShoreHeight(shore: RockyShore, point: GroundPoint): number | undefined {
  const { bounds } = shore;
  if (point.x < bounds.x0 || point.x > bounds.x1 || point.z < bounds.z0 || point.z > bounds.z1) return undefined;
  const { floor, swell, swellSize, grain, grainSize, rim, rimWidth, calm, coast, coastSize, drop, bottom } = ROCKY_SHORE;
  const out = distanceTo(shore.rock, point);
  if (out > 0 && !shore.water.some((rect) => inside(rect, point))) return undefined;
  const edge = coast[0] + (coast[1] - coast[0]) * noise(point.x / coastSize + 17.3, point.z / coastSize - 4.1);
  if (out > edge + drop) return undefined;

  // The floor: calm by other ground and on the level ways, rising elsewhere, highest in a ridge along the water.
  const fromLevel = Math.min(Infinity, ...shore.level.map(({ a, b, radius }) => distanceToSegment(point, a, b) - radius));
  const settled = smooth(Math.min(distanceTo(shore.land, point), fromLevel) / calm);
  const toWater = out > 0 ? 0 : distanceTo(shore.water, point);
  const ridge = rim * Math.max(0, 1 - toWater / rimWidth) ** 1.5 * (0.45 + 0.55 * noise(point.x / 4 + 3.7, point.z / 4 + 8.2));
  const rough = grain * noise(point.x / grainSize, point.z / grainSize);
  const top = floor + settled * (swell * fbm(point.x / swellSize, point.z / swellSize) + ridge + rough);
  if (out === 0) return top;

  // Off the rock: on to its coast, then down a broken face into the sea.
  const fall = smooth((out - edge) / drop);
  const broken = 0.9 * (noise(point.x / 1.3 - 5.5, point.z / 1.3 + 2.9) - 0.5) * Math.sin(Math.PI * fall);
  return Math.max(bottom, top + (bottom - top) * fall + broken);
}

/**
 * A rocky shore's surface as triangles (each facing up), for both its collider and its look: a grid `step` apart over
 * its rock and the water it reaches into.
 */
export function rockyShoreMesh(shore: RockyShore): { vertices: Float32Array; indices: Uint32Array } {
  const { step, bottom } = ROCKY_SHORE;
  const { x0, z0, x1, z1 } = shore.bounds;
  const columns = Math.ceil((x1 - x0) / step);
  const rows = Math.ceil((z1 - z0) / step);
  const vertices = new Float32Array((columns + 1) * (rows + 1) * 3);
  const heights: (number | undefined)[] = [];
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const point = { x: x0 + column * step, z: z0 + row * step };
      // At the very edge of the rock or the water, the side the cell is on decides; here, whichever reaches.
      const height = rockyShoreHeight(shore, point) ?? nearbyHeight(shore, point, step / 4);
      const i = row * (columns + 1) + column;
      heights[i] = height;
      vertices.set([point.x, height ?? bottom, point.z], i * 3);
    }
  }
  const indices: number[] = [];
  const at = (row: number, column: number) => row * (columns + 1) + column;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const corners = [at(row, column), at(row, column + 1), at(row + 1, column), at(row + 1, column + 1)];
      // Only cells wholly over the shore, and not wholly sunk under the seabed.
      const centre = { x: x0 + (column + 0.5) * step, z: z0 + (row + 0.5) * step };
      if (rockyShoreHeight(shore, centre) === undefined || corners.some((i) => heights[i] === undefined)) continue;
      if (corners.every((i) => heights[i]! <= bottom + 1e-3)) continue;
      const [a, b, c, d] = corners as [number, number, number, number];
      indices.push(a, c, b, b, c, d);
    }
  }
  return { vertices, indices: new Uint32Array(indices) };
}

/** The height just beside `point` (`by` m off it in any of four ways), for points on the shore's very edge. */
function nearbyHeight(shore: RockyShore, point: GroundPoint, by: number): number | undefined {
  for (const [dx, dz] of [[by, by], [-by, by], [by, -by], [-by, -by]] as const) {
    const height = rockyShoreHeight(shore, { x: point.x + dx, z: point.z + dz });
    if (height !== undefined) return height;
  }
  return undefined;
}

const inside = ({ x0, z0, x1, z1 }: Rect, { x, z }: GroundPoint) => x >= x0 && x <= x1 && z >= z0 && z <= z1;

/** How far `point` is from the nearest of `rects` (0 inside one). */
function distanceTo(rects: Rect[], { x, z }: GroundPoint): number {
  let nearest = Infinity;
  for (const { x0, z0, x1, z1 } of rects) {
    const dx = Math.max(x0 - x, 0, x - x1);
    const dz = Math.max(z0 - z, 0, z - z1);
    nearest = Math.min(nearest, Math.hypot(dx, dz));
    if (nearest === 0) return 0;
  }
  return nearest;
}

function distanceToSegment(point: GroundPoint, a: GroundPoint, b: GroundPoint): number {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(point.x - (a.x + t * dx), point.z - (a.z + t * dz));
}

/** 0 at or below 0, 1 at or above 1, easing between. */
const smooth = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};

/** A fixed number in [0, 1) for each corner of the unit grid. */
function lattice(x: number, z: number): number {
  const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

/** Smooth value noise in [0, 1], one wave per unit, the same every time. */
function noise(x: number, z: number): number {
  const [ix, iz] = [Math.floor(x), Math.floor(z)];
  const [fx, fz] = [smooth(x - ix), smooth(z - iz)];
  const top = lattice(ix, iz) + (lattice(ix + 1, iz) - lattice(ix, iz)) * fx;
  const bottom = lattice(ix, iz + 1) + (lattice(ix + 1, iz + 1) - lattice(ix, iz + 1)) * fx;
  return top + (bottom - top) * fz;
}

/** Noise in three octaves, each half the size and as strong as the last: in [0, 1]. */
function fbm(x: number, z: number): number {
  return (noise(x, z) * 4 + noise(x * 2 + 9.1, z * 2 - 3.3) * 2 + noise(x * 4 - 1.7, z * 4 + 6.4)) / 7;
}
