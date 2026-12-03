import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Solid, WorldLayout } from '../../game/district';
import type { Box } from '../../game/geometry';
import { glowMaterial, solidGeometry } from './helpers';
import { PALETTE } from './palette';

/** The neon strip along the top of each railing: its height (m) and how bright it glows. */
const RAILING_NEON = { height: 0.08, intensity: 2.4 };
/** The fountain: its basin's rim, the water just below the rim, and the jets (m). */
const FOUNTAIN = { rim: 0.45, waterBelowRim: 0.1, pedestal: { radius: 0.9, height: 1.3 }, jet: { radius: 0.14, height: 3.6 } };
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
    const min = new THREE.Vector3(box.center.x - box.halfExtents.x, box.center.y - box.halfExtents.y, box.center.z - box.halfExtents.z);
    const max = new THREE.Vector3(box.center.x + box.halfExtents.x, box.center.y + box.halfExtents.y, box.center.z + box.halfExtents.z);
    const touching = basins.find((basin) => new THREE.Box3(basin.min, basin.max).expandByScalar(0.01).intersectsBox(new THREE.Box3(min, max)));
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

/** A fountain filling `basin`: a stone rim round water, and a pedestal in the middle with a lit jet. */
function fountain({ center, halfExtents: half }: Box): THREE.Group {
  const bottom = center.y - half.y;
  const top = center.y + half.y;
  const height = top - bottom;
  const rim = FOUNTAIN.rim;
  const stone = new THREE.MeshStandardMaterial({ color: PALETTE.fountain.basin, roughness: 0.7 });
  const box = (x: number, z: number, sizeX: number, sizeZ: number) =>
    new THREE.BoxGeometry(sizeX, height, sizeZ).translate(center.x + x, bottom + height / 2, center.z + z);
  const walls = mergeGeometries([
    box(0, -half.z + rim / 2, half.x * 2, rim),
    box(0, half.z - rim / 2, half.x * 2, rim),
    box(-half.x + rim / 2, 0, rim, half.z * 2 - rim * 2),
    box(half.x - rim / 2, 0, rim, half.z * 2 - rim * 2),
    new THREE.CylinderGeometry(FOUNTAIN.pedestal.radius * 0.7, FOUNTAIN.pedestal.radius, FOUNTAIN.pedestal.height, 12).translate(
      center.x,
      bottom + FOUNTAIN.pedestal.height / 2,
      center.z,
    ),
  ]);
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(half.x * 2 - rim * 2, half.z * 2 - rim * 2)
      .rotateX(-Math.PI / 2)
      .translate(center.x, top - FOUNTAIN.waterBelowRim, center.z),
    new THREE.MeshStandardMaterial({ color: PALETTE.fountain.water, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.85 }),
  );
  const jetBottom = bottom + FOUNTAIN.pedestal.height;
  const jets = new THREE.Mesh(
    mergeGeometries([
      new THREE.CylinderGeometry(FOUNTAIN.jet.radius * 0.4, FOUNTAIN.jet.radius, FOUNTAIN.jet.height, 8).translate(
        center.x,
        jetBottom + FOUNTAIN.jet.height / 2,
        center.z,
      ),
      // A spray falling back round the jet.
      new THREE.ConeGeometry(FOUNTAIN.pedestal.radius * 1.4, 1.2, 12, 1, true).translate(center.x, jetBottom + FOUNTAIN.jet.height - 0.9, center.z),
    ]),
    glowMaterial(PALETTE.fountain.jet, JET_INTENSITY),
  );
  const group = new THREE.Group();
  group.add(new THREE.Mesh(walls, stone), water, jets);
  return group;
}
