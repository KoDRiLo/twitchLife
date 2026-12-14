import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { canFight, FIREARM_KINDS, isFirearm, RUN_SPEED, WALK_SPEED, type Firearm, type GameEvent, type PlayerSnapshot } from '../game/game';
import { childNamed } from './assets';
import { PALETTE } from './scenery/palette';
import { dress } from './outfit';
import { putOnShoes } from './shoes';
import { putOnSunglasses } from './sunglasses';
import { createFirearmModel, type FirearmModel } from './weaponModels';

/** The material the hair, beard and eyebrows share. */
const HAIR_MATERIAL = 'MI_Hair_1';
/** The hand that holds a Firearm, and the bones of the finger that closes round its grip (knuckle, last joint, tip). */
export const PISTOL_HAND = { hand: 'hand_r', fingers: ['middle_01_r', 'middle_03_r', 'middle_04_leaf_r'] } as const;
/** Parts of the character model, by name. */
const PARTS = { body: 'SuperHero_Male', eyes: 'Eyes', head: 'Head', chest: 'spine_03', rightHand: PISTOL_HAND.hand, fingers: PISTOL_HAND.fingers } as const;

/** How long animations take to blend into each other (s); quick moves (punches, a Reload) blend in at once. */
const BLEND_SECONDS = 0.18;
const QUICK_BLEND_SECONDS = 0.05;
/**
 * Ground speed (m/s) the jog and sprint animations cover (measured from their root motion): they play slower to
 * match the Player's walking and running speeds, so the feet do not slide.
 */
const JOG_ANIMATION_SPEED = 5.36;
const SPRINT_ANIMATION_SPEED = 8.25;
/** The bone that carries the body's movement (the others only turn). */
const PELVIS = 'pelvis';
/** How much faster the reach for the door plays, to fit into Entering, and the landing and standing-up moves. */
const REACH_PACE = 3;
const FLOURISH_PACE = 2;
/** How long the landing and the getting-up-from-the-seat moves play, at most (s). */
const LANDING_SECONDS = 0.35;
const STAND_UP_SECONDS = 0.4;
/** How much of the look's pitch the chest leans into while aiming. */
const AIM_LEAN = 0.8;
/**
 * Drowning, the arms reach up out of the water and flail: how fast (rad/s) and how far (in the figure's own units,
 * against an arm pointing straight up) they sway.
 */
const FLAIL = { pace: 7, upperSway: 0.15, lowerSway: 0.35 };

/**
 * Bones of the upper body (from the waist up), animated by a layer of their own: punches and a Firearm play there
 * while the legs keep walking.
 */
const UPPER_BODY = /^(spine_0[23]|neck|Head|clavicle|upperarm|lowerarm|hand|index|middle|pinky|ring|thumb)/;

/** Whole-body animations by what the Player is doing. */
// The clip names below must be among those tools/build_player_assets.py keeps.
const MOVES = {
  idle: 'Idle_Loop',
  walk: 'Jog_Fwd_Loop',
  run: 'Sprint_Loop',
  airborne: 'Jump_Loop',
  landing: 'Jump_Land',
  drowning: 'Swim_Idle_Loop',
  entering: 'Interact',
  standingUp: 'Sitting_Exit',
} as const;

/** Upper-body animations: one per punch of the Combo, and the Pistol's (every Firearm is held as the Pistol is). */
const PUNCHES = ['Punch_Jab', 'Punch_Cross', 'Push_Loop'] as const;
const PISTOL = { hold: 'Pistol_Idle_Loop', aim: 'Pistol_Aim_Neutral', shoot: 'Pistol_Shoot', reload: 'Pistol_Reload' } as const;

type Part = 'upper' | 'lower';

/** A clip cut down to the tracks of one part of the body. */
function part(clip: THREE.AnimationClip, which: Part) {
  const tracks = clip.tracks.filter((track) => UPPER_BODY.test(track.name.split('.')[0]!) === (which === 'upper'));
  return new THREE.AnimationClip(`${clip.name}:${which}`, clip.duration, tracks);
}

