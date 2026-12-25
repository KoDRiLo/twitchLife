import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { lerpAngle } from '../game/angles';
import {
  PEDESTRIAN_FLEEING,
  PEDESTRIAN_WALKING,
  type GameEvent,
  type OfficerSnapshot,
  type PedestrianSnapshot,
  type RagdollPart,
  type RagdollPose,
  type Vec3,
} from '../game/game';
import { childNamed } from './assets';
import { bonePosition, holdInBindPose, strongestBone } from './bindPose';
import { camouflagePrint, COLLAR_TOP_HEIGHT, dress, KNEE, printOn, type OutfitStyle } from './outfit';
import { createPistolModel } from './pistolModel';
import { fittedClips, holdInAimingPose, PISTOL_HAND } from './playerModel';
import { PALETTE } from './scenery/palette';
import { putOnShoes } from './shoes';
import { seededRandom, pick } from '../game/random';

const COLOURS = PALETTE.pedestrians;
/** A colour as a hex string, or as linear RGB (a skin tone, which may be brighter than white). */
type Colour = string | readonly [number, number, number];

/** A hairstyle (none: bald), and whether a beard may go with it. */
interface HairStyle {
  hair: string | undefined;
  beard: boolean;
}

/**
 * Each body a Pedestrian may have: its mesh, the material its hair and eyebrows share, and the hairstyles it may wear,
 * each with whether a beard may go with it (none goes with the parting: that is the Player's look).
 */
const BODIES = {
  male: {
    body: 'SuperHero_Male',
    hairMaterial: 'MI_Hair_1',
    styles: [
      { hair: 'Hair_SimpleParted', beard: false },
      { hair: 'Hair_Buzzed', beard: true },
      { hair: 'Hair_Long', beard: true },
      { hair: undefined, beard: true },
    ],
    beard: 'Hair_Beard',
  },
  female: {
    body: 'Superhero_Female',
    hairMaterial: 'MI_Hair_2',
    styles: [
      { hair: 'Hair_Buns', beard: false },
      { hair: 'Hair_BuzzedFemale', beard: false },
      { hair: 'Hair_Long', beard: false },
    ],
    beard: undefined,
  },
} as const satisfies Record<string, { body: string; hairMaterial: string; styles: readonly HairStyle[]; beard: string | undefined }>;
type Sex = keyof typeof BODIES;
/** Every hairstyle mesh in the models: a Pedestrian shows one of them (and a beard, maybe), the rest stay hidden. */
const HAIR = /^Hair_/;

/** The clothes: short sleeves this far out along the arm (m, on the Player's body), and trousers or shorts. */
const SLEEVE_END = 0.3;
const LEG_ENDS = { trousers: 0.1, shorts: KNEE } as const;
type Legs = keyof typeof LEG_ENDS;
/**
 * The T-shirts' necklines (m, on the Player's body): a man's a classic crew neck, a ribbed band round the foot of the
 * neck; a woman's a shallow, nearly round scoop.
 */
const NECKLINES: Record<Sex, { neckline: number; collarOpening: number; collarWidth: number; band: boolean }> = {
  male: { neckline: Infinity, collarOpening: 0, collarWidth: 0, band: true },
  female: { neckline: COLLAR_TOP_HEIGHT - 0.05, collarOpening: 1.6, collarWidth: 0.08, band: false },
};
/** How much darker than the T-shirt its band round the neck is. */
const COLLAR_SHADE = 0.8;
/** How likely a Pedestrian is to wear shorts, and a man a beard (where his hair allows one). */
const SHORTS_CHANCE = 0.45;
const BEARD_CHANCE = 0.35;

/**
 * Police Officers have the Pedestrians' bodies, in the uniform (a dark blue shirt and trousers) and the cap: their hair
 * short, or tied up under it, and no beard.
 */
const OFFICER_HAIR: Record<Sex, readonly (string | undefined)[]> = {
  male: ['Hair_Buzzed', undefined],
  female: ['Hair_Buns', 'Hair_BuzzedFemale'],
};
/** The SWAT's hair is short, under the helmet (a woman's buns would stick out of it). */
const SWAT_HAIR: Record<Sex, readonly (string | undefined)[]> = {
  male: ['Hair_Buzzed', undefined],
  female: ['Hair_BuzzedFemale'],
};
/**
 * Something worn on the head (its model's part `model`): its `band` (a part of it) round the skull, measured `skull` m
 * down from the top of the head, with `roomy` m to spare all round; its top `above` m over the top of the head.
 */
interface HeadGear {
  model: string;
  band: string;
  skull: number;
  roomy: number;
  above: number;
}
/** The Police Officers' cap: its band round the skull, the top of its crown just over the head. */
const CAP: HeadGear = { model: 'police-cap', band: 'cap_band', skull: 0.09, roomy: 0.012, above: 0.025 };
/** The SWAT's helmet: its shell round the skull with room for the padding inside it. */
const HELMET: HeadGear = { model: 'swat-helmet', band: 'helmet_shell', skull: 0.09, roomy: 0.024, above: 0.026 };
/** The Soldiers' helmet: as the SWAT's, a little roomier in its cover. */
const ARMY_HELMET: HeadGear = { model: 'army-helmet', band: 'army_helmet_shell', skull: 0.09, roomy: 0.026, above: 0.028 };
/** How many m of the Soldiers' uniform each repeat of its camouflage print covers. */
const CAMOUFLAGE_SIZE = 0.42;
/**
 * The SWAT's vest (its model's part `model`), made on the male body over its T-shirt: on any body its plates and
 * carrier (the parts `carrier`) stand `side` m off the sides of the shirt's torso (where it is widest), `front` m off it
 * in front and `back` m behind it, from `bottom` m over the trousers' top to `over` m over the shoulders. Each of its
 * points is skinned as the shirt's torso about it, the torso's points counting the less the further off they are than
 * its nearest: one `blur` m further off a third as much.
 */
