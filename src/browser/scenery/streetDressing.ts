import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SURFACE_TOP, type DistrictLayout, type SurfaceKind } from '../../game/district';
import { seededRandom } from './random';

const DASH_LENGTH = 2;
const DASH_SPACING = 4;

type Kind = SurfaceKind | 'building';

/** Palms, street lamps and road markings, each drawn as one instanced mesh. */
export function createStreetDressing(district: DistrictLayout): THREE.Group {
  const { grid } = district;
  const random = seededRandom(305);
  const kindAt = (row: number, col: number): Kind | undefined => grid.kinds[row]?.[col];
  const centre = (row: number, col: number) => ({
    x: (col + 0.5) * grid.tileSize - district.width / 2,
    z: (row + 0.5) * grid.tileSize - district.depth / 2,
  });

  const palms: THREE.Matrix4[] = [];
  const lamps: THREE.Matrix4[] = [];
  const dashes: THREE.Matrix4[] = [];
  const at = (x: number, y: number, z: number, yaw = 0, tilt = 0, scale = 1) =>
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, 0, 'YXZ')),
      new THREE.Vector3(scale, scale, scale),
    );

  grid.kinds.forEach((row, r) =>
    row.forEach((kind, c) => {
      const { x, z } = centre(r, c);
      const jitter = () => (random() - 0.5) * grid.tileSize * 0.5;

      // Palms along the promenade, on the beach next to it, and dotted around parks.
      const palmChance =
        kind === 'promenade' ? 1 : kind === 'park' ? 0.35 : kind === 'beach' && kindAt(r, c - 1) === 'promenade' ? 0.4 : 0;
      if (random() < palmChance) {
        palms.push(at(x + jitter(), SURFACE_TOP[kind as SurfaceKind], z + jitter(), random() * Math.PI * 2, (random() - 0.5) * 0.25, 0.85 + random() * 0.35));
      }

      // Street lamps on sidewalks that face a road, every other tile.
      if (kind === 'sidewalk' && (r + c) % 2 === 0) {
        const road = (
          [
            [0, -1],
            [0, 1],
            [-1, 0],
            [1, 0],
          ] as const
        ).find(([dr, dc]) => kindAt(r + dr, c + dc) === 'road');
        if (road) {
          const edge = grid.tileSize * 0.4;
          lamps.push(at(x + road[1] * edge, SURFACE_TOP.sidewalk, z + road[0] * edge));
        }
      }

      // Dashed centre lines of two-tile-wide roads; intersections stay unmarked.
      if (kind === 'road') {
        const isRoad = (dr: number, dc: number) => kindAt(r + dr, c + dc) === 'road';
        const half = grid.tileSize / 2;
        if (isRoad(1, 0) && !isRoad(-1, 0) && !isRoad(2, 0)) {
          for (let d = -half + DASH_SPACING / 2; d < half; d += DASH_SPACING) {
            dashes.push(at(x + d, 0.01, z + half, Math.PI / 2));
          }
        }
        if (isRoad(0, 1) && !isRoad(0, -1) && !isRoad(0, 2)) {
          for (let d = -half + DASH_SPACING / 2; d < half; d += DASH_SPACING) {
            dashes.push(at(x + half, 0.01, z + d));
          }
        }
      }
    }),
  );

  const dressing = new THREE.Group();
  dressing.add(instanced(palmTrunk(), new THREE.MeshStandardMaterial({ color: '#8a5a3c', flatShading: true }), palms));
  dressing.add(instanced(palmLeaves(), new THREE.MeshStandardMaterial({ color: '#2f9e5b', flatShading: true, side: THREE.DoubleSide }), palms));
  dressing.add(instanced(lampPole(), new THREE.MeshStandardMaterial({ color: '#2d2440', roughness: 0.5 }), lamps));
  dressing.add(
    instanced(
      new THREE.SphereGeometry(0.28, 10, 8).translate(0, 5.1, 0),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9f0').multiplyScalar(2.2), toneMapped: false }),
      lamps,
    ),
  );
  dressing.add(
    instanced(
      new THREE.PlaneGeometry(0.18, DASH_LENGTH).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#f4e9c8', roughness: 0.6 }),
      dashes,
    ),
  );
  return dressing;
}

function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, matrices: THREE.Matrix4[]) {
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

const PALM_HEIGHT = 6.5;

function palmTrunk() {
  return new THREE.CylinderGeometry(0.14, 0.26, PALM_HEIGHT, 7).translate(0, PALM_HEIGHT / 2, 0);
}

function palmLeaves() {
  const fronds = Array.from({ length: 7 }, (_, index) => {
    const frond = new THREE.BoxGeometry(3.2, 0.04, 0.7);
    frond.translate(1.6, 0, 0);
    frond.rotateZ(-0.45);
    frond.rotateY((index / 7) * Math.PI * 2);
    frond.translate(0, PALM_HEIGHT, 0);
    return frond;
  });
  return mergeGeometries(fronds)!;
}

function lampPole() {
  return new THREE.CylinderGeometry(0.07, 0.1, 5, 6).translate(0, 2.5, 0);
}
