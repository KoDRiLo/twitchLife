import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FLOWER_BED, FOUNTAIN, type Solid, type WorldLayout } from '../../game/district';
import type { Box } from '../../game/geometry';
import { glowMaterial, solidGeometry } from './helpers';
import { PALETTE } from './palette';

/** The neon strip along the top of each railing: its height (m) and how bright it glows. */
const RAILING_NEON = { height: 0.08, intensity: 2.4 };
/** How far under the top of a fountain's kerb its water lies (m). */
const FOUNTAIN_WATER_BELOW_TOP = 0.16;

/** The Bridge's railings (pale metal with a neon strip along the top) and the fountains' water and sculptures. */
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
  for (const basin of world.fountains) group.add(fountain(basin));
  return group;
}

/** A thin strip along the top of a railing, turned with it. */
function neonStrip({ box, rotation }: Solid): THREE.BufferGeometry {
  const up = new THREE.Vector3(0, 1, 0);
  if (rotation) up.applyQuaternion(new THREE.Quaternion(rotation.x, rotation.y, rotation.z, rotation.w));
  const lift = box.halfExtents.y + RAILING_NEON.height / 2;
  // Narrower than the railing: across it, whichever way it runs.
  const { x, z } = box.halfExtents;
  return solidGeometry({
    kind: 'railing',
    box: {
      center: { x: box.center.x + up.x * lift, y: box.center.y + up.y * lift, z: box.center.z + up.z * lift },
      halfExtents: { x: x < z ? x * 0.6 : x, y: RAILING_NEON.height / 2, z: x < z ? z : z * 0.6 },
    },
    ...(rotation && { rotation }),
  });
}

/**
 * A fountain's sculpture, turned on a lathe (m over the basin's floor): a profile from its foot on the plinth up past
 * a tall column, a wide bowl, a slimmer column, a smaller bowl, to a finial at the top.
 */
const SCULPTURE_PROFILE: [number, number][] = [
  [0, 0.5], [0.8, 0.5], [0.8, 0.72], [0.55, 0.88], [0.44, 1.2], [0.4, 1.7], [0.5, 1.88], [0.62, 1.98],
  [1.3, 2.18], [2.1, 2.36], [2.24, 2.5], [2.22, 2.6], [2.06, 2.6], [1.2, 2.5], [0.42, 2.46],
  [0.36, 2.7], [0.3, 3.3], [0.38, 3.46], [0.5, 3.56], [1.05, 3.74], [1.24, 3.86], [1.22, 3.96], [1.08, 3.96],
  [0.5, 3.88], [0.24, 3.9], [0.2, 4.3], [0.32, 4.42], [0.4, 4.62], [0.36, 4.86], [0.22, 5.06], [0.1, 5.26], [0, 5.4],
];
/**
 * The sculpture's look besides (m): its plinth (as wide as its solid), the water in its two bowls (how high, how wide),
 * the curtains of water falling from their rims (radius at the top), and the small spout over the finial.
 */
const SCULPTURE = {
  bowls: [
    { water: 2.52, radius: 2.06, rim: 2.6, lip: 2.25 },
    { water: 3.9, radius: 1.08, rim: 3.96, lip: 1.26 },
  ],
  spout: { from: 5.3, height: 0.7, radius: 0.18 },
};

/**
 * A fountain filling `basin`: water over its floor, just under its kerb's top (the kerb is drawn with the flower
 * beds'), and in the middle a stone sculpture of two bowls on a plinth, water spilling over their rims.
 */
function fountain({ center, halfExtents: half }: Box): THREE.Group {
  const floor = center.y - half.y;
  const top = center.y + half.y;
  const { kerb } = FLOWER_BED;
  const { plinth, plinthHeight } = FOUNTAIN.sculpture;
  const waterTop = top - FOUNTAIN_WATER_BELOW_TOP;
  const at = (geometry: THREE.BufferGeometry) => geometry.translate(center.x, floor, center.z);

  const stone = new THREE.Mesh(
    mergeGeometries([
      at(new THREE.CylinderGeometry(plinth / 2 / Math.cos(Math.PI / 8), plinth / 2 / Math.cos(Math.PI / 8), plinthHeight, 8).rotateY(Math.PI / 8).translate(0, plinthHeight / 2, 0)),
      at(new THREE.LatheGeometry(SCULPTURE_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), 28)),
    ]),
    new THREE.MeshStandardMaterial({ color: PALETTE.fountain.stone, roughness: 0.45, metalness: 0.05 }),
  );
  const waterMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.fountain.water,
    roughness: 0.08,
    metalness: 0.2,
    transparent: true,
    opacity: 0.8,
  });
  const fallingMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.fountain.falling,
    roughness: 0.1,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const pool = new THREE.PlaneGeometry(half.x * 2 - kerb * 2, half.z * 2 - kerb * 2).rotateX(-Math.PI / 2).translate(center.x, waterTop, center.z);
  const bowls = SCULPTURE.bowls.map(({ water, radius }) => at(new THREE.CircleGeometry(radius, 28).rotateX(-Math.PI / 2).translate(0, water, 0)));
  // Each bowl spills over its rim down into the one under it; the lowest into the pool.
  const curtains = SCULPTURE.bowls.map(({ rim, lip }, index) => {
    const below = index === 0 ? waterTop - floor : SCULPTURE.bowls[index - 1]!.water;
    const height = rim - below;
    return at(new THREE.CylinderGeometry(lip, lip + height * 0.12, height, 28, 1, true).translate(0, below + height / 2, 0));
  });
  const { spout } = SCULPTURE;
  curtains.push(at(new THREE.ConeGeometry(spout.radius, spout.height, 12, 1, true).rotateX(Math.PI).translate(0, spout.from + spout.height / 2, 0)));

  const group = new THREE.Group();
  group.add(
    stone,
    new THREE.Mesh(mergeGeometries([pool, ...bowls]), waterMaterial),
    new THREE.Mesh(mergeGeometries(curtains), fallingMaterial),
  );
  return group;
}
