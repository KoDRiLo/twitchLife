import * as THREE from 'three';
import { PALETTE } from './scenery/palette';

/**
 * The Player's outfit, made in code on the character's own body: a Hawaiian shirt, light-blue trousers and brown
 * shoes (shells cut from the body mesh, a little outside its skin, skinned to the same skeleton) and tinted
 * sunglasses on the head. Positions are in the character's bind pose: metres, Y up, facing +Z, arms out along X.
 */

type Garment = 'shirt' | 'trousers' | 'shoes';

/** Where the short sleeves end: this far out from the body's middle along the arm (the arm reaches about 0.93). */
const SLEEVE_END = 0.36;
/** The shirt's hem (m): just over the top of the trousers, above the seat (a tight shell lower down reads as a bodysuit). */
const HEM = 0.98;
/** The trousers end and the shoes begin at this height (m): one level cut, not wherever the foot's skin starts. */
const ANKLE = 0.13;
/** The open collar: a V from this height down the front; around the neck the shirt reaches no higher than COLLAR_TOP. */
const NECKLINE = 1.36;
const COLLAR_OPENING = 0.6;
const COLLAR_TOP = 1.48;
/** How big a stretch of shirt one repeat of its print covers (m). */
const PRINT_SIZE = 0.32;

/** The bone that moves vertex `i` the most. */
function strongestBone(geometry: THREE.BufferGeometry, bones: THREE.Bone[], i: number) {
  const skinIndex = geometry.getAttribute('skinIndex');
  const skinWeight = geometry.getAttribute('skinWeight');
  let strongest = 0;
  for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, strongest)) strongest = k;
  return bones[skinIndex.getComponent(i, strongest)]!;
}

/** Which garment, if any, covers the skin a bone moves (named as in the character's skeleton). */
function garmentAt(bone: string, position: THREE.Vector3): Garment | undefined {
  const torso = /^(spine_0[123]|clavicle_)/.test(bone);
  const upperArm = bone.startsWith('upperarm_');
  const hips = bone === 'pelvis' || bone.startsWith('thigh_');
  const lowerLeg = /^(calf_|foot_|ball_)/.test(bone);
  if (lowerLeg && position.y < ANKLE) return 'shoes';
  if (torso || (upperArm && Math.abs(position.x) < SLEEVE_END) || (hips && position.y > HEM)) {
    const inCollar = position.z > 0 && position.y > NECKLINE && Math.abs(position.x) < (position.y - NECKLINE) * COLLAR_OPENING;
    return inCollar ? undefined : 'shirt';
  }
  if (hips || lowerLeg) return 'trousers';
  return undefined;
}

