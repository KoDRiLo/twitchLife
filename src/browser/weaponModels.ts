import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Firearm } from '../game/game';
import { childNamed } from './assets';
import { createPistolModel } from './pistolModel';

/**
 * Where each long gun's muzzle is in its model (m; the barrel towards +Z, the sights up, its origin at the grip): the
 * middle of the barrel's end (see tools/forma/weapons.forma and tools/forma/army-gear.forma).
 */
const MUZZLES: Record<Exclude<Firearm, 'pistol'>, THREE.Vector3Tuple> = {
  shotgun: [0, 0.098, 0.715],
  smg: [0, 0.092, 0.3],
  rifle: [0, 0.098, 0.59],
};

/** A Firearm as drawn: its model, the point its shots leave from, and where the hand closes round it (in the model). */
export interface FirearmModel {
  object: THREE.Object3D;
  muzzle: THREE.Object3D;
  grip: THREE.Vector3;
}

/**
 * The Firearms' models: the Pistol drawn in code; the Shotgun and the SMG out of `weapons` (weapons.glb), the Rifle the
 * Soldiers' out of `armyGear` (army-gear.glb). Each a new copy, its muzzle marked.
 */
export function createFirearmModel(kind: Firearm, models: { weapons: GLTF; armyGear: GLTF }): FirearmModel {
  if (kind === 'pistol') return createPistolModel();
  const object = (kind === 'rifle' ? childNamed(models.armyGear.scene, 'rifle', 'army-gear.glb') : childNamed(models.weapons.scene, kind, 'weapons.glb')).clone();
  object.position.set(0, 0, 0);
  object.quaternion.identity();
  const holder = new THREE.Group();
  holder.add(object);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(...MUZZLES[kind]);
  holder.add(muzzle);
  return { object: holder, muzzle, grip: new THREE.Vector3() };
}
