import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WorldLayout } from '../../game/district';
import { fixtureRotation, isSeaRock, SEA_ROCK_MODEL } from '../../game/fixtures';
import { pick, seededRandom } from '../../game/random';
import { childNamed } from '../assets';
import { projectUVs, tinted, type SolidScenery } from './helpers';
import { PALETTE } from './palette';
import { STONE_METRES, stoneTexture } from './stone';

/**
 * The Sea Rocks round Lighthouse Island: each its rock from the model (`model`), where the simulation stands it, in a
 * shade of rock with the same stone as the boulders.
 */
export function createSeaRocks(world: WorldLayout, model: GLTF): SolidScenery {
  const random = seededRandom(2026);
  const parts = world.fixtures.flatMap((fixture) => {
    if (!isSeaRock(fixture.kind)) return [];
    const mesh = childNamed(model.scene, SEA_ROCK_MODEL[fixture.kind], 'sea-rocks.glb') as THREE.Mesh;
    // Only where its corners are: its normals and texture coordinates are made afresh below.
    const geometry = new THREE.BufferGeometry().setAttribute('position', mesh.geometry.getAttribute('position').clone());
    geometry.setIndex(mesh.geometry.getIndex()?.clone() ?? null);
    const { position, scale } = fixture;
    const { x, y, z, w } = fixtureRotation(fixture);
    geometry.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(position.x, position.y, position.z),
        new THREE.Quaternion(x, y, z, w),
        new THREE.Vector3(scale, scale, scale),
      ),
    );
    const flat = geometry.toNonIndexed();
    flat.computeVertexNormals();
    flat.setAttribute('uv', new THREE.Float32BufferAttribute(flat.getAttribute('position').count * 2, 2));
    return [tinted(flat, pick(random, PALETTE.rock.shades))];
  });
  const group = new THREE.Group();
  if (parts.length === 0) return { group, obstacles: [] };
  const geometry = mergeGeometries(parts);
  projectUVs(geometry, STONE_METRES);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, map: stoneTexture(), flatShading: true, roughness: 0.95 }),
  );
  group.add(mesh);
  return { group, obstacles: [mesh] };
}
