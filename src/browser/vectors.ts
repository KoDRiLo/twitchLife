import * as THREE from 'three';
import type { Vec3 } from '../game/game';

/** A simulation point as a Three.js vector. */
export const toVector = ({ x, y, z }: Vec3) => new THREE.Vector3(x, y, z);
