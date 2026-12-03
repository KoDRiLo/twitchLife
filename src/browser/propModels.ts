import * as THREE from 'three';
import { PROP_SHAPES, type GameEvent, type LandmarkName, type PropKind, type PropSnapshot } from '../game/game';
import { PALETTE } from './scenery/palette';
import { glowMaterial } from './scenery/helpers';

const RISE_SECONDS = 0.35;
const DEBRIS_SECONDS = 2.5;
const DEBRIS_GRAVITY = -14;
/** Debris pieces fly off at the push's speed times this, plus a scatter of up to SCATTER m/s. */
const PUSH_SHARE = 0.6;
const SCATTER = 2.5;
/** Pieces of any one Prop at most, and on screen at most. */
const PIECES = 9;
const MAX_PIECES = 120;

interface PropView {
  model: THREE.Group;
  prop: PropKind;
  /** 0 just reappeared … 1 fully there. */
  risen: number;
}

interface Piece {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  size: THREE.Vector3;
  floor: number;
  age: number;
}

const crateMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.prop.crate, roughness: 0.9, flatShading: true });
const crateBandMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.prop.crateBand, roughness: 0.9 });
const hydrantMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.prop.hydrant, roughness: 0.5, metalness: 0.3 });
const hydrantCapMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.prop.hydrantCap, roughness: 0.4, metalness: 0.4 });
const poleMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.lampPole, roughness: 0.5 });
const glassMaterial = glowMaterial(PALETTE.prop.lampGlass, 3);

/** A Prop's model, standing on its spot with the origin at its base. */
function propModel(prop: PropKind): THREE.Group {
  const model = new THREE.Group();
  const shape = PROP_SHAPES[prop];
  if (prop === 'crate' && shape.form === 'box') {
    const size = shape.halfWidth * 2;
    const box = new THREE.Mesh(new THREE.BoxGeometry(size, shape.height, size), crateMaterial);
    box.position.y = shape.height / 2;
    model.add(box);
    for (const y of [0.15, 0.85]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(size + 0.02, 0.08, size + 0.02), crateBandMaterial);
      band.position.y = shape.height * y;
      model.add(band);
    }
  } else if (prop === 'hydrant' && shape.form === 'cylinder') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(shape.radius * 0.8, shape.radius, shape.height * 0.8, 10), hydrantMaterial);
    body.position.y = shape.height * 0.4;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(shape.radius * 0.85, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), hydrantCapMaterial);
    cap.position.y = shape.height * 0.8;
    const nozzles = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, shape.radius * 2.6, 8), hydrantCapMaterial);
    nozzles.rotation.z = Math.PI / 2;
    nozzles.position.y = shape.height * 0.55;
    model.add(body, cap, nozzles);
  } else if (shape.form === 'cylinder') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(shape.radius * 0.7, shape.radius, shape.height, 8), poleMaterial);
    pole.position.y = shape.height / 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.9), poleMaterial);
    arm.position.set(0, shape.height - 0.1, -0.4);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.45), glassMaterial);
    glass.position.set(0, shape.height - 0.2, -0.75);
    model.add(pole, arm, glass);
  }
  return model;
}

/** Materials the pieces of a broken Prop are made of. */
const DEBRIS_MATERIALS: Record<PropKind, THREE.Material[]> = {
  crate: [crateMaterial, crateMaterial, crateBandMaterial],
  hydrant: [hydrantMaterial, hydrantMaterial, hydrantCapMaterial],
  'lamp-post': [poleMaterial, poleMaterial, glassMaterial],
};

/** Breakable Props: they burst into pieces when destroyed and pop back up on Respawn. Pieces are only for show. */
export function createPropModels(initial: PropSnapshot[]) {
  const group = new THREE.Group();
  const views = new Map<LandmarkName, PropView>();
  const spots = new Map<LandmarkName, THREE.Vector3>();
  for (const prop of initial) {
    const model = propModel(prop.prop);
    model.position.set(prop.position.x, prop.position.y, prop.position.z);
    group.add(model);
    views.set(prop.id, { model, prop: prop.prop, risen: 1 });
    spots.set(prop.id, model.position.clone());
  }

  const pieces: Piece[] = [];
  const pieceGeometry = new THREE.BoxGeometry(1, 1, 1);

  const burst = (view: PropView, spot: THREE.Vector3, push: THREE.Vector3) => {
    const { height } = PROP_SHAPES[view.prop];
    const materials = DEBRIS_MATERIALS[view.prop];
    for (let i = 0; i < PIECES; i++) {
      if (pieces.length >= MAX_PIECES) group.remove(pieces.shift()!.mesh);
      const long = view.prop === 'lamp-post' && i < 3;
      const mesh = new THREE.Mesh(pieceGeometry, materials[i % materials.length]);
      mesh.scale.set(long ? 0.18 : 0.12 + Math.random() * 0.2, long ? 1.4 : 0.1 + Math.random() * 0.15, 0.12 + Math.random() * 0.25);
      mesh.position.set(spot.x, spot.y + height * (0.2 + 0.6 * Math.random()), spot.z);
      const velocity = push.clone().multiplyScalar(PUSH_SHARE);
      velocity.x += (Math.random() - 0.5) * 2 * SCATTER;
      velocity.y += 1.5 + Math.random() * SCATTER;
      velocity.z += (Math.random() - 0.5) * 2 * SCATTER;
      const spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(12);
      group.add(mesh);
      pieces.push({ mesh, velocity, spin, size: mesh.scale.clone(), floor: spot.y, age: 0 });
    }
  };

  const push = new THREE.Vector3();
  return {
    object: group,

    handle(events: GameEvent[]) {
      for (const event of events) {
        if (event.type === 'prop-destroyed') {
          const view = views.get(event.prop);
          const spot = spots.get(event.prop);
          if (view && spot) burst(view, spot, push.set(event.push.x, event.push.y, event.push.z));
        }
        if (event.type === 'respawn' && event.subject === 'breakable-prop') {
          const view = views.get(event.landmark);
          if (view) view.risen = 0;
        }
      }
    },

    update(props: PropSnapshot[], seconds: number) {
      for (const prop of props) {
        const view = views.get(prop.id);
        if (!view) continue;
        view.model.visible = prop.state === 'intact';
        view.risen = Math.min(1, view.risen + seconds / RISE_SECONDS);
        view.model.scale.setScalar(0.2 + 0.8 * (1 - (1 - view.risen) ** 2));
      }
      for (let i = pieces.length - 1; i >= 0; i--) {
        const piece = pieces[i]!;
        piece.age += seconds;
        if (piece.age > DEBRIS_SECONDS) {
          group.remove(piece.mesh);
          pieces.splice(i, 1);
          continue;
        }
        const { mesh, velocity, spin } = piece;
        velocity.y += DEBRIS_GRAVITY * seconds;
        mesh.position.addScaledVector(velocity, seconds);
        const resting = mesh.position.y - mesh.scale.y / 2 <= piece.floor;
        if (resting) {
          // Lands, bounces a little and slides to a stop.
          mesh.position.y = piece.floor + mesh.scale.y / 2;
          velocity.y = Math.abs(velocity.y) * 0.25;
          velocity.x *= 0.7;
          velocity.z *= 0.7;
          spin.multiplyScalar(0.6);
        }
        mesh.rotation.x += spin.x * seconds;
        mesh.rotation.y += spin.y * seconds;
        mesh.rotation.z += spin.z * seconds;
        // Shrinks away over the last half second.
        mesh.scale.copy(piece.size).multiplyScalar(Math.min(1, (DEBRIS_SECONDS - piece.age) / 0.5));
      }
    },
  };
}