const VEST = {
  model: 'swat-vest',
  carrier: ['vest_plates', 'vest_carrier'],
  side: 0.025,
  front: 0.035,
  back: 0.035,
  bottom: 0.03,
  over: 0.035,
  blur: 0.05,
};

/**
 * The moves they play (kept by tools/build_player_assets.py), and the ground speed Walk_Loop covers (m/s, from its root
 * motion): walking, standing, running (Fleeing, or a Police Officer on their way), flinching from a hit (over the
 * rest), falling down (held at its end, lying), aiming a Pistol and its recoil as it fires (over the aim).
 */
const MOVES = {
  walk: 'Walk_Loop',
  idle: 'Idle_Loop',
  run: 'Sprint_Loop',
  hit: 'Hit_Chest',
  death: 'Death01',
  aim: 'Pistol_Aim_Neutral',
  shoot: 'Pistol_Shoot',
} as const;
const RUN_ANIMATION_SPEED = 8.25;
/**
 * A move laid over the others for a moment: played at `pace` of its speed, laid at most `strength` over them, easing
 * in over `rise` seconds; held at its last pose, it eases out over `fall` seconds.
 */
interface Overlay {
  pace: number;
  strength: number;
  rise: number;
  fall: number;
}
/** A flinch from a hit: Hit_Chest (a third of a second), over the walk or the stand. */
const FLINCH: Overlay = { pace: 0.6, strength: 0.6, rise: 0.12, fall: 0.35 };
/** A shot's recoil: Pistol_Shoot, in place of the aim. */
const RECOIL: Overlay = { pace: 1, strength: 1, rise: 0.03, fall: 0.12 };
/** How fast a fall fades in (s). */
const FALL_FADE = 0.15;
const WALK_ANIMATION_SPEED = 0.975;
/**
 * Thrown by Ramming, a person's figure lies as its limp body does (see ragdoll.ts): each of these bones turned as its
 * part of the body is turned from the T-pose (a bone between two parts by its `share` of the way from the one to the
 * other: the spine from the pelvis to the chest, the neck from the chest to the head), the pelvis where the hips are;
 * the bones not here (clavicles aside, which keep to the chest as in the T-pose) keep the pose of the move it was in.
 * It eases out of that move into the body's pose over LIMP_BLEND seconds.
 */
const LIMP_BONES: readonly { bone: string; part: RagdollPart; towards?: RagdollPart; share?: number }[] = [
  { bone: 'pelvis', part: 'pelvis' },
  { bone: 'spine_01', part: 'pelvis', towards: 'chest', share: 1 / 3 },
  { bone: 'spine_02', part: 'pelvis', towards: 'chest', share: 2 / 3 },
  { bone: 'spine_03', part: 'chest' },
  { bone: 'neck_01', part: 'chest', towards: 'head', share: 0.5 },
  { bone: 'Head', part: 'head' },
  { bone: 'clavicle_l', part: 'chest' },
  { bone: 'upperarm_l', part: 'upperArmLeft' },
  { bone: 'lowerarm_l', part: 'forearmLeft' },
  { bone: 'clavicle_r', part: 'chest' },
  { bone: 'upperarm_r', part: 'upperArmRight' },
  { bone: 'lowerarm_r', part: 'forearmRight' },
  { bone: 'thigh_l', part: 'thighLeft' },
  { bone: 'calf_l', part: 'shinLeft' },
  { bone: 'thigh_r', part: 'thighRight' },
  { bone: 'calf_r', part: 'shinRight' },
];
const LIMP_BLEND = 0.12;
/** How far the figure's middle is above its feet (m): thrown, the figure is kept there over its hips, for its bounds. */
const FIGURE_MIDDLE = 0.9;
/** How fast a person blends between standing, walking, running and aiming (1/s); below this speed (m/s) they stand. */
const BLEND_RATE = 6;
const STANDING_SPEED = 0.2;

/** A person as the snapshot has them: a Pedestrian or a Police Officer. */
interface PersonSnapshot {
  id: number;
  position: Vec3;
  facing: number;
  speed: number;
  ragdoll?: RagdollPose;
}

/** What a person does, by their snapshot: lies down (or is down already), walks, runs or aims a Pistol; else stands. */
type Doing = 'down' | 'walk' | 'run' | 'aim' | 'stand';

/** How a person looks: their body, the cut of their clothes, their hairstyle and beard, and their colours. */
interface Look {
  sex: Sex;
  legs: Legs;
  hair: string | undefined;
  beard: boolean;
  colours: { skin: Colour; hair: Colour; shirt: Colour; trousers: Colour };
}

/**
 * Who the people of a crowd are (`name` names one of them in errors): the cuts of clothes they come in, each body
 * dressed in each once and kitted out by `kit`; how each one looks, from `random` (seeded by their id and `salt`); what
 * each does by their snapshot; and whom an event makes flinch, or fire their Pistol.
 */
interface Cast<S extends PersonSnapshot> {
  name: string;
  salt: number;
  cuts: readonly { sex: Sex; legs: Legs }[];
  kit?: (figure: THREE.Object3D, body: THREE.SkinnedMesh, clips: Map<string, THREE.AnimationClip>) => void;
  look: (random: () => number) => Look;
  doing: (person: S) => Doing;
  flinches: (event: GameEvent) => number | undefined;
  fires?: (event: GameEvent) => number | undefined;
  /** A print laid on their shirt and trousers (see printOn): its texture, and how many m each repeat of it covers. */
  print?: { texture: THREE.Texture; size: number };
}

