import * as THREE from 'three';
import { PARKING_BAY, tileCentre, tileKindAt, type CityLayout, type TileKind } from '../../game/district';
import { groundDistance, type Vec3 } from '../../game/geometry';
import { FIXTURE_SHAPES, PALM_KINDS, fixtureRotation, streetLamps, type Fixture } from '../../game/fixtures';
import { PALETTE } from './palette';
import { glowMaterial } from './helpers';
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
const GLOBE = { radius: 0.28, above: 0.1 };
/**
 * A knocked-down street lamp topples about its foot the way it was hit, as a rod does: a kick of `kick` rad/s per m/s of
 * the blow (at least `minKick`, at most `maxKick`), then gravity. It hits the ground, its globe smashing, bounces back up
 * `bounce` of the way, lies `lie` seconds and shrinks away over `fade`. Its foot slides on along the blow, `slide` of
 * its speed, slowing by `friction` m/s².
 */
const FALL = { kick: 0.08, minKick: 0.6, maxKick: 2.4, bounce: 0.25, lie: 5, fade: 0.5, slide: 0.15, friction: 8 };
const GRAVITY = 9.81;
/** How fast (rad/s²) the pole topples, per unit of the sine of its lean. */
const TOPPLE = (3 * GRAVITY) / (2 * LAMP_HEIGHT);
/** The thickest the pole is: lying, its axis is this far above the ground. */
const POLE_RADIUS = 0.1;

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
 * Vehicles parked on a parking lot, each drawn as one instanced mesh; a street lamp a Vehicle knocks down is gone (see
 * `knockDown`) until it stands again (`standUp`).
 */
export function createStreetDressing(city: CityLayout) {
  const placed = (kind: Fixture['kind']) =>
    city.fixtures.filter((fixture) => fixture.kind === kind).map(fixtureMatrix);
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
  const globeGeometry = new THREE.SphereGeometry(GLOBE.radius, 10, 8).translate(0, LAMP_HEIGHT + GLOBE.above, 0);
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
    ...PALM_KINDS.map((kind) => instanced(palmGeometry(kind), PALM_MATERIAL, placed(kind))),
    instanced(shadeTreeGeometry(), PALM_MATERIAL, placed('shade-tree')),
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
  /** The street lamps falling or lying where they fell, by id. */
  const falling = new Map<string, Falling>();
  const drop = (id: string) => {
    const fallen = falling.get(id);
    if (fallen) dressing.remove(fallen.lamp);
    falling.delete(id);
  };
  return {
    group: dressing,
    /**
     * The street lamp `id`, knocked down by a Vehicle along `push` (m/s): it topples that way, and `smashed` is told
     * where its globe smashes on the ground, how fast it was going and what it was made of.
     */
    knockDown(id: string, push: Vec3, smashed: (at: THREE.Vector3, by: THREE.Vector3, glass: THREE.Material) => void) {
      const index = lampIds.indexOf(id);
      if (index < 0) return;
      show(id, false);
      drop(id);
      const lamp = new THREE.Group().add(new THREE.Mesh(poleGeometry, poleMaterial), new THREE.Mesh(globeGeometry, globeMaterial));
      const foot = new THREE.Vector3().setFromMatrixPosition(lamps[index]!);
      lamp.position.copy(foot);
      dressing.add(lamp);
      const speed = Math.hypot(push.x, push.z);
      const towards = speed > 0.01 ? new THREE.Vector3(push.x / speed, 0, push.z / speed) : new THREE.Vector3(0, 0, 1);
      falling.set(id, {
        lamp,
        foot,
        ground: foot.y,
        towards,
        axis: new THREE.Vector3(towards.z, 0, -towards.x),
        lean: 0,
        spin: Math.min(FALL.maxKick, Math.max(FALL.minKick, FALL.kick * speed)),
        sliding: towards.clone().multiplyScalar(FALL.slide * speed),
        lying: undefined,
        smashed: () => {
          lamp.remove(lamp.children[1]!);
          const at = new THREE.Vector3(0, LAMP_HEIGHT + GLOBE.above, 0).applyQuaternion(lamp.quaternion).add(lamp.position);
          smashed(at, towards.clone().multiplyScalar(Math.max(2, speed * 0.3)), globeMaterial);
        },
      });
    },
    /** The street lamp `id` standing again. */
    standUp(id: string) {
      drop(id);
      show(id, true);
    },
    /** Moves the falling street lamps on by `seconds`. */
    update(seconds: number) {
      for (const [id, fallen] of falling) {
        if (fallen.lying === undefined) {
          fallen.spin += TOPPLE * Math.sin(fallen.lean) * seconds;
          fallen.lean += fallen.spin * seconds;
          if (fallen.lean >= Math.PI / 2) {
            fallen.lean = Math.PI / 2;
            if (fallen.lamp.children.length > 1) fallen.smashed();
            fallen.spin = -fallen.spin * FALL.bounce;
            // Too slow to bounce again: down for good.
            if (-fallen.spin < 0.4) fallen.lying = 0;
          }
        } else {
          fallen.lying += seconds;
          if (fallen.lying > FALL.lie + FALL.fade) {
            drop(id);
            continue;
          }
        }
        const left = Math.max(0, fallen.sliding.length() - FALL.friction * seconds);
        fallen.sliding.setLength(left);
        fallen.foot.addScaledVector(fallen.sliding, seconds);
        // Its foot rises as it tips, so that lying it rests on the ground and not half in it.
        fallen.lamp.position.set(fallen.foot.x, fallen.ground + POLE_RADIUS * Math.sin(fallen.lean), fallen.foot.z);
        fallen.lamp.quaternion.setFromAxisAngle(fallen.axis, fallen.lean);
        const fading = fallen.lying === undefined ? 1 : Math.min(1, (FALL.lie + FALL.fade - fallen.lying) / FALL.fade);
        fallen.lamp.scale.setScalar(fading);
      }
    },
  };
}

