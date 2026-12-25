import * as THREE from 'three';
import { PARKING_BAY, tileCentre, tileKindAt, type CityLayout, type TileKind } from '../../game/district';
import { groundDistance, type Vec3 } from '../../game/geometry';
import { FIXTURE_SHAPES, PALM_KINDS, STREET_LAMP, fixtureRotation, streetLamps, type Fixture } from '../../game/fixtures';
import type { FallenLampSnapshot } from '../../game/model';
import { PALETTE } from './palette';
import { bySquare, glowMaterial } from './helpers';
import { PALM_MATERIAL, palmGeometry } from './palms';
import { shadeTreeGeometry } from './trees';

const DASH_LENGTH = 2;
const DASH_SPACING = 4;
/** The Bridge's roadway: solid lines along its kerbs, this wide and this far in from them (m). */
const BRIDGE_EDGE_LINE = { width: 0.15, inset: 0.35 };
/** How far markings sit above what they are painted on (m), clear of it. */
const PAINT_LIFT = 0.012;
/** Parking bays on an open parking lot: painted lines either side of each parked Vehicle, and across its back. */
const BAY = { ...PARKING_BAY, line: 0.14 };
const LAMP_HEIGHT = FIXTURE_SHAPES['street-lamp'].height;
/** A fallen lamp shrinks away about its middle over its last this many seconds. */
const FALLEN_FADE_SECONDS = 0.5;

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
 * The City's Fixtures (each kind of palm, shade trees, street lamps), road markings and the parking bays painted round the
 * Vehicles parked on a parking lot, each drawn as one instanced mesh, the trees as one for each square of the City. A street lamp a Vehicle knocks down no longer
 * stands (see `knockDown`) until it stands again (`standUp`): it is drawn where it falls and lies, as the simulation has
 * it (see `update`).
 */
export function createStreetDressing(city: CityLayout) {
  /** The trees of `kind`, those of each square of the City one instanced mesh: they have many triangles. */
  const trees = (kind: Fixture['kind'], geometry: THREE.BufferGeometry) =>
    bySquare(city.fixtures.filter((fixture) => fixture.kind === kind), ({ position }) => position).map((square) => instanced(geometry, PALM_MATERIAL, square.map(fixtureMatrix)));
  const lampIds = streetLamps(city).map(({ id }) => id);
  const lamps = streetLamps(city).map(({ fixture }) => fixtureMatrix(fixture));
  const dashes: THREE.Matrix4[] = [];
  const bayLines: THREE.Matrix4[] = [];
  const bayEnds: THREE.Matrix4[] = [];
  const paintBay = (position: Vec3, heading: number) => {
    // In the bay's own frame the Vehicle faces -z; its sides are at ±x and its back at +z.
    const bay = new THREE.Matrix4().compose(
      new THREE.Vector3(position.x, position.y + PAINT_LIFT, position.z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading),
      new THREE.Vector3(1, 1, 1),
    );
    for (const side of [-1, 1]) bayLines.push(bay.clone().multiply(new THREE.Matrix4().makeTranslation((side * BAY.width) / 2, 0, 0)));
    bayEnds.push(bay.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, BAY.length / 2)));
  };
  for (const { position, heading } of city.parkingBays) paintBay(position, heading);
  for (const { kind, position, heading = 0 } of city.landmarks) {
    if (kind !== 'vehicle-parking' || tileKindAt(city, position) !== 'parking-lot') continue;
    // A Parking Garage has its own bays painted on every level (see createParkingGarages).
    if (city.parkingGarages.some(({ west, east, north, south }) => position.x > west && position.x < east && position.z > north && position.z < south)) continue;
    // One in a painted row of bays is painted already.
    if (city.parkingBays.some((bay) => groundDistance(bay.position, position) < BAY.width / 2)) continue;
    paintBay(position, heading);
  }

  for (const district of city.districts) {
    const { grid } = district;
    const kindAt = (row: number, col: number): TileKind | undefined => grid.kinds[row]?.[col];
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
  }

  const { centre: bridgeDashes, edges: bridgeEdges } = bridgeMarkings(city);
  dashes.push(...bridgeDashes);

  const poleGeometry = lampPole();
  const poleMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.lampPole, roughness: 0.5 });
  const globeGeometry = new THREE.SphereGeometry(STREET_LAMP.globe.radius, 10, 8).translate(0, LAMP_HEIGHT + STREET_LAMP.globe.above, 0);
  const globeMaterial = glowMaterial(PALETTE.lampGlobe, 2.2);
  const lampParts = [instanced(poleGeometry, poleMaterial, lamps), instanced(globeGeometry, globeMaterial, lamps)];
  /** Shows the lamp `id` standing, or not at all. */
  const show = (id: string, standing: boolean) => {
    const index = lampIds.indexOf(id);
    if (index < 0) return;
    for (const part of lampParts) {
      part.setMatrixAt(index, standing ? lamps[index]! : GONE);
      part.instanceMatrix.needsUpdate = true;
    }
  };

  const dressing = new THREE.Group();
  dressing.add(
    ...PALM_KINDS.flatMap((kind) => trees(kind, palmGeometry(kind))),
    ...trees('shade-tree', shadeTreeGeometry()),
    ...lampParts,
    instanced(
      new THREE.PlaneGeometry(0.18, DASH_LENGTH).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: PALETTE.roadMarking, roughness: 0.6 }),
      dashes,
    ),
    instanced(
      new THREE.PlaneGeometry(BRIDGE_EDGE_LINE.width, 1).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: PALETTE.roadMarking, roughness: 0.6 }),
      bridgeEdges,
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
  /** The street lamps knocked down, falling or lying where they fell, by id. */
  const fallen = new Map<string, THREE.Group>();
  const turnBefore = new THREE.Quaternion();
  const turnNow = new THREE.Quaternion();
  const footBefore = new THREE.Vector3();
  const footNow = new THREE.Vector3();
  const towardsMiddle = new THREE.Vector3();
  return {
    group: dressing,
    /** What a street lamp's globe is made of: its shards too. */
    globeGlass: globeMaterial,
    /** The street lamp `id`, knocked down by a Vehicle: it no longer stands (it falls, see `update`). */
    knockDown: (id: string) => show(id, false),
    /** The street lamp `id` standing again. */
    standUp: (id: string) => show(id, true),
    /**
     * Draws the street lamps knocked down where they are, `alpha` of the way from the simulation's `previous` step to
     * its `current` one; each shrinks away before it is gone.
     */
    update(previous: FallenLampSnapshot[], current: FallenLampSnapshot[], alpha: number) {
      for (const lamp of current) {
        let view = fallen.get(lamp.id);
        if (!view) {
          view = new THREE.Group().add(new THREE.Mesh(poleGeometry, poleMaterial), new THREE.Mesh(globeGeometry, globeMaterial));
          dressing.add(view);
          fallen.set(lamp.id, view);
        }
        const before = previous.find(({ id }) => id === lamp.id) ?? lamp;
        view.quaternion.slerpQuaternions(turnBefore.copy(before.rotation), turnNow.copy(lamp.rotation), alpha);
        view.position.lerpVectors(footBefore.copy(before.foot), footNow.copy(lamp.foot), alpha);
        view.children[1]!.visible = lamp.globe;
        const size = Math.min(1, lamp.secondsLeft / FALLEN_FADE_SECONDS);
        view.scale.setScalar(size);
        // About its middle: its foot comes in towards it.
        view.position.add(towardsMiddle.set(0, (LAMP_HEIGHT / 2) * (1 - size), 0).applyQuaternion(view.quaternion));
      }
      for (const [id, view] of fallen) {
        if (current.some((lamp) => lamp.id === id)) continue;
        dressing.remove(view);
        fallen.delete(id);
      }
    },
  };
}

