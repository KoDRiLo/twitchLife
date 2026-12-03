import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WorldLayout } from '../../game/district';
import { PALETTE } from './palette';

/** A fence's look (m): posts this far apart, two rails across them. */
const POST = { spacing: 1.2, size: 0.11 };
/** The rails: how high each sits, as a share of the fence's height. */
const RAIL = { height: 0.07, thickness: 0.04, at: [0.4, 0.86] };

/**
 * The wooden fences: the low ones between promenade and beach, and the piers' railings; posts and two rails, filling
 * each fence's solid.
 */
export function createWoodenFences(world: WorldLayout): THREE.Group {
  const posts: THREE.BufferGeometry[] = [];
  const rails: THREE.BufferGeometry[] = [];
  for (const { kind, box } of world.solids) {
    if (kind !== 'fence' && kind !== 'pier-railing') continue;
    const { center, halfExtents: half } = box;
    const alongX = half.x > half.z;
    const length = 2 * (alongX ? half.x : half.z);
    const bottom = center.y - half.y;
    const height = half.y * 2;
    const place = (geometry: THREE.BufferGeometry, along: number, y: number) =>
      (alongX ? geometry : geometry.rotateY(Math.PI / 2)).translate(
        center.x + (alongX ? along : 0),
        bottom + y,
        center.z + (alongX ? 0 : along),
      );
    const count = Math.max(1, Math.round(length / POST.spacing));
    for (let i = 0; i <= count; i++) {
      const along = -length / 2 + POST.size / 2 + ((length - POST.size) * i) / count;
      posts.push(place(new THREE.BoxGeometry(POST.size, height, POST.size), along, height / 2));
    }
    for (const at of RAIL.at) {
      rails.push(place(new THREE.BoxGeometry(length, RAIL.height, RAIL.thickness), 0, at * height));
    }
  }
  const group = new THREE.Group();
  if (posts.length > 0) {
    group.add(
      new THREE.Mesh(mergeGeometries(posts), new THREE.MeshStandardMaterial({ color: PALETTE.beachFence.post, roughness: 0.9 })),
      new THREE.Mesh(mergeGeometries(rails), new THREE.MeshStandardMaterial({ color: PALETTE.beachFence.rail, roughness: 0.85 })),
    );
  }
  return group;
}
