import type { Box } from './geometry';
import type { GroundPoint } from './district';

/**
 * A straight run of a quay's edge, where the quay (or the yard's concrete) meets open water: from `from` to `to` along
 * the edge, `out` the way to the water, `top` the quay's height.
 */
export interface Quayside {
  from: GroundPoint;
  to: GroundPoint;
  out: GroundPoint;
  top: number;
}

/**
 * The mooring bollards along a quayside (m): one every so far along it, in from its edge by so much; each a post this
 * wide and tall; none within `clear` of the end of a run, of a crane's leg, a pier, a boulder or a Landmark.
 */
export const BOLLARD = { every: 9, inFromEdge: 0.55, size: 0.34, height: 0.62, clear: 2.2 };

/** How long a quayside is (m). */
export const quaysideLength = ({ from, to }: Quayside) => Math.hypot(to.x - from.x, to.z - from.z);

/** The point `along` metres from a quayside's start and `inward` metres in from its edge, at its top. */
export function onQuayside(side: Quayside, along: number, inward: number): GroundPoint {
  const length = quaysideLength(side);
  const t = along / length;
  return {
    x: side.from.x + (side.to.x - side.from.x) * t - side.out.x * inward,
    z: side.from.z + (side.to.z - side.from.z) * t - side.out.z * inward,
  };
}

/** The bollards' feet along `sides`: evenly along each, but where `blocked` says something stands in the way. */
export function bollardFeet(sides: Quayside[], blocked: (point: GroundPoint) => boolean): { position: GroundPoint; top: number }[] {
  const { every, inFromEdge, clear } = BOLLARD;
  return sides.flatMap((side) => {
    const length = quaysideLength(side);
    const count = Math.floor((length - 2 * clear) / every) + 1;
    if (count < 1) return [];
    // Centred along the run, so its two ends are alike.
    const first = (length - (count - 1) * every) / 2;
    return Array.from({ length: count }, (_, i) => onQuayside(side, first + i * every, inFromEdge))
      .filter((position) => !blocked(position))
      .map((position) => ({ position, top: side.top }));
  });
}

/** A bollard's solid: its post, standing on the quay. */
export function bollardBox({ position, top }: { position: GroundPoint; top: number }): Box {
  const { size, height } = BOLLARD;
  return { center: { x: position.x, y: top + height / 2, z: position.z }, halfExtents: { x: size / 2, y: height / 2, z: size / 2 } };
}

/**
 * The runs of edge between the tiles `isQuay` says are quay and the tiles `isWater` says are open water, each straight
 * run as one Quayside. `rect` gives a tile's corners.
 */
export function findQuaysides(
  rows: number,
  columns: number,
  isQuay: (row: number, col: number) => boolean,
  isWater: (row: number, col: number) => boolean,
  rect: (row: number, col: number) => { x0: number; z0: number; x1: number; z1: number },
  top: (row: number, col: number) => number,
): Quayside[] {
  const sides: Quayside[] = [];
  // Each way the water may lie: its step in rows and columns.
  for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
    const along = dr === 0 ? 'rows' : 'columns';
    const lines = along === 'rows' ? columns : rows;
    const steps = along === 'rows' ? rows : columns;
    for (let line = 0; line < lines; line++) {
      let start: number | undefined;
      for (let step = 0; step <= steps; step++) {
        const [row, col] = along === 'rows' ? [step, line] : [line, step];
        const edge = step < steps && isQuay(row, col) && isWater(row + dr, col + dc);
        if (edge && start === undefined) start = step;
        if (!edge && start !== undefined) {
          const [first, last] = along === 'rows' ? [rect(start, line), rect(step - 1, line)] : [rect(line, start), rect(line, step - 1)];
          // The edge on the water's side of the tiles, from the first to the last.
          const from =
            dc === 1 ? { x: first.x1, z: first.z0 } : dc === -1 ? { x: first.x0, z: first.z0 } : dr === 1 ? { x: first.x0, z: first.z1 } : { x: first.x0, z: first.z0 };
          const to =
            dc === 1 ? { x: last.x1, z: last.z1 } : dc === -1 ? { x: last.x0, z: last.z1 } : dr === 1 ? { x: last.x1, z: last.z1 } : { x: last.x1, z: last.z0 };
          const [r0, c0] = along === 'rows' ? [start, line] : [line, start];
          sides.push({ from, to, out: { x: dc, z: dr }, top: top(r0, c0) });
          start = undefined;
        }
      }
    }
  }
  return sides;
}
