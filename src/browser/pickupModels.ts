import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FIREARM_KINDS, type Firearm, type PickupKind, type PickupSnapshot } from '../game/game';
import { childNamed } from './assets';
import { glowMaterial } from './scenery/helpers';
import { createFirearmModel } from './weaponModels';

/**
 * How a Pickup is drawn (m, rad/s, s): its model this much bigger than life, hanging this high over the ground and
 * bobbing this much up and down this often, turning this fast; the neon ring under it, its colour by what it gives
 * (every Firearm's alike).
 */
const LOOK = { hover: 0.75, bob: 0.1, bobSeconds: 1.6, spin: 1.6, ring: { radius: 0.55, width: 0.07 } };
const SIZE: Record<PickupKind, number> = { pistol: 3.2, shotgun: 1, smg: 1.5, rifle: 1.1, 'health-pack': 1.3, armor: 1.2, star: 1.5 };
const WEAPON_RING = '#ffd23d';
const RING: Record<PickupKind, string> = {
  pistol: WEAPON_RING,
  shotgun: WEAPON_RING,
  smg: WEAPON_RING,
  rifle: WEAPON_RING,
  'health-pack': '#ff3344',
  armor: '#3d7bff',
  star: '#ff8a1f',
};
const GLOW = 2.2;
/** How much a Pickup's model lights itself, in its own colours. */
const OWN_GLOW = 0.3;
/**
 * A Firearm's model, dark as guns are, lights itself in its colours turned `tint` of the way to its ring's gold, this
 * much, so that it reads against a dark floor or a shop's black case.
 */
const WEAPON_GLOW = { tint: 0.6, intensity: 0.55 };
/** A Dropped Weapon blinks in its last `from` seconds, `rate` times a second, before it is gone. */
const BLINK = { from: 8, rate: 4 };

const isFirearmKind = (kind: PickupKind): kind is Firearm => (FIREARM_KINDS as readonly PickupKind[]).includes(kind);

/**
 * The Pickups (and the Dropped Weapons, which come and go): each its model turning and bobbing over a neon ring, all
 * of it gone while it waits for its Respawn. A Firearm's is the one the Player holds (out of `weapons`); the others'
 * are out of `models` (pickups.glb).
 */
export function createPickupModels(models: GLTF, weapons: { weapons: GLTF; armyGear: GLTF }) {
  const object = new THREE.Group();
  const rings = new Map<PickupKind, THREE.Material>();
  const ringGeometry = new THREE.RingGeometry(LOOK.ring.radius - LOOK.ring.width, LOOK.ring.radius, 48).rotateX(-Math.PI / 2);
  const discGeometry = new THREE.CircleGeometry(LOOK.ring.radius - LOOK.ring.width, 48).rotateX(-Math.PI / 2);
  // Upright, its grip down, as if held: seen whole as it turns.
  const model = (kind: PickupKind) => (isFirearmKind(kind) ? createFirearmModel(kind, weapons).object : childNamed(models.scene, kind, 'pickups.glb').clone());
  const drawn = new Map<string, { pickup: THREE.Group; spinning: THREE.Group; phase: number; materials: THREE.Material[]; geometries: THREE.BufferGeometry[] }>();
  let created = 0;

  const create = ({ kind, position }: PickupSnapshot) => {
    const pickup = new THREE.Group();
    pickup.position.set(position.x, position.y, position.z);
    const material = rings.get(kind) ?? rings.set(kind, glowMaterial(RING[kind], GLOW, { cityLight: false })).get(kind)!;
    const ring = new THREE.Mesh(ringGeometry, material);
    ring.position.y = 0.03;
    const discMaterial = new THREE.MeshBasicMaterial({ color: RING[kind], transparent: true, opacity: 0.18, depthWrite: false, toneMapped: false });
    const disc = new THREE.Mesh(discGeometry, discMaterial);
    disc.position.y = 0.025;
    const spinning = new THREE.Group();
    const shape = model(kind);
    shape.scale.multiplyScalar(SIZE[kind]);
    const materials: THREE.Material[] = [discMaterial];
    // The Pistol's model is built for it alone: its geometry goes with it.
    const geometries: THREE.BufferGeometry[] = [];
    // A touch of light of its own, in its own colours, so it reads against any floor, indoors too; a Firearm's golden.
    const gold = new THREE.Color(RING[kind]);
    shape.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      if (kind === 'pistol') geometries.push(part.geometry);
      if (!(part.material instanceof THREE.MeshStandardMaterial)) return;
      part.material = part.material.clone();
      materials.push(part.material);
      if (isFirearmKind(kind)) {
        part.material.emissive.copy(part.material.color).lerp(gold, WEAPON_GLOW.tint);
        part.material.emissiveIntensity = WEAPON_GLOW.intensity;
      } else if (part.material.emissive.getHex() === 0) {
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
    return { pickup, spinning, phase: created++ * 0.7, materials, geometries };
  };
  let time = 0;

  return {
    object,
    update(snapshots: PickupSnapshot[], seconds: number) {
      time += seconds;
      const here = new Set<string>();
      for (const snapshot of snapshots) {
        here.add(snapshot.id);
        let view = drawn.get(snapshot.id);
        if (!view) drawn.set(snapshot.id, (view = create(snapshot)));
        const { pickup, spinning, phase } = view;
        // A Dropped Weapon about to go blinks.
        const blinking = snapshot.dropped !== undefined && snapshot.dropped.secondsLeft < BLINK.from && Math.floor(time * BLINK.rate * 2) % 2 === 1;
        pickup.visible = snapshot.available && !blinking;
        if (!snapshot.available) continue;
        spinning.rotation.y = time * LOOK.spin + phase;
        spinning.position.y = LOOK.hover + LOOK.bob * Math.sin(((time + phase) / LOOK.bobSeconds) * Math.PI * 2);
      }
      // Taken for good, or gone: a Dropped Weapon.
      for (const [id, view] of drawn) {
        if (here.has(id)) continue;
        object.remove(view.pickup);
        for (const material of view.materials) material.dispose();
        for (const geometry of view.geometries) geometry.dispose();
        drawn.delete(id);
      }
    },
  };
}
