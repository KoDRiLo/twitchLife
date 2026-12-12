import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { lerpAngle } from '../game/angles';
import { PEDESTRIAN_FLEEING, PEDESTRIAN_WALKING, type GameEvent, type PedestrianSnapshot, type RagdollPart, type RagdollPose } from '../game/game';
import { childNamed } from './assets';
import { bonePosition } from './bindPose';
import { COLLAR_TOP_HEIGHT, dress, KNEE, type OutfitStyle } from './outfit';
import { fittedClips } from './playerModel';
import { PALETTE } from './scenery/palette';
import { putOnShoes } from './shoes';
import { seededRandom, pick } from '../game/random';

const COLOURS = PALETTE.pedestrians;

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
 * The moves they play (kept by tools/build_player_assets.py), and the ground speed Walk_Loop covers (m/s, from its root
 * motion): walking, standing, running (Fleeing), flinching from a hit (over the rest), and falling down (held at its
 * end, lying).
 */
const MOVES = { walk: 'Walk_Loop', idle: 'Idle_Loop', run: 'Sprint_Loop', hit: 'Hit_Chest', death: 'Death01' } as const;
const RUN_ANIMATION_SPEED = 8.25;
/**
 * A flinch from a hit: Hit_Chest (a third of a second) played at `pace` of its speed, laid at most `strength` over the
 * walk or the stand, easing in over `rise` seconds; held at its last pose, it eases out over `fall` seconds.
 */
const FLINCH = { pace: 0.6, strength: 0.6, rise: 0.12, fall: 0.35 };
/** How fast a fall fades in (s). */
const FALL_FADE = 0.15;
const WALK_ANIMATION_SPEED = 0.975;
/**
 * Thrown by Ramming, a Pedestrian's figure lies as its limp body does (see ragdoll.ts): each of these bones turned as
 * its part of the body is turned from the T-pose (a bone between two parts by its `share` of the way from the one to
 * the other: the spine from the pelvis to the chest, the neck from the chest to the head), the pelvis where the hips
 * are; the bones not here (clavicles aside, which keep to the chest as in the T-pose) keep the pose of the move it was
 * in. It eases out of that move into the body's pose over LIMP_BLEND seconds.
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
/** How fast a Pedestrian blends between standing and walking (1/s); below this speed (m/s) it stands. */
const BLEND_RATE = 6;
const STANDING_SPEED = 0.2;

/**
 * One body dressed in one cut of clothes, to copy for each Pedestrian: its figure, its moves fitted to it, and how
 * each of LIMP_BONES is turned in the T-pose, the figure standing at the origin facing -Z.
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

interface PedestrianView {
  object: THREE.Group;
  mixer: THREE.AnimationMixer;
  walk: THREE.AnimationAction;
  idle: THREE.AnimationAction;
  run: THREE.AnimationAction;
  hit: THREE.AnimationAction;
  death: THREE.AnimationAction;
  stride: number;
  /** It has fallen: only the fall plays, held at its end; or, thrown, it lies limp. */
  down: boolean;
  limp?: Limp;
  template: Template;
  /** Seconds since its last flinch began, while it flinches. */
  flinch?: number;
  /** How much of each it does now, blending towards what it does: walking, running (the rest of 1 is standing). */
  walking: number;
  running: number;
  materials: THREE.Material[];
}

/** The figure of `model`, its materials its own, the body drawn from the front only (as the Player's). */
function figureOf(model: GLTF) {
  const figure = clone(model.scene);
  figure.rotation.y = Math.PI; // the model faces +Z
  return figure;
}

/**
 * The Pedestrians as the snapshot has them: each a man or a woman out of the two models, dressed in a T-shirt and
 * trousers or shorts, with their own skin tone, hairstyle and colours (all picked from their id, so the same every
 * time), walking or standing as the game says.
 */
