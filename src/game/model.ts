import type { Vec3 } from './geometry';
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
  /** Change of look direction for this step. */
  look: Look;
}

export const NO_INPUT: InputFrame = {
  move: { x: 0, z: 0 },
  run: false,
  jump: false,
  look: { yaw: 0, pitch: 0 },
};

/** What the Player is doing: moving on foot, or Drowning (out of their depth, waiting for the Respawn). */
export type Movement = Locomotion | 'drowning';

export interface PlayerSnapshot {
  /** Position of the Player's feet. */
  position: Vec3;
  /** Direction the Player's body faces, as a yaw in radians (0 faces -Z). */
  facing: number;
  onGround: boolean;
  movement: Movement;
  health: number;
}

export interface GameSnapshot {
  tick: number;
  player: PlayerSnapshot;
  /** Where the Player looks. */
  look: Look;
}

export type GameEvent =
  | { type: 'player-landed'; tick: number }
  /** The Player went out of their depth in water: Drowning starts, a Respawn on the shore follows. */
  | { type: 'player-drowning'; tick: number }
  /** Something came back at a Landmark. */
  | { type: 'respawn'; tick: number; subject: RespawnSubject; landmark: LandmarkName };

/** What can Respawn; Vehicles, Target Dummies and Breakable Props join later. */
export type RespawnSubject = 'player';
export type LandmarkName = string;