/**
 * One body dressed in one cut of clothes (and kitted out), to copy for each person: its figure, its moves fitted to it,
 * and how each of LIMP_BONES is turned in the T-pose, the figure standing at the origin facing -Z.
 */
interface Template {
  figure: THREE.Object3D;
  clips: Map<string, THREE.AnimationClip>;
  stride: number;
  rest: Map<string, THREE.Quaternion>;
}

/** Thrown: its bones, how they were posed when it was thrown, and how long ago that was (s). */
interface Limp {
  bones: { bone: THREE.Bone; rest: THREE.Quaternion; from: THREE.Quaternion; part: RagdollPart; towards?: RagdollPart; share?: number }[];
  /** The pelvis bone, and where it was (in its parent's space). */
  pelvis: THREE.Bone;
  pelvisFrom: THREE.Vector3;
  since: number;
}

interface PersonView {
  object: THREE.Group;
  mixer: THREE.AnimationMixer;
  walk: THREE.AnimationAction;
  idle: THREE.AnimationAction;
  run: THREE.AnimationAction;
  hit: THREE.AnimationAction;
  death: THREE.AnimationAction;
  /** Aiming a Pistol and firing it: only those who carry one. */
  aim?: THREE.AnimationAction;
  shoot?: THREE.AnimationAction;
  stride: number;
  /** It has fallen: only the fall plays, held at its end; or, thrown, it lies limp. */
  down: boolean;
  limp?: Limp;
  template: Template;
  /** Seconds since its last flinch began, while it flinches; since its last shot, while it recoils. */
  flinch?: number;
  recoil?: number;
  /** How much of each it does now, blending towards what it does: walking, running, aiming (the rest of 1 is standing). */
  walking: number;
  running: number;
  aiming: number;
  materials: THREE.Material[];
}

/** The figure of `model`, its materials its own, the body drawn from the front only (as the Player's). */
function figureOf(model: GLTF) {
  const figure = clone(model.scene);
  figure.rotation.y = Math.PI; // the model faces +Z
  return figure;
}

/**
 * Puts `hat` (`gear` says how it is worn: its band's bottom at its origin, its front towards +Z) on the head, held by
 * the `head` bone: its band round the skull (the skin `head` moves, near the top of the head) with room to spare, its
 * top just over the top of the head. Built in the bind pose, in `body`'s space.
 */
function putOnHead(hat: THREE.Object3D, body: THREE.SkinnedMesh, head: THREE.Bone, gear: HeadGear) {
  const position = body.geometry.getAttribute('position');
  const ofHead: number[] = [];
  let top = -Infinity;
  for (let i = 0; i < position.count; i++) {
    if (strongestBone(body, i) !== head) continue;
    ofHead.push(i);
    top = Math.max(top, position.getY(i));
  }
  const skull = new THREE.Box3();
  const point = new THREE.Vector3();
  for (const i of ofHead) if (position.getY(i) > top - gear.skull) skull.expandByPoint(point.fromBufferAttribute(position, i));
  const band = new THREE.Box3().setFromObject(childNamed(hat, gear.band, gear.model));
  const whole = new THREE.Box3().setFromObject(hat);
  // Its band stretched to the skull's width and depth (a head is longer than it is wide), its height in between.
  const across = (skull.max.x - skull.min.x + 2 * gear.roomy) / (band.max.x - band.min.x);
  const along = (skull.max.z - skull.min.z + 2 * gear.roomy) / (band.max.z - band.min.z);
  const up = (across + along) / 2;
  hat.scale.set(across, up, along);
  const centre = skull.getCenter(point);
  hat.position.set(centre.x, top + gear.above - whole.max.y * up, centre.z);
  holdInBindPose(hat, body, head);
}

/** The points of `mesh` its triangles use (a garment's geometry keeps all the body's, most of them unused). */
const usedPoints = (mesh: THREE.Mesh) => [...new Set(mesh.geometry.getIndex()!.array)];

/**
 * Puts the SWAT's `vest` (made on the male body, standing at the origin facing +Z) on `body`, over the shirt it is
 * dressed in: its plates and carrier stretched over the shirt's torso as VEST has it, and skinned as the shirt's torso
 * about each of its points, so it bends with the body as the shirt does, smoothly (what lies on the plates as they do).
 * Built in the bind pose, in `body`'s space.
 */
