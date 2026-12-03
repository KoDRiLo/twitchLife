import * as THREE from 'three';
import { PALETTE } from './scenery/palette';

/**
 * The Pistol as drawn: a compact polymer-frame handgun built from boxes, no markings. Its origin is the middle of the
 * grip (where the hand holds it), the barrel points along +Z and the sights up (+Y). Sizes in metres.
 */
const SLIDE = { width: 0.026, height: 0.03, length: 0.186, rear: -0.05 };
/** Top of the grip: the frame (and the slide on it) sits above it. */
const GRIP_TOP = 0.045;
const GRIP = { width: 0.03, depth: 0.05, height: 0.105, rake: 0.32 };
/** The frame under the slide, in front of the grip: holds the trigger guard. */
const FRAME = { height: 0.018, front: 0.12 };
const GUARD = { bar: 0.006, depth: 0.05, drop: 0.032 };
const MUZZLE_RADIUS = 0.0055;

function box(width: number, height: number, depth: number, x: number, y: number, z: number, material: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  return mesh;
}

export function createPistolModel() {
  const pistol = new THREE.Group();
  const polymer = new THREE.MeshStandardMaterial({ color: PALETTE.pistol.frame, roughness: 0.75, metalness: 0.05 });
  const steel = new THREE.MeshStandardMaterial({ color: PALETTE.pistol.body, roughness: 0.35, metalness: 0.75 });
  const dark = new THREE.MeshStandardMaterial({ color: PALETTE.pistol.bore, roughness: 0.9 });

  const frameY = GRIP_TOP + FRAME.height / 2;
  const slideY = GRIP_TOP + FRAME.height + SLIDE.height / 2;
  const slideFront = SLIDE.rear + SLIDE.length;

  // The slide on top, with the bore at its front, an ejection port on the right and grip serrations at the back.
  pistol.add(box(SLIDE.width, SLIDE.height, SLIDE.length, 0, slideY, SLIDE.rear + SLIDE.length / 2, steel));
  const bore = new THREE.Mesh(new THREE.CircleGeometry(MUZZLE_RADIUS, 12), dark);
  bore.position.set(0, slideY - 0.004, slideFront + 0.0005);
  pistol.add(bore);
  pistol.add(box(0.004, 0.012, 0.05, SLIDE.width / 2 - 0.0015, slideY + 0.006, slideFront - 0.11, dark));
  for (let i = 0; i < 6; i++) {
    const z = SLIDE.rear + 0.008 + i * 0.006;
    for (const side of [-1, 1]) pistol.add(box(0.002, SLIDE.height * 0.8, 0.002, (side * SLIDE.width) / 2, slideY, z, dark));
  }
  // Sights: a post at the front, a notched block at the back.
  pistol.add(box(0.004, 0.006, 0.006, 0, slideY + SLIDE.height / 2 + 0.003, slideFront - 0.01, polymer));
  for (const side of [-1, 1]) {
    pistol.add(box(0.006, 0.006, 0.008, side * 0.006, slideY + SLIDE.height / 2 + 0.003, SLIDE.rear + 0.008, polymer));
  }

  // The frame: under the slide from the back of the grip to the dust cover at the front.
  const frameRear = SLIDE.rear + 0.004;
  pistol.add(box(SLIDE.width - 0.002, FRAME.height, FRAME.front - frameRear, 0, frameY, (FRAME.front + frameRear) / 2, polymer));

  // The grip, raked back, with the magazine's base plate at its bottom.
  const grip = new THREE.Group();
  grip.add(box(GRIP.width, GRIP.height, GRIP.depth, 0, -GRIP.height / 2, 0, polymer));
  grip.add(box(GRIP.width + 0.002, 0.008, GRIP.depth + 0.004, 0, -GRIP.height - 0.002, 0.001, polymer));
  grip.position.set(0, GRIP_TOP, 0);
  grip.rotation.x = GRIP.rake; // the bottom of the grip leans back, towards -Z
  pistol.add(grip);

  // The trigger guard (a squared loop in front of the grip) and the trigger inside it.
  const guardFront = GRIP.depth / 2 + GUARD.depth;
  const guardBottom = GRIP_TOP - GUARD.drop;
  pistol.add(box(GRIP.width * 0.6, GUARD.bar, GUARD.depth, 0, guardBottom, GRIP.depth / 2 + GUARD.depth / 2, polymer));
  pistol.add(box(GRIP.width * 0.6, GUARD.drop, GUARD.bar, 0, GRIP_TOP - GUARD.drop / 2, guardFront, polymer));
  pistol.add(box(0.006, 0.02, 0.006, 0, GRIP_TOP - 0.012, GRIP.depth / 2 + 0.016, steel));

  // Where shots leave the barrel.
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, slideY - 0.004, slideFront);
  pistol.add(muzzle);

  return { object: pistol, muzzle };
}
