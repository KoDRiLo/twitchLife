import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SURFACE_TOP, tileCentre, type DistrictLayout, type TileKind } from '../../game/district';
import { PALETTE } from './palette';
import { seededRandom } from '../../game/random';
import { glowMaterial } from './helpers';

const DASH_LENGTH = 2;
const DASH_SPACING = 4;
const PALM_HEIGHT = 6.5;
/** Palms keep this far (m) from Targets, so they never stand in or through one. */
const PALM_CLEARANCE = 1.5;
const LAMP_HEIGHT = 5;

const NEIGHBOURS = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
] as const;

interface Placement {
  x: number;
  y: number;
  z: number;
  yaw?: number;
  tilt?: number;
  scale?: number;
}

function matrixFor({ x, y, z, yaw = 0, tilt = 0, scale = 1 }: Placement) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, 0, 'YXZ')),
    new THREE.Vector3(scale, scale, scale),
  );
}

/** Palms, street lamps and road markings, each drawn as one instanced mesh. */
export function createStreetDressing(district: DistrictLayout): THREE.Group {
  const { grid } = district;
  const random = seededRandom(305);
  const kindAt = (row: number, col: number): TileKind | undefined => grid.kinds[row]?.[col];
  const targets = district.landmarks.filter(({ kind }) => kind === 'target-dummy' || kind === 'breakable-prop');
  const clearOfTargets = (x: number, z: number) =>
    targets.every(({ position }) => Math.hypot(position.x - x, position.z - z) >= PALM_CLEARANCE);

  const palms: THREE.Matrix4[] = [];
  const lamps: THREE.Matrix4[] = [];
  const dashes: THREE.Matrix4[] = [];

  grid.kinds.forEach((row, r) =>
    row.forEach((kind, c) => {
      const { x, z } = tileCentre(district, r, c);
      const half = grid.tileSize / 2;
      const jitter = () => (random() - 0.5) * half;

      // Palms along the promenade, on the beach next to it, and dotted around parks.
      if (kind !== 'building') {
        const palmChance =
          kind === 'promenade' ? 1 : kind === 'park' ? 0.35 : kind === 'beach' && kindAt(r, c - 1) === 'promenade' ? 0.4 : 0;
        if (random() < palmChance) {
          const at = { x: x + jitter(), z: z + jitter() };
          const palm = matrixFor({
            ...at,
            y: SURFACE_TOP[kind],
            yaw: random() * Math.PI * 2,
            tilt: (random() - 0.5) * 0.25,
            scale: 0.85 + random() * 0.35,
          });
          if (clearOfTargets(at.x, at.z)) palms.push(palm);
        }
      }

      // Street lamps on sidewalks that face a road, every other tile.
      if (kind === 'sidewalk' && (r + c) % 2 === 0) {
        const road = NEIGHBOURS.find(([dr, dc]) => kindAt(r + dr, c + dc) === 'road');
        if (road) {
          const edge = grid.tileSize * 0.4;
          lamps.push(matrixFor({ x: x + road[1] * edge, y: SURFACE_TOP.sidewalk, z: z + road[0] * edge }));
        }
      }

      // Dashed centre lines of two-tile-wide roads; intersections stay unmarked.
      if (kind === 'road') {
        const isRoad = (dr: number, dc: number) => kindAt(r + dr, c + dc) === 'road';
        const dashLine = (alongX: boolean) => {
          for (let d = -half + DASH_SPACING / 2; d < half; d += DASH_SPACING) {
            dashes.push(
              alongX
                ? matrixFor({ x: x + d, y: 0.01, z: z + half, yaw: Math.PI / 2 })
                : matrixFor({ x: x + half, y: 0.01, z: z + d }),
            );
          }
        };
        if (isRoad(1, 0) && !isRoad(-1, 0) && !isRoad(2, 0)) dashLine(true);
        if (isRoad(0, 1) && !isRoad(0, -1) && !isRoad(0, 2)) dashLine(false);
      }
    }),
  );

  const dressing = new THREE.Group();
  dressing.add(
    instanced(palmTrunk(), new THREE.MeshStandardMaterial({ color: PALETTE.palmTrunk, flatShading: true }), palms),
    instanced(
      palmLeaves(),
      new THREE.MeshStandardMaterial({ color: PALETTE.palmLeaves, flatShading: true, side: THREE.DoubleSide }),
      palms,
    ),
    instanced(lampPole(), new THREE.MeshStandardMaterial({ color: PALETTE.lampPole, roughness: 0.5 }), lamps),
    instanced(new THREE.SphereGeometry(0.28, 10, 8).translate(0, LAMP_HEIGHT + 0.1, 0), glowMaterial(PALETTE.lampGlobe, 2.2), lamps),
    instanced(
      new THREE.PlaneGeometry(0.18, DASH_LENGTH).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: PALETTE.roadMarking, roughness: 0.6 }),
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

function palmTrunk() {
  return new THREE.CylinderGeometry(0.14, 0.26, PALM_HEIGHT, 7).translate(0, PALM_HEIGHT / 2, 0);
}

function palmLeaves() {
  const frondCount = 7;
  const fronds = Array.from({ length: frondCount }, (_, index) =>
    new THREE.BoxGeometry(3.2, 0.04, 0.7)
      .translate(1.6, 0, 0)
      .rotateZ(-0.45)
      .rotateY((index / frondCount) * Math.PI * 2)
      .translate(0, PALM_HEIGHT, 0),
  );
  return mergeGeometries(fronds);
}

function lampPole() {
  return new THREE.CylinderGeometry(0.07, 0.1, LAMP_HEIGHT, 6).translate(0, LAMP_HEIGHT / 2, 0);
}
