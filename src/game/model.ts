import type { PropKind } from './district';
import type { Quat, Vec3 } from './geometry';
import type { Locomotion } from './player';
import type { VehicleKind } from './vehicleTypes';
import type { PedestrianSnapshot } from './pedestrians';
import type { TrafficSnapshot } from './traffic';
import type { WantedLevelCause } from './wanted';
import type { PoliceCarSnapshot } from './police';
import type { OfficerSnapshot } from './officers';
import type { AirStrikeSnapshot } from './airStrike';
import type { RaceSnapshot } from './race';
import type { ShellSnapshot } from './tankGun';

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
  /** Held Horn, in a Vehicle. */
  horn: boolean;
  /** Held Beacons switch, in a Vehicle that has them; turns them on or off only on the step it goes from released to held. */
  beacons: boolean;
  /** Held attack; an attack starts only on the step it goes from released to held. */
  attack: boolean;
  /** Held aim (a Firearm). */
  aim: boolean;
  /** Held reload; acts only on the step it goes from released to held. */
  reload: boolean;
  /** A Weapon picked directly this step (keys 1–5), if any. */
  selectWeapon: Weapon | null;
  /** Steps through the Weapons this step (mouse wheel): +1 next, -1 previous, 0 none. */
  cycleWeapon: -1 | 0 | 1;
  /** Change of look direction for this step. */
  look: Look;
}

export const NO_INPUT: InputFrame = {
  move: { x: 0, z: 0 },
  run: false,
  jump: false,
  interact: false,
  handbrake: false,
  horn: false,
  beacons: false,
  attack: false,
  aim: false,
  reload: false,
  selectWeapon: null,
  cycleWeapon: 0,
  look: { yaw: 0, pitch: 0 },
};

/** What the Player is doing: moving on foot, or Drowning (out of their depth, losing Health until Death). */
export type Movement = Locomotion | 'drowning';

/** On foot ↔ Entering → In vehicle → Exiting → On foot. */
export type PlayerMode = 'on-foot' | 'entering' | 'in-vehicle' | 'exiting';

/** In the Vehicle's seat: In vehicle, or Exiting (still sitting while the Vehicle stops). */
export const isSeated = (mode: PlayerMode) => mode === 'in-vehicle' || mode === 'exiting';

/** The Player may fight: on foot, and not Drowning (so not while Entering, In vehicle or Exiting). */
export const canFight = (mode: PlayerMode, movement: Movement) => mode === 'on-foot' && movement !== 'drowning';

/** What the Player fights with, in the order the mouse wheel steps through them (and keys 1–5 pick them). */
export const WEAPONS = ['fists', 'pistol', 'shotgun', 'smg', 'rifle'] as const;
export type Weapon = (typeof WEAPONS)[number];

/** The Weapons that shoot: every one but the Fists. */
export type Firearm = Exclude<Weapon, 'fists'>;
export const FIREARM_KINDS = WEAPONS.filter((weapon): weapon is Firearm => weapon !== 'fists');
export const isFirearm = (weapon: Weapon): weapon is Firearm => weapon !== 'fists';

/** A Firearm's Ammo as the Player has it. */
export interface FirearmSnapshot {
  /** Ammo in the magazine, and in reserve (see FIREARMS). */
  magazine: number;
  reserve: number;
  capacity: number;
  /** How far through a Reload, 0..1; null when not reloading. */
  reloading: number | null;
}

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

export interface PropSnapshot {
  /** The name of the Landmark it stands on. */
  id: LandmarkName;
  prop: PropKind;
  /** Its spot on the ground. */
  position: Vec3;
  state: 'intact' | 'destroyed';
  /** Seconds until it may Respawn while destroyed (it waits longer if its spot is taken); 0 when intact. */
  respawnIn: number;
}

/** A street lamp a Vehicle knocked down (see fallenLamps.ts), loose: falling, or lying where it fell. */
export interface FallenLampSnapshot {
  /** The street lamp's id (see fixtures.ts streetLamps). */
  id: string;
  /** Where its foot is now, and how it is turned from standing upright on it. */
  foot: Vec3;
  rotation: Quat;
  /** Its globe is whole yet: it has struck nothing. */
  globe: boolean;
  /** How long (s) it lies there yet before it is gone. */
  secondsLeft: number;
}

