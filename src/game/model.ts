import type { Quat, Vec3 } from './geometry';
import type { Locomotion } from './player';

/** Fixed simulation step: every `step` advances the world by exactly this many seconds. */
export const STEP_SECONDS = 1 / 60;

export const GRAVITY = -9.81;

/** A view direction in radians. yaw: positive turns left, 0 looks towards -Z; pitch: positive looks up. */
export interface Look {
  yaw: number;
  pitch: number;
}

/** Device-independent Player intent for one step. */
export interface InputFrame {
  /** Wanted movement relative to the look direction: x = right, z = forward; each in -1..1. */
  move: { x: number; z: number };
  run: boolean;
  /** Held jump; a jump starts only on the step it goes from released to held. */
  jump: boolean;
  /** Held interact (Enter / Exit a Vehicle); acts only on the step it goes from released to held. */
  interact: boolean;
  /** Held handbrake, in a Vehicle. */
  handbrake: boolean;
  /** Held attack; an attack starts only on the step it goes from released to held. */
  attack: boolean;
  /** Change of look direction for this step. */
  look: Look;
}

export const NO_INPUT: InputFrame = {
  move: { x: 0, z: 0 },
  run: false,
  jump: false,
  interact: false,
  handbrake: false,
  attack: false,
  look: { yaw: 0, pitch: 0 },
};

/** What the Player is doing: moving on foot, or Drowning (out of their depth, waiting for the Respawn). */
export type Movement = Locomotion | 'drowning';

/** On foot ↔ Entering → In vehicle → Exiting → On foot. */
export type PlayerMode = 'on-foot' | 'entering' | 'in-vehicle' | 'exiting';

/** In the Vehicle's seat: In vehicle, or Exiting (still sitting while the Vehicle stops). */
export const isSeated = (mode: PlayerMode) => mode === 'in-vehicle' || mode === 'exiting';

/** What the Player fights with. */
export type Weapon = 'fists';

/** Step of a Combo: 1–3, or 0 when no Combo is going. */
export type ComboStep = 0 | 1 | 2 | 3;

/** The combat layer, alongside movement: punching (with the Combo step) or nothing. */
export interface CombatSnapshot {
  state: 'none' | 'punching';
  comboStep: ComboStep;
  /** The fist(s) thrown in the current punch; none when not punching. */
  hand: 'left' | 'right' | 'both' | 'none';
  /** How far through the current punch, 0..1. */
  progress: number;
}

export interface DummySnapshot {
  /** The name of the Landmark it stands on. */
  id: LandmarkName;
  /** Its spot on the ground. */
  position: Vec3;
  state: 'standing' | 'down';
  /** Seconds until it may Respawn while down (it waits longer if its spot is taken); 0 when standing. */
  respawnIn: number;
}

export interface PlayerSnapshot {
  /** Position of the Player's feet. */
  position: Vec3;
  /** Direction the Player's body faces, as a yaw in radians (0 faces -Z). */
  facing: number;
  onGround: boolean;
  movement: Movement;
  mode: PlayerMode;
  /** On foot and close enough to the Vehicle to Enter it. */
  canEnterVehicle: boolean;
  health: number;
  weapon: Weapon;
  combat: CombatSnapshot;
}

export interface VehicleSnapshot {
  /** Centre of the chassis. */
  position: Vec3;
  rotation: Quat;
  /** Yaw of the nose in radians; 0 faces -Z, positive turns left. */
  heading: number;
  /** Forward speed in m/s; negative when reversing. */
  speed: number;
  /** Front wheels' steering angle in radians; positive turns left. */
  steering: number;
  /** How far the wheels have rolled, as an angle in radians. */
  wheelSpin: number;
  /** The Player is in it (Entering and Exiting included). */
  occupied: boolean;
  /** On its side or roof. */
  flipped: boolean;
}

export interface GameSnapshot {
  tick: number;
  player: PlayerSnapshot;
  vehicle: VehicleSnapshot;
  dummies: DummySnapshot[];
  /** Where the Player looks. */
  look: Look;
}

export type GameEvent =
  | { type: 'player-landed'; tick: number }
  /** The Player went out of their depth in water: Drowning starts, a Respawn on the shore follows. */
  | { type: 'player-drowning'; tick: number }
  /** Something came back at a Landmark. */
  | { type: 'respawn'; tick: number; subject: RespawnSubject; landmark: LandmarkName }
  | { type: 'vehicle-entered'; tick: number }
  | { type: 'vehicle-exited'; tick: number }
  /** A Fists punch reached its striking moment at `point`; `hit` tells whether it landed on a target. */
  | { type: 'punch'; tick: number; comboStep: ComboStep; hit: boolean; point: Vec3 }
  /** A target took a hit at `point` on its surface (facing `normal`), struck along `direction`. */
  | {
      type: 'target-hit';
      tick: number;
      target: LandmarkName;
      weapon: Weapon;
      point: Vec3;
      normal: Vec3;
      direction: Vec3;
      knockback: boolean;
    }
  | { type: 'dummy-knocked-down'; tick: number; dummy: LandmarkName };

/** What can Respawn; Breakable Props join later. */
export type RespawnSubject = 'player' | 'vehicle' | 'target-dummy';
export type LandmarkName = string;