function putOnVest(vest: THREE.Object3D, body: THREE.SkinnedMesh) {
  const parent = body.parent!;
  const shirt = childNamed(parent, 'shirt', 'A SWAT model') as THREE.SkinnedMesh;
  const trousers = childNamed(parent, 'trousers', 'A SWAT model') as THREE.SkinnedMesh;
  const position = shirt.geometry.getAttribute('position');
  // The shirt's torso, its sleeves aside: where the vest goes, and what it is skinned as.
  const torso = usedPoints(shirt).filter((i) => !/arm|hand/.test(strongestBone(shirt, i).name));
  const around = new Float32Array(torso.length * 3);
  torso.forEach((i, k) => around.set([position.getX(i), position.getY(i), position.getZ(i)], k * 3));
  const ofTrousers = trousers.geometry.getAttribute('position');
  const bottom = usedPoints(trousers).reduce((top, i) => Math.max(top, ofTrousers.getY(i)), -Infinity) + VEST.bottom;
  const armpit = bonePosition(body, body.skeleton.getBoneByName('upperarm_l')!).y;
  let side = 0;
  let front = -Infinity;
  let back = Infinity;
  for (let k = 0; k < torso.length; k++) {
    const [x, y, z] = [around[k * 3]!, around[k * 3 + 1]!, around[k * 3 + 2]!];
    if (y < bottom || y > armpit) continue;
    side = Math.max(side, Math.abs(x));
    front = Math.max(front, z);
    back = Math.min(back, z);
  }
  // The shoulders' top, where the straps go over them (the shoulders' ends aside).
  let shoulders = -Infinity;
  for (let k = 0; k < torso.length; k++) if (Math.abs(around[k * 3]!) < side * 0.6) shoulders = Math.max(shoulders, around[k * 3 + 1]!);

  const carrier = new THREE.Box3();
  for (const name of VEST.carrier) carrier.union(new THREE.Box3().setFromObject(childNamed(vest, name, VEST.model)));
  const across = (side + VEST.side) / Math.max(carrier.max.x, -carrier.min.x);
  const tall = (shoulders + VEST.over - bottom) / (carrier.max.y - carrier.min.y);
  const deep = (front + VEST.front - back + VEST.back) / (carrier.max.z - carrier.min.z);
  vest.scale.set(across, tall, deep);
  vest.position.set(0, bottom - carrier.min.y * tall, front + VEST.front - carrier.max.z * deep);
  vest.updateMatrixWorld(true);

  // The torso's skinning, read once: each point's four bones and their weights.
  const skinIndex = shirt.geometry.getAttribute('skinIndex');
  const skinWeight = shirt.geometry.getAttribute('skinWeight');
  const torsoBones = new Uint16Array(torso.length * 4);
  const torsoWeights = new Float32Array(torso.length * 4);
  torso.forEach((i, k) => {
    for (let c = 0; c < 4; c++) {
      torsoBones[k * 4 + c] = skinIndex.getComponent(i, c);
      torsoWeights[k * 4 + c] = skinWeight.getComponent(i, c);
    }
  });
  const squared = new Float32Array(torso.length);
  const bones = new Float32Array(body.skeleton.bones.length);
  /** The four bones a point of the vest at (x, y, z) is skinned to and their weights, as the torso about it is. */
  const skinning = new Map<string, number[]>();
  const skinAt = (x: number, y: number, z: number) => {
    const key = `${x},${y},${z}`;
    const known = skinning.get(key);
    if (known) return known;
    let nearest = Infinity;
    for (let k = 0; k < torso.length; k++) {
      squared[k] = (around[k * 3]! - x) ** 2 + (around[k * 3 + 1]! - y) ** 2 + (around[k * 3 + 2]! - z) ** 2;
      nearest = Math.min(nearest, squared[k]!);
    }
    // The torso's bones, each by how much the points about this one count on it.
    nearest = Math.sqrt(nearest);
    const reach = (nearest + VEST.blur * 3) ** 2;
    bones.fill(0);
    for (let k = 0; k < torso.length; k++) {
      if (squared[k]! > reach) continue;
      const counts = Math.exp(-(((Math.sqrt(squared[k]!) - nearest) / VEST.blur) ** 2));
      for (let c = k * 4; c < k * 4 + 4; c++) {
        const bone = torsoBones[c]!;
        bones[bone] = bones[bone]! + counts * torsoWeights[c]!;
      }
    }
    // Skinned to the four it counts most on.
    const most = [...bones.keys()].sort((a, b) => bones[b]! - bones[a]!).slice(0, 4);
    const total = most.reduce((sum, bone) => sum + bones[bone]!, 0);
    const skin = [...most, ...most.map((bone) => bones[bone]! / total)];
    skinning.set(key, skin);
    return skin;
  };
  const parts: THREE.Mesh[] = [];
  vest.traverse((node) => {
    if (node instanceof THREE.Mesh) parts.push(node);
  });
  for (const part of parts) {
    const geometry = part.geometry.clone().applyMatrix4(part.matrixWorld);
    const placed = geometry.getAttribute('position');
    const indices = new Uint16Array(placed.count * 4);
    const weights = new Float32Array(placed.count * 4);
    for (let i = 0; i < placed.count; i++) {
      const skin = skinAt(placed.getX(i), placed.getY(i), placed.getZ(i));
      indices.set(skin.slice(0, 4), i * 4);
      weights.set(skin.slice(4), i * 4);
    }
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    const worn = new THREE.SkinnedMesh(geometry, part.material);
    worn.name = part.name;
    worn.frustumCulled = false;
    worn.bind(body.skeleton, body.bindMatrix);
    parent.add(worn);
  }
}

/** What a Police Officer holds is named so: knocked down, it falls from their hand (it lies as a Dropped Weapon). */
const HELD_WEAPON = 'held-weapon';

/** Puts a Pistol in the right hand of `figure` (`name` names it in errors), held so that aiming (`clips`) it points ahead. */
function holdPistol(figure: THREE.Object3D, clips: Map<string, THREE.AnimationClip>, name: string) {
  const part = (bone: string) => childNamed(figure, bone, name);
  const hand = part(PISTOL_HAND.hand);
  const pistol = createPistolModel();
  pistol.object.name = HELD_WEAPON;
  holdInAimingPose(figure, hand, PISTOL_HAND.fingers.map(part), pistol.grip, clips.get(MOVES.aim)!).decompose(
    pistol.object.position,
    pistol.object.quaternion,
    pistol.object.scale,
  );
  hand.add(pistol.object);
}

/**
 * Puts `rifle` (its origin where the hand closes round its grip, its barrel towards +Z) in the right hand of `figure`
 * (`name` names it in errors), held as the Pistol is, so that aiming (`clips`) it points ahead.
 */