/** An instance shrunk to nothing: not drawn. */
const GONE = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * The Bridges' road markings, painted on their roadways and sloping with their ramps: a dashed centre line where two runs
 * of roadway meet side by side, carrying on the road's own, and a solid line along each kerb. Each dash and line is
 * placed for a plane along z, one metre long for the lines (stretched to its run); turned to lie along x on a Bridge
 * that runs that way (its roadway's runs are longer along it).
 */
function bridgeMarkings(city: CityLayout) {
  const roadway = city.solids.filter(({ kind }) => kind === 'bridge-road');
  const centre: THREE.Matrix4[] = [];
  const edges: THREE.Matrix4[] = [];
  for (const solid of roadway) {
    const { center, halfExtents: half } = solid.box;
    const turn = solid.rotation
      ? new THREE.Quaternion(solid.rotation.x, solid.rotation.y, solid.rotation.z, solid.rotation.w)
      : new THREE.Quaternion();
    const eastWest = half.x > half.z;
    const [across, along] = eastWest ? [half.z, half.x] : [half.x, half.z];
    const painted = eastWest ? turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)) : turn;
    /** A point on the run's top, `a` across from its middle and `b` along it. */
    const onTop = (a: number, b: number) =>
      new THREE.Vector3(eastWest ? b : a, half.y + PAINT_LIFT, eastWest ? a : b).applyQuaternion(turn).add(new THREE.Vector3(center.x, center.y, center.z));
    const beside = (side: -1 | 1) =>
      roadway.some(
        ({ box }) =>
          Math.abs(box.center.x - (center.x + (eastWest ? 0 : side * 2 * across))) < 0.01 &&
          Math.abs(box.center.z - (center.z + (eastWest ? side * 2 * across : 0))) < 0.01,
      );
    if (beside(1)) {
      for (let d = -along + DASH_SPACING / 2; d < along; d += DASH_SPACING) {
        centre.push(new THREE.Matrix4().compose(onTop(across, d), painted, new THREE.Vector3(1, 1, 1)));
      }
    }
    for (const side of [-1, 1] as const) {
      if (beside(side)) continue;
      const a = side * (across - BRIDGE_EDGE_LINE.inset);
      edges.push(new THREE.Matrix4().compose(onTop(a, 0), painted, new THREE.Vector3(1, 1, along * 2)));
    }
  }
  return { centre, edges };
}

function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, matrices: THREE.Matrix4[]) {
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/** A street lamp's pole, its foot at the origin (the simulation's fallen one has the same corners: see fallenLamps.ts). */
function lampPole() {
  const { top, foot, sides } = STREET_LAMP.pole;
  return new THREE.CylinderGeometry(top, foot, LAMP_HEIGHT, sides).translate(0, LAMP_HEIGHT / 2, 0);
}
