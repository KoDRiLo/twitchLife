import * as THREE from 'three';
import type { WorldLayout } from '../../game/district';
import { rockyShoreMesh } from '../../game/rockyShore';
import { projectUVs, type SolidScenery } from './helpers';
import { PALETTE } from './palette';
import { STONE_METRES, stoneTexture } from './stone';

/** How far over the water (m) the rock is still dark with wet, and how much darker than dry rock it is there. */
const WET = { above: 0.35, shade: 0.55 };

/**
 * The Rocky Shores' ground, the same surface they are solid as: the stone of the boulders, each facet its own shade of
 * rock, dark where the sea wets it.
 */
export function createRockyShores(world: WorldLayout): SolidScenery {
  const group = new THREE.Group();
  const obstacles: THREE.Object3D[] = [];
  const shades = PALETTE.rock.shades.map((shade) => new THREE.Color(shade));
  for (const shore of world.rockyShores) {
    const { vertices, indices } = rockyShoreMesh(shore);
    const indexed = new THREE.BufferGeometry();
    indexed.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    indexed.setIndex(new THREE.BufferAttribute(indices, 1));
    const geometry = indexed.toNonIndexed();
    const position = geometry.getAttribute('position');
    const colours = new Float32Array(position.count * 3);
    const colour = new THREE.Color();
    for (let i = 0; i < position.count; i += 3) {
      const [x, y, z] = [0, 1, 2].map((axis) => (position.getComponent(i, axis) + position.getComponent(i + 1, axis) + position.getComponent(i + 2, axis)) / 3) as [number, number, number];
      // A fixed scatter, so each facet always has the same shade.
      const scatter = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
      colour.copy(shades[Math.floor(scatter * shades.length)]!);
      const wet = Math.max(0, Math.min(1, (world.waterLevel + WET.above - y) / WET.above));
      colour.multiplyScalar(1 - wet * (1 - WET.shade));
      for (let k = 0; k < 3; k++) colour.toArray(colours, (i + k) * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(position.count * 2, 2));
    geometry.computeVertexNormals();
    projectUVs(geometry, STONE_METRES);
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ vertexColors: true, map: stoneTexture(), flatShading: true, roughness: 0.95 }),
    );
    group.add(mesh);
    obstacles.push(mesh);
  }
  return { group, obstacles };
}
