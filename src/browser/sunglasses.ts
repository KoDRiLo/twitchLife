import * as THREE from 'three';
import { holdInBindPose, strongestBone } from './bindPose';
import { PALETTE } from './scenery/palette';

/**
 * The Player's sunglasses, made in code: tinted lenses in a light frame, held by the head bone. Built in the
 * character's bind pose: metres, Y up, facing +Z.
 */

/** The sunglasses' sizes (m): each lens, the gap between them, the frame around them and how far in front of the eyes they sit. */
const LENS = { halfWidth: 0.026, halfHeight: 0.019, corner: 0.008, gap: 0.011 };
const FRAME_RIM = 0.0025;
const FRAME_DEPTH = 0.003;
const IN_FRONT_OF_EYES = 0.024;
/** The bar across the nose: how thick, how far it reaches into each rim, and its height up the lenses (of their half height). */
const BRIDGE = { thickness: 0.003, overlap: 0.002, height: 0.45 };
/**
 * The arms: their cross-section, length back from the hinge, height up the lenses (of their half height), how far
 * behind the rim the hinge is, and how far they stand off the side of the head.
 */
const ARM = {
  width: 0.003,
  height: 0.004,
  length: 0.11,
  up: 0.4,
  hingeBack: 0.004,
  clearance: 0.006,
};
/** How far behind the eyes the head's temples (where the arms pass) reach. */
const TEMPLES_BEHIND_EYES = 0.05;
/** How far each lens is turned to follow the face around. */
const LENS_WRAP = 0.12;

function roundedRectangle(halfWidth: number, halfHeight: number, corner: number) {
  const shape = new THREE.Shape();
  shape.moveTo(-halfWidth + corner, -halfHeight);
  shape.lineTo(halfWidth - corner, -halfHeight);
  shape.quadraticCurveTo(halfWidth, -halfHeight, halfWidth, -halfHeight + corner);
  shape.lineTo(halfWidth, halfHeight - corner);
  shape.quadraticCurveTo(halfWidth, halfHeight, halfWidth - corner, halfHeight);
  shape.lineTo(-halfWidth + corner, halfHeight);
  shape.quadraticCurveTo(-halfWidth, halfHeight, -halfWidth, halfHeight - corner);
  shape.lineTo(-halfWidth, -halfHeight + corner);
  shape.quadraticCurveTo(-halfWidth, -halfHeight, -halfWidth + corner, -halfHeight);
  return shape;
}

/** A lens, tinted pink at the top fading to violet at the bottom. */
function lensGeometry() {
  const geometry = new THREE.ShapeGeometry(roundedRectangle(LENS.halfWidth, LENS.halfHeight, LENS.corner), 6);
  const position = geometry.getAttribute('position');
  const top = new THREE.Color(PALETTE.outfit.lensTop);
  const bottom = new THREE.Color(PALETTE.outfit.lensBottom);
  const colour = new THREE.Color();
  const colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    colour
      .lerpColors(bottom, top, (position.getY(i) + LENS.halfHeight) / (2 * LENS.halfHeight))
      .toArray(colours, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geometry;
}

/**
 * Puts tinted sunglasses on the head: in front of `eyes` (a mesh of both eyeballs), held by the `head` bone, their arms
 * clear of the side of the head (from `body`'s skin).
 */
export function putOnSunglasses(body: THREE.SkinnedMesh, eyes: THREE.SkinnedMesh, head: THREE.Bone) {
  eyes.geometry.computeBoundingBox();
  const eyeBox = eyes.geometry.boundingBox!;
  const faceWidth = faceWidthAt(body, eyeBox, head);
  const centre = eyeBox.getCenter(new THREE.Vector3());
  const eyeRadius = (eyeBox.max.y - eyeBox.min.y) / 2;
  const eyeApart = eyeBox.max.x - eyeRadius;

  const glasses = new THREE.Group();
  const lensMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.55,
    roughness: 0.15, // not mirror-smooth: the low sun would flare off them in the glow
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  // Not too shiny either: bright highlights on the thin frame would glow like sparks.
  const frameMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.outfit.glassesFrame,
    roughness: 0.45,
    metalness: 0.4,
  });
  const rimShape = roundedRectangle(LENS.halfWidth + FRAME_RIM, LENS.halfHeight + FRAME_RIM, LENS.corner + FRAME_RIM);
  rimShape.holes.push(roundedRectangle(LENS.halfWidth, LENS.halfHeight, LENS.corner));
  const rimGeometry = new THREE.ExtrudeGeometry(rimShape, {
    depth: FRAME_DEPTH,
    bevelEnabled: false,
    curveSegments: 6,
  });
  const lens = lensGeometry();

  const lensX = Math.max(eyeApart, LENS.gap / 2 + LENS.halfWidth + FRAME_RIM);
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(side * lensX, 0, 0);
    eye.rotation.y = side * LENS_WRAP;
    eye.add(new THREE.Mesh(lens, lensMaterial));
    const rim = new THREE.Mesh(rimGeometry, frameMaterial);
    rim.position.z = -FRAME_DEPTH / 2;
    eye.add(rim);
    glasses.add(eye);

    // The arm, from the outer edge of the rim back past the ear, clear of the side of the head.
    const hinge = new THREE.Vector3(
      side * (lensX + LENS.halfWidth + FRAME_RIM),
      LENS.halfHeight * ARM.up,
      -ARM.hingeBack,
    );
    const ear = new THREE.Vector3(side * (faceWidth + ARM.clearance), LENS.halfHeight * ARM.up, -ARM.length);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(ARM.width, ARM.height, hinge.distanceTo(ear)), frameMaterial);
    arm.position.copy(hinge).lerp(ear, 0.5);
    arm.lookAt(ear); // the glasses are not placed yet: their own space is the world's
    glasses.add(arm);
  }
  const bridgeLength = 2 * (lensX - LENS.halfWidth - FRAME_RIM + BRIDGE.overlap);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(bridgeLength, BRIDGE.thickness, FRAME_DEPTH), frameMaterial);
  bridge.position.y = LENS.halfHeight * BRIDGE.height;
  glasses.add(bridge);

  // Built in the bind pose in front of the eyes; then held by the head bone, so they turn with it.
  glasses.position.set(0, centre.y, eyeBox.max.z + IN_FRONT_OF_EYES);
  holdInBindPose(glasses, eyes, head);
}

/**
 * How far the side of the head is from its middle at the height of the eyes (in `eyeBox`), just behind them (at the
 * temples, not as far back as the ears), from the skin `head` moves.
 */
function faceWidthAt(body: THREE.SkinnedMesh, { min, max }: THREE.Box3, head: THREE.Bone) {
  const position = body.geometry.getAttribute('position');
  let width = max.x;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const z = position.getZ(i);
    if (y < min.y || y > max.y || z > min.z || z < min.z - TEMPLES_BEHIND_EYES) continue;
    if (strongestBone(body, i) !== head) continue;
    width = Math.max(width, Math.abs(position.getX(i)));
  }
  return width;
}
