import type { DistrictDefinition } from './game';

/** Flat placeholder District with a few test shapes, until Ocean Strip is built from tile data (#22). */
export const placeholderDistrict: DistrictDefinition = {
  size: 60,
  playerSpawn: { x: 0, y: 4, z: 0 },
  boxes: [
    // A raised sidewalk behind a 0.2 m curb.
    { center: { x: 0, y: 0.1, z: -12 }, halfExtents: { x: 8, y: 0.1, z: 4 } },
    // Steps: 0.3 m each, the last one too high to walk up.
    { center: { x: 10, y: 0.15, z: 0 }, halfExtents: { x: 1, y: 0.15, z: 2 } },
    { center: { x: 12, y: 0.3, z: 0 }, halfExtents: { x: 1, y: 0.3, z: 2 } },
    { center: { x: 14, y: 0.6, z: 0 }, halfExtents: { x: 1, y: 0.6, z: 2 } },
    // Buildings.
    { center: { x: -12, y: 4, z: -6 }, halfExtents: { x: 4, y: 4, z: 4 } },
    { center: { x: -10, y: 6, z: 10 }, halfExtents: { x: 3, y: 6, z: 3 } },
    { center: { x: 6, y: 3, z: 14 }, halfExtents: { x: 5, y: 3, z: 2 } },
    // A long wall to rub the camera against.
    { center: { x: 0, y: 1.5, z: 6 }, halfExtents: { x: 6, y: 1.5, z: 0.3 } },
  ],
};
