import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AirStrikeSnapshot, FlyingSnapshot } from '../game/game';
import { childNamed } from './assets';
import { PALETTE } from './scenery/palette';

/**
 * The Fighter and its missile as drawn (m): the afterburner's flame behind the Fighter's nozzle (`nozzle` behind its
 * middle); the missile, `scale` times as big as it is to be seen at all in its one second's flight, its motor's flame
 * behind its tail (`tail` behind its middle, as drawn), its smoke trail a puff every `spacing` along its way.
 */
const AFTERBURNER = { length: 3.4, radius: 0.42, nozzle: 8.3 };
const MOTOR = { scale: 1.6, length: 3, radius: 0.3, tail: 2.4, spacing: 2 };

/** The Fighter and its missile in flight, drawn from the game's snapshots; `trail` leaves the missile's smoke behind it. */
export function createAirStrikeEffects(model: GLTF, trail: (at: THREE.Vector3) => void) {
  const object = new THREE.Group();

  /** A flame `length` long, `radius` round at its root, `behind` the middle of what it drives: glowing, see-through. */
  const flame = (length: number, radius: number, behind: number) =>
    new THREE.Mesh(
      new THREE.ConeGeometry(radius, length, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -(behind + length / 2)),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(PALETTE.blast.fire).multiplyScalar(3),
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    );

  const fighter = new THREE.Group();
  fighter.add(childNamed(model.scene, 'fighter', 'fighter.glb').clone(), flame(AFTERBURNER.length, AFTERBURNER.radius, AFTERBURNER.nozzle));
  const missile = new THREE.Group();
  const missileModel = childNamed(model.scene, 'missile', 'fighter.glb').clone();
  missileModel.scale.setScalar(MOTOR.scale);
  missile.add(missileModel, flame(MOTOR.length, MOTOR.radius, MOTOR.tail));
  fighter.visible = missile.visible = false;
  object.add(fighter, missile);

  // The models' noses are along +Z.
  const forward = new THREE.Vector3(0, 0, 1);
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const way = new THREE.Vector3();
  const tail = new THREE.Vector3();
  const puff = new THREE.Vector3();
  /** Where the missile's trail was last left. */
  let trailedTo: THREE.Vector3 | undefined;

  /** `flying` where it is, `alpha` of the way from `before` to `now`, its nose along its way; hidden once it is gone. */
  const place = (flying: THREE.Object3D, before: FlyingSnapshot | undefined, now: FlyingSnapshot | undefined, alpha: number) => {
    flying.visible = now !== undefined;
    if (!now) return;
    flying.position.lerpVectors(from.copy((before ?? now).position), to.copy(now.position), alpha);
    flying.quaternion.setFromUnitVectors(forward, way.copy(now.direction).normalize());
  };

  return {
    object,

    /** The Fighter and the missile where they are, `alpha` of the way from `previous` to `current`. */
    update(previous: AirStrikeSnapshot | undefined, current: AirStrikeSnapshot | undefined, alpha: number) {
      place(fighter, previous?.fighter, current?.fighter, alpha);
      place(missile, previous?.missile, current?.missile, alpha);
      if (!missile.visible) {
        trailedTo = undefined;
        return;
      }
      // Its smoke, left all along the way its tail has come.
      tail.set(0, 0, -MOTOR.tail).applyQuaternion(missile.quaternion).add(missile.position);
      if (!trailedTo) {
        trailedTo = tail.clone();
        trail(trailedTo);
        return;
      }
      const gap = trailedTo.distanceTo(tail);
      const puffs = Math.floor(gap / MOTOR.spacing);
      for (let i = 1; i <= puffs; i++) trail(puff.lerpVectors(trailedTo, tail, (i * MOTOR.spacing) / gap));
      if (puffs > 0) trailedTo.lerp(tail, (puffs * MOTOR.spacing) / gap);
    },
  };
}
