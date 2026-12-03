import * as THREE from 'three';
import { PALETTE } from './scenery/palette';

/**
 * The Pistol as drawn: a compact polymer-frame pistol built from boxes, no markings. Its origin is under the slide at
 * the height where the hand closes round the grip; the barrel points along +Z and the sights up (+Y). Sizes in metres.
 */
const SLIDE = { width: 0.026, height: 0.03, length: 0.186, rear: -0.05 };
/** Top of the grip: the frame (and the slide on it) sits above it. */
const GRIP_TOP = 0.045;
/** The grip, raked back by `rake` (radians), with the magazine's base plate under it. */
const GRIP = { width: 0.03, depth: 0.05, height: 0.105, rake: 0.32 };
const BASE_PLATE = { height: 0.008, overhang: 0.002 };
/** The frame under the slide, in front of the grip: holds the trigger guard. */
const FRAME = { height: 0.018, front: 0.12 };
const GUARD = { bar: 0.006, depth: 0.05, drop: 0.032, width: GRIP.width * 0.6 };
const TRIGGER = { size: 0.006, length: 0.02, ahead: 0.016 };
/** The bore at the muzzle (it sits a little below the slide's middle), the ejection port and the slide's grip grooves. */
const BORE = { radius: 0.0055, below: 0.004 };
const PORT = { width: 0.004, height: 0.012, length: 0.05, behindMuzzle: 0.11 };
const SERRATIONS = { count: 6, size: 0.002, spacing: 0.006, fromRear: 0.008 };
/** The sights: a post at the front, a notched pair of blocks at the back. */
const SIGHT = { height: 0.006, post: 0.004, notch: 0.006, fromEnd: 0.01 };

type Size = [width: number, height: number, depth: number];
type At = [x: number, y: number, z: number];

function box([width, height, depth]: Size, [x, y, z]: At, material: THREE.Material) {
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
  const slideTop = slideY + SLIDE.height / 2;
  const slideFront = SLIDE.rear + SLIDE.length;

  // The slide on top, with the bore at its front, an ejection port on the right and grip grooves at the back.
  pistol.add(box([SLIDE.width, SLIDE.height, SLIDE.length], [0, slideY, SLIDE.rear + SLIDE.length / 2], steel));
  const bore = new THREE.Mesh(new THREE.CircleGeometry(BORE.radius, 12), dark);
  bore.position.set(0, slideY - BORE.below, slideFront + 0.0005);
  pistol.add(bore);
  pistol.add(
    box(
      [PORT.width, PORT.height, PORT.length],
      [SLIDE.width / 2 - PORT.width / 2 + 0.0005, slideTop - PORT.height / 2, slideFront - PORT.behindMuzzle],
      dark,
    ),
  );
  for (let i = 0; i < SERRATIONS.count; i++) {
    const z = SLIDE.rear + SERRATIONS.fromRear + i * SERRATIONS.spacing;
    for (const side of [-1, 1]) {
      pistol.add(box([SERRATIONS.size, SLIDE.height * 0.8, SERRATIONS.size], [(side * SLIDE.width) / 2, slideY, z], dark));
    }
  }
  const sightY = slideTop + SIGHT.height / 2;
  pistol.add(box([SIGHT.post, SIGHT.height, SIGHT.post], [0, sightY, slideFront - SIGHT.fromEnd], polymer));
  for (const side of [-1, 1]) {
    pistol.add(box([SIGHT.notch, SIGHT.height, SIGHT.notch], [side * SIGHT.notch, sightY, SLIDE.rear + SIGHT.fromEnd], polymer));
  }

  // The frame: under the slide from just in front of its back to the dust cover at the front.
  const frameRear = SLIDE.rear + 0.004;
  pistol.add(box([SLIDE.width - 0.002, FRAME.height, FRAME.front - frameRear], [0, frameY, (FRAME.front + frameRear) / 2], polymer));

  // The grip, raked back, with the magazine's base plate at its bottom.
  const grip = new THREE.Group();
  grip.add(box([GRIP.width, GRIP.height, GRIP.depth], [0, -GRIP.height / 2, 0], polymer));
  grip.add(
    box(
      [GRIP.width + BASE_PLATE.overhang, BASE_PLATE.height, GRIP.depth + 2 * BASE_PLATE.overhang],
      [0, -GRIP.height - BASE_PLATE.overhang, 0],
      polymer,
    ),
  );
  grip.position.set(0, GRIP_TOP, 0);
  grip.rotation.x = GRIP.rake; // the bottom of the grip leans back, towards -Z
  pistol.add(grip);

  // The trigger guard (a squared loop in front of the grip) and the trigger inside it.
  const guardFront = GRIP.depth / 2 + GUARD.depth;
  pistol.add(box([GUARD.width, GUARD.bar, GUARD.depth], [0, GRIP_TOP - GUARD.drop, GRIP.depth / 2 + GUARD.depth / 2], polymer));
  pistol.add(box([GUARD.width, GUARD.drop, GUARD.bar], [0, GRIP_TOP - GUARD.drop / 2, guardFront], polymer));
  pistol.add(
    box([TRIGGER.size, TRIGGER.length, TRIGGER.size], [0, GRIP_TOP - TRIGGER.length / 2 - 0.002, GRIP.depth / 2 + TRIGGER.ahead], steel),
  );

  // Where shots leave the barrel.
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, slideY - BORE.below, slideFront);
  pistol.add(muzzle);

  /** Where the hand closes round the grip: the middle of the raked grip at the origin's height. */
  const held = new THREE.Vector3(0, 0, -GRIP_TOP * Math.tan(GRIP.rake));

  return { object: pistol, muzzle, grip: held };
}