export function createPedestrianModels(models: Record<Sex, GLTF>, moves: GLTF) {
  const group = new THREE.Group();
  // How tall each body is against the Player's (the male body): the clothes are cut to it.
  const headHeight = (figure: THREE.Object3D, sex: Sex) => {
    const body = childNamed(figure, BODIES[sex].body, 'A Pedestrian model') as THREE.SkinnedMesh;
    return bonePosition(body, body.skeleton.getBoneByName('Head')!).y;
  };
  const maleHead = headHeight(figureOf(models.male), 'male');
  const placeholder = () => new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });

  const templates = new Map<string, Template>();
  for (const sex of Object.keys(BODIES) as Sex[]) {
    for (const legs of Object.keys(LEG_ENDS) as Legs[]) {
      const figure = figureOf(models[sex]);
      const body = childNamed(figure, BODIES[sex].body, 'A Pedestrian model') as THREE.SkinnedMesh;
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
      figure.updateMatrixWorld(true);
      const rest = new Map(
        LIMP_BONES.map(({ bone }) => [bone, childNamed(figure, bone, 'A Pedestrian model').getWorldQuaternion(new THREE.Quaternion())]),
      );
      templates.set(`${sex} ${legs}`, { figure, clips, stride, rest });
    }
  }

  /** A new Pedestrian's figure, dressed and coloured for `id`. */
  const create = (id: number): PedestrianView => {
    const random = seededRandom(id * 7919 + 17);
    const sex: Sex = random() < 0.5 ? 'male' : 'female';
    const legs: Legs = random() < SHORTS_CHANCE ? 'shorts' : 'trousers';
    const template = templates.get(`${sex} ${legs}`)!;
    const kind = BODIES[sex];
    const style: HairStyle = pick<HairStyle>(random, kind.styles);
    const beard = style.beard && kind.beard !== undefined && random() < BEARD_CHANCE;
    const colours = {
      skin: pick(random, COLOURS.skins),
      hair: pick(random, COLOURS.hair),
      shirt: pick(random, COLOURS.shirts),
      trousers: pick(random, COLOURS.trousers),
    };

    const figure = clone(template.figure);
    const materials: THREE.Material[] = [];
    figure.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      if (HAIR.test(node.name)) node.visible = node.name === style.hair || (beard && node.name === (kind.beard as string | undefined));
      const original = node.material as THREE.MeshStandardMaterial;
      const colour =
        original.name === kind.hairMaterial
          ? colours.hair
          : node.name === kind.body
            ? colours.skin
            : node.name === 'shirt' || node.name === 'collar'
              ? colours.shirt
              : node.name === 'trousers'
                ? colours.trousers
                : undefined;
      if (colour === undefined) return;
      const material = original.clone();
      if (typeof colour === 'string') material.color.set(colour);
      else material.color.setRGB(...colour);
      // The ribbed band round a T-shirt's neck shows a shade darker than the shirt.
      if (node.name === 'collar') material.color.multiplyScalar(COLLAR_SHADE);
      if (node.name === kind.body) material.side = THREE.FrontSide;
      node.material = material;
      materials.push(material);
    });
    const object = new THREE.Group();
    object.add(figure);
    group.add(object);

    const mixer = new THREE.AnimationMixer(figure);
    const walk = mixer.clipAction(template.clips.get(MOVES.walk)!);
    const idle = mixer.clipAction(template.clips.get(MOVES.idle)!);
    // Not all in step: each starts its walk somewhere else in it.
    walk.time = random() * walk.getClip().duration;
    idle.time = random() * idle.getClip().duration;
    const run = mixer.clipAction(template.clips.get(MOVES.run)!);
    run.time = random() * run.getClip().duration;
    run.setEffectiveWeight(0);
    walk.play();
    idle.play();
    run.play();
    const hit = mixer.clipAction(template.clips.get(MOVES.hit)!);
    const death = mixer.clipAction(template.clips.get(MOVES.death)!);
    for (const once of [hit, death]) {
      once.setLoop(THREE.LoopOnce, 1);
      once.clampWhenFinished = true;
    }
    hit.setEffectiveTimeScale(FLINCH.pace);
    hit.setEffectiveWeight(0);
    return { object, mixer, walk, idle, run, hit, death, stride: template.stride, walking: 1, running: 0, down: false, materials, template };
  };

  const views = new Map<number, PedestrianView>();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();

  /** How much of the flinch shows now (0 when it does not flinch), `seconds` on since the last frame. */
  const flinchWeight = (view: PedestrianView, seconds: number) => {
    if (view.flinch === undefined) return 0;
    view.flinch += seconds;
    const played = view.hit.getClip().duration / FLINCH.pace;
    const out = view.flinch - played;
    if (out >= FLINCH.fall) {
      view.flinch = undefined;
      view.hit.stop();
      return 0;
    }
    const ease = (t: number) => THREE.MathUtils.smoothstep(t, 0, 1);
    return FLINCH.strength * ease(view.flinch / FLINCH.rise) * (1 - ease(out / FLINCH.fall));
  };

  /** Plays the fall, everything else fading out: it lies at the end of it. */
  const fall = (view: PedestrianView) => {
    if (view.down) return;
    view.down = true;
    view.flinch = undefined;
    for (const action of [view.walk, view.idle, view.run, view.hit]) action.fadeOut(FALL_FADE);
    view.death.reset().setEffectiveWeight(1).fadeIn(FALL_FADE).play();
  };

  /** Thrown: its moves stop where they are (every bone keeping its pose), and from now on its body poses it. */
  const goLimp = (view: PedestrianView) => {
    const figure = view.object.children[0]!;
    const posed = new Map<THREE.Object3D, THREE.Quaternion>();
    figure.traverse((node) => posed.set(node, node.quaternion.clone()));
    const pelvis = childNamed(figure, 'pelvis', 'A Pedestrian model') as THREE.Bone;
    const pelvisFrom = pelvis.position.clone();
    // Stopped, the mixer puts each bone back as it was before it moved it: posed again as the move had it.
    view.mixer.stopAllAction();
    for (const [node, quaternion] of posed) node.quaternion.copy(quaternion);
    pelvis.position.copy(pelvisFrom);
    view.down = true;
    view.flinch = undefined;
    view.limp = {
      bones: LIMP_BONES.map(({ bone, ...rest }) => {
        const found = childNamed(figure, bone, 'A Pedestrian model') as THREE.Bone;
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

  /** Poses a thrown Pedestrian's figure on its body, `alpha` of the way from `last` to `pose`, `seconds` on. */
  const lie = (view: PedestrianView, last: RagdollPose, pose: RagdollPose, alpha: number, seconds: number) => {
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

    /** A hit makes a Pedestrian flinch, over its walk or stand (knocked down, it falls or lies limp: see `update`). */
    handle(events: GameEvent[]) {
      for (const event of events) {
        const view = event.type === 'pedestrian-hit' ? views.get(event.pedestrian) : undefined;
        if (!view || view.down) continue;
        view.hit.reset().setEffectiveTimeScale(FLINCH.pace).play();
        view.flinch = 0;
      }
    },

    update(previous: PedestrianSnapshot[], current: PedestrianSnapshot[], alpha: number, seconds: number) {
      const before = new Map(previous.map((pedestrian) => [pedestrian.id, pedestrian]));
      const here = new Set<number>();
      for (const pedestrian of current) {
        here.add(pedestrian.id);
        let view = views.get(pedestrian.id);
        if (!view) {
          view = create(pedestrian.id);
          views.set(pedestrian.id, view);
        }
        const last = before.get(pedestrian.id) ?? pedestrian;
        to.set(pedestrian.position.x, pedestrian.position.y, pedestrian.position.z);
        view.object.position.lerpVectors(from.set(last.position.x, last.position.y, last.position.z), to, alpha);
        view.object.rotation.y = lerpAngle(last.facing, pedestrian.facing, alpha);

        // Thrown, it lies as its body does; knocked down otherwise (or down already when first seen), it falls.
        if (pedestrian.ragdoll) {
          if (!view.limp) goLimp(view);
          lie(view, last.ragdoll ?? pedestrian.ragdoll, pedestrian.ragdoll, alpha, seconds);
          continue;
        }
        if (pedestrian.state === 'down') fall(view);
        if (view.down) {
          view.mixer.update(seconds);
          continue;
        }
        const moving = pedestrian.speed > STANDING_SPEED;
        const walking = pedestrian.state === 'walking' && moving ? 1 : 0;
        const running = pedestrian.state === 'fleeing' && moving ? 1 : 0;
        const blend = Math.min(1, BLEND_RATE * seconds);
        view.walking += (walking - view.walking) * blend;
        view.running += (running - view.running) * blend;
        // A flinch plays over the walk or the stand, easing in and out of it.
        const flinch = flinchWeight(view, seconds);
        view.hit.setEffectiveWeight(flinch);
        const under = 1 - flinch;
        view.walk.setEffectiveWeight(view.walking * under);
        view.run.setEffectiveWeight(view.running * under);
        view.idle.setEffectiveWeight(Math.max(0, 1 - view.walking - view.running) * under);
        // The walk plays as fast as they go, so the feet keep to the ground.
        view.walk.setEffectiveTimeScale(Math.max(pedestrian.speed, PEDESTRIAN_WALKING.speed * 0.5) / (WALK_ANIMATION_SPEED * view.stride));
        view.run.setEffectiveTimeScale(Math.max(pedestrian.speed, PEDESTRIAN_FLEEING.speed * 0.5) / (RUN_ANIMATION_SPEED * view.stride));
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
