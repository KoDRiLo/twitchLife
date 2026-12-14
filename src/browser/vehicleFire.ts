import * as THREE from 'three';
import type { VehicleCondition, VehicleType } from '../game/game';
import { PALETTE } from './scenery/palette';

/**
 * A Vehicle's Smoking and Burning as drawn (s, m, m/s): smoke rising from under its bonnet, a puff `every` so often,
 * white while it is Smoking, black once its Health is down to a quarter, thick and black while it burns, thin from a
 * Wreck; flames licking up all over it while it burns.
 */
const SMOKE: Record<Exclude<VehicleCondition, 'whole'>, { every: number; colour: string; opacity: number; seconds: number; from: number; to: number; rise: number }> = {
  smoking: { every: 0.25, colour: PALETTE.vehicleFire.whiteSmoke, opacity: 0.45, seconds: 3, from: 0.25, to: 1.1, rise: 1.4 },
  'smoking-black': { every: 0.16, colour: PALETTE.vehicleFire.blackSmoke, opacity: 0.55, seconds: 3.4, from: 0.3, to: 1.4, rise: 1.7 },
  burning: { every: 0.07, colour: PALETTE.vehicleFire.burningSmoke, opacity: 0.55, seconds: 4.5, from: 0.45, to: 2, rise: 2.4 },
  wreck: { every: 0.5, colour: PALETTE.vehicleFire.blackSmoke, opacity: 0.3, seconds: 3.5, from: 0.3, to: 1.2, rise: 1.2 },
};
/**
 * The smoke rises on, slowing a little (by `rising` of its speed a second), and drifts off on the `breeze` (m/s), the more
 * the older it is: at its end, `spreading` times the breeze; the column leans over as it rises.
 */
const DRIFT = { rising: 0.15, breeze: new THREE.Vector3(0.5, 0, 0.2), spreading: 1.2 };
/**
 * Its flames: tongues of fire licking up off it, a new one `every` so often from somewhere over it (most over its
 * bonnet), each rising at about `rise` m/s, swelling to about `size` across (`tall` times as tall) and dying away in about
 * `seconds`: pale yellow at first, then orange, then a deep red, glowing (`glow` times as bright) enough to bloom, as a
 * Blast's fireball does. A burning one's smoke rises from `over` above it, over its flames.
 */
const FLAMES = { every: 0.02, seconds: 0.65, size: 0.6, tall: 1.5, rise: 2, glow: 1.7, over: 0.9 };
/** The light of the fire nearest the camera, flickering about `intensity`. */
const FIRE_LIGHT = { intensity: 110, reach: 18, decay: 1.6, over: 1.2 };
/** Smoke thins out as the camera comes near it (m from its edge): gone within `clear`, whole from `clear + fade` off. */
const NEAR_SMOKE = { clear: 0.8, fade: 5 };
/** How many of each may show at once (the oldest puff giving way). */
const MOST = { puffs: 160, flames: 240 };

interface Puff {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  velocity: THREE.Vector3;
  age: number;
  seconds: number;
  from: number;
  to: number;
  opacity: number;
}

interface Flame {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  age: number;
  seconds: number;
  size: number;
  /** Which way it is turned about the upright (rad). */
  turn: number;
}

/** What is kept of each Vehicle shown: when it puffs next, and when a flame licks up off it next (s). */
interface Kept {
  puffIn: number;
  flameIn: number;
}

/**
 * The smoke and fire of the Vehicles: each frame, every Vehicle model is shown with its condition (`show`), then all are
 * moved on (`update`). A Vehicle no longer shown makes no more smoke; what it made drifts off and fades.
 */
