import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PALETTE } from './scenery/palette';

/** A GT racer's three colours: its body, the stripe down its middle, and its skirts and its wing's ends. */
export interface Livery {
  body: string;
  stripe: string;
  trim: string;
}

/** The colours the model is made in (see tools/dust3d/race-gt.py). */
const MADE: Livery = { body: '#f0efe9', stripe: '#1f9c9a', trim: '#ff6b7b' };
/** How near a vertex' colour is to one of them to be of it (each channel, linear). */
const NEAR = 0.02;

/** The Rivals' liveries, in the order of RIVALS. */
export const LIVERIES: readonly Livery[] = PALETTE.speedway.liveries;

/** The GT racer `gltf` painted in `livery`: a model of its own, whose vertices of the three colours are of the new ones. */
export function painted(gltf: GLTF, livery: Livery): GLTF {
  const from = (Object.keys(MADE) as (keyof Livery)[]).map((part) => ({ was: new THREE.Color(MADE[part]), now: new THREE.Color(livery[part]) }));
  const scene = gltf.scene.clone();
  const done = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const source = node.geometry as THREE.BufferGeometry;
    const colours = source.getAttribute('color');
    if (!colours) return;
    let geometry = done.get(source);
    if (!geometry) {
      geometry = source.clone();
      const own = geometry.getAttribute('color');
      for (let i = 0; i < own.count; i++) {
        const [r, g, b] = [own.getX(i), own.getY(i), own.getZ(i)];
        const swap = from.find(({ was }) => Math.abs(was.r - r) < NEAR && Math.abs(was.g - g) < NEAR && Math.abs(was.b - b) < NEAR);
        if (swap) own.setXYZ(i, swap.now.r, swap.now.g, swap.now.b);
      }
      done.set(source, geometry);
    }
    node.geometry = geometry;
  });
  return { ...gltf, scene };
}
