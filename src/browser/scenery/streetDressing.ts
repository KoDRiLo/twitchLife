import * as THREE from 'three';
import { tileCentre, type DistrictLayout, type TileKind } from '../../game/district';
import { FIXTURE_SHAPES, PALM_KINDS, fixtureRotation, type Fixture } from '../../game/fixtures';
import { PALETTE } from './palette';
import { glowMaterial } from './helpers';
import { PALM_MATERIAL, palmGeometry } from './palms';

const DASH_LENGTH = 2;
const DASH_SPACING = 4;
/** Parking bays on a parking lot: painted lines either side of each parked Vehicle, and across its back. */
const BAY = { width: 4.2, length: 6.4, line: 0.14 };
const LAMP_HEIGHT = FIXTURE_SHAPES['street-lamp'].height;

interface Placement {
  x: number;
  y: number;
  z: number;
  yaw?: number;
}

function matrixFor({ x, y, z, yaw = 0 }: Placement) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
    new THREE.Vector3(1, 1, 1),
  );
}

/** Where a Fixture stands, as the simulation has it (the same lean its solid trunk has). */
function fixtureMatrix(fixture: Fixture) {
  const { x, y, z, w } = fixtureRotation(fixture);
  const { position, scale } = fixture;
  return new THREE.Matrix4().compose(
    new THREE.Vector3(position.x, position.y, position.z),
    new THREE.Quaternion(x, y, z, w),
    new THREE.Vector3(scale, scale, scale),
  );
}

/**
 * The District's Fixtures (each kind of palm, street lamps), road markings and the parking bays painted round the
 * Vehicles parked on a parking lot, each drawn as one instanced mesh.
 */
export function createStreetDressing(district: DistrictLayout): THREE.Group {
  const { grid } = district;
  const kindAt = (row: number, col: number): TileKind | undefined => grid.kinds[row]?.[col];
  const placed = (kind: Fixture['kind']) =>
    district.fixtures.filter((fixture) => fixture.kind === kind).map(fixtureMatrix);
  const lamps = placed('street-lamp');
  const dashes: THREE.Matrix4[] = [];
  const bayLines: THREE.Matrix4[] = [];
  const bayEnds: THREE.Matrix4[] = [];
  const tileAt = ({ x, z }: { x: number; z: number }) =>
    kindAt(Math.floor((z + district.depth / 2) / grid.tileSize), Math.floor((x + district.width / 2) / grid.tileSize));
  for (const { kind, position, heading = 0 } of district.landmarks) {
    if (kind !== 'vehicle-parking' || tileAt(position) !== 'parking-lot') continue;
    // In the bay's own frame the Vehicle faces -z; its sides are at ±x and its back at +z.
    const bay = new THREE.Matrix4().compose(
      new THREE.Vector3(position.x, 0.012, position.z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading),
      new THREE.Vector3(1, 1, 1),
    );
    for (const side of [-1, 1]) bayLines.push(bay.clone().multiply(new THREE.Matrix4().makeTranslation((side * BAY.width) / 2, 0, 0)));
    bayEnds.push(bay.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, BAY.length / 2)));
  }

  grid.kinds.forEach((row, r) =>
    row.forEach((kind, c) => {
      const { x, z } = tileCentre(district, r, c);
      const half = grid.tileSize / 2;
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
    ...PALM_KINDS.map((kind) => instanced(palmGeometry(kind), PALM_MATERIAL, placed(kind))),
    instanced(lampPole(), new THREE.MeshStandardMaterial({ color: PALETTE.lampPole, roughness: 0.5 }), lamps),
    instanced(new THREE.SphereGeometry(0.28, 10, 8).translate(0, LAMP_HEIGHT + 0.1, 0), glowMaterial(PALETTE.lampGlobe, 2.2), lamps),
    instanced(
      new THREE.PlaneGeometry(0.18, DASH_LENGTH).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: PALETTE.roadMarking, roughness: 0.6 }),
      dashes,
    ),
    instanced(
      new THREE.PlaneGeometry(BAY.line, BAY.length).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: PALETTE.parkingLine, roughness: 0.6 }),
      bayLines,
    ),
    instanced(
      new THREE.PlaneGeometry(BAY.width + BAY.line, BAY.line).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: PALETTE.parkingLine, roughness: 0.6 }),
      bayEnds,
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

function lampPole() {
  return new THREE.CylinderGeometry(0.07, 0.1, LAMP_HEIGHT, 6).translate(0, LAMP_HEIGHT / 2, 0);
}