/** A street lamp knocked down: toppling, then lying where it fell (see FALL). */
interface Falling {
  lamp: THREE.Group;
  foot: THREE.Vector3;
  /** The height of its foot as it stood. */
  ground: number;
  /** Which way it falls, along the ground; it turns about `axis`. */
  towards: THREE.Vector3;
  axis: THREE.Vector3;
  /** How far it leans from upright (rad), and how fast. */
  lean: number;
  spin: number;
  /** How fast its foot slides along the ground. */
  sliding: THREE.Vector3;
  /** How long it has lain on the ground; undefined while it falls. */
  lying: number | undefined;
  /** Its globe smashing on the ground. */
  smashed: () => void;
}

/** An instance shrunk to nothing: not drawn. */
const GONE = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * The Bridge's road markings, painted on its roadway and sloping with its ramps: a dashed centre line where two runs
 * of roadway meet side by side, carrying on the road's own, and a solid line along each kerb. Each dash and line is
 * placed for a plane along z, one metre long for the lines (stretched to its run).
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
    /** A point on the run's top, `x` across from its middle and `z` along it, in its own frame. */
    const onTop = (x: number, z: number) =>
      new THREE.Vector3(x, half.y + PAINT_LIFT, z).applyQuaternion(turn).add(new THREE.Vector3(center.x, center.y, center.z));
    const beside = (side: -1 | 1) =>
      roadway.some(
        ({ box }) =>
          Math.abs(box.center.x - (center.x + side * 2 * half.x)) < 0.01 && Math.abs(box.center.z - center.z) < 0.01,
      );
    if (beside(1)) {
      for (let d = -half.z + DASH_SPACING / 2; d < half.z; d += DASH_SPACING) {
        centre.push(new THREE.Matrix4().compose(onTop(half.x, d), turn, new THREE.Vector3(1, 1, 1)));
      }
    }
    for (const side of [-1, 1] as const) {
      if (beside(side)) continue;
      const x = side * (half.x - BRIDGE_EDGE_LINE.inset);
      edges.push(new THREE.Matrix4().compose(onTop(x, 0), turn, new THREE.Vector3(1, 1, half.z * 2)));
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

function lampPole() {
  return new THREE.CylinderGeometry(0.07, 0.1, LAMP_HEIGHT, 6).translate(0, LAMP_HEIGHT / 2, 0);
}