/** What a Pickup gives: a Firearm with Ammo, Health, Armor, or a star off the Wanted Level. */
export type PickupKind = Firearm | 'health-pack' | 'armor' | 'star';

export interface PickupSnapshot {
  /** The name of the Landmark it lies on; a Dropped Weapon's own name (dropped-1, dropped-2…). */
  id: LandmarkName;
  kind: PickupKind;
  /** Its spot on the ground. */
  position: Vec3;
  /** Lying there to be taken; false while it waits for its Respawn. */
  available: boolean;
  /** Seconds until its Respawn, once taken; 0 while it lies there. */
  respawnIn: number;
  /** A Dropped Weapon: the Ammo it gives, and how long (s) it lies there yet before it is gone for good. */
  dropped?: { rounds: number; secondsLeft: number };
}

export interface PlayerSnapshot {
  /** Position of the Player's feet. */
  position: Vec3;
  /** Direction the Player's body faces, as a yaw in radians (0 faces -Z). */
  facing: number;
  onGround: boolean;
  movement: Movement;
  mode: PlayerMode;
  /** On foot and close enough to a Vehicle to Enter it. */
  canEnterVehicle: boolean;
  /** The Vehicle the Player is in or getting in or out of (its id), if any. */
  vehicle?: LandmarkName;
  health: number;
  /** Armor, 0–100: takes the Damage of falls and crashes before Health does. */
  armor: number;
  /** Dead: Health ran out, and they wait for their Respawn. */
  dead: boolean;
  /** Busted: caught by the police, until they are brought out before a Police Station. */
  busted: boolean;
  /** The Wanted Level: 0 (not wanted) up to 6 stars (see wanted.ts). */
  wantedLevel: number;
  /** The Crime points it comes from. */
  crimePoints: number;
  weapon: Weapon;
  /** The Weapons the Player has, in the mouse wheel's order: a Firearm is gone once its Ammo is spent, and Death takes all but the Fists. */
  weapons: Weapon[];
  combat: CombatSnapshot;
  /** Aiming a Firearm over the shoulder. */
  aiming: boolean;
  /** Driving a Tank: how far through reloading its gun is, 0..1; null when it may fire. */
  tankGun?: { reloading: number | null };
  /** Where shots start: over the right shoulder (pulled in when a wall is there); the aiming camera looks from behind it. */
  aimFrom: Vec3;
  /** Each Firearm's Ammo (none in one the Player does not have). */
  firearms: Record<Firearm, FirearmSnapshot>;
}

/**
 * How worn down a Vehicle is (see GLOSSARY.md): whole; Smoking, its smoke white, or black once worn down to a quarter
 * of its Health; Burning; or blown up, a Wreck. The Tank is always whole.
 */
export type VehicleCondition = 'whole' | 'smoking' | 'smoking-black' | 'burning' | 'wreck';

export interface VehicleSnapshot {
  /** The name of the parking Landmark it Respawns on. */
  id: LandmarkName;
  kind: VehicleKind;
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
  /** A Tank's: which way its turret faces, from its nose (rad; positive turns left). */
  turret?: number;
  /** The Player is in it (Entering and Exiting included). */
  occupied: boolean;
  /** On its side or roof. */
  flipped: boolean;
  /** Its Horn is sounding (the Player in it holds it). */
  horn: boolean;
  /** Its Beacons are on: flashing, its Siren wailing (only a kind that has them). */
  beacons: boolean;
  condition: VehicleCondition;
  /** Its Health left, 0–1 of what it can take (unseen in play). */
  health: number;
}