function holdRifle(figure: THREE.Object3D, clips: Map<string, THREE.AnimationClip>, rifle: THREE.Object3D, name: string) {
  const part = (bone: string) => childNamed(figure, bone, name);
  const hand = part(PISTOL_HAND.hand);
  holdInAimingPose(figure, hand, PISTOL_HAND.fingers.map(part), new THREE.Vector3(), clips.get(MOVES.aim)!).decompose(rifle.position, rifle.quaternion, rifle.scale);
  rifle.name = HELD_WEAPON;
  hand.add(rifle);
}

/**
 * The SWAT's vest (`vest`, its model) as a Soldier's plate carrier: olive drab, its pouches and webbing a shade darker,
 * without the police's lettering.
 */
function inOlive(vest: THREE.Object3D) {
  const carrier = vest.clone();
  carrier.getObjectByName('vest_lettering')?.removeFromParent();
  carrier.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || !(node.material instanceof THREE.MeshStandardMaterial)) return;
    const material = node.material.clone();
    material.color.set(VEST.carrier.includes(node.name) ? PALETTE.soldierVest.carrier : PALETTE.soldierVest.pouches);
    node.material = material;
  });
  return carrier;
}

/**
 * The people of a crowd as the snapshot has them, cast by `cast`: each a man or a woman out of the two models, dressed
 * and coloured as their look has it (picked from their id, so the same every time), walking, running, standing or
 * aiming as the game says, flinching at hits and falling (or thrown limp) when knocked down.
 */
