import * as THREE from 'three';
import type { GameEvent, Vec3 } from '../game/game';
import { along } from '../game/geometry';
import { toVector } from './vectors';
import { PALETTE } from './scenery/palette';
import { glowMaterial } from './scenery/helpers';

const FLASH_SECONDS = 0.06;
const TRACER_SECONDS = 0.08;
/** How far a tracer is drawn when the shot hit nothing. */
const TRACER_REACH = 60;
const MAX_BULLET_HOLES = 40;
const BULLET_HOLE_SECONDS = 12;
/** As many tracers as may show at once: a Shotgun's blast is 8 of them. */
const MAX_TRACERS = 16;
/** As many muzzle flashes as may show at once (the Player's and the Police Officers'): the light goes with the last. */
const MAX_FLASHES = 6;

/**
 * Shots' feedback, the Player's and the Police Officers': a muzzle flash, a short-lived tracer and bullet holes where
 * shots strike walls and the ground; a Shotgun's blast one flash, a tracer and a hole for each pellet.
 */
export function createShotEffects() {
  const object = new THREE.Group();

  const flashGeometry = new THREE.SphereGeometry(0.09, 8, 6);
  const flashMaterial = glowMaterial(PALETTE.pistol.flash, 6, { cityLight: false });
  const flashes = Array.from({ length: MAX_FLASHES }, () => {
    const mesh = new THREE.Mesh(flashGeometry, flashMaterial);
    mesh.visible = false;
    object.add(mesh);
    return { mesh, left: 0 };
  });
  let nextFlash = 0;
  const flashLight = new THREE.PointLight(PALETTE.pistol.flash, 0, 6);
  object.add(flashLight);
  let lightLeft = 0;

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

  /**
   * A shot leaving `muzzle` (drawn there; the game fired it from `from` along `direction`): its flash (unless it is a
   * pellet after a blast's first), its tracer to where it struck (or far along its way) and, if it is to leave one, a
   * hole there.
   */
  const fire = (muzzle: THREE.Vector3, from: Vec3, direction: Vec3, impact: { point: Vec3; normal: Vec3 } | undefined, hole: boolean, flashing = true) => {
    if (flashing) {
      const flash = flashes[nextFlash]!;
      nextFlash = (nextFlash + 1) % flashes.length;
      flash.mesh.position.copy(muzzle);
      flash.left = FLASH_SECONDS;
      flashLight.position.copy(muzzle);
      lightLeft = FLASH_SECONDS;
    }

    const end = toVector(impact?.point ?? along(from, direction, TRACER_REACH));
    if (tracers.length >= MAX_TRACERS) object.remove(tracers.shift()!.line);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([muzzle.clone(), end]), tracerMaterial);
    object.add(line);
    tracers.push({ line, left: TRACER_SECONDS });

    if (impact && hole) {
      if (holes.length >= MAX_BULLET_HOLES) object.remove(holes.shift()!.mesh);
      const mark = new THREE.Mesh(holeGeometry, holeMaterial);
      normal.copy(impact.normal);
      mark.position.copy(end).addScaledVector(normal, 0.005);
      mark.quaternion.setFromUnitVectors(forward, normal);
      object.add(mark);
      holes.push({ mesh: mark, age: 0 });
    }
  };

  return {
    object,

    /**
     * Reacts to shots; `muzzle` is where the muzzle of the Player's Firearm is now (a Police Officer's shot leaves from
     * where the game has their muzzle).
     */
    handle(events: GameEvent[], muzzle: THREE.Vector3) {
      for (const event of events) {
        if (event.type === 'shot') {
          // Targets, Pedestrians, Police Officers and Vehicles take their hits as sparks (see the general effects); walls and ground keep a hole.
          const struck = event.target !== undefined || event.pedestrian !== undefined || event.officer !== undefined || event.vehicle === true;
          fire(muzzle, event.from, event.direction, event.impact, !struck, !event.pellet);
        }
        // A Police Officer's shot that strikes the Player, or a Vehicle, leaves no hole; one that misses may.
        if (event.type === 'officer-shot') fire(toVector(event.from), event.from, event.direction, event.impact, !event.hit && !event.vehicle);
      }
    },

    update(seconds: number) {
      for (const flash of flashes) {
        flash.left = Math.max(0, flash.left - seconds);
        flash.mesh.visible = flash.left > 0;
      }
      lightLeft = Math.max(0, lightLeft - seconds);
      flashLight.intensity = lightLeft > 0 ? 8 : 0;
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