export interface GameSnapshot {
  tick: number;
  player: PlayerSnapshot;
  vehicles: VehicleSnapshot[];
  dummies: DummySnapshot[];
  props: PropSnapshot[];
  /** The street lamps knocked down, falling or lying where they fell. */
  fallenLamps: FallenLampSnapshot[];
  pickups: PickupSnapshot[];
  /** How far each garage door is open, in the order of garageDoorways: 0 shut, 1 all the way up. */
  garageDoors: number[];
  /** How far each crane working a ship has got with its work (s), in the order of workingCranes (see craneWork). */
  dockWork: number[];
  /** The Pedestrians about the Player. */
  pedestrians: PedestrianSnapshot[];
  /** The Vehicles in Traffic about the Player, each with its Driver. */
  traffic: TrafficSnapshot[];
  /** The police cars hunting the Player (or leaving, once they no longer do). */
  police: PoliceCarSnapshot[];
  /** The Police Officers out of their cars (the SWAT and the Soldiers too). */
  officers: OfficerSnapshot[];
  /** The Tanks' shells in flight. */
  shells: ShellSnapshot[];
  /** At the top Wanted Level, the air strike under way: its warning, its Fighter, its missile. */
  strike?: AirStrikeSnapshot;
  /** The Race at the Speedway, while the Player is about it. */
  race?: RaceSnapshot;
  /** Where the Player looks. */
  look: Look;
  /** The Time of Day: minutes since midnight, 0 up to 1440 (see timeOfDay.ts). */
  timeOfDay: number;
  /** The named place (its Landmark's name) the Player has chosen to go to, if any. */
  destination?: LandmarkName;
}

/** What a Player's Damage came from: `blown-up`, the Vehicle they were in blowing up. */
export type DamageCause = 'fall' | 'crash' | 'drowning' | 'bullet' | 'blast' | 'missile' | 'blown-up';

/**
 * Death, in seconds: the screen fades out, then «ВІДКИНУВСЯ» shows on black; then the Player Respawns (and the screen
 * fades back in there). Controls do nothing all the while.
 */
export const DEATH = { fadeOut: 1, caption: 2 };

