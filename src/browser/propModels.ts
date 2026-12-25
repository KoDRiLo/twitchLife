import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PROP_SHAPES, type GameEvent, type LandmarkName, type PropKind, type PropShape, type PropSnapshot } from '../game/game';
import { PALETTE } from './scenery/palette';
import { addTo, bakedGeometry, glowMaterial } from './scenery/helpers';

const RISE_SECONDS = 0.35;
const DEBRIS_SECONDS = 2.5;
const DEBRIS_GRAVITY = -14;
/** Debris pieces fly off at the push's speed times this, plus a scatter of up to SCATTER m/s. */
const PUSH_SHARE = 0.6;
const SCATTER = 2.5;
/** Pieces of any one Prop at most, and on screen at most. */
const PIECES = 9;
const MAX_PIECES = 120;
/** Extra upward speed (m/s) every piece flies off with. */
const PIECE_LIFT = 1.5;
/** How fast (rad/s) pieces tumble at most. */
const PIECE_SPIN = 6;
/** On landing a piece keeps this much of its fall as a bounce, of its slide, and of its tumble. */
const BOUNCE = 0.25;
const SLIDE = 0.7;
const TUMBLE = 0.6;
/** Pieces shrink away over their last this many seconds. */
const FADE_SECONDS = 0.5;

interface PropView {
  prop: PropKind;
  spot: THREE.Vector3;
  /** 0 just reappeared … 1 fully there. */
  risen: number;
  /** As big as it is drawn now (0: destroyed). */
  size: number;
  /** Which of its kind's instances it is. */
  index: number;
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

/** The width (box) or radius (cylinder) of a Prop's body. */
const across = (shape: PropShape) => (shape.form === 'box' ? shape.halfWidth * 2 : shape.radius);

/**
 * How each kind of Prop looks: its parts, built around the origin at its base, and the materials its pieces are made of
 * (and how many of the pieces are long ones, like a lamp post's pole).
 */
const PROP_LOOKS: Record<PropKind, { parts(shape: PropShape): THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]; debris: THREE.Material[]; longPieces: number }> = {
  crate: {
    parts: (shape) => {
      const size = across(shape);
      const box = new THREE.Mesh(new THREE.BoxGeometry(size, shape.height, size), crateMaterial);
      box.position.y = shape.height / 2;
      const bands = [0.15, 0.85].map((y) => {
        const band = new THREE.Mesh(new THREE.BoxGeometry(size + 0.02, 0.08, size + 0.02), crateBandMaterial);
        band.position.y = shape.height * y;
        return band;
      });
      return [box, ...bands];
    },
    debris: [crateMaterial, crateMaterial, crateBandMaterial],
    longPieces: 0,
  },
  hydrant: {
    parts: (shape) => {
      const radius = across(shape);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.8, radius, shape.height * 0.8, 10), hydrantMaterial);
      body.position.y = shape.height * 0.4;
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(radius * 0.85, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
        hydrantCapMaterial,
      );
      cap.position.y = shape.height * 0.8;
      const nozzles = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, radius * 2.6, 8), hydrantCapMaterial);
      nozzles.rotation.z = Math.PI / 2;
      nozzles.position.y = shape.height * 0.55;
      return [body, cap, nozzles];
    },
    debris: [hydrantMaterial, hydrantMaterial, hydrantCapMaterial],
    longPieces: 0,
  },
  'lamp-post': {
    parts: (shape) => {
      const radius = across(shape);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.7, radius, shape.height, 8), poleMaterial);
      pole.position.y = shape.height / 2;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.9), poleMaterial);
      arm.position.set(0, shape.height - 0.1, -0.4);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.45), glassMaterial);
      glass.position.set(0, shape.height - 0.2, -0.75);
      return [pole, arm, glass];
    },
    debris: [poleMaterial, poleMaterial, glassMaterial],
    longPieces: 3,
  },
};

/** The `parts` of a Prop, those of one material joined into one shape. */
function partsAlike(parts: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]) {
  const alike = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const part of parts) {
    part.updateMatrix();
    addTo(alike, part.material, bakedGeometry(part.geometry, part.matrix));
  }
  return [...alike].map(([material, geometries]) => ({ material, geometry: mergeGeometries(geometries) }));
}

