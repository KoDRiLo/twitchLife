import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WorldLayout } from '../../game/district';
import { PALETTE } from './palette';

/** The piles under a pier's deck (m): how far in from its edges, how many along each side, how thick, how deep. */
const PILES = { inset: 0.35, perSide: 3, radius: 0.16, bottom: -3.6 };

/** The round wooden piles a pier's deck stands on, down through the water into the seabed. */
export function createPierPosts(world: WorldLayout): THREE.Group {
  const piles: THREE.BufferGeometry[] = [];
  for (const { kind, box } of world.solids) {
    if (kind !== 'pier') continue;
    const { center, halfExtents: half } = box;
    const top = center.y - half.y;
    const height = top - PILES.bottom;
    const spread = (h: number) =>
      Array.from({ length: PILES.perSide }, (_, i) => -h + PILES.inset + ((2 * (h - PILES.inset)) * i) / (PILES.perSide - 1));
    for (const dx of spread(half.x)) {
      for (const dz of spread(half.z)) {
        piles.push(
          new THREE.CylinderGeometry(PILES.radius, PILES.radius, height, 8).translate(center.x + dx, PILES.bottom + height / 2, center.z + dz),
        );
      }
    }
  }
  const group = new THREE.Group();
  if (piles.length > 0) {
    group.add(new THREE.Mesh(mergeGeometries(piles), new THREE.MeshStandardMaterial({ color: PALETTE.wood.post, roughness: 0.9 })));
  }
  return group;
}
