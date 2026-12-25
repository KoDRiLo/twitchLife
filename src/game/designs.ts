import type { Facing, GroundPoint } from './district';
import type { Box, Quat, Vec3 } from './geometry';

/**
 * Buildings (and other things that stand) made to a set of designs, each drawn by the part of a Forma model named after
 * it: the ground a design takes up and what of it is solid, in its own frame, and such a design as placed in the world.
 */

/** A box of a design's own frame (m): x across its front, z from its back to its front (its front towards +Z), y up from its floor; sloped about its own middle by `slope` (rad), down towards the front if positive. */
export interface LocalBox {
  x: readonly [number, number];
  y: readonly [number, number];
  z: readonly [number, number];
  slope?: number;
}

export const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): LocalBox => ({ x: [x0, x1], y: [y0, y1], z: [z0, z1] });
/** A box `width` by `depth` round (x, z), from `bottom` to `top`. */
export const post = (x: number, z: number, width: number, depth: number, bottom: number, top: number) =>
  box(x - width / 2, x + width / 2, bottom, top, z - depth / 2, z + depth / 2);

/** A slab `thick` whose top runs from (z0, y0) to (z1, y1), as wide as from x0 to x1: a flight of stairs to walk up, a stand's rows. */
export function slab(x0: number, x1: number, from: readonly [number, number], to: readonly [number, number], thick = 0.3): LocalBox {
  const [[z0, y0], [z1, y1]] = from[0] < to[0] ? [from, to] : [to, from];
  const length = Math.hypot(z1 - z0, y1 - y0);
  const slope = -Math.atan2(y1 - y0, z1 - z0);
  // The middle of its top, and from there half its thickness straight into it.
  const [z, y] = [(z0 + z1) / 2 - Math.sin(slope) * (thick / 2), (y0 + y1) / 2 - Math.cos(slope) * (thick / 2)];
  return { x: [x0, x1], y: [y - thick / 2, y + thick / 2], z: [z - length / 2, z + length / 2], slope };
}

/** A design's build (m): the ground it takes up, how wide across its front and how deep; and what of it is solid, in its own frame. */
export interface DesignBuild {
  width: number;
  depth: number;
  solids: readonly LocalBox[];
}

/** Something built to a design as placed: the middle of its footprint on its floor, and its turn (rad) from its own frame about the vertical. */
export interface Placed<Design extends string> {
  design: Design;
  centre: Vec3;
  facing: Facing;
  turn: number;
}

/** A rectangle on the ground (m). */
export interface Area {
  west: number;
  east: number;
  north: number;
  south: number;
}

/** The turn from a design's own frame (front towards +Z, south) to its facing. */
const TURNS: Record<Facing, number> = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 };

export const placeDesign = <Design extends string>(design: Design, facing: Facing, centre: Vec3): Placed<Design> => ({ design, facing, centre, turn: TURNS[facing] });

/** A point of something placed's own frame (m), in the world. */
export function fromDesign({ centre, turn }: Pick<Placed<string>, 'centre' | 'turn'>, x: number, z: number): GroundPoint {
  const [cos, sin] = [Math.round(Math.cos(turn)), Math.round(Math.sin(turn))];
  return { x: centre.x + x * cos + z * sin, z: centre.z - x * sin + z * cos };
}

/** The ground something placed takes up. */
export function footprintOf(placed: Placed<string>, { width, depth }: DesignBuild): Area {
  const [a, b] = [fromDesign(placed, -width / 2, -depth / 2), fromDesign(placed, width / 2, depth / 2)];
  return { west: Math.min(a.x, b.x), east: Math.max(a.x, b.x), north: Math.min(a.z, b.z), south: Math.max(a.z, b.z) };
}

/** What of something placed is solid, in the world. */
export function designSolids(placed: Placed<string>, { solids }: DesignBuild): { box: Box; rotation?: Quat }[] {
  return solids.map(({ x, y, z, slope }) => {
    const [a, b] = [fromDesign(placed, x[0], z[0]), fromDesign(placed, x[1], z[1])];
    const center = { x: (a.x + b.x) / 2, y: placed.centre.y + (y[0] + y[1]) / 2, z: (a.z + b.z) / 2 };
    if (slope === undefined) return { box: { center, halfExtents: { x: Math.abs(b.x - a.x) / 2, y: (y[1] - y[0]) / 2, z: Math.abs(b.z - a.z) / 2 } } };
    // Sloped about its own x axis, then turned about the vertical.
    const [sx, cx, sy, cy] = [Math.sin(slope / 2), Math.cos(slope / 2), Math.sin(placed.turn / 2), Math.cos(placed.turn / 2)];
    return {
      box: { center, halfExtents: { x: (x[1] - x[0]) / 2, y: (y[1] - y[0]) / 2, z: (z[1] - z[0]) / 2 } },
      rotation: { x: cy * sx, y: sy * cx, z: -sy * sx, w: cy * cx },
    };
  });
}

/** Whether `point` is in `area`, or within `margin` (m) of it. */
export const inArea = ({ west, east, north, south }: Area, { x, z }: GroundPoint, margin = 0) =>
  x > west - margin && x < east + margin && z > north - margin && z < south + margin;

/** How far `point` is from `area` (m; 0 inside it). */
export const distanceToArea = ({ west, east, north, south }: Area, { x, z }: GroundPoint) =>
  Math.hypot(Math.max(west - x, 0, x - east), Math.max(north - z, 0, z - south));