export function createVehicleFires() {
  const object = new THREE.Group();
  const puffGeometry = new THREE.IcosahedronGeometry(1, 1);
  const puffs: Puff[] = [];
  const spare: Puff[] = [];
  const puff = (at: THREE.Vector3, colour: string, style: (typeof SMOKE)[keyof typeof SMOKE]) => {
    if (puffs.length >= MOST.puffs) spare.push(puffs.shift()!);
    const smoke =
      spare.pop() ??
      (() => {
        const mesh = new THREE.Mesh(puffGeometry, new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false }));
        object.add(mesh);
        return { mesh, velocity: new THREE.Vector3(), age: 0, seconds: 0, from: 0, to: 0, opacity: 0 };
      })();
    smoke.mesh.material.color.set(colour);
    smoke.mesh.position.copy(at);
    smoke.mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    smoke.mesh.visible = true;
    smoke.velocity.set((Math.random() - 0.5) * 0.4, style.rise * (0.8 + Math.random() * 0.4), (Math.random() - 0.5) * 0.4);
    Object.assign(smoke, { age: 0, seconds: style.seconds * (0.8 + Math.random() * 0.4), from: style.from, to: style.to * (0.8 + Math.random() * 0.4), opacity: style.opacity });
    puffs.push(smoke);
  };

  // The flames: low, glowing balls of fire (not added to what is behind them, which by day bleaches them white), each
  // shaded by its age.
  const flames: Flame[] = [];
  const spareFlames: Flame[] = [];
  const flameMesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.5, 1),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }),
    MOST.flames,
  );
  flameMesh.count = 0;
  flameMesh.frustumCulled = false;
  // Drawn after the smoke: the flames show through the smoke over them.
  flameMesh.renderOrder = 1;
  flameMesh.setColorAt(0, new THREE.Color());
  object.add(flameMesh);
  const shades = PALETTE.vehicleFire.flames.map((shade) => new THREE.Color(shade));
  /** A flame's colour `t` (0–1) through its life, along the fire's shades, dimming as it dies away. */
  const shade = (t: number, into: THREE.Color) => {
    const along = t * (shades.length - 1);
    const from = Math.min(shades.length - 2, Math.floor(along));
    return into.lerpColors(shades[from]!, shades[from + 1]!, along - from).multiplyScalar(FLAMES.glow * (1 - 0.6 * t));
  };
  const lick = (car: THREE.Object3D, type: VehicleType) => {
    if (flames.length >= MOST.flames) spareFlames.push(flames.shift()!);
    const flame = spareFlames.pop() ?? { position: new THREE.Vector3(), velocity: new THREE.Vector3(), age: 0, seconds: 0, size: 0, turn: 0 };
    // From anywhere over it, most over its bonnet.
    const along = Math.random() < 0.55 ? -0.8 + Math.random() * 0.45 : Math.random() * 1.6 - 0.8;
    car.localToWorld(flame.position.set((Math.random() * 2 - 1) * 0.75 * type.halfWidth, type.halfHeight * 0.5, along * type.halfLength));
    flame.velocity.set((Math.random() - 0.5) * 0.5, FLAMES.rise * (0.7 + Math.random() * 0.6), (Math.random() - 0.5) * 0.5);
    flame.age = 0;
    flame.seconds = FLAMES.seconds * (0.7 + Math.random() * 0.6);
    flame.size = FLAMES.size * (0.6 + Math.random() * 0.8);
    flame.turn = Math.random() * Math.PI * 2;
    flames.push(flame);
  };

  const light = new THREE.PointLight(PALETTE.vehicleFire.light, 0, FIRE_LIGHT.reach, FIRE_LIGHT.decay);
  object.add(light);

  const kept = new WeakMap<THREE.Object3D, Kept>();
  /** The Vehicles shown this frame that are burning: their model, their type, what is kept of them. */
  let burning: { car: THREE.Object3D; type: VehicleType; kept: Kept }[] = [];
  let shown: { car: THREE.Object3D; type: VehicleType; condition: Exclude<VehicleCondition, 'whole'>; kept: Kept }[] = [];
  let time = 0;

  const local = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const upright = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const colour = new THREE.Color();
  const nearest = new THREE.Vector3();
  return {
    object,

    /** A Vehicle's model `car` (of a Vehicle of `type`) as it stands now, and its condition. */
    show(car: THREE.Object3D, type: VehicleType, condition: VehicleCondition) {
      if (condition === 'whole') return;
      let mine = kept.get(car);
      if (!mine) {
        mine = { puffIn: Math.random() * 0.2, flameIn: 0 };
        kept.set(car, mine);
      }
      shown.push({ car, type, condition, kept: mine });
      if (condition === 'burning') burning.push({ car, type, kept: mine });
    },

    /** Moves everything on by `seconds`: the smoke and the flames made since rise; thins the smoke near `camera`. */
    update(seconds: number, camera: THREE.Vector3) {
      time += seconds;
      for (const { car, type, condition, kept: mine } of shown) {
        const style = SMOKE[condition];
        mine.puffIn -= seconds;
        while (mine.puffIn <= 0) {
          mine.puffIn += style.every * (0.7 + Math.random() * 0.6);
          // From under the bonnet; a burning one's from all over it, over its flames.
          const burning = condition === 'burning';
          const along = burning ? Math.random() * 1.4 - 0.8 : -0.55;
          local.set((Math.random() - 0.5) * type.halfWidth, type.halfHeight * 0.8 + (burning ? FLAMES.over : 0), along * type.halfLength);
          puff(car.localToWorld(local.clone()), style.colour, style);
        }
      }

      for (let i = puffs.length - 1; i >= 0; i--) {
        const smoke = puffs[i]!;
        smoke.age += seconds;
        const t = smoke.age / smoke.seconds;
        if (t >= 1) {
          smoke.mesh.visible = false;
          spare.push(...puffs.splice(i, 1));
          continue;
        }
        smoke.velocity.multiplyScalar(Math.max(0, 1 - DRIFT.rising * seconds));
        smoke.mesh.position.addScaledVector(smoke.velocity, seconds).addScaledVector(DRIFT.breeze, seconds * t * DRIFT.spreading);
        const grown = smoke.from + (smoke.to - smoke.from) * Math.sqrt(t);
        smoke.mesh.scale.setScalar(grown);
        // Thickest soon after it comes, thinning out towards its end, and close to the camera.
        const near = THREE.MathUtils.clamp((smoke.mesh.position.distanceTo(camera) - grown - NEAR_SMOKE.clear) / NEAR_SMOKE.fade, 0, 1);
        smoke.mesh.material.opacity = smoke.opacity * Math.min(1, t * 4) * (1 - t * t) * near;
        smoke.mesh.visible = near > 0;
      }

      // Flames licking up off each burning Vehicle, rising straight up whichever way it lies; the light at the one nearest
      // the camera.
      let closest = Infinity;
      for (const { car, type, kept: mine } of burning) {
        mine.flameIn -= seconds;
        while (mine.flameIn <= 0) {
          mine.flameIn += FLAMES.every * (0.6 + Math.random() * 0.8);
          lick(car, type);
        }
        const metres = car.position.distanceTo(camera);
        if (metres < closest) {
          closest = metres;
          nearest.copy(car.position);
        }
      }
      let count = 0;
      for (let i = flames.length - 1; i >= 0; i--) {
        const flame = flames[i]!;
        flame.age += seconds;
        const t = flame.age / flame.seconds;
        if (t >= 1) {
          spareFlames.push(...flames.splice(i, 1));
          continue;
        }
        flame.position.addScaledVector(flame.velocity, seconds);
        // Swelling at first, then dying away to nothing.
        const grown = flame.size * (t < 0.2 ? 0.55 + 2.25 * t : 1 - ((t - 0.2) / 0.8) ** 1.5);
        size.set(grown, grown * FLAMES.tall, grown);
        upright.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, flame.turn + t * 2);
        flameMesh.setMatrixAt(count, matrix.compose(flame.position, upright, size));
        flameMesh.setColorAt(count++, shade(t, colour));
      }
      flameMesh.count = count;
      flameMesh.instanceMatrix.needsUpdate = true;
      if (flameMesh.instanceColor) flameMesh.instanceColor.needsUpdate = true;
      if (closest < Infinity) {
        light.position.copy(nearest).y += FIRE_LIGHT.over;
        light.intensity = FIRE_LIGHT.intensity * (0.75 + 0.2 * Math.sin(time * 13) + 0.1 * Math.sin(time * 31));
      } else light.intensity = 0;
      shown = [];
      burning = [];
    },
  };
}