function createCrowd<S extends PersonSnapshot>(models: Record<Sex, GLTF>, moves: GLTF, cast: Cast<S>) {
  const group = new THREE.Group();
  // How tall each body is against the Player's (the male body): the clothes are cut to it.
  const headHeight = (figure: THREE.Object3D, sex: Sex) => {
    const body = childNamed(figure, BODIES[sex].body, cast.name) as THREE.SkinnedMesh;
    return bonePosition(body, body.skeleton.getBoneByName('Head')!).y;
  };
  const maleHead = headHeight(figureOf(models.male), 'male');
  const placeholder = () => new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });

  const templates = new Map<string, Template>();
  for (const { sex, legs } of cast.cuts) {
    const figure = figureOf(models[sex]);
    const body = childNamed(figure, BODIES[sex].body, cast.name) as THREE.SkinnedMesh;
    const style: OutfitStyle = {
      shirt: placeholder(),
      trousers: placeholder(),
      sleeveEnd: SLEEVE_END,
      legEnd: LEG_ENDS[legs],
      ...NECKLINES[sex],
    };
    putOnShoes(body);
    dress(body, style, headHeight(figure, sex) / maleHead);
    const { clips, stride } = fittedClips(moves, figure);
    cast.kit?.(figure, body, clips);
    figure.updateMatrixWorld(true);
    // How far each part reaches, vertex by vertex: worked out here once, or it holds play up at everyone who appears.
    figure.traverse((node) => {
      if (node instanceof THREE.SkinnedMesh) node.computeBoundingSphere();
    });
    const rest = new Map(LIMP_BONES.map(({ bone }) => [bone, childNamed(figure, bone, cast.name).getWorldQuaternion(new THREE.Quaternion())]));
    templates.set(`${sex} ${legs}`, { figure, clips, stride, rest });
  }

  /** A new person's figure, dressed and coloured for `id`. */
  const create = (id: number): PersonView => {
    const random = seededRandom(id * 7919 + cast.salt);
    const look = cast.look(random);
    const template = templates.get(`${look.sex} ${look.legs}`)!;
    const kind = BODIES[look.sex];

    const figure = clone(template.figure);
    const materials: THREE.Material[] = [];
    figure.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      if (HAIR.test(node.name)) node.visible = node.name === look.hair || (look.beard && node.name === (kind.beard as string | undefined));
      const original = node.material as THREE.MeshStandardMaterial;
      const colour =
        original.name === kind.hairMaterial
          ? look.colours.hair
          : node.name === kind.body
            ? look.colours.skin
            : node.name === 'shirt' || node.name === 'collar'
              ? look.colours.shirt
              : node.name === 'trousers'
                ? look.colours.trousers
                : undefined;
      if (colour === undefined) return;
      const material = original.clone();
      if (typeof colour === 'string') material.color.set(colour);
      else material.color.setRGB(...(colour as [number, number, number]));
      // The ribbed band round a T-shirt's neck shows a shade darker than the shirt.
      if (node.name === 'collar') material.color.multiplyScalar(COLLAR_SHADE);
      if (node.name === kind.body) material.side = THREE.FrontSide;
      if (cast.print && node.name !== kind.body && original.name !== kind.hairMaterial) printOn(material, cast.print.texture, cast.print.size);
      node.material = material;
      materials.push(material);
    });
    const object = new THREE.Group();
    object.add(figure);
    group.add(object);

    const mixer = new THREE.AnimationMixer(figure);
    const action = (move: string) => mixer.clipAction(template.clips.get(move)!);
    const walk = action(MOVES.walk);
    const idle = action(MOVES.idle);
    // Not all in step: each starts its walk somewhere else in it.
    walk.time = random() * walk.getClip().duration;
    idle.time = random() * idle.getClip().duration;
    const run = action(MOVES.run);
    run.time = random() * run.getClip().duration;
    run.setEffectiveWeight(0);
    walk.play();
    idle.play();
    run.play();
    const aim = cast.fires ? action(MOVES.aim) : undefined;
    aim?.setEffectiveWeight(0).play();
    const hit = action(MOVES.hit);
    const death = action(MOVES.death);
    const shoot = cast.fires ? action(MOVES.shoot) : undefined;
    for (const once of [hit, death, shoot]) {
      once?.setLoop(THREE.LoopOnce, 1);
      if (once) once.clampWhenFinished = true;
    }
    hit.setEffectiveTimeScale(FLINCH.pace);
    hit.setEffectiveWeight(0);
    return {
      object,
      mixer,
      walk,
      idle,
      run,
      hit,
      death,
      aim,
      shoot,
      stride: template.stride,
      walking: 1,
      running: 0,
      aiming: 0,
      down: false,
      materials,
      template,
    };
  };

  const views = new Map<number, PersonView>();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();

  /**
   * How much of an overlaid move (`action`, as `style` lays it) shows now, `seconds` on since the last frame: `since`
   * reads and keeps how long ago it began. 0 once it is over, and it stops.
   */
  const overlay = (view: PersonView, since: 'flinch' | 'recoil', action: THREE.AnimationAction | undefined, style: Overlay, seconds: number) => {
    const began = view[since];
    if (began === undefined || !action) return 0;
    const now = began + seconds;
    const out = now - action.getClip().duration / style.pace;
    if (out >= style.fall) {
      view[since] = undefined;
      action.stop();
      return 0;
    }
    view[since] = now;
    const ease = (t: number) => THREE.MathUtils.smoothstep(t, 0, 1);
    return style.strength * ease(now / style.rise) * (1 - ease(out / style.fall));
  };

  /** Knocked down, they let go of what they held (the game has it lie on the ground). */
  const disarm = (view: PersonView) => {
    const held = view.object.getObjectByName(HELD_WEAPON);
    if (held) held.visible = false;
  };

  /** Plays the fall, everything else fading out: it lies at the end of it. */
  const fall = (view: PersonView) => {
    if (view.down) return;
    disarm(view);
    view.down = true;
    view.flinch = undefined;
    view.recoil = undefined;
    for (const action of [view.walk, view.idle, view.run, view.hit, view.aim, view.shoot]) action?.fadeOut(FALL_FADE);
    view.death.reset().setEffectiveWeight(1).fadeIn(FALL_FADE).play();
  };

  /** Thrown: its moves stop where they are (every bone keeping its pose), and from now on its body poses it. */
  const goLimp = (view: PersonView) => {
    const figure = view.object.children[0]!;
    const posed = new Map<THREE.Object3D, THREE.Quaternion>();
    figure.traverse((node) => posed.set(node, node.quaternion.clone()));
    const pelvis = childNamed(figure, 'pelvis', cast.name) as THREE.Bone;
    const pelvisFrom = pelvis.position.clone();
    // Stopped, the mixer puts each bone back as it was before it moved it: posed again as the move had it.
    view.mixer.stopAllAction();
    for (const [node, quaternion] of posed) node.quaternion.copy(quaternion);
    pelvis.position.copy(pelvisFrom);
    disarm(view);
    view.down = true;
    view.flinch = undefined;
    view.recoil = undefined;
    view.limp = {
      bones: LIMP_BONES.map(({ bone, ...rest }) => {
        const found = childNamed(figure, bone, cast.name) as THREE.Bone;
        return { bone: found, rest: view.template.rest.get(bone)!, from: found.quaternion.clone(), ...rest };
      }),
      pelvis,
      pelvisFrom,
      since: 0,
    };
  };

  const turnA = new THREE.Quaternion();
  const turnB = new THREE.Quaternion();
  const wanted = new THREE.Quaternion();
  const parentTurn = new THREE.Quaternion();
  const hips = new THREE.Vector3();
  const hipsBefore = new THREE.Vector3();
  const local = new THREE.Vector3();

  /** Where `part` of the body is turned, `alpha` of the way from `last` to `pose`. */
  const partTurn = (into: THREE.Quaternion, last: RagdollPose, pose: RagdollPose, part: RagdollPart, alpha: number) => {
    const { x, y, z, w } = last[part].rotation;
    const now = pose[part].rotation;
    return into.set(x, y, z, w).slerp(turnB.set(now.x, now.y, now.z, now.w), alpha);
  };

  /** Poses a thrown person's figure on its body, `alpha` of the way from `last` to `pose`, `seconds` on. */
  const lie = (view: PersonView, last: RagdollPose, pose: RagdollPose, alpha: number, seconds: number) => {
    const limp = view.limp!;
    limp.since += seconds;
    const blend = THREE.MathUtils.smoothstep(limp.since, 0, LIMP_BLEND);
    const before = last.pelvis.position;
    const now = pose.pelvis.position;
    hips.lerpVectors(hipsBefore.set(before.x, before.y, before.z), local.set(now.x, now.y, now.z), alpha);
    view.object.position.set(hips.x, hips.y - FIGURE_MIDDLE, hips.z);
    view.object.rotation.y = 0;
    for (const { bone, rest, from, part, towards, share } of limp.bones) {
      partTurn(turnA, last, pose, part, alpha);
      if (towards) turnA.slerp(partTurn(wanted, last, pose, towards, alpha), share ?? 0.5);
      wanted.copy(turnA).multiply(rest);
      bone.parent!.getWorldQuaternion(parentTurn);
      bone.quaternion.copy(from).slerp(parentTurn.invert().multiply(wanted), blend);
      if (bone === limp.pelvis) {
        bone.parent!.updateWorldMatrix(true, false);
        bone.position.lerpVectors(limp.pelvisFrom, bone.parent!.worldToLocal(local.copy(hips)), blend);
      }
    }
  };

  return {
    object: group,

    /** One person of every cut, not in the crowd: to ready what they are drawn with before any of them comes. */
    samples(): THREE.Object3D[] {
      const objects: THREE.Object3D[] = [];
      const cuts = new Set<Template>();
      for (let id = 0; cuts.size < templates.size && id < 200; id++) {
        const { template, object, mixer } = create(id);
        mixer.stopAllAction();
        group.remove(object);
        if (cuts.has(template)) continue;
        cuts.add(template);
        objects.push(object);
      }
      return objects;
    },

    /**
     * A hit makes a person flinch, over its walk or stand (knocked down, it falls or lies limp: see `update`); a shot
     * makes the one who fired it recoil.
     */
    handle(events: GameEvent[]) {
      for (const event of events) {
        const hit = cast.flinches(event);
        const flinching = hit === undefined ? undefined : views.get(hit);
        if (flinching && !flinching.down) {
          flinching.hit.reset().setEffectiveTimeScale(FLINCH.pace).play();
          flinching.flinch = 0;
        }
        const shot = cast.fires?.(event);
        const firing = shot === undefined ? undefined : views.get(shot);
        if (firing?.shoot && !firing.down) {
          firing.shoot.reset().setEffectiveTimeScale(RECOIL.pace).play();
          firing.recoil = 0;
        }
      }
    },

    update(previous: S[], current: S[], alpha: number, seconds: number) {
      const before = new Map(previous.map((person) => [person.id, person]));
      const here = new Set<number>();
      for (const person of current) {
        here.add(person.id);
        let view = views.get(person.id);
        if (!view) {
          view = create(person.id);
          views.set(person.id, view);
        }
        const last = before.get(person.id) ?? person;
        to.set(person.position.x, person.position.y, person.position.z);
        view.object.position.lerpVectors(from.set(last.position.x, last.position.y, last.position.z), to, alpha);
        view.object.rotation.y = lerpAngle(last.facing, person.facing, alpha);

        // Thrown, it lies as its body does; knocked down otherwise (or down already when first seen), it falls.
        if (person.ragdoll) {
          if (!view.limp) goLimp(view);
          lie(view, last.ragdoll ?? person.ragdoll, person.ragdoll, alpha, seconds);
          continue;
        }
        const doing = cast.doing(person);
        if (doing === 'down') fall(view);
        if (view.down) {
          view.mixer.update(seconds);
          continue;
        }
        const moving = person.speed > STANDING_SPEED;
        const blend = Math.min(1, BLEND_RATE * seconds);
        view.walking += ((doing === 'walk' && moving ? 1 : 0) - view.walking) * blend;
        view.running += ((doing === 'run' && moving ? 1 : 0) - view.running) * blend;
        view.aiming += ((doing === 'aim' && view.aim ? 1 : 0) - view.aiming) * blend;
        // A flinch plays over the walk or the stand, easing in and out of it; a shot's recoil in place of the aim.
        const flinch = overlay(view, 'flinch', view.hit, FLINCH, seconds);
        const recoil = overlay(view, 'recoil', view.shoot, RECOIL, seconds) * view.aiming;
        view.hit.setEffectiveWeight(flinch);
        view.shoot?.setEffectiveWeight(recoil * (1 - flinch));
        const under = (1 - flinch) * (1 - recoil);
        view.walk.setEffectiveWeight(view.walking * under);
        view.run.setEffectiveWeight(view.running * under);
        view.aim?.setEffectiveWeight(view.aiming * under);
        view.idle.setEffectiveWeight(Math.max(0, 1 - view.walking - view.running - view.aiming) * under);
        // The walk plays as fast as they go, so the feet keep to the ground.
        view.walk.setEffectiveTimeScale(Math.max(person.speed, PEDESTRIAN_WALKING.speed * 0.5) / (WALK_ANIMATION_SPEED * view.stride));
        view.run.setEffectiveTimeScale(Math.max(person.speed, PEDESTRIAN_FLEEING.speed * 0.5) / (RUN_ANIMATION_SPEED * view.stride));
        view.mixer.update(seconds);
      }
      for (const [id, view] of views) {
        if (here.has(id)) continue;
        group.remove(view.object);
        view.mixer.stopAllAction();
        for (const material of view.materials) material.dispose();
        views.delete(id);
      }
    },
  };
}

