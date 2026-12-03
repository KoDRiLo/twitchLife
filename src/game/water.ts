import type { DistrictLayout, Landmark } from './district';
import { groundDistance, type Vec3 } from './geometry';

/** How far below the water surface the feet must be before the Player is out of their depth, in metres. */
const OUT_OF_DEPTH = 0.8;

/** True when `feet` stand in water deeper than the Player can wade in. */
export function isOutOfDepth(district: DistrictLayout, feet: Vec3): boolean {
  if (feet.y > district.waterLevel - OUT_OF_DEPTH) return false;
  return district.water.some(
    ({ center, halfExtents }) =>
      Math.abs(feet.x - center.x) <= halfExtents.x && Math.abs(feet.z - center.z) <= halfExtents.z,
  );
}

/** The shore Landmark closest to `point` (on the ground plane); the first listed wins ties. */
export function nearestShore(district: DistrictLayout, point: Vec3): Landmark {
  let best: Landmark | undefined;
  let bestDistance = Infinity;
  for (const landmark of district.landmarks) {
    if (landmark.kind !== 'shore') continue;
    const distance = groundDistance(landmark.position, point);
    if (distance < bestDistance) {
      best = landmark;
      bestDistance = distance;
    }
  }
  if (!best) throw new Error(`District "${district.name}" has no shore Landmark`);
  return best;
}

/** Ground distance from `point` to the nearest water (0 inside it). */
export function distanceToWater(district: DistrictLayout, point: Vec3): number {
  let nearest = Infinity;
  for (const { center, halfExtents } of district.water) {
    const dx = Math.max(0, Math.abs(point.x - center.x) - halfExtents.x);
    const dz = Math.max(0, Math.abs(point.z - center.z) - halfExtents.z);
    nearest = Math.min(nearest, Math.hypot(dx, dz));
  }
  return nearest;
}
