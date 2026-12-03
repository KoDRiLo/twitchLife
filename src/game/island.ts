import type { GroundPoint, Solid, SolidKind } from './district';
import { slabBetween, type Vec3 } from './geometry';

/** A hill rising out of the sea from the seabed: an island, with a flat top and gentle slopes. */
export interface HillDefinition {
  name: string;
  /** Its middle, in tile units. */
  at: { col: number; row: number };
  /** How high its flat top stands (m). */
  height: number;
  /** The radius of its flat top, and of its foot on the seabed (m). */
  top: number;
  foot: number;
  /** A lighthouse stands in the middle of its top. */
  lighthouse?: boolean;
}

/** A hill in world coordinates; its surface is hillHeight's, and the same shape is drawn and is solid. */
export interface Hill {
  name: string;
  centre: GroundPoint;
  /** The seabed it rises from (m). */
  base: number;
  height: number;
  top: number;
  foot: number;
  lighthouse: boolean;
}

/**
 * A rope bridge: planks hung between ropes, sagging a little, from a wooden platform (with stairs down to the ground
 * below it, on the side away from the bridge) to the ground at its far end, which must be as high as the platform.
 */
export interface RopeBridgeDefinition {
  name: string;
  /** The middle of the platform, and where the bridge reaches the ground, in tile units. */
  from: { col: number; row: number };
  to: { col: number; row: number };
  /** How high the platform and the far end stand (m). */
  height: number;
}

/** The lighthouse (m): the radius of its tower (to the middle of each of its eight sides), and its height. */
export const LIGHTHOUSE = { radius: 2.4, height: 16 };
/**
 * A rope bridge (m): its planks' width and thickness, how many of them, how far its middle sags, how high the rope
 * nets along its sides (and round the platform and up the stairs) stand, and how thick; the platform's size and
 * thickness, and the stairs' slope (rad).
 */
export const ROPE_BRIDGE = {
  width: 1.6,
  plank: 0.2,
  planks: 16,
  sag: 1.2,
  net: 1.1,
  netThickness: 0.12,
  platform: 2.6,
  platformThickness: 0.3,
  stairsSlope: (25 * Math.PI) / 180,
};

/** How high a hill's surface is at `point`, or undefined beyond its foot: a smooth bump with a flat top. */
export function hillHeight(hill: Hill, point: GroundPoint): number | undefined {
  const r = Math.hypot(point.x - hill.centre.x, point.z - hill.centre.z);
  if (r > hill.foot) return undefined;
  const t = Math.min(1, Math.max(0, (r - hill.top) / (hill.foot - hill.top)));
  return hill.base + ((hill.height - hill.base) * (1 + Math.cos(Math.PI * t))) / 2;
}

/** How far from a hill's middle its surface stands `height` high (m): the inverse of hillHeight on its slopes. */
export function hillRadiusAt(hill: Hill, height: number): number {
  const share = Math.min(1, Math.max(0, (height - hill.base) / (hill.height - hill.base)));
  return hill.top + (hill.foot - hill.top) * (Math.acos(2 * share - 1) / Math.PI);
}

/** How finely a hill's surface is cut into triangles: rings out from its middle, and steps round. */
const HILL_RINGS = 28;
const HILL_SEGMENTS = 64;
/** How far below the seabed a hill's outer edge is sunk, so no seam shows. */
const HILL_SUNK = 0.5;

/**
 * A hill's surface as triangles (each facing up), for both its collider and its look: a fan of rings round its
 * middle, out to its foot.
 */
export function hillMesh(hill: Hill): { vertices: Float32Array; indices: Uint32Array } {
  const vertices: number[] = [hill.centre.x, hill.height, hill.centre.z];
  for (let ring = 1; ring <= HILL_RINGS; ring++) {
    const r = (hill.foot * ring) / HILL_RINGS;
    for (let step = 0; step < HILL_SEGMENTS; step++) {
      const angle = (step / HILL_SEGMENTS) * Math.PI * 2;
      const point = { x: hill.centre.x + r * Math.cos(angle), z: hill.centre.z + r * Math.sin(angle) };
      const y = ring === HILL_RINGS ? hill.base - HILL_SUNK : hillHeight(hill, point)!;
      vertices.push(point.x, y, point.z);
    }
  }
  const at = (ring: number, step: number) => 1 + (ring - 1) * HILL_SEGMENTS + (step % HILL_SEGMENTS);
  const indices: number[] = [];
  for (let step = 0; step < HILL_SEGMENTS; step++) {
    indices.push(0, at(1, step + 1), at(1, step));
    for (let ring = 1; ring < HILL_RINGS; ring++) {
      indices.push(at(ring, step), at(ring + 1, step + 1), at(ring + 1, step));
      indices.push(at(ring, step), at(ring, step + 1), at(ring + 1, step + 1));
    }
  }
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) };
}

