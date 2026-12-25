import type { Facing } from './district';
import type { Box, Vec3 } from './geometry';

/** From west to east and from north to south, in a building's own frame (m): x eastwards, z southwards. */
export type Rect = [west: number, east: number, north: number, south: number];

/** The box over `at` (a building's own frame) from `bottom` to `top`, the frame's origin at `origin` in the world. */
export const boxOver = (origin: Vec3, [west, east, north, south]: Rect, bottom: number, top: number): Box => ({
  center: { x: origin.x + (west + east) / 2, y: origin.y + (bottom + top) / 2, z: origin.z + (north + south) / 2 },
  halfExtents: { x: (east - west) / 2, y: (top - bottom) / 2, z: (south - north) / 2 },
});

/**
 * The ground a piece of furnishing's part takes up (`at`, from the piece's middle: from its left to its right as one
 * faces its front, from its back to its front) when the piece stands at (x, z) facing `facing`.
 */
export function turned([x0, x1, z0, z1]: Rect, x: number, z: number, facing: Facing): Rect {
  if (facing === 'south') return [x + x0, x + x1, z + z0, z + z1];
  if (facing === 'north') return [x - x1, x - x0, z - z1, z - z0];
  if (facing === 'east') return [x + z0, x + z1, z - x1, z - x0];
  return [x - z1, x - z0, z + x0, z + x1];
}

/**
 * What is left of `bounds` round `holes`, as rectangles: whole runs from west to east between the holes, carried on
 * southwards for as long as they stay the same. (The walls of a storey, round its rooms and doorways; a slab, round the
 * openings in it.)
 */
export function around(bounds: Rect, holes: Rect[]): Rect[] {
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