/** A Hawaiian print: hibiscus flowers and leaves on coral, drawn to tile seamlessly. */
function hawaiianPrint() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const paint = canvas.getContext('2d')!;
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const { base, leaves, flowers, centre } = PALETTE.outfit.shirt;
  paint.fillStyle = base;
  paint.fillRect(0, 0, size, size);
  /** Draws `shape` at (x, y) and wherever it crosses an edge, on the other side too. */
  const tiled = (x: number, y: number, shape: () => void) => {
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        paint.save();
        paint.translate(x + dx, y + dy);
        shape();
        paint.restore();
      }
    }
  };
  const ellipse = (rx: number, ry: number, offset: number, angle: number, colour: string) => {
    paint.save();
    paint.rotate(angle);
    paint.fillStyle = colour;
    paint.beginPath();
    paint.ellipse(offset, 0, rx, ry, 0, 0, Math.PI * 2);
    paint.fill();
    paint.restore();
  };
  for (let i = 0; i < 14; i++) {
    const angle = random() * Math.PI * 2;
    const colour = leaves[i % leaves.length]!;
    tiled(random() * size, random() * size, () => {
      ellipse(46, 15, 34, angle, colour);
      ellipse(40, 13, 30, angle + 0.9, colour);
    });
  }
  for (let i = 0; i < 9; i++) {
    const turn = random() * Math.PI;
    const petal = flowers[i % flowers.length]!;
    const radius = 22 + random() * 12;
    tiled(random() * size, random() * size, () => {
      for (let p = 0; p < 5; p++) ellipse(radius, radius * 0.55, radius * 0.8, turn + (p * Math.PI * 2) / 5, petal);
      ellipse(radius * 0.28, radius * 0.28, 0, 0, centre);
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/**
 * The shirt's material: its print is laid on from three sides by where each point is on the body (it has no UV
 * layout of its own), so it stays put on the body as it moves.
 */
function shirtMaterial() {
  const material = new THREE.MeshStandardMaterial({ map: hawaiianPrint(), roughness: 0.85 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.printScale = { value: 1 / PRINT_SIZE };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBodyPosition;\nvarying vec3 vBodyNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBodyPosition = position;\nvBodyNormal = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vBodyPosition;\nvarying vec3 vBodyNormal;\nuniform float printScale;',
      )
      .replace(
        '#include <map_fragment>',
        `vec3 side = pow(abs(normalize(vBodyNormal)), vec3(4.0));
        side /= side.x + side.y + side.z;
        vec3 at = vBodyPosition * printScale;
        diffuseColor *= texture2D(map, at.zy) * side.x + texture2D(map, at.xz) * side.y + texture2D(map, at.xy) * side.z;`,
      );
  };
  return material;
}

/**
 * Garments show only their outside, like the body (faded, they would otherwise show their inside through their back).
 * Each garment: how far it stands off the skin (m, so the body never shows through), what it is made of, and its
 * `hem`: pulls a corner of an edge triangle that lies beyond the garment back to the garment's edge, so it ends in a
 * level line (at the ankle, the sleeve's end, the shirt's hem) instead of wherever the mesh's triangles happen to end.
 */
const GARMENTS: Record<Garment, { thickness: number; material: () => THREE.Material; hem: (point: THREE.Vector3) => void }> = {
  shirt: {
    thickness: 0.024,
    material: shirtMaterial,
    hem(point) {
      if (Math.abs(point.x) > SLEEVE_END) point.x = Math.sign(point.x) * SLEEVE_END;
      else if (point.y < HEM) point.y = HEM;
      else point.y = Math.min(point.y, COLLAR_TOP);
    },
  },
  trousers: {
    thickness: 0.018,
    material: () => new THREE.MeshStandardMaterial({ color: PALETTE.outfit.trousers, roughness: 0.9 }),
    hem(point) {
      point.y = Math.max(point.y, ANKLE);
    },
  },
  shoes: {
    thickness: 0.009,
    material: () => new THREE.MeshStandardMaterial({ color: PALETTE.outfit.shoes, roughness: 0.5 }),
    hem(point) {
      point.y = Math.min(point.y, ANKLE);
    },
  },
};

/** Each vertex's normal averaged over every copy of it (the mesh splits vertices at UV seams), so shells stay closed. */
function seamlessNormals(geometry: THREE.BufferGeometry) {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const key = (i: number) => `${position.getX(i).toFixed(4)},${position.getY(i).toFixed(4)},${position.getZ(i).toFixed(4)}`;
  const sums = new Map<string, THREE.Vector3>();
  for (let i = 0; i < position.count; i++) {
    const sum = sums.get(key(i)) ?? sums.set(key(i), new THREE.Vector3()).get(key(i))!;
    sum.x += normal.getX(i);
    sum.y += normal.getY(i);
    sum.z += normal.getZ(i);
  }
  return Array.from({ length: position.count }, (_, i) => sums.get(key(i))!.clone().normalize());
}

/**
 * Dresses `body`: adds the shirt, trousers and shoes as skinned meshes beside it, and takes away the skin they cover
 * (so it cannot poke through).
 */
export function dress(body: THREE.SkinnedMesh) {
  const geometry = body.geometry.clone();
  const index = geometry.getIndex()!;
  const position = geometry.getAttribute('position');
  const skinIndex = geometry.getAttribute('skinIndex');
  const skinWeight = geometry.getAttribute('skinWeight');
  const bones = body.skeleton.bones;

  const point = new THREE.Vector3();
  const vertexGarment = Array.from({ length: position.count }, (_, i) =>
    garmentAt(strongestBone(geometry, bones, i).name, point.fromBufferAttribute(position, i)),
  );

  // A garment takes every triangle that touches it; the skin keeps every triangle not wholly covered.
  const triangles: Record<Garment | 'skin', number[]> = { shirt: [], trousers: [], shoes: [], skin: [] };
  for (let t = 0; t < index.count; t += 3) {
    const corners = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
    const worn = corners.map((i) => vertexGarment[i]);
    for (const garment of new Set(worn)) if (garment) triangles[garment].push(...corners);
    if (worn.some((garment) => !garment)) triangles.skin.push(...corners);
  }

  const normals = seamlessNormals(geometry);
  for (const garment of Object.keys(GARMENTS) as Garment[]) {
    const { thickness, material, hem } = GARMENTS[garment];
    const shell = new THREE.BufferGeometry();
    const offset = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i);
      if (vertexGarment[i] !== garment) hem(point);
      point.addScaledVector(normals[i]!, thickness);
      point.toArray(offset, i * 3);
    }
    shell.setAttribute('position', new THREE.BufferAttribute(offset, 3));
    shell.setAttribute('normal', new THREE.Float32BufferAttribute(normals.flatMap((n) => [n.x, n.y, n.z]), 3));
    shell.setAttribute('skinIndex', skinIndex);
    shell.setAttribute('skinWeight', skinWeight);
    shell.setIndex(triangles[garment]);
    const mesh = new THREE.SkinnedMesh(shell, material());
    mesh.name = garment;
    mesh.frustumCulled = false;
    mesh.bind(body.skeleton, body.bindMatrix);
    body.parent!.add(mesh);
  }

  geometry.setIndex(triangles.skin);
  body.geometry = geometry;
}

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
const ARM = { width: 0.003, height: 0.004, length: 0.11, up: 0.4, hingeBack: 0.004, clearance: 0.006 };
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
    colour.lerpColors(bottom, top, (position.getY(i) + LENS.halfHeight) / (2 * LENS.halfHeight)).toArray(colours, i * 3);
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
  const frameMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.outfit.glassesFrame, roughness: 0.45, metalness: 0.4 });
  const rimShape = roundedRectangle(LENS.halfWidth + FRAME_RIM, LENS.halfHeight + FRAME_RIM, LENS.corner + FRAME_RIM);
  rimShape.holes.push(roundedRectangle(LENS.halfWidth, LENS.halfHeight, LENS.corner));
  const rimGeometry = new THREE.ExtrudeGeometry(rimShape, { depth: FRAME_DEPTH, bevelEnabled: false, curveSegments: 6 });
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
    const hinge = new THREE.Vector3(side * (lensX + LENS.halfWidth + FRAME_RIM), LENS.halfHeight * ARM.up, -ARM.hingeBack);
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
  glasses.updateMatrix();
  const headIndex = eyes.skeleton.bones.indexOf(head);
  const inHead = eyes.skeleton.boneInverses[headIndex]!.clone().multiply(eyes.bindMatrix).multiply(glasses.matrix);
  inHead.decompose(glasses.position, glasses.quaternion, glasses.scale);
  head.add(glasses);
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
    if (strongestBone(body.geometry, body.skeleton.bones, i) !== head) continue;
    width = Math.max(width, Math.abs(position.getX(i)));
  }
  return width;
}