/** The lighthouse's tower on its hill's top, solid as an octagon: two square boxes, one turned by 45°. */
export function lighthouseSolids(hill: Hill): Solid[] {
  const { radius, height } = LIGHTHOUSE;
  const sunk = 1;
  const box = {
    center: { x: hill.centre.x, y: hill.height + (height - sunk) / 2, z: hill.centre.z },
    halfExtents: { x: radius, y: (height + sunk) / 2, z: radius },
  };
  const eighth = Math.PI / 8;
  return [
    { kind: 'lighthouse', box },
    { kind: 'lighthouse', box, rotation: { x: 0, y: Math.sin(eighth), z: 0, w: Math.cos(eighth) } },
  ];
}

/** A rope bridge in world coordinates: see RopeBridgeDefinition; `ground` is how high its stairs come down to. */
export interface RopeBridge {
  name: string;
  from: GroundPoint;
  to: GroundPoint;
  height: number;
  ground: number;
}

/**
 * Where a rope bridge's parts are, for its solids and its look alike: points measured along it (from the platform's
 * middle) and across it (to the left, looking along it), its stairs' foot, and its planks' curve.
 */
export function ropeBridgeShape({ from, to, height, ground }: Pick<RopeBridge, 'from' | 'to' | 'height' | 'ground'>) {
  const { platform, sag, stairsSlope } = ROPE_BRIDGE;
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const along = { x: (to.x - from.x) / length, z: (to.z - from.z) / length };
  const across = { x: -along.z, z: along.x };
  /** The point `a` metres along the bridge from the platform's middle and `b` across it, at height `y`. */
  const at = (a: number, b: number, y: number): Vec3 => ({
    x: from.x + along.x * a + across.x * b,
    y,
    z: from.z + along.z * a + across.z * b,
  });
  const half = platform / 2;
  const span = length - half;
  return {
    along,
    across,
    at,
    /** Where the stairs start, at the platform's back, and how far back their foot is. */
    stairsTop: -half,
    stairsFoot: -half - (height - ground) / Math.tan(stairsSlope),
    /** The planks' curve: `s` from 0 at the platform's front to 1 at the far end, `side` metres across. */
    plank: (s: number, side = 0) => at(half + span * s, side, height - sag * 4 * s * (1 - s)),
    span,
  };
}

/** Where the stairs of a rope bridge from `from` to `to`, `height` up, come down: ask `groundTop` how high it is there. */
export function ropeBridgeGround(
  from: GroundPoint,
  to: GroundPoint,
  height: number,
  groundTop: (point: GroundPoint) => number,
): number {
  const { at, stairsFoot } = ropeBridgeShape({ from, to, height, ground: 0 });
  return groundTop(at(stairsFoot, 0, 0));
}

/**
 * A rope bridge's solids: its platform, the stairs down from it to the ground, the planks across to its far end, and
 * rope nets along every open side.
 */
export function ropeBridgeSolids(bridge: RopeBridge): Solid[] {
  const { width, plank, planks, net, netThickness, platform, platformThickness } = ROPE_BRIDGE;
  const { height, ground } = bridge;
  const { at, plank: curve, stairsTop, stairsFoot } = ropeBridgeShape(bridge);
  const slab = (kind: SolidKind, a: Vec3, b: Vec3, slabWidth: number, thickness: number): Solid => ({
    kind,
    ...slabBetween(a, b, slabWidth, thickness),
  });
  /** A rope net standing on the line from `a` to `b`. */
  const netAlong = (a: Vec3, b: Vec3) =>
    slab('rope-net', { ...a, y: a.y + net }, { ...b, y: b.y + net }, netThickness, net);
  const half = platform / 2;
  const edge = half - netThickness / 2;
  const beside = width / 2 + netThickness / 2;
  const solids: Solid[] = [];

  // The platform, netted along its two sides and either side of the bridge's start.
  solids.push(slab('rope-bridge', at(-half, 0, height), at(half, 0, height), platform, platformThickness));
  for (const side of [-1, 1]) {
    solids.push(netAlong(at(-half, side * edge, height), at(half, side * edge, height)));
    solids.push(netAlong(at(half, side * beside, height), at(half, side * edge, height)));
  }

  // The stairs, down from the platform's back to the ground, netted on both sides.
  solids.push(slab('rope-bridge', at(stairsFoot, 0, ground), at(stairsTop, 0, height), platform, platformThickness));
  for (const side of [-1, 1]) {
    solids.push(netAlong(at(stairsFoot, side * edge, ground), at(stairsTop, side * edge, height)));
  }

  // The planks across, hanging in a gentle curve, and the nets along them.
  for (let i = 0; i < planks; i++) {
    const [s0, s1] = [i / planks, (i + 1) / planks];
    solids.push(slab('rope-bridge', curve(s0), curve(s1), width, plank));
    for (const side of [-1, 1]) solids.push(netAlong(curve(s0, side * beside), curve(s1, side * beside)));
  }
  return solids;
}
