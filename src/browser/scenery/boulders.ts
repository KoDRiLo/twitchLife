import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { boulderPoints, type Fixture } from '../../game/fixtures';
import type { WorldLayout } from '../../game/district';
import { pick, seededRandom } from '../../game/random';
import { bySquare, projectUVs, tinted, type SolidScenery } from './helpers';
import { PALETTE } from './palette';
import { STONE_METRES, stoneTexture } from './stone';

/** The boulders on the rocky shores and under the island's cliffs: each the hull it is solid as, in a shade of rock. */
export function createBoulders(world: WorldLayout): SolidScenery {
  const random = seededRandom(1999);
  const hull = (boulder: Fixture) => {
    const { x, y, z } = boulder.position;
    const geometry = new ConvexGeometry(boulderPoints(boulder).map((point) => new THREE.Vector3(point.x, point.y, point.z)));
    return tinted(geometry.translate(x, y, z), pick(random, PALETTE.rock.shades));
  };
  const heaps = bySquare(
    world.fixtures.filter(({ kind }) => kind === 'boulder'),
    ({ position }) => position,
  );
  const group = new THREE.Group();
  if (heaps.length === 0) return { group, obstacles: [] };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, map: stoneTexture(), flatShading: true, roughness: 0.95 });
  const meshes = heaps.map((boulders) => {
    const geometry = mergeGeometries(boulders.map(hull));
    // A hull comes without texture coordinates: make room for them, then lay the stone on in metres.
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(geometry.getAttribute('position').count * 2, 2));
    projectUVs(geometry, STONE_METRES);
    return new THREE.Mesh(geometry, material);
  });
  group.add(...meshes);
  return { group, obstacles: meshes };
}