/** Breakable Props: they burst into pieces when destroyed and pop back up on Respawn. Pieces are only for show. */
export function createPropModels(initial: PropSnapshot[]) {
  const group = new THREE.Group();
  const views = new Map<LandmarkName, PropView>();
  const matrix = new THREE.Matrix4();
  // Every kind's parts are drawn for all of them at once: there are hundreds about the City.
  const kinds = new Map<PropKind, THREE.InstancedMesh[]>();
  for (const kind of new Set(initial.map(({ prop }) => prop))) {
    const ofKind = initial.filter(({ prop }) => prop === kind);
    ofKind.forEach((prop, index) => views.set(prop.id, { prop: kind, spot: new THREE.Vector3().copy(prop.position), risen: 1, size: 1, index }));
    const meshes = partsAlike(PROP_LOOKS[kind].parts(PROP_SHAPES[kind])).map(({ geometry, material }) => {
      const mesh = new THREE.InstancedMesh(geometry, material, ofKind.length);
      ofKind.forEach(({ position }, index) => mesh.setMatrixAt(index, matrix.makeTranslation(position.x, position.y, position.z)));
      mesh.computeBoundingSphere();
      return mesh;
    });
    kinds.set(kind, meshes);
    group.add(...meshes);
  }
  /** Draws a Prop `size` times as big as it is, from its foot up. */
  const resize = (view: PropView, size: number) => {
    if (view.size === size) return;
    view.size = size;
    matrix.makeScale(size, size, size).setPosition(view.spot);
    for (const mesh of kinds.get(view.prop)!) {
      mesh.setMatrixAt(view.index, matrix);
      mesh.instanceMatrix.needsUpdate = true;
    }
  };

  const pieces: Piece[] = [];
  const pieceGeometry = new THREE.BoxGeometry(1, 1, 1);

  const burst = ({ prop, spot }: PropView, push: THREE.Vector3) => {
    const { debris: materials, longPieces } = PROP_LOOKS[prop];
    scatter(spot, PROP_SHAPES[prop].height, push, materials, PIECES, { longPieces });
  };

  /**
   * `count` pieces of `materials` (the first `longPieces` of them long) flying off along `push` from between a fifth and
   * four fifths of `height` above `spot`, falling to `floor` (the spot's own height, unless given); `size` scales the
   * small ones.
   */
  const scatter = (
    spot: THREE.Vector3,
    height: number,
    push: THREE.Vector3,
    materials: THREE.Material[],
    count: number,
    { longPieces = 0, size = 1, floor = spot.y }: { longPieces?: number; size?: number; floor?: number } = {},
  ) => {
    for (let i = 0; i < count; i++) {
      if (pieces.length >= MAX_PIECES) group.remove(pieces.shift()!.mesh);
      const long = i < longPieces;
      const mesh = new THREE.Mesh(pieceGeometry, materials[i % materials.length]);
      mesh.scale.set(long ? 0.18 : (0.12 + Math.random() * 0.2) * size, long ? 1.4 : (0.1 + Math.random() * 0.15) * size, (0.12 + Math.random() * 0.25) * size);
      mesh.position.set(spot.x, spot.y + height * (0.2 + 0.6 * Math.random()), spot.z);
      const velocity = push.clone().multiplyScalar(PUSH_SHARE);
      velocity.x += (Math.random() - 0.5) * 2 * SCATTER;
      velocity.y += PIECE_LIFT + Math.random() * SCATTER;
      velocity.z += (Math.random() - 0.5) * 2 * SCATTER;
      const spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(
        2 * PIECE_SPIN,
      );
      group.add(mesh);
      pieces.push({ mesh, velocity, spin, size: mesh.scale.clone(), floor, age: 0 });
    }
  };

  const push = new THREE.Vector3();
  return {
    object: group,

    /**
     * `count` shards of `material` bursting from `spot` (a street lamp's globe smashing on what it struck), pushed along
     * `by`, falling to the ground at height `floor`.
     */
    shards(spot: THREE.Vector3Like, by: THREE.Vector3Like, material: THREE.Material, count: number, floor: number) {
      scatter(new THREE.Vector3().copy(spot), 0, push.copy(by), [material], count, { size: 0.6, floor });
    },

    handle(events: GameEvent[]) {
      for (const event of events) {
        if (event.type === 'prop-destroyed') {
          const view = views.get(event.prop);
          if (view) burst(view, push.set(event.push.x, event.push.y, event.push.z));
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
        view.risen = Math.min(1, view.risen + seconds / RISE_SECONDS);
        resize(view, prop.state === 'intact' ? 0.2 + 0.8 * (1 - (1 - view.risen) ** 2) : 0);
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
          velocity.y = Math.abs(velocity.y) * BOUNCE;
          velocity.x *= SLIDE;
          velocity.z *= SLIDE;
          spin.multiplyScalar(TUMBLE);
        }
        mesh.rotation.x += spin.x * seconds;
        mesh.rotation.y += spin.y * seconds;
        mesh.rotation.z += spin.z * seconds;
        mesh.scale.copy(piece.size).multiplyScalar(Math.min(1, (DEBRIS_SECONDS - piece.age) / FADE_SECONDS));
      }
    },
  };
}
