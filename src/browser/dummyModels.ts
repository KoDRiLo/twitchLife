import * as THREE from 'three';
import { DUMMY_SHAPE, type DummySnapshot, type GameEvent, type LandmarkName } from '../game/game';
import { PALETTE } from './scenery/palette';
import { glowMaterial } from './scenery/helpers';

const FLINCH_ANGLE = 0.35;
const KNOCKBACK_FLINCH_ANGLE = 0.7;
/** How quickly a flinch settles back (1/s). */
const FLINCH_RECOVERY = 8;
const FALL_SECONDS = 0.45;
const RISE_SECONDS = 0.35;

interface DummyView {
  /** Pivots at the Dummy's base, so it tips over from the ground. */
  pivot: THREE.Group;
  flinch: number;
  /** Ground direction the last hit pushed it, so it falls away from the Player. */
  pushed: THREE.Vector3;
  /** 0 standing … 1 lying flat. */
  fallen: number;
  /** 0 just reappeared … 1 fully risen. */
  risen: number;
}

/** Target Dummies: sandbags on posts that flinch when hit, fall when knocked down and pop back up on Respawn. */
export function createDummyModels(initial: DummySnapshot[]) {
  const group = new THREE.Group();
  const { height } = DUMMY_SHAPE;
  const bodyGeometry = new THREE.CapsuleGeometry(DUMMY_SHAPE.radius, DUMMY_SHAPE.halfHeight * 1.2, 4, 10);
  const headGeometry = new THREE.SphereGeometry(DUMMY_SHAPE.radius * 0.7, 12, 8);
  const ringGeometry = new THREE.TorusGeometry(DUMMY_SHAPE.radius * 0.55, 0.04, 6, 20);
  const bodyMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.dummy.body, roughness: 0.95, flatShading: true });
  const postMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.dummy.post, roughness: 0.6 });
  const targetMaterial = glowMaterial(PALETTE.dummy.target, 2.2, { cityLight: false });

  const views = new Map<LandmarkName, DummyView>();
  for (const dummy of initial) {
    const pivot = new THREE.Group();
    pivot.position.set(dummy.position.x, dummy.position.y, dummy.position.z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, height * 0.45, 8), postMaterial);
    post.position.y = height * 0.22;
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = height * 0.52;
    const head = new THREE.Mesh(headGeometry, bodyMaterial);
    head.position.y = height * 0.88;
    const target = new THREE.Mesh(ringGeometry, targetMaterial);
    target.position.set(0, height * 0.55, 0);
    const targetBack = target.clone();
    target.position.z = DUMMY_SHAPE.radius * 0.95;
    targetBack.position.z = -DUMMY_SHAPE.radius * 0.95;
    pivot.add(post, body, head, target, targetBack);
    group.add(pivot);
    views.set(dummy.id, { pivot, flinch: 0, pushed: new THREE.Vector3(0, 0, -1), fallen: 0, risen: 1 });
  }

  const axis = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  return {
    object: group,

    handle(events: GameEvent[]) {
      for (const event of events) {
        if (event.type === 'target-hit') {
          const view = views.get(event.target);
          if (!view) continue;
          view.flinch = event.knockback ? KNOCKBACK_FLINCH_ANGLE : FLINCH_ANGLE;
          view.pushed.set(event.direction.x, 0, event.direction.z).normalize();
        }
        // Knocked down by the Vehicle (or any blow): it falls the way it was pushed.
        if (event.type === 'dummy-knocked-down') {
          const view = views.get(event.dummy);
          if (view && Math.hypot(event.push.x, event.push.z) > 0) view.pushed.set(event.push.x, 0, event.push.z).normalize();
        }
        if (event.type === 'respawn' && event.subject === 'target-dummy') {
          const view = views.get(event.landmark);
          if (view) view.risen = 0;
        }
      }
    },

    update(dummies: DummySnapshot[], seconds: number) {
      for (const dummy of dummies) {
        const view = views.get(dummy.id);
        if (!view) continue;
        const down = dummy.state === 'down';
        // Falls over gradually; stands straight again at once (it pops up through `risen`).
        view.fallen = down ? Math.min(1, view.fallen + seconds / FALL_SECONDS) : 0;
        view.risen = Math.min(1, view.risen + seconds / RISE_SECONDS);
        view.flinch *= Math.exp(-FLINCH_RECOVERY * seconds);

        // Tip over away from the hit: rotate about the horizontal axis across the push direction.
        const tilt = view.flinch + view.fallen * (Math.PI / 2 - view.flinch);
        axis.crossVectors(up, view.pushed).normalize();
        view.pivot.quaternion.setFromAxisAngle(axis, tilt);
        view.pivot.scale.setScalar(down ? 1 : 0.2 + 0.8 * easeOut(view.risen));
      }
    },
  };
}

const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
