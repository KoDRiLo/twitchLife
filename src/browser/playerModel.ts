import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GameEvent, PlayerSnapshot } from '../game/game';
import { PALETTE } from './scenery/palette';

/** How long animations take to blend into each other (s); quick moves (punches, a Reload) blend in at once. */
const BLEND_SECONDS = 0.18;
const QUICK_BLEND_SECONDS = 0.05;
/** Ground speed (m/s) each moving animation was made for, so feet keep up with the Player without sliding. */
const JOG_SPEED = 3.5;
const SPRINT_SPEED = 7;
/** How long the landing and the getting-up-from-the-seat moves play, at most (s). */
const LANDING_SECONDS = 0.35;
const STAND_UP_SECONDS = 0.4;
/** How much of the look's pitch the chest leans into while aiming. */
const AIM_LEAN = 0.8;

/**
 * Bones of the upper body (from the waist up), animated by a layer of their own: punches and the Pistol play there
 * while the legs keep walking.
 */
const UPPER_BODY = /^(spine_0[23]|neck|Head|clavicle|upperarm|lowerarm|hand|index|middle|pinky|ring|thumb)/;

/** Whole-body animations by what the Player is doing. */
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

/** Upper-body animations: one per punch of the Combo, and the Pistol's. */
const PUNCHES = ['Punch_Jab', 'Punch_Cross', 'Push_Loop'] as const;
const PISTOL = { hold: 'Pistol_Idle_Loop', aim: 'Pistol_Aim_Neutral', shoot: 'Pistol_Shoot', reload: 'Pistol_Reload' } as const;

type Part = 'upper' | 'lower';

/** A clip cut down to the tracks of one part of the body. */
function part(clip: THREE.AnimationClip, which: Part) {
  const tracks = clip.tracks.filter((track) => UPPER_BODY.test(track.name.split('.')[0]!) === (which === 'upper'));
  return new THREE.AnimationClip(`${clip.name}:${which}`, clip.duration, tracks);
}

/**
 * One part of the body: plays one animation at a time and blends into the next. An animation can loop, play once and
 * hold its last pose, or be posed by hand (`seek`) to follow progress the game reports.
 */
function createLayer(mixer: THREE.AnimationMixer, clips: Map<string, THREE.AnimationClip>, which: Part) {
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
    if (current) current.action.crossFadeTo(next, options.blend ?? BLEND_SECONDS, false);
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
 * The Player's character: a rigged low-poly figure whose animations follow the Player's state in the snapshot. Its
 * origin is at the feet, facing -Z like the Player.
 */
export function createPlayerModel(gltf: GLTF) {
  const object = new THREE.Group();
  const figure = clone(gltf.scene);
  figure.rotation.y = Math.PI; // the model faces +Z
  object.add(figure);

  const materials: THREE.Material[] = [];
  figure.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.frustumCulled = false; // its bounds are the bind pose's; animated limbs reach outside them
      const material = (node.material as THREE.MeshStandardMaterial).clone();
      // Neon colours of its own, so the Player never looks like a Target Dummy.
      material.color.set(material.name === 'M_Joints' ? PALETTE.player.joints : PALETTE.player.body);
      material.transparent = true;
      node.material = material;
      materials.push(material);
    }
  });
  const bone = (name: string) => {
    const found = figure.getObjectByName(name);
    if (!found) throw new Error(`The Player model has no "${name}" bone`);
    return found;
  };
  const chest = bone('spine_03');
  const rightHand = bone('hand_r');

  const clips = new Map(gltf.animations.map((clip) => [clip.name, clip]));
  const mixer = new THREE.AnimationMixer(figure);
  const legs = createLayer(mixer, clips, 'lower');
  const torso = createLayer(mixer, clips, 'upper');

  /** A short one-off move in progress (landing, standing up from the seat) and how long it still plays. */
  let flourish: { name: string; secondsLeft: number } | undefined;
  /** The Pistol's recoil is playing (s left). */
  let shooting = 0;
  let wasSeated = false;

  /** The whole-body move for the Player's state. */
  const wholeBody = (player: PlayerSnapshot): { name: string; speed?: number; once?: boolean } => {
    if (player.movement === 'drowning') return { name: MOVES.drowning };
    if (player.mode === 'entering') return { name: MOVES.entering, once: true, speed: 3 };
    if (flourish) return { name: flourish.name, once: true, speed: 2 };
    if (!player.onGround) return { name: MOVES.airborne };
    if (player.movement === 'run') return { name: MOVES.run, speed: SPRINT_SPEED / 7 };
    if (player.movement === 'walk') return { name: MOVES.walk, speed: JOG_SPEED / 3.5 };
    return { name: MOVES.idle };
  };

  return {
    object,
    /** The right hand, for holding the Pistol. */
    rightHand,
    materials,

    handle(events: GameEvent[]) {
      for (const event of events) {
        if (event.type === 'player-landed') flourish = { name: MOVES.landing, secondsLeft: LANDING_SECONDS };
        if (event.type === 'vehicle-exited') flourish = { name: MOVES.standingUp, secondsLeft: STAND_UP_SECONDS };
        if (event.type === 'shot') shooting = clips.get(PISTOL.shoot)!.duration;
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

      const { combat, pistol, weapon, aiming } = player;
      const fighting = player.mode === 'on-foot' && player.movement !== 'drowning';
      if (fighting && combat.state === 'punching') {
        torso.seek(PUNCHES[combat.comboStep - 1] ?? PUNCHES[0], combat.progress);
      } else if (fighting && weapon === 'pistol' && pistol.reloading !== null) {
        torso.seek(PISTOL.reload, pistol.reloading);
      } else if (fighting && weapon === 'pistol' && shooting > 0) {
        torso.play(PISTOL.shoot, { once: true, restart: torso.playing !== PISTOL.shoot });
      } else if (fighting && weapon === 'pistol') {
        torso.play(aiming ? PISTOL.aim : PISTOL.hold);
      } else if (torso.playing !== move.name) {
        // Back to moving with the whole body: the upper body joins the legs in step.
        torso.play(move.name, move);
        torso.setTime(legs.time());
      }

      mixer.update(seconds);
      // Aiming up or down: the chest leans with the look.
      if (aiming) chest.rotateX(-pitch * AIM_LEAN);
    },
  };
}