/** The Pedestrians: each in a T-shirt and trousers or shorts, with their own skin tone, hairstyle and colours. */
const PEDESTRIANS: Cast<PedestrianSnapshot> = {
  name: 'A Pedestrian model',
  salt: 17,
  cuts: (Object.keys(BODIES) as Sex[]).flatMap((sex) => (Object.keys(LEG_ENDS) as Legs[]).map((legs) => ({ sex, legs }))),
  look(random) {
    const sex: Sex = random() < 0.5 ? 'male' : 'female';
    const legs: Legs = random() < SHORTS_CHANCE ? 'shorts' : 'trousers';
    const kind = BODIES[sex];
    const style = pick<HairStyle>(random, kind.styles);
    const beard = style.beard && kind.beard !== undefined && random() < BEARD_CHANCE;
    const colours = {
      skin: pick(random, COLOURS.skins),
      hair: pick(random, COLOURS.hair),
      shirt: pick(random, COLOURS.shirts),
      trousers: pick(random, COLOURS.trousers),
    };
    return { sex, legs, hair: style.hair, beard, colours };
  },
  doing: ({ state }) => (state === 'down' ? 'down' : state === 'walking' ? 'walk' : state === 'fleeing' ? 'run' : 'stand'),
  flinches: (event) => (event.type === 'pedestrian-hit' ? event.pedestrian : undefined),
};

/**
 * What a Police Officer (or one of the SWAT) does by their snapshot; whom a hit makes flinch, and whose shot recoil.
 * They wear trousers, a man or a woman.
 */
