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
/** Its flames: `tongues` of them over it, about `height` tall and `width` across, flickering `flicker` times a second. */
const FLAMES = { tongues: 7, height: 1.1, width: 0.65, flicker: 7 };
/** The light of the fire nearest the camera, flickering about `intensity`. */
const FIRE_LIGHT = { intensity: 110, reach: 18, decay: 1.6, over: 1.2 };
/** Smoke thins out as the camera comes near it (m from its edge): gone within `clear`, whole from `clear + fade` off. */
const NEAR_SMOKE = { clear: 0.8, fade: 5 };
/** How many of each may show at once (the oldest puff giving way). */
const MOST = { puffs: 160, flames: 56 };

interface Puff {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  velocity: THREE.Vector3;
  age: number;
  seconds: number;
  from: number;
  to: number;
  opacity: number;
}

/** What is kept of each Vehicle shown: when it puffs next, and where its flames are on it (−1 to 1 of its size). */
interface Kept {
  puffIn: number;
  tongues: { x: number; z: number; phase: number; size: number }[];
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

  // The flames: upright tongues, glowing enough to bloom (not added to what is behind them, which by day bleaches them
  // white), each its own shade of the fire's.
  const flameGeometry = new THREE.ConeGeometry(0.5, 1, 6).translate(0, 0.5, 0);
  const flames = new THREE.InstancedMesh(
    flameGeometry,
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }),
    MOST.flames,
  );
  flames.count = 0;
  flames.frustumCulled = false;
  // Drawn after the smoke: the flames show through the smoke over them.
  flames.renderOrder = 1;
  const shades = PALETTE.vehicleFire.flames.map((shade) => new THREE.Color(shade).multiplyScalar(1.5));
  for (let i = 0; i < MOST.flames; i++) flames.setColorAt(i, shades[i % shades.length]!);
  object.add(flames);

  const light = new THREE.PointLight(PALETTE.vehicleFire.light, 0, FIRE_LIGHT.reach, FIRE_LIGHT.decay);
  object.add(light);

  const kept = new WeakMap<THREE.Object3D, Kept>();
  /** The Vehicles shown this frame that are burning: their model, their type. */
  let burning: { car: THREE.Object3D; type: VehicleType; tongues: Kept['tongues'] }[] = [];
  let shown: { car: THREE.Object3D; type: VehicleType; condition: Exclude<VehicleCondition, 'whole'>; kept: Kept }[] = [];
  let time = 0;

  const local = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const upright = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const nearest = new THREE.Vector3();
  return {
    object,

    /** A Vehicle's model `car` (of a Vehicle of `type`) as it stands now, and its condition. */
    show(car: THREE.Object3D, type: VehicleType, condition: VehicleCondition) {
      if (condition === 'whole') return;
      let mine = kept.get(car);
      if (!mine) {
        mine = {
          puffIn: Math.random() * 0.2,
          tongues: Array.from({ length: FLAMES.tongues }, (_, i) => ({
            x: (Math.random() * 2 - 1) * 0.6,
            // Most of them over the bonnet, the rest along it.
            z: i < 3 ? -0.55 + Math.random() * 0.3 : Math.random() * 1.4 - 0.7,
            phase: Math.random() * Math.PI * 2,
            size: 0.7 + Math.random() * 0.6,
          })),
        };
        kept.set(car, mine);
      }
      shown.push({ car, type, condition, kept: mine });
      if (condition === 'burning') burning.push({ car, type, tongues: mine.tongues });
    },

    /** Moves everything on by `seconds`: the smoke made since, the flames flickering; thins the smoke near `camera`. */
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
          local.set((Math.random() - 0.5) * type.halfWidth, type.halfHeight * 0.8 + (burning ? FLAMES.height * 0.8 : 0), along * type.halfLength);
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

      // Flames over each burning Vehicle, upright whichever way it lies; the light at the one nearest the camera.
      let count = 0;
      let closest = Infinity;
      for (const { car, type, tongues } of burning) {
        for (const tongue of tongues) {
          if (count >= MOST.flames) break;
          local.set(tongue.x * type.halfWidth, type.halfHeight * 0.6, tongue.z * type.halfLength);
          car.localToWorld(local);
          const flicker = 0.75 + 0.25 * Math.sin(time * FLAMES.flicker * tongue.size + tongue.phase) + 0.12 * Math.sin(time * 23 + tongue.phase * 3);
          const width = FLAMES.width * tongue.size * (0.85 + 0.15 * flicker);
          size.set(width, FLAMES.height * tongue.size * flicker, width);
          upright.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, tongue.phase + time * 0.6);
          flames.setMatrixAt(count++, matrix.compose(local, upright, size));
        }
        const metres = car.position.distanceTo(camera);
        if (metres < closest) {
          closest = metres;
          nearest.copy(car.position);
        }
      }
      flames.count = count;
      flames.instanceMatrix.needsUpdate = true;
      if (closest < Infinity) {
        light.position.copy(nearest).y += FIRE_LIGHT.over;
        light.intensity = FIRE_LIGHT.intensity * (0.75 + 0.2 * Math.sin(time * 13) + 0.1 * Math.sin(time * 31));
      } else light.intensity = 0;
      shown = [];
      burning = [];
    },
  };
}