/**
 * One part of the body (exported for its tests): plays one animation at a time and blends into the next. An animation can loop, play once and
 * hold its last pose, or be posed by hand (`seek`) to follow progress the game reports.
 */
export function createLayer(mixer: THREE.AnimationMixer, clips: Map<string, THREE.AnimationClip>, which: Part) {
  const actions = new Map<string, THREE.AnimationAction>();
  const action = (name: string) => {
    let found = actions.get(name);
    if (!found) {
      const clip = clips.get(name);
      if (!clip) throw new Error(`The Player model has no "${name}" animation`);
      found = mixer.clipAction(part(clip, which));
      actions.set(name, found);
    }
    return found;
  };
  let current: { name: string; action: THREE.AnimationAction } | undefined;

  const play = (name: string, options: { once?: boolean; speed?: number; restart?: boolean; blend?: number } = {}) => {
    const next = action(name);
    next.timeScale = options.speed ?? 1;
    if (current?.name === name && !options.restart) return next;
    next.reset();
    next.setLoop(options.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = true;
    next.play();
    // Restarting the move already playing (another shot) just starts it over: fading it out into itself would drop it
    // to no weight for a moment, and the arms would spread into the bind pose.
    if (current && current.action !== next) current.action.crossFadeTo(next, options.blend ?? BLEND_SECONDS, false);
    current = { name, action: next };
    return next;
  };

  return {
    play,
    /** Shows `name` at `fraction` (0..1) of the way through, instead of letting it run. */
    seek(name: string, fraction: number) {
      const posed = play(name, { speed: 0, blend: QUICK_BLEND_SECONDS });
      posed.time = Math.min(fraction, 0.999) * posed.getClip().duration;
    },
    get playing() {
      return current?.name;
    },
    time: () => current?.action.time ?? 0,
    setTime(time: number) {
      if (current) current.action.time = time;
    },
  };
}

/**
 * The moves, fitted to the character: they were made on a figure with shorter legs, so the pelvis' movement is scaled
 * to the character's own hip height (bones otherwise only turn, keeping the character's proportions).
 */
export function fittedClips(moves: GLTF, figure: THREE.Object3D) {
  const hips = childNamed(figure, PELVIS, 'The Player model').position.length();
  const scale = hips / childNamed(moves.scene, PELVIS, 'The Player moves').position.length();
  const clips = new Map(
    moves.animations.map((original) => {
      const clip = original.clone();
      for (const track of clip.tracks) {
        if (track.name === `${PELVIS}.position`) track.values = track.values.map((value) => value * scale);
      }
      return [clip.name, clip];
    }),
  );
  /** Longer legs take longer strides: the ground a step covers grows with the hips. */
  return { clips, stride: scale };
}

/** The centre of the circle through three points. */
function circleCentre(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) {
  const ab = b.clone().sub(a);
  const ac = c.clone().sub(a);
  const normal = ab.clone().cross(ac);
  return normal
    .clone()
    .cross(ab)
    .multiplyScalar(ac.lengthSq())
    .add(ac.clone().cross(normal).multiplyScalar(ab.lengthSq()))
    .divideScalar(2 * normal.lengthSq())
    .add(a);
}

/**
 * Where a held thing sits in `hand` (the bone) so that, in the `aiming` pose, its `grip` point is inside the fist (the
 * centre of the curl of the `finger` that wraps round it, given as its knuckle, last joint and tip), pointing the way
 * the figure faces (+Z) and upright. The figure is posed only for the measuring.
 */
export function holdInAimingPose(
  figure: THREE.Object3D,
  hand: THREE.Object3D,
  finger: THREE.Object3D[],
  grip: THREE.Vector3,
  aiming: THREE.AnimationClip,
) {
  const saved: [THREE.Object3D, THREE.Vector3, THREE.Quaternion][] = [];
  figure.traverse((node) => saved.push([node, node.position.clone(), node.quaternion.clone()]));
  const mixer = new THREE.AnimationMixer(figure);
  mixer.clipAction(aiming).play();
  mixer.update(0);
  figure.updateMatrixWorld(true);

  const toFigure = figure.matrixWorld.clone().invert();
  const handInFigure = toFigure.clone().multiply(hand.matrixWorld);
  const [knuckle, joint, tip] = finger.map((bone) =>
    new THREE.Vector3().setFromMatrixPosition(toFigure.clone().multiply(bone.matrixWorld)),
  );
  const fist = circleCentre(knuckle!, joint!, tip!).sub(grip);
  const held = handInFigure.invert().multiply(new THREE.Matrix4().makeTranslation(fist));

  mixer.stopAllAction();
  mixer.uncacheRoot(figure);
  for (const [node, position, quaternion] of saved) {
    node.position.copy(position);
    node.quaternion.copy(quaternion);
  }
  return held;
}

/**
 * The Player's character: a rigged figure whose animations follow the Player's state in the snapshot, the Firearm in
 * hand out of `weapons` (see weaponModels.ts). Its origin is at the feet, facing -Z like the Player.
 */
export function createPlayerModel(character: GLTF, moves: GLTF, weapons: { weapons: GLTF; armyGear: GLTF }) {
  const object = new THREE.Group();
  const figure = clone(character.scene);
  figure.rotation.y = Math.PI; // the model faces +Z
  object.add(figure);

  figure.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.frustumCulled = false; // its bounds are the bind pose's; animated limbs reach outside them
      const material = (node.material as THREE.MeshStandardMaterial).clone();
      if (material.name === HAIR_MATERIAL) {
        material.color.set(PALETTE.player.hair); // the pack's hair is grey, made to be tinted
      } else {
        material.side = THREE.FrontSide; // a closed body: faded, it would show its inside through its back
      }
      node.material = material;
    }
  });
  const part = (name: string) => childNamed(figure, name, 'The Player model');
  const body = part(PARTS.body) as THREE.SkinnedMesh;
  const eyes = part(PARTS.eyes) as THREE.SkinnedMesh;
  const head = part(PARTS.head) as THREE.Bone;
  const chest = part(PARTS.chest);
  const rightHand = part(PARTS.rightHand);
  /** Each arm, shoulder to hand: which side (+1 the figure's left), the upper arm, the forearm, the hand. */
  const arms = (['l', 'r'] as const).map((side) => ({
    side: side === 'l' ? 1 : -1,
    upper: part(`upperarm_${side}`),
    lower: part(`lowerarm_${side}`),
    hand: part(`hand_${side}`),
  }));

  // Clothes and sunglasses, made in code on the character.
  putOnSunglasses(body, eyes, head);
  putOnShoes(body);
  dress(body);


  /**
   * Aiming up or down: the chest leans with the look, about the character's own side-to-side axis (the aiming pose
   * twists the chest, so its own axes point elsewhere).
   */
  const leanAxis = new THREE.Vector3();
  const towardsChest = new THREE.Quaternion();
  const leaning = new THREE.Quaternion();
  /**
   * The chest as the animation posed it, before leaning: the mixer leaves a bone alone while its pose does not change,
   * so the lean is taken back before each update instead of piling up.
   */
  const unleaned = new THREE.Quaternion();
  let leaned = false;
  const lean = (angle: number) => {
    unleaned.copy(chest.quaternion);
    leaned = true;
    const parent = chest.parent!;
    parent.updateWorldMatrix(true, false);
    // The figure's side axis, seen from the chest's parent bone.
    parent.getWorldQuaternion(towardsChest).invert().multiply(figure.getWorldQuaternion(leaning));
    leanAxis.set(1, 0, 0).applyQuaternion(towardsChest);
    chest.quaternion.premultiply(leaning.setFromAxisAngle(leanAxis, angle));
  };

  const { clips, stride } = fittedClips(moves, figure);

  // Each Firearm in the right hand, held so that in the aiming pose it points where the character faces; shown while
  // it is the Weapon.
  const firearms = Object.fromEntries(
    FIREARM_KINDS.map((kind) => {
      const firearm = createFirearmModel(kind, weapons);
      firearm.object.visible = false;
      holdInAimingPose(figure, rightHand, PARTS.fingers.map(part), firearm.grip, clips.get(PISTOL.aim)!).decompose(
        firearm.object.position,
        firearm.object.quaternion,
        firearm.object.scale,
      );
      rightHand.add(firearm.object);
      return [kind, firearm];
    }),
  ) as Record<Firearm, FirearmModel>;

  /**
   * Every material (clothes, sunglasses and the Firearms included) with how see-through it is of its own (the lenses
   * are), for fading the whole character.
   */
  const materials = new Map<THREE.Material, { opacity: number; transparent: boolean; side: THREE.Side }>();
  figure.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      const material = node.material as THREE.Material;
      materials.set(material, { opacity: material.opacity, transparent: material.transparent, side: material.side });
    }
  });
  const mixer = new THREE.AnimationMixer(figure);
  const legs = createLayer(mixer, clips, 'lower');
  const torso = createLayer(mixer, clips, 'upper');

  /** A short one-off move in progress (landing, standing up from the seat) and how long it still plays. */
  let flourish: { name: string; secondsLeft: number } | undefined;
  /** A shot's recoil is playing (s left), and a new shot has just been fired. */
  let shooting = 0;
  let newShot = false;
  let wasSeated = false;

  /**
   * What the upper body does on its own (punching, a Firearm: each held as the Pistol is), following the game's
   * progress where it reports one.
   */
  const upperBodyMove = ({ combat, weapon, firearms: ammo, aiming }: PlayerSnapshot) => {
    if (combat.state === 'punching') return { name: PUNCHES[combat.comboStep - 1] ?? PUNCHES[0], progress: combat.progress };
    if (!isFirearm(weapon)) return undefined;
    const { reloading } = ammo[weapon];
    if (reloading !== null) return { name: PISTOL.reload, progress: reloading };
    if (shooting > 0) return { name: PISTOL.shoot, once: true };
    return { name: aiming ? PISTOL.aim : PISTOL.hold };
  };

  /** The whole-body move for the Player's state. */
  const wholeBody = (player: PlayerSnapshot): { name: string; speed?: number; once?: boolean } => {
    if (player.movement === 'drowning') return { name: MOVES.drowning };
    if (player.mode === 'entering') return { name: MOVES.entering, once: true, speed: REACH_PACE };
    if (flourish) return { name: flourish.name, once: true, speed: FLOURISH_PACE };
    if (!player.onGround) return { name: MOVES.airborne };
    if (player.movement === 'run') return { name: MOVES.run, speed: RUN_SPEED / (SPRINT_ANIMATION_SPEED * stride) };
    if (player.movement === 'walk') return { name: MOVES.walk, speed: WALK_SPEED / (JOG_ANIMATION_SPEED * stride) };
    return { name: MOVES.idle };
  };

  const toFigure = new THREE.Quaternion();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const own = new THREE.Quaternion();
  /**
   * Turns `bone` so that it points from itself to `child` along `direction` (in the figure's own space): the arms'
   * raised, flailing pose while Drowning, laid over whatever the animation does.
   */
  const point = (bone: THREE.Object3D, child: THREE.Object3D, direction: THREE.Vector3) => {
    bone.updateWorldMatrix(true, true);
    from.setFromMatrixPosition(child.matrixWorld).sub(to.setFromMatrixPosition(bone.matrixWorld)).normalize();
    to.copy(direction).normalize().applyQuaternion(figure.getWorldQuaternion(toFigure));
    turn.setFromUnitVectors(from, to);
    bone.getWorldQuaternion(own).premultiply(turn);
    bone.quaternion.copy(own.premultiply(bone.parent!.getWorldQuaternion(toFigure).invert()));
  };
  /** The arms as the animation posed them, before flailing (as with the lean, taken back before each update). */
  const unflailed = arms.flatMap(({ upper, lower }) => [upper, lower]).map((bone) => ({ bone, pose: new THREE.Quaternion() }));
  let flailed = false;
  let flailTime = 0;
  const flail = (seconds: number) => {
    flailTime += seconds;
    for (const { bone, pose } of unflailed) pose.copy(bone.quaternion);
    flailed = true;
    for (const { side, upper, lower, hand } of arms) {
      const t = flailTime * FLAIL.pace + (side > 0 ? 0 : 2.1);
      point(upper, lower, new THREE.Vector3(side * (0.12 + FLAIL.upperSway * Math.sin(t)), 1, 0.1 * Math.cos(t * 0.7)));
      point(lower, hand, new THREE.Vector3(side * (0.05 + FLAIL.lowerSway * Math.sin(t * 1.6 + 1)), 1, 0.2 * Math.cos(t * 1.3)));
    }
  };

  return {
    object,
    /** Each Firearm in the right hand (shown while it is the Weapon), and the point shots leave it from. */
    firearms,
    /** Shows the Firearm that is the Weapon in hand (none for the Fists). */
    hold(weapon: PlayerSnapshot['weapon']) {
      for (const kind of FIREARM_KINDS) firearms[kind].object.visible = kind === weapon;
    },
    /** Fades the character, e.g. when the camera comes so close it would fill the screen. */
    setOpacity(opacity: number) {
      for (const [material, own] of materials) {
        // See-through only while faded: drawn as transparent, the hair and body would sort against each other.
        const transparent = own.transparent || opacity < 1;
        if (material.transparent !== transparent) material.needsUpdate = true;
        material.transparent = transparent;
        material.opacity = own.opacity * opacity;
        // Faded, only outsides: a garment's or a lens' inside would show through its back.
        material.side = opacity < 1 ? THREE.FrontSide : own.side;
      }
    },

    handle(events: GameEvent[]) {
      for (const event of events) {
        if (event.type === 'player-landed') flourish = { name: MOVES.landing, secondsLeft: LANDING_SECONDS };
        if (event.type === 'vehicle-exited') flourish = { name: MOVES.standingUp, secondsLeft: STAND_UP_SECONDS };
        if (event.type === 'shot') {
          shooting = clips.get(PISTOL.shoot)?.duration ?? 0;
          newShot = true;
        }
      }
    },

    update(player: PlayerSnapshot, pitch: number, seconds: number, seated: boolean) {
      if (seated) {
        wasSeated = true;
        return;
      }
      if (wasSeated) {
        wasSeated = false;
        flourish ??= { name: MOVES.standingUp, secondsLeft: STAND_UP_SECONDS };
      }
      if (flourish) {
        flourish.secondsLeft -= seconds;
        if (flourish.secondsLeft <= 0) flourish = undefined;
      }
      shooting = Math.max(0, shooting - seconds);

      const move = wholeBody(player);
      legs.play(move.name, move);

      const upper = canFight(player.mode, player.movement) ? upperBodyMove(player) : undefined;
      if (!upper) {
        // Moving with the whole body: the upper body joins the legs, in step.
        const joining = torso.playing !== move.name;
        torso.play(move.name, move);
        if (joining) torso.setTime(legs.time());
      } else if (upper.progress !== undefined) {
        torso.seek(upper.name, upper.progress);
      } else {
        torso.play(upper.name, { once: upper.once, restart: upper.once && newShot });
      }
      newShot = false;

      if (leaned) chest.quaternion.copy(unleaned);
      leaned = false;
      if (flailed) for (const { bone, pose } of unflailed) bone.quaternion.copy(pose);
      flailed = false;
      mixer.update(seconds);
      if (player.aiming) lean(-pitch * AIM_LEAN);
      if (player.movement === 'drowning') flail(seconds);
    },
  };
}
