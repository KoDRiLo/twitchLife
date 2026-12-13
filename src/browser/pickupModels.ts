import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { PickupKind, PickupSnapshot } from '../game/game';
import { childNamed } from './assets';
import { createPistolModel } from './pistolModel';
import { glowMaterial } from './scenery/helpers';

/**
 * How a Pickup is drawn (m, rad/s, s): its model this much bigger than life, hanging this high over the ground and
 * bobbing this much up and down this often, turning this fast; the neon ring under it, its colour by what it gives.
 */
const LOOK = { hover: 0.75, bob: 0.1, bobSeconds: 1.6, spin: 1.6, ring: { radius: 0.55, width: 0.07 } };
const SIZE: Record<PickupKind, number> = { pistol: 3.2, 'health-pack': 1.3, armor: 1.2, star: 1.5 };
const RING: Record<PickupKind, string> = { pistol: '#ffd23d', 'health-pack': '#ff3344', armor: '#3d7bff', star: '#ff8a1f' };
const GLOW = 2.2;
/** How much a Pickup's model lights itself, in its own colours. */
const OWN_GLOW = 0.3;

/** The Pickups: each its model turning and bobbing over a neon ring, all of it gone while it waits for its Respawn. */
export function createPickupModels(pickups: PickupSnapshot[], models: GLTF) {
  const object = new THREE.Group();
  const rings = new Map<PickupKind, THREE.Material>();
  const ringGeometry = new THREE.RingGeometry(LOOK.ring.radius - LOOK.ring.width, LOOK.ring.radius, 48).rotateX(-Math.PI / 2);
  const discGeometry = new THREE.CircleGeometry(LOOK.ring.radius - LOOK.ring.width, 48).rotateX(-Math.PI / 2);
  const model = (kind: PickupKind) => {
    if (kind === 'pistol') {
      // Upright, its grip down, as if held: seen whole as it turns.
      return createPistolModel().object;
    }
    return childNamed(models.scene, kind, 'pickups.glb').clone();
  };
  const drawn = pickups.map(({ kind, position }, index) => {
    const pickup = new THREE.Group();
    pickup.position.set(position.x, position.y, position.z);
    const material = rings.get(kind) ?? rings.set(kind, glowMaterial(RING[kind], GLOW, { cityLight: false })).get(kind)!;
    const ring = new THREE.Mesh(ringGeometry, material);
    ring.position.y = 0.03;
    const disc = new THREE.Mesh(
      discGeometry,
      new THREE.MeshBasicMaterial({ color: RING[kind], transparent: true, opacity: 0.18, depthWrite: false, toneMapped: false }),
    );
    disc.position.y = 0.025;
    const spinning = new THREE.Group();
    const shape = model(kind);
    shape.scale.multiplyScalar(SIZE[kind]);
    // A touch of light of its own, in its own colours, so it reads against any floor, indoors too.
    shape.traverse((part) => {
      if (!(part instanceof THREE.Mesh) || !(part.material instanceof THREE.MeshStandardMaterial)) return;
      part.material = part.material.clone();
      if (part.material.emissive.getHex() === 0) {
        part.material.emissive.copy(part.material.color);
        part.material.emissiveIntensity = OWN_GLOW;
      }
    });
    // Centred over the ring, whatever the model's own origin: measured at its size, before it hangs anywhere.
    shape.updateMatrixWorld(true);
    const middle = new THREE.Box3().setFromObject(shape).getCenter(new THREE.Vector3());
    shape.position.sub(middle);
    spinning.add(shape);
    pickup.add(ring, disc, spinning);
    object.add(pickup);
    return { pickup, spinning, phase: index * 0.7 };
  });
  let time = 0;

  return {
    object,
    update(snapshots: PickupSnapshot[], seconds: number) {
      time += seconds;
      snapshots.forEach(({ available }, index) => {
        const { pickup, spinning, phase } = drawn[index]!;
        pickup.visible = available;
        if (!available) return;
        spinning.rotation.y = time * LOOK.spin + phase;
        spinning.position.y = LOOK.hover + LOOK.bob * Math.sin(((time + phase) / LOOK.bobSeconds) * Math.PI * 2);
      });
    },
  };
}