const ON_DUTY: Pick<Cast<OfficerSnapshot>, 'cuts' | 'doing' | 'flinches' | 'fires'> = {
  cuts: [
    { sex: 'male', legs: 'trousers' },
    { sex: 'female', legs: 'trousers' },
  ],
  doing: ({ state }) =>
    state === 'down' ? 'down' : state === 'running' || state === 'returning' ? 'run' : state === 'aiming' ? 'aim' : state === 'patrolling' ? 'walk' : 'stand',
  flinches: (event) => (event.type === 'officer-hit' ? event.officer : undefined),
  fires: (event) => (event.type === 'officer-shot' ? event.officer : undefined),
};

/** How one on duty looks: a man or a woman, in `uniform`, their hair one of `hair`'s for them. */
const onDuty = (random: () => number, uniform: { shirt: string; trousers: string }, hair: Record<Sex, readonly (string | undefined)[]>): Look => {
  const sex: Sex = random() < 0.5 ? 'male' : 'female';
  const colours = { skin: pick(random, COLOURS.skins), hair: pick(random, COLOURS.hair), ...uniform };
  return { sex, legs: 'trousers', hair: pick(random, hair[sex]), beard: false, colours };
};

/**
 * The Police Officers, kitted out from `cap` (the cap's model): the cap on the head, and the Pistol in the right hand,
 * held so that in the aiming pose it points the way they face.
 */
function officers(cap: THREE.Object3D): Cast<OfficerSnapshot> {
  return {
    name: 'A Police Officer model',
    salt: 4243,
    ...ON_DUTY,
    kit(figure, body, clips) {
      putOnHead(cap.clone(), body, body.skeleton.getBoneByName('Head')!, CAP);
      holdPistol(figure, clips, 'A Police Officer model');
    },
    look: (random) => onDuty(random, PALETTE.policeOfficer, OFFICER_HAIR),
  };
}

/**
 * The SWAT, kitted out from `helmet` and `vest` (their models): the helmet on the head, the vest over the uniform's
 * shirt, and the Pistol in the right hand, as the Police Officers hold theirs.
 */
function swat(helmet: THREE.Object3D, vest: THREE.Object3D): Cast<OfficerSnapshot> {
  return {
    name: 'A SWAT model',
    salt: 6173,
    ...ON_DUTY,
    kit(figure, body, clips) {
      putOnHead(helmet.clone(), body, body.skeleton.getBoneByName('Head')!, HELMET);
      putOnVest(vest.clone(), body);
      holdPistol(figure, clips, 'A SWAT model');
    },
    look: (random) => onDuty(random, PALETTE.swat, SWAT_HAIR),
  };
}

/** The Soldiers' hair is short, under the helmet. */
const SOLDIER_HAIR = SWAT_HAIR;

/**
 * The Soldiers, kitted out from `helmet`, `vest` and `rifle` (their models): the helmet on the head, the plate carrier
 * over the uniform's shirt, both in camouflage, and the rifle in the right hand, held as the Police Officers hold their
 * Pistols.
 */
function soldiers(helmet: THREE.Object3D, vest: THREE.Object3D, rifle: THREE.Object3D): Cast<OfficerSnapshot> {
  return {
    name: 'A Soldier model',
    salt: 8821,
    ...ON_DUTY,
    kit(figure, body, clips) {
      putOnHead(helmet.clone(), body, body.skeleton.getBoneByName('Head')!, ARMY_HELMET);
      putOnVest(vest.clone(), body);
      holdRifle(figure, clips, rifle.clone(), 'A Soldier model');
    },
    look: (random) => onDuty(random, PALETTE.soldier, SOLDIER_HAIR),
    print: { texture: camouflagePrint(), size: CAMOUFLAGE_SIZE },
  };
}

/**
 * The Pedestrians as the snapshot has them: each a man or a woman out of the two models, dressed in a T-shirt and
 * trousers or shorts, with their own skin tone, hairstyle and colours (all picked from their id, so the same every
 * time), walking or standing as the game says.
 */
export function createPedestrianModels(models: Record<Sex, GLTF>, moves: GLTF) {
  return createCrowd(models, moves, PEDESTRIANS);
}

/**
 * The Police Officers as the snapshot has them: the Pedestrians' bodies in the uniform and the cap (`cap`, its model),
 * a Pistol in hand; running, standing by the Player, or aiming at them and firing as the game says.
 */
export function createOfficerModels(models: Record<Sex, GLTF>, moves: GLTF, cap: GLTF) {
  return createCrowd(models, moves, officers(childNamed(cap.scene, CAP.model, 'police-cap.glb')));
}

/**
 * The SWAT as the snapshot has them: the Police Officers' bodies in a dark uniform, the helmet and the vest (out of
 * `gear`, their models), a Pistol in hand; running, standing, or aiming at the Player and firing as the game says.
 */
export function createSwatModels(models: Record<Sex, GLTF>, moves: GLTF, gear: GLTF) {
  return createCrowd(models, moves, swat(childNamed(gear.scene, HELMET.model, 'swat-gear.glb'), childNamed(gear.scene, VEST.model, 'swat-gear.glb')));
}

/**
 * The Soldiers as the snapshot has them: the Police Officers' bodies in camouflage, the helmet and the rifle (out of
 * `gear`, their models) and the SWAT's vest (out of `swatGear`) in olive; running, standing, or aiming at the Player and
 * firing bursts as the game says.
 */
export function createSoldierModels(models: Record<Sex, GLTF>, moves: GLTF, gear: GLTF, swatGear: GLTF) {
  const vest = inOlive(childNamed(swatGear.scene, VEST.model, 'swat-gear.glb'));
  return createCrowd(models, moves, soldiers(childNamed(gear.scene, ARMY_HELMET.model, 'army-gear.glb'), vest, childNamed(gear.scene, 'rifle', 'army-gear.glb')));
}
