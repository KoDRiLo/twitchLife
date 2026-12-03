import * as THREE from 'three';
import { bonePosition, holdInBindPose, strongestBone } from './bindPose';
import { ANKLE } from './outfit';
import { PALETTE } from './scenery/palette';

/**
 * The Player's boots, made in code: ankle boots (a sole, a rounded upper and a shaft round the ankle), each held by
 * its foot bone. Built in the character's bind pose around the foot they replace: metres, Y up, facing +Z.
 */

/** How much bigger than the foot the boot is all round (m). */
const ROOM = 0.012;
const SOLE_HEIGHT = 0.02;
/** The upper: how high over the sole it rises (at its highest) and how far behind the foot's middle that is. */
const UPPER = { height: 0.075, back: 0.02 };
/** The shaft round the ankle: up past the trousers' hem (which falls over it), and how much it stands off the ankle. */
const SHAFT = { top: ANKLE + 0.045, room: 0.014, flare: 0.006 };
/** Squareness of the boot's outline seen from above (1 is an ellipse; lower is boxier). */
const OUTLINE_ROUNDNESS = 0.75;
/** The heel end of the outline is this much narrower than the toe end. */
const HEEL_WIDTH = 0.82;

/** The foot's skin for one side: how far it reaches, and the ankle's width. */
function measureFoot(body: THREE.SkinnedMesh, suffix: 'l' | 'r') {
  const position = body.geometry.getAttribute('position');
  const footBone = body.skeleton.getBoneByName(`foot_${suffix}`)!;
  const ankle = bonePosition(body, footBone);
  const foot = new THREE.Box3();
  let ankleRadius = 0;
  const point = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const bone = strongestBone(body, i).name;
    if (!bone.endsWith(`_${suffix}`)) continue;
    point.fromBufferAttribute(position, i);
    if (/^(foot|ball)_/.test(bone) && point.y < ANKLE) foot.expandByPoint(point);
    if (/^(calf|foot)_/.test(bone) && point.y > ANKLE - 0.03 && point.y < SHAFT.top) {
      ankleRadius = Math.max(ankleRadius, Math.hypot(point.x - ankle.x, point.z - ankle.z));
    }
  }
  return { foot, ankle, ankleRadius, footBone };
}

/** The boot's outline seen from above, around (0, 0): toe towards +Z (as the shape's -Y, see `flat`). */
function outline(halfWidth: number, halfLength: number) {
  const shape = new THREE.Shape();
  const steps = 32;
  for (let s = 0; s <= steps; s++) {
    const a = (s / steps) * Math.PI * 2;
    const along = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** OUTLINE_ROUNDNESS;
    const across = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** OUTLINE_ROUNDNESS * (along < 0 ? HEEL_WIDTH : 1);
    const [x, y] = [across * halfWidth, -along * halfLength];
    if (s === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  return shape;
}

/** An extruded outline turned to lie flat, `height` thick from y = 0 up. */
function flat(shape: THREE.Shape, height: number) {
  return new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
  }).rotateX(-Math.PI / 2);
}

/** Puts boots on both feet of `body` (whose feet's skin the clothes take away). */
export function putOnBoots(body: THREE.SkinnedMesh) {
  const leather = new THREE.MeshStandardMaterial({
    color: PALETTE.outfit.boots.leather,
    roughness: 0.55,
  });
  const sole = new THREE.MeshStandardMaterial({
    color: PALETTE.outfit.boots.sole,
    roughness: 0.9,
  });

  for (const suffix of ['l', 'r'] as const) {
    const { foot, ankle, ankleRadius, footBone } = measureFoot(body, suffix);
    const halfWidth = (foot.max.x - foot.min.x) / 2 + ROOM;
    const halfLength = (foot.max.z - foot.min.z) / 2 + ROOM;
    const ground = foot.min.y;

    const boot = new THREE.Group();
    boot.position.set((foot.min.x + foot.max.x) / 2, ground, (foot.min.z + foot.max.z) / 2);
    boot.add(new THREE.Mesh(flat(outline(halfWidth, halfLength), SOLE_HEIGHT), sole));

    // The upper: the top half of an egg over the sole, highest a little behind the middle.
    const upper = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), leather);
    upper.scale.set(halfWidth * 0.96, UPPER.height, halfLength * 0.97);
    upper.position.set(0, SOLE_HEIGHT, -UPPER.back);
    boot.add(upper);

    // The shaft, a short tube round the ankle up under the trousers.
    const shaftBottom = SOLE_HEIGHT + UPPER.height * 0.4;
    const shaftHeight = SHAFT.top - ground - shaftBottom;
    const radius = ankleRadius + SHAFT.room;
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(radius + SHAFT.flare, radius, shaftHeight, 20, 1, true),
      leather,
    );
    shaft.position.set(ankle.x - boot.position.x, shaftBottom + shaftHeight / 2, ankle.z - boot.position.z);
    boot.add(shaft);
    // Its rim, so the open top does not look paper-thin.
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(radius + SHAFT.flare, 0.004, 6, 20).rotateX(Math.PI / 2),
      leather,
    );
    rim.position.set(shaft.position.x, shaftBottom + shaftHeight, shaft.position.z);
    boot.add(rim);

    holdInBindPose(boot, body, footBone);
  }
}
