import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Solid, WorldLayout } from '../../game/district';
import type { Box } from '../../game/geometry';
import { glowMaterial, solidGeometry } from './helpers';
import { PALETTE } from './palette';

/** The neon strip along the top of each railing: its height (m) and how bright it glows. */
const RAILING_NEON = { height: 0.08, intensity: 2.4 };
/** The fountain (m): its basin's wall, the water just below the wall's top, the pedestal and jet, the spray. */
const FOUNTAIN = {
  wall: 0.45,
  waterBelowTop: 0.1,
  pedestal: { radius: 0.9, topRadius: 0.63, height: 1.3 },
  jet: { radius: 0.14, tipRadius: 0.06, height: 3.6 },
  spray: { radius: 1.26, height: 1.2, belowJetTip: 0.9 },
};
const JET_INTENSITY = 1.8;

/** The Bridge's railings (pale metal with a neon strip along the top) and the fountains, in a few draw calls. */
export function createBridgeAndFountains(world: WorldLayout): THREE.Group {
  const group = new THREE.Group();
  const railings = world.solids.filter(({ kind }) => kind === 'railing');
  if (railings.length > 0) {
    group.add(
      new THREE.Mesh(
        mergeGeometries(railings.map(solidGeometry)),
        new THREE.MeshStandardMaterial({ color: PALETTE.bridge.railing, roughness: 0.35, metalness: 0.6 }),
      ),
      new THREE.Mesh(mergeGeometries(railings.map(neonStrip)), glowMaterial(PALETTE.bridge.railingNeon, RAILING_NEON.intensity)),
    );
  }
  for (const basin of fountainBasins(world.solids)) group.add(fountain(basin));
  return group;
}

/** A thin strip along the top of a railing, turned with it. */
function neonStrip({ box, rotation }: Solid): THREE.BufferGeometry {
  const up = new THREE.Vector3(0, 1, 0);
  if (rotation) up.applyQuaternion(new THREE.Quaternion(rotation.x, rotation.y, rotation.z, rotation.w));
  const lift = box.halfExtents.y + RAILING_NEON.height / 2;
  return solidGeometry({
    kind: 'railing',
    box: {
      center: { x: box.center.x + up.x * lift, y: box.center.y + up.y * lift, z: box.center.z + up.z * lift },
      halfExtents: { x: box.halfExtents.x * 0.6, y: RAILING_NEON.height / 2, z: box.halfExtents.z },
    },
    ...(rotation && { rotation }),
  });
}

/** Each fountain's whole basin: the fountain's solids (one per row of tiles) joined where they touch. */
function fountainBasins(solids: Solid[]): Box[] {
  const basins: { min: THREE.Vector3; max: THREE.Vector3 }[] = [];
  for (const { kind, box } of solids) {
    if (kind !== 'fountain') continue;
    const centre = new THREE.Vector3(box.center.x, box.center.y, box.center.z);
    const half = new THREE.Vector3(box.halfExtents.x, box.halfExtents.y, box.halfExtents.z);
    const min = centre.clone().sub(half);
    const max = centre.clone().add(half);
    const part = new THREE.Box3(min, max);
    const touching = basins.find((basin) => new THREE.Box3(basin.min, basin.max).expandByScalar(0.01).intersectsBox(part));
    if (touching) {
      touching.min.min(min);
      touching.max.max(max);
    } else basins.push({ min, max });
  }
  return basins.map(({ min, max }) => ({
    center: { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 },
    halfExtents: { x: (max.x - min.x) / 2, y: (max.y - min.y) / 2, z: (max.z - min.z) / 2 },
  }));
}

/** A fountain filling `basin`: a stone wall round water, and a pedestal in the middle with a lit jet. */
function fountain({ center, halfExtents: half }: Box): THREE.Group {
  const bottom = center.y - half.y;
  const top = center.y + half.y;
  const height = top - bottom;
  const { pedestal, jet, spray } = FOUNTAIN;
  const wall = FOUNTAIN.wall;
  const stone = new THREE.MeshStandardMaterial({ color: PALETTE.fountain.basin, roughness: 0.7 });
  const box = (x: number, z: number, sizeX: number, sizeZ: number) =>
    new THREE.BoxGeometry(sizeX, height, sizeZ).translate(center.x + x, bottom + height / 2, center.z + z);
  const walls = mergeGeometries([
    box(0, -half.z + wall / 2, half.x * 2, wall),
    box(0, half.z - wall / 2, half.x * 2, wall),
    box(-half.x + wall / 2, 0, wall, half.z * 2 - wall * 2),
    box(half.x - wall / 2, 0, wall, half.z * 2 - wall * 2),
    new THREE.CylinderGeometry(pedestal.topRadius, pedestal.radius, pedestal.height, 12).translate(
      center.x,
      bottom + pedestal.height / 2,
      center.z,
    ),
  ]);
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(half.x * 2 - wall * 2, half.z * 2 - wall * 2)
      .rotateX(-Math.PI / 2)
      .translate(center.x, top - FOUNTAIN.waterBelowTop, center.z),
    new THREE.MeshStandardMaterial({ color: PALETTE.fountain.water, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.85 }),
  );
  const jetBottom = bottom + pedestal.height;
  const jetTip = jetBottom + jet.height;
  const jets = new THREE.Mesh(
    mergeGeometries([
      new THREE.CylinderGeometry(jet.tipRadius, jet.radius, jet.height, 8).translate(center.x, jetBottom + jet.height / 2, center.z),
      // A spray falling back round the jet.
      new THREE.ConeGeometry(spray.radius, spray.height, 12, 1, true).translate(center.x, jetTip - spray.belowJetTip, center.z),
    ]),
    glowMaterial(PALETTE.fountain.jet, JET_INTENSITY),
  );
  const group = new THREE.Group();
  group.add(new THREE.Mesh(walls, stone), water, jets);
  return group;
}
