import type { GroundPoint, Landmark, Solid, WorldLayout } from './district';
import { groundDistance, rotate, type Vec3 } from './geometry';
import { hillHeight } from './island';

/** How far below the water surface the feet must be before the Player is out of their depth, in metres. */
const OUT_OF_DEPTH = 0.8;

/** True when `feet` stand in water deeper than the Player can wade in. */
export function isOutOfDepth(layout: WorldLayout, feet: Vec3): boolean {
  if (feet.y > layout.waterLevel - OUT_OF_DEPTH) return false;
  return layout.water.some(
    ({ center, halfExtents }) =>
      Math.abs(feet.x - center.x) <= halfExtents.x && Math.abs(feet.z - center.z) <= halfExtents.z,
  );
}

/** The shore Landmark closest to `point` (on the ground plane); the first listed wins ties. */
export function nearestShore(layout: WorldLayout, point: Vec3): Landmark {
  let best: Landmark | undefined;
  let bestDistance = Infinity;
  for (const landmark of layout.landmarks) {
    if (landmark.kind !== 'shore') continue;
    const distance = groundDistance(landmark.position, point);
    if (distance < bestDistance) {
      best = landmark;
      bestDistance = distance;
    }
  }
  if (!best) throw new Error(`"${layout.name}" has no shore Landmark`);
  return best;
}

/** Ground distance from `point` to the nearest water (0 inside it). */
export function distanceToWater(layout: WorldLayout, point: Vec3): number {
  let nearest = Infinity;
  for (const { center, halfExtents } of layout.water) {
    const dx = Math.max(0, Math.abs(point.x - center.x) - halfExtents.x);
    const dz = Math.max(0, Math.abs(point.z - center.z) - halfExtents.z);
    nearest = Math.min(nearest, Math.hypot(dx, dz));
  }
  return nearest;
}

/**
 * How high the ground under the water is at `point`: the seabed, the shelf of sand sloping up to the beach, a hill's
 * shore; undefined where there is no water.
 */
export function seabedHeight(layout: WorldLayout, point: GroundPoint): number | undefined {
  if (distanceToWater(layout, { ...point, y: 0 }) > 0) return undefined;
  let highest = -Infinity;
  for (const solid of layout.solids) {
    if (solid.kind !== 'shallow-water' && solid.kind !== 'deep-water') continue;
    highest = Math.max(highest, topAt(solid, point) ?? -Infinity);
  }
  for (const hill of layout.hills) highest = Math.max(highest, hillHeight(hill, point) ?? -Infinity);
  return Math.min(highest, layout.waterLevel);
}

/** How high `solid`'s top face is straight above or below `point`, if it lies over it. */
function topAt({ box: { center, halfExtents: half }, rotation }: Solid, point: GroundPoint): number | undefined {
  const up = rotation ? rotate(rotation, { x: 0, y: 1, z: 0 }) : { x: 0, y: 1, z: 0 };
  const onTop = { x: center.x + up.x * half.y, y: center.y + up.y * half.y, z: center.z + up.z * half.y };
  const y = onTop.y - (up.x * (point.x - onTop.x) + up.z * (point.z - onTop.z)) / up.y;
  // Where that is in the box's own frame: inside its top face, or not.
  const offset = { x: point.x - center.x, y: y - center.y, z: point.z - center.z };
  const local = rotation ? rotate({ ...rotation, w: -rotation.w }, offset) : offset;
  return Math.abs(local.x) <= half.x + 1e-6 && Math.abs(local.z) <= half.z + 1e-6 ? y : undefined;
}
