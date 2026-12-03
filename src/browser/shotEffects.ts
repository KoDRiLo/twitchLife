import * as THREE from 'three';
import type { GameEvent } from '../game/game';
import { PALETTE } from './scenery/palette';
import { glowMaterial } from './scenery/helpers';

const FLASH_SECONDS = 0.06;
const TRACER_SECONDS = 0.08;
/** How far a tracer is drawn when the shot hit nothing. */
const TRACER_REACH = 60;
const MAX_BULLET_HOLES = 40;
const BULLET_HOLE_SECONDS = 12;
const MAX_TRACERS = 8;

/** Pistol feedback: a muzzle flash, a short-lived tracer and bullet holes where shots strike walls and the ground. */
export function createShotEffects() {
  const object = new THREE.Group();

  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), glowMaterial(PALETTE.pistol.flash, 6));
  flash.visible = false;
  const flashLight = new THREE.PointLight(PALETTE.pistol.flash, 0, 6);
  object.add(flash, flashLight);
  let flashLeft = 0;

  const tracerMaterial = new THREE.LineBasicMaterial({ color: PALETTE.pistol.tracer, transparent: true });
  const tracers: { line: THREE.Line; left: number }[] = [];

  const holeGeometry = new THREE.CircleGeometry(0.05, 10);
  const holeMaterial = new THREE.MeshBasicMaterial({
    color: PALETTE.pistol.bulletHole,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const holes: { mesh: THREE.Mesh; age: number }[] = [];

  const normal = new THREE.Vector3();
  const forward = new THREE.Vector3(0, 0, 1);

  return {
    object,

    /** Reacts to shots; `muzzle` is where the gun is now. */
    handle(events: GameEvent[], muzzle: THREE.Vector3) {
      for (const event of events) {
        if (event.type !== 'shot') continue;
        flash.position.copy(muzzle);
        flashLight.position.copy(muzzle);
        flashLeft = FLASH_SECONDS;

        const end = event.impact
          ? new THREE.Vector3(event.impact.point.x, event.impact.point.y, event.impact.point.z)
          : new THREE.Vector3(event.direction.x, event.direction.y, event.direction.z)
              .multiplyScalar(TRACER_REACH)
              .add(new THREE.Vector3(event.from.x, event.from.y, event.from.z));
        if (tracers.length >= MAX_TRACERS) object.remove(tracers.shift()!.line);
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([muzzle.clone(), end]), tracerMaterial);
        object.add(line);
        tracers.push({ line, left: TRACER_SECONDS });

        // Target Dummies take their hits as sparks (see the general effects); walls and ground keep a hole.
        if (event.impact && !event.target) {
          if (holes.length >= MAX_BULLET_HOLES) object.remove(holes.shift()!.mesh);
          const hole = new THREE.Mesh(holeGeometry, holeMaterial);
          normal.set(event.impact.normal.x, event.impact.normal.y, event.impact.normal.z);
          hole.position.copy(end).addScaledVector(normal, 0.005);
          hole.quaternion.setFromUnitVectors(forward, normal);
          object.add(hole);
          holes.push({ mesh: hole, age: 0 });
        }
      }
    },

    update(seconds: number) {
      flashLeft = Math.max(0, flashLeft - seconds);
      flash.visible = flashLeft > 0;
      flashLight.intensity = flashLeft > 0 ? 8 : 0;
      for (let i = tracers.length - 1; i >= 0; i--) {
        const tracer = tracers[i]!;
        tracer.left -= seconds;
        if (tracer.left <= 0) {
          object.remove(tracer.line);
          tracer.line.geometry.dispose();
          tracers.splice(i, 1);
        }
      }
      for (let i = holes.length - 1; i >= 0; i--) {
        holes[i]!.age += seconds;
        if (holes[i]!.age > BULLET_HOLE_SECONDS) object.remove(holes.splice(i, 1)[0]!.mesh);
      }
    },
  };
}