export type GameEvent =
  | { type: 'player-landed'; tick: number }
  /** The Player lost `amount` of Health, and `absorbed` of Armor (if any) took the rest of the Damage. */
  | { type: 'player-damaged'; tick: number; amount: number; absorbed?: number; cause: DamageCause }
  /** The Player's Health ran out: Death, and a Respawn at a Hospital follows. */
  | { type: 'player-died'; tick: number; cause: DamageCause }
  /** The police caught the Player: Busted, and they are brought out before a Police Station. */
  | { type: 'player-busted'; tick: number }
  /** The Player went out of their depth in water: Drowning starts, and Death follows. */
  | { type: 'player-drowning'; tick: number }
  /** Something came back at a Landmark. */
  | { type: 'respawn'; tick: number; subject: RespawnSubject; landmark: LandmarkName }
  | { type: 'vehicle-entered'; tick: number; vehicle: LandmarkName }
  | { type: 'vehicle-exited'; tick: number; vehicle: LandmarkName }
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
  /** A Pedestrian took a hit at `point` on its body (facing `normal`), struck along `direction`. */
  | {
      type: 'pedestrian-hit';
      tick: number;
      pedestrian: number;
      weapon: Weapon;
      point: Vec3;
      normal: Vec3;
      direction: Vec3;
      knockback: boolean;
    }
  /** A Pedestrian was knocked down (its Health gone, or by Ramming), pushed along `push` (m/s). */
  | { type: 'pedestrian-knocked-down'; tick: number; pedestrian: number; push: Vec3 }
  /** A Police Officer took a hit at `point` on their body (facing `normal`), struck along `direction`. */
  | {
      type: 'officer-hit';
      tick: number;
      officer: number;
      weapon: Weapon;
      point: Vec3;
      normal: Vec3;
      direction: Vec3;
      knockback: boolean;
    }
  /** A Police Officer was knocked down (their Health gone, or by Ramming), pushed along `push` (m/s). */
  | { type: 'officer-knocked-down'; tick: number; officer: number; push: Vec3 }
  /** A Police Officer knocked down let their `weapon` fall at `at`: the Dropped Weapon `pickup`, which gives `rounds` of Ammo. */
  | { type: 'weapon-dropped'; tick: number; pickup: string; weapon: Firearm; at: Vec3; rounds: number }
  /**
   * The Police Officer `officer` fired their Pistol at the Player from `from` (its muzzle) along `direction`: `hit`
   * whether the bullet hit the Player (at `impact`), or else where it stopped behind them (`impact`; nothing within
   * range: none), on a Vehicle or not (`vehicle`).
   */
  | {
      type: 'officer-shot';
      tick: number;
      officer: number;
      from: Vec3;
      direction: Vec3;
      hit: boolean;
      impact?: { point: Vec3; normal: Vec3 };
      /** A miss that struck a Vehicle. */
      vehicle?: true;
    }
  /** The Tank `tank` (a number, one of the Pursuit's; its parking Landmark, one the Player drives) fired its gun from `from` (its muzzle): its shell flies along `direction`. */
  | { type: 'tank-fired'; tick: number; tank: number | LandmarkName; from: Vec3; direction: Vec3 }
  /** A Blast at `at`, reaching `radius` (m) round: a shell or a missile burst there, or a Vehicle blew up. */
  | { type: 'blast'; tick: number; at: Vec3; radius: number }
  /** A Vehicle of `kind` caught fire at `at` (its middle): Burning, it blows up a few seconds later. */
  | { type: 'vehicle-caught-fire'; tick: number; kind: VehicleKind; at: Vec3 }
  /** A Burning Vehicle of `kind` blew up at `at` (its middle), a Blast there; a Wreck is left. */
  | { type: 'vehicle-blown-up'; tick: number; kind: VehicleKind; at: Vec3 }
  /** The Wanted Level reached the top: the Fighter launches its missile in `seconds`. */
  | { type: 'fighter-warning'; tick: number; seconds: number }
  /** The Fighter launched its missile from `from`, along `direction` at first: it homes in on the Player. */
  | { type: 'missile-launched'; tick: number; from: Vec3; direction: Vec3 }
  /** The missile struck the Player at `at` (or where they were), a Blast. */
  | { type: 'missile-struck'; tick: number; at: Vec3 }
  /** A Target Dummy was knocked down, pushed along `push` (m/s). */
  | { type: 'dummy-knocked-down'; tick: number; dummy: LandmarkName; push: Vec3 }
  /** A Breakable Prop broke; its pieces fly along `push` (m/s). */
  | { type: 'prop-destroyed'; tick: number; prop: LandmarkName; push: Vec3 }
  /** A Vehicle at speed knocked the street lamp `lamp` down (see fixtures.ts streetLamps), standing at `position`. */
  | { type: 'street-lamp-knocked-down'; tick: number; lamp: string; position: Vec3; push: Vec3 }
  /**
   * The globe of the knocked-down street lamp `lamp` smashed on the first thing it struck, its middle at `at`, going at
   * `velocity` (m/s); `ground` is the height of the ground under it, which its shards fall to.
   */
  | { type: 'street-lamp-globe-smashed'; tick: number; lamp: string; at: Vec3; velocity: Vec3; ground: number }
  /**
   * The Player's `weapon` fired from `from` along `direction`; `impact` is where the bullet stopped (nothing within
   * range: none), `target` the Target Dummy or Breakable Prop it hit, if any, `pedestrian` the Pedestrian or `officer`
   * the Police Officer; `vehicle`, it struck a Vehicle. A Shotgun fires several pellets at once, a shot each, numbered
   * by `pellet` from 0.
   */
  | {
      type: 'shot';
      tick: number;
      weapon: Firearm;
      pellet?: number;
      from: Vec3;
      direction: Vec3;
      impact?: { point: Vec3; normal: Vec3 };
      target?: LandmarkName;
      pedestrian?: number;
      officer?: number;
      vehicle?: true;
    }
  | { type: 'reload-started'; tick: number; weapon: Firearm }
  /** The Player took the Pickup `pickup`. */
  | { type: 'pickup-taken'; tick: number; pickup: LandmarkName; kind: PickupKind }
  | { type: 'reload-finished'; tick: number; weapon: Firearm }
  /** The Driver of the Vehicle in Traffic `traffic` has been kept waiting long enough to sound the Horn. */
  | { type: 'traffic-kept-waiting'; tick: number; traffic: number }
  /** The Player's Wanted Level went from `from` stars to `to`, for `cause`. */
  | { type: 'wanted-level-changed'; tick: number; from: number; to: number; cause: WantedLevelCause };

/** What can Respawn. */
export type RespawnSubject = 'player' | 'vehicle' | 'target-dummy' | 'breakable-prop' | 'street-lamp' | 'pickup';
export type LandmarkName = string;
