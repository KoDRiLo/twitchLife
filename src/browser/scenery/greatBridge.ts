import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CityLayout } from '../../game/district';
import { bakedGeometry, boxGeometry, glowMaterial, type SolidScenery } from './helpers';

/** How brightly the pylons' neon and the red lamps on their tops shine after dark. */
const GLOW = { neon: 2.4, beacon: 2.6 };

/**
 * The Great Bridge's pylons (tools/forma/great-bridge.forma), each with its cables and its length of the girders along
 * the deck: one mesh per material. The deck itself is drawn as the ground is. The camera keeps out of their legs.
 */
export function createGreatBridge(city: CityLayout, model: GLTF): SolidScenery {
  const group = new THREE.Group();
  if (city.pylons.length === 0) return { group, obstacles: [] };
  const parts = new Map<string, { material: THREE.Material; geometries: THREE.BufferGeometry[] }>();
  model.scene.updateMatrixWorld(true);
  model.scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || Array.isArray(node.material)) return;
    const source = node.material as THREE.MeshStandardMaterial;
    const { name } = source;
    const glows = name.startsWith('neon') ? GLOW.neon : name === 'beacon' ? GLOW.beacon : undefined;
    const part = parts.get(name) ?? { material: glows ? glowMaterial(`#${source.color.getHexString()}`, glows) : source.clone(), geometries: [] };
    parts.set(name, part);
    for (const { x, z } of city.pylons) part.geometries.push(bakedGeometry(node.geometry, new THREE.Matrix4().makeTranslation(x, 0, z).multiply(node.matrixWorld)));
  });
  for (const { material, geometries } of parts.values()) group.add(new THREE.Mesh(mergeGeometries(geometries), material));

  const legs = new THREE.Mesh(mergeGeometries(city.solids.filter(({ kind }) => kind === 'pylon').map(({ box }) => boxGeometry(box))), new THREE.MeshBasicMaterial());
  legs.visible = false;
  group.add(legs);
  return { group, obstacles: [legs] };
}
