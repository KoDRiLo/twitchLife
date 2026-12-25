import RAPIER from '@dimforge/rapier3d-compat';
import { angleBetween } from './angles';
import { PAST_LIMBS, PAST_PEOPLE, WALKER_GROUPS } from './collisionGroups';
import { along, cross, distance, groundDistance, unit, type Vec3 } from './geometry';
import type { HittablePeople } from './hits';
import { GRAVITY, STEP_SECONDS, type Firearm, type GameEvent } from './model';
import { clamp } from './numbers';
import {
  EYE_HEIGHT,
  FLEEING,
  HIPS_LYING,
  HIT,
  LYING_HEIGHT,
  outOfSight,
  PEDESTRIAN_HEALTH,
  PEDESTRIAN_SHAPE,
  pushedBy,
  STRIKE_INSET,
  throwLimp,
  WALKING,
  type Onlooker,
} from './pedestrians';
import { FIREARMS, PISTOL_DAMAGE } from './firearms';
import { distanceToArea, inArea } from './designs';
import type { MilitaryBase, Sentry } from './militaryBase';
import type { Quarry } from './police';
import type { Ragdoll, RagdollPose } from './ragdoll';
import { seededRandom } from './random';
import type { Blow } from './targets';
import { LEVEL_GAP, vehicleOf, type VehicleBody } from './vehicle';

/**
 * Police Officers on foot (m, m/s): two get out of a police car of the Pursuit standing still (slower than `still`)
 * within `getOut` of the Player, never more than `perCar` of one car's at a time (those lying knocked down too), nor
 * `most` in all; one of each car of a Roadblock stands guard at its post, at the Roadblock's end, and holds it. They run
 * at a Fleeing Pedestrian's `speed` up to `arrest` from the Player (or the Vehicle they are in), and see them within
 * `sight`. Once the Player is further than `back` from them (or no longer wanted, or their car leaves), they run back
 * to their car and get in, `door` from its door; or, out of the Player's sight, they are gone at once. Out of a car
 * that is Burning all its crew jump out at once, wherever it is, and hunt on, on foot: with no car to get back into, no
 * longer after the Player, they are gone once out of their sight.
 */
export const OFFICERS = { getOut: 25, perCar: 2, most: 8, still: 1, speed: FLEEING.speed, arrest: 1.2, sight: 60, back: 60, door: 0.9 };

/**
 * A Police Officer's Pistol, from `from` stars: they shoot at the Player they see within `range` (m), once every
 * `every` seconds (a `burst` of one shot), the first shot `reaction` seconds after they see them; a hit takes `damage`
 * from the Player (half what a hit from the Player's Pistol does). Of their shots `near` hit within `close` (m), fewer
 * and fewer further off, down to `far` at `range`; half as many at a Player running, or driving faster than `fast` (m/s).
 */
export const OFFICER_PISTOL = {
  from: 2,
  range: 30,
  every: 1.5,
  burst: 1,
  gap: 0,
  reaction: 0.5,
  damage: PISTOL_DAMAGE / 2,
  close: 10,
  near: 0.7,
  far: 0.2,
  fast: 10,
};

/** The SWAT's Pistol: as a Police Officer's, a hit taking as much, but faster, further and straighter. */
export const SWAT_PISTOL = { ...OFFICER_PISTOL, range: 40, every: 1, near: 0.9, far: 0.4 };

/**
 * A Soldier's rifle: as the SWAT's Pistol, a hit taking as much and as likely near, but from further off, and in a
 * `burst` of rounds `gap` seconds apart, one burst every `every` seconds.
 */
export const SOLDIER_RIFLE = { ...SWAT_PISTOL, range: 50, every: 1.5, burst: 3, gap: 0.1 };

/**
 * The SWAT (m): out of a SWAT van standing still within `getOut` of the Player, its `perVan` get out, each but once (a
 * van's SWAT knocked down are spent); armoured, they take `armour` of the Damage of the Player's blows and bullets (but
 * Ramming knocks them down all the same). Otherwise they are as Police Officers.
 */
export const SWAT = { perVan: 4, getOut: 30, armour: 0.5 };

/**
 * The Soldiers (m), who come from `from` stars on: out of an army truck standing still within `getOut` of the Player its `perTruck` get out by its
 * tailgate, each but once; armoured as the SWAT, taking `armour` of the Damage. Otherwise they are as the SWAT.
 */
export const SOLDIERS = { from: 5, perTruck: 4, getOut: 30, armour: 0.5 };

/**
 * A Military Base's garrison (m, s): Soldiers who stand guard or walk their beats (at a Pedestrian's walk, stopping
 * `pause` at each end), there while the Player is within `near` of the base. They let the Player go about in it, until
 * the Player harms one of them or takes or blows up a Vehicle of the base's: alarmed, they all hunt the Player as the
 * army's Soldiers do, from the first star, but no further than `leash` beyond the fence; no longer wanted, the Player
 * is let be again, and they go back to their beats. One knocked down is replaced `relief` later, out of the Player's
 * sight, once all is calm. One who cannot get back to their beat for `lost` is put there, out of sight. As the Player
 * comes near, they all appear at once, within `muster`, seen or not: from that far off they are lost in the haze.
 * They take `ready` to unsling their rifles; then the `shooting` of them nearest the Player shoot at a time, one round each and no burst: a chance to get away with a
 * Vehicle of theirs. From five stars on they shoot as all Soldiers do, all of them.
 */
export const GARRISON = { near: 260, leash: 30, pause: 4, relief: 60, lost: 12, muster: 0.5, shooting: 2, ready: 1.5 };

/** Who is on foot after the Player: a Police Officer, one of the SWAT, or a Soldier. */
export type Force = 'police' | 'swat' | 'army';

/** What each shoots with. */
const WEAPONS: Record<Force, typeof OFFICER_PISTOL> = { police: OFFICER_PISTOL, swat: SWAT_PISTOL, army: SOLDIER_RIFLE };

/**
 * The Firearm each has in hand, which falls where they are knocked down (a Dropped Weapon), with `rounds` of Ammo in
 * it: a Police Officer's Pistol and the SWAT's, a Soldier's Rifle.
 */
export const ARMED: Record<Force, { weapon: Firearm; rounds: number }> = {
  police: { weapon: 'pistol', rounds: 12 },
  swat: { weapon: 'pistol', rounds: 12 },
  army: { weapon: 'rifle', rounds: 30 },
};

/** Where a knocked-down officer's Firearm falls (`at`, on the ground under them), and how it comes to lie there. */
export type Disarmed = (weapon: Firearm, at: Vec3, rounds: number, tick: number, emit: (event: GameEvent) => void) => void;

/** The part of the Damage of the Player's blows and bullets each takes (Ramming knocks any of them down all the same). */
const ARMOUR: Record<Force, number> = { police: 1, swat: SWAT.armour, army: SOLDIERS.armour };

/** Who gets out of a SWAT van or an army truck, how many (each but once) and how near the Player it must stand. */
const CREWS = {
  swat: { force: 'swat', most: SWAT.perVan, getOut: SWAT.getOut },
  soldiers: { force: 'army', most: SOLDIERS.perTruck, getOut: SOLDIERS.getOut },
} as const;

/** How likely a shot from `pistol` at the Player `metres` off is to hit them: `fast` when they run or drive fast. */
function accuracy(pistol: typeof OFFICER_PISTOL, metres: number, fast: boolean) {
  const { close, range, near, far } = pistol;
  return (near + (far - near) * clamp((metres - close) / (range - close), 0, 1)) * (fast ? 0.5 : 1);
}

/** How likely a Police Officer's shot at the Player `metres` off is to hit them: `fast` when they run or drive fast. */
export const officerAccuracy = (metres: number, fast: boolean) => accuracy(OFFICER_PISTOL, metres, fast);

/** How likely a SWAT's shot at the Player `metres` off is to hit them. */
export const swatAccuracy = (metres: number, fast: boolean) => accuracy(SWAT_PISTOL, metres, fast);

/** How likely a round of a Soldier's burst at the Player `metres` off is to hit them. */
export const soldierAccuracy = (metres: number, fast: boolean) => accuracy(SOLDIER_RIFLE, metres, fast);

/**
 * What a Police Officer is doing: running at the Player, standing by them, aiming their Pistol at them (and shooting),
 * reeling from a hit, lying knocked down, or running back to their car; or, of a garrison, walking their beat.
 */
export type OfficerState = 'running' | 'standing' | 'aiming' | 'reeling' | 'down' | 'returning' | 'patrolling';

export interface OfficerSnapshot {
  /** Their own number, never reused. */
  id: number;
  /** A Police Officer; one of the SWAT, out of a SWAT van; or a Soldier, out of an army truck (both armoured). */
  force: Force;
  /** Where their feet are; thrown, the ground under their hips (in the air while they fly). */
  position: Vec3;
  /** The way they face (rad; 0 faces -Z, positive turns left). */
  facing: number;
  state: OfficerState;
  /** How fast they go over the ground (m/s). */
  speed: number;
  /** Thrown by Ramming: where each part of their limp body is. */
  ragdoll?: RagdollPose;
}

/** Where a Police Officer stands guard (their feet), facing the way `facing` says (rad; 0 faces -Z). */
export interface Post {
  at: Vec3;
  facing: number;
}

/** A police car of the Pursuit or of a Roadblock, as its Police Officers know it. */
export interface PatrolCar {
  id: number;
  body: VehicleBody;
  /** It no longer hunts the Player: its officers get back in. */
  leaving: boolean;
  /** A Roadblock's car: its one officer stands guard at `post` from when it appears, and holds it; none gets out of it. */
  post?: Post;
  /** A SWAT van's crew are SWAT; an army truck's, Soldiers. */
  crew?: keyof typeof CREWS;
  /** Burning, or blown up: those still in it jump out, and none get back in. */
  burning?: boolean;
}

/** The Player as the Police Officers hunt them: also their chest (where a hit strikes) and whether they go fast. */
export interface Suspect extends Quarry {
  chest: Vec3;
  /** Running, or driving faster than OFFICER_PISTOL.fast. */
  fast: boolean;
}

/** Where the muzzle of a Police Officer's Pistol is, aiming (m from their feet: up, ahead, to their right); a Soldier's rifle's. */
const MUZZLE = { up: 1.45, ahead: 0.55, right: 0.15 };
const RIFLE_MUZZLE = { up: 1.42, ahead: 0.95, right: 0.1 };
/** How far from the Player's chest a shot that misses them passes (m), and how far a bullet flies at most. */
const MISS = { least: 0.6, most: 1.4 };
const BULLET_RANGE = 150;
/** Aiming, they turn to the Player this fast (rad/s), and fire once they face them to within `facing` (rad). */
const AIM = { turn: 8, facing: 0.15 };
/**
 * Where they get out (m): beside the front door on their side, `out` from the car's side and `ahead` of its middle (or,
 * that way shut, at the other door, or behind the car); on ground no further than `drop` under the car's middle. The
 * SWAT get out behind their van, `rear` either side of its middle.
 */
const DOOR = { out: 0.55, ahead: 0.3, drop: 1.8, rear: 0.55 };
/** Held up `seconds` while they mean to run, they go round it, turned `angle` (rad) aside, for `detour` seconds. */
const HELD_UP = { seconds: 1, angle: 1.1, detour: 0.8 };
/**
 * Running somewhere, they are there within `there` (m) of it; short of it, they go no slower than `slowest` (m/s): the
 * character controller makes nothing of a smaller step.
 */
const ARRIVING = { there: 0.05, slowest: 1.5 };
const SEED = 1971;
/** A knocked-down officer's Firearm falls to the ground found from `above` (m) over their feet down to `below` under them. */
const DROP = { above: 0.5, below: 2 };
const CONTROLLER_SKIN = 0.01;

interface Officer {
  id: number;
  /** The police car they came out of, and where by it they got out (and get back in), from its middle. */
  car: number;
  exit: Vec3;
  /** At a Roadblock: where they stand guard. */
  post?: Post;
  /** Who they are: what they shoot with, how armoured. */
  force: Force;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  facing: number;
  /** Falling (m/s, down negative), and whether they stood on the ground after their last step. */
  fall: number;
  grounded: boolean;
  speed: number;
  health: number;
  /** Reeling from a hit for this many seconds more. */
  reeling: number;
  /** Pushed (by a blow, a Vehicle), m/s over the ground, dying away. */
  shove: { x: number; z: number };
  /**
   * Their car is Burning, or was blown up: they have none to get back into, and hunt on, on foot (no longer after the
   * Player, they are gone once out of their sight).
   */
  stranded?: true;
  /** Knocked down: for how long they have lain. */
  down?: number;
  /** Thrown by Ramming: their limp body, in place of their upright one. */
  ragdoll?: Ragdoll;
  /**
   * One of a Military Base's garrison: the base, their beat and which point of it they walk to; how long they wait there
   * yet, and how long they have been getting back to it (s).
   */
  guard?: { base: MilitaryBase; sentry: Sentry; next: number; wait: number; away: number };
  /** What they do, up and about. */
  doing: 'running' | 'standing' | 'aiming' | 'returning' | 'patrolling';
  /** How long they have seen the Player on end, and how long until they may fire again (s). */
  seeing: number;
  cooldown: number;
  /** Firing a burst: how many rounds of it are left, and how long until the next (s). */
  burst: number;
  gap: number;
  /** How long they have been held up; going round it, which way (+1 right) and for how long more. */
  heldUp: number;
  detour: { side: number; left: number };
}

/** Two directions at right angles to `forward` (a unit vector), to spread a missing shot round it. */
function across(forward: Vec3): [Vec3, Vec3] {
  const side = unit({ x: -forward.z, y: 0, z: forward.x });
  return [side, cross(side, forward)];
}

/**
 * The Police Officers: out of the police cars of the Pursuit that stop near the Player, they run at the Player to catch
 * them and, from two stars, shoot at them; the Player's Fists, Firearms and Ramming knock them down as they do
 * Pedestrians, and their Firearm falls from their hand there (`disarmed`). The SWAT, out of a SWAT van, are as they
 * are, but armoured and better shots; the Soldiers, out of an army truck, as the SWAT, but with rifles that fire
 * bursts. `random` decides their shots.
 */
export function createOfficers(
  world: RAPIER.World,
  { random = seededRandom(SEED), disarmed = () => {}, bases = [] }: { random?: () => number; disarmed?: Disarmed; bases?: readonly MilitaryBase[] } = {},
) {
  const controller = world.createCharacterController(CONTROLLER_SKIN);
  controller.enableSnapToGround(0.3);
  controller.enableAutostep(0.35, 0.2, false);
  const shape = new RAPIER.Capsule(PEDESTRIAN_SHAPE.halfHeight, PEDESTRIAN_SHAPE.radius);
  const officers: Officer[] = [];
  let nextId = 1;
  /** Whether any of them saw the Player this step. */
  let seen = false;
  /** The Military Bases' sentries, each with how long until one stands there again after they were knocked down (s; 0, now). */
  const sentries = bases.flatMap((base) => base.sentries.map((sentry) => ({ base, sentry, relief: 0 })));
  /** How long the Player has been near each base (s; none yet, or gone: 0). */
  const nearFor = new Map<MilitaryBase, number>();
  /** The bases whose garrison is after the Player, and how long each has been (s). */
  const alarmed = new Map<MilitaryBase, number>();
  const alarmBase = (base: MilitaryBase) => void (alarmed.has(base) || alarmed.set(base, 0));

  const feetOf = (officer: Officer): Vec3 => {
    if (officer.ragdoll) {
      const hips = officer.ragdoll.hips();
      return { x: hips.x, y: hips.y - HIPS_LYING, z: hips.z };
    }
    const centre = officer.body.translation();
    return { x: centre.x, y: centre.y - PEDESTRIAN_SHAPE.feetToCentre, z: centre.z };
  };
  const up = (officer: Officer) => officer.down === undefined;

  /** Where the ground is under `point` (its height), looking past people and Vehicles; none within reach, undefined. */
  const groundUnder = (point: Vec3, reach: number) => {
    const ray = new RAPIER.Ray(point, { x: 0, y: -1, z: 0 });
    const flags = RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS;
    const hit = world.castRay(ray, reach, true, flags, PAST_PEOPLE);
    return hit ? point.y - hit.timeOfImpact : undefined;
  };

  /**
   * An officer of `car` comes to stand on the ground under `at` (within `drop` below it), facing `facing`, if there is
   * room for them there; they get back in at `exit` (from the car's middle). A garrison's (`guard`) comes out of no car.
   * Whether they could.
   */
  const standAt = (car: Pick<PatrolCar, 'id' | 'crew'>, at: Vec3, drop: number, exit: Vec3, facing: number, post?: Post, guard?: Officer['guard']) => {
    const ground = groundUnder(at, drop);
    if (ground === undefined) return false;
    const feet = { x: at.x, y: ground, z: at.z };
    const centre = { x: feet.x, y: feet.y + PEDESTRIAN_SHAPE.feetToCentre + 0.05, z: feet.z };
    if (world.intersectionWithShape(centre, { x: 0, y: 0, z: 0, w: 1 }, shape, undefined, PAST_LIMBS)) return false;
    // Clear of the others too (one out this step is not in the world's queries yet).
    if (officers.some((other) => up(other) && groundDistance(feetOf(other), feet) < PEDESTRIAN_SHAPE.radius * 2 + 0.2)) return false;
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(centre.x, centre.y, centre.z));
    const collider = world.createCollider(
      RAPIER.ColliderDesc.capsule(PEDESTRIAN_SHAPE.halfHeight, PEDESTRIAN_SHAPE.radius).setCollisionGroups(WALKER_GROUPS),
      body,
    );
    officers.push({
      id: nextId++,
      car: car.id,
      exit,
      ...(post && { post }),
      ...(guard && { guard }),
      force: guard ? 'army' : car.crew ? CREWS[car.crew].force : 'police',
      body,
      collider,
      facing,
      fall: 0,
      grounded: false,
      speed: 0,
      health: PEDESTRIAN_HEALTH,
      reeling: 0,
      shove: { x: 0, z: 0 },
      doing: post || guard ? 'standing' : 'running',
      seeing: 0,
      cooldown: 0,
      burst: 0,
      gap: 0,
      heldUp: 0,
      detour: { side: 1, left: 0 },
    });
    return true;
  };

  /**
   * An officer gets out of `car` by the door on `side` (or, shut that way, the other door, or behind it), facing
   * `towards`; one of a SWAT van's or an army truck's, by its rear (or, shut, by its sides).
   */
  const getOut = (car: PatrolCar, side: number, towards: Vec3) => {
    const { halfWidth, halfLength } = car.body.type;
    const beside = halfWidth + DOOR.out;
    const spots: Vec3[] =
      car.crew
        ? [
            { x: DOOR.rear, y: 0, z: halfLength + DOOR.out },
            { x: -DOOR.rear, y: 0, z: halfLength + DOOR.out },
            { x: side * beside, y: 0, z: halfLength / 2 },
            { x: -side * beside, y: 0, z: halfLength / 2 },
            { x: side * beside, y: 0, z: -DOOR.ahead },
            { x: -side * beside, y: 0, z: -DOOR.ahead },
          ]
        : [
            { x: side * beside, y: 0, z: -DOOR.ahead },
            { x: -side * beside, y: 0, z: -DOOR.ahead },
            { x: 0, y: 0, z: halfLength + DOOR.out },
          ];
    return spots.some((spot) => {
      const door = car.body.toWorld(spot);
      return standAt(car, door, DOOR.drop, spot, Math.atan2(-(towards.x - door.x), -(towards.z - door.z)));
    });
  };

  /** `car`'s officer takes up their `post` at a Roadblock; they get back in by the door on the side of the car they stand. */
  const takeUp = (car: PatrolCar, post: Post) => {
    const middle = car.body.toWorld({ x: 0, y: 0, z: 0 });
    const right = car.body.toWorld({ x: 1, y: 0, z: 0 });
    const side = (post.at.x - middle.x) * (right.x - middle.x) + (post.at.z - middle.z) * (right.z - middle.z) >= 0 ? 1 : -1;
    const exit = { x: side * (car.body.type.halfWidth + DOOR.out), y: 0, z: -DOOR.ahead };
    return standAt(car, { ...post.at, y: post.at.y + 1 }, DOOR.drop, exit, post.facing, post);
  };
  /** The Roadblocks' cars whose officer has been put at their post (or had no room for it). */
  const manned = new Set<number>();
  /** The cars Burning, whose crew have all jumped out (as many as had room). */
  const bailedOut = new Set<number>();
  /** How many of each SWAT van's (or army truck's) crew have been knocked down, of how many. */
  const downed = new Map<number, { count: number; of: number }>();

  const go = (officer: Officer) => {
    officer.ragdoll?.remove();
    world.removeRigidBody(officer.body);
    officers.splice(officers.indexOf(officer), 1);
  };

  /** Moves `officer` along at `wanted` (m/s over the ground), as pushed and as gravity has them. */
  const move = (officer: Officer, wanted: { x: number; z: number }) => {
    officer.fall = officer.grounded ? 0 : officer.fall + GRAVITY * STEP_SECONDS;
    const { shove } = officer;
    controller.computeColliderMovement(
      officer.collider,
      { x: (wanted.x + shove.x) * STEP_SECONDS, y: officer.fall * STEP_SECONDS, z: (wanted.z + shove.z) * STEP_SECONDS },
      undefined,
      PAST_LIMBS,
    );
    const settled = Math.exp(-HIT.settle * STEP_SECONDS);
    shove.x *= settled;
    shove.z *= settled;
    const moved = controller.computedMovement();
    officer.grounded = controller.computedGrounded();
    const centre = officer.body.translation();
    officer.body.setNextKinematicTranslation({ x: centre.x + moved.x, y: centre.y + moved.y, z: centre.z + moved.z });
    officer.speed = Math.hypot(moved.x, moved.z) / STEP_SECONDS;
  };

  /** Turns `officer` towards `point`, at most `rate` rad/s; how far they still face from it (rad). */
  const turnTo = (officer: Officer, point: Vec3, rate: number) => {
    const feet = feetOf(officer);
    const towards = Math.atan2(-(point.x - feet.x), -(point.z - feet.z));
    const most = rate * STEP_SECONDS;
    officer.facing = angleBetween(0, officer.facing + clamp(angleBetween(officer.facing, towards), -most, most));
    return Math.abs(angleBetween(officer.facing, towards));
  };

  /** Others (`others`, at their feet) in the way from `feet` along `heading`, within reach ahead: whether to step aside. */
  const someoneAhead = (feet: Vec3, heading: { x: number; z: number }, others: readonly Vec3[]) =>
    others.some((other) => {
      const dx = other.x - feet.x;
      const dz = other.z - feet.z;
      const forward = dx * heading.x + dz * heading.z;
      if (forward <= 0.05 || forward > WALKING.ahead) return false;
      return Math.abs(dx * -heading.z + dz * heading.x) < PEDESTRIAN_SHAPE.radius * 2 + 0.25;
    });

  /**
   * Runs `officer` towards `to`, `left` metres short of where they stop (none left: they stand), stepping round others
   * in their way and going round what holds them up; at `speed`. Whether they are there.
   */
  const runTo = (officer: Officer, to: Vec3, left: number, others: readonly Vec3[], speed = OFFICERS.speed) => {
    const feet = feetOf(officer);
    const dx = to.x - feet.x;
    const dz = to.z - feet.z;
    const length = Math.hypot(dx, dz);
    if (left <= ARRIVING.there || length < 1e-3) {
      move(officer, { x: 0, z: 0 });
      officer.heldUp = 0;
      return true;
    }
    let heading = { x: dx / length, z: dz / length };
    const aside =
      officer.detour.left > 0
        ? officer.detour.side * Math.tan(HELD_UP.angle)
        : someoneAhead(feet, heading, others.filter((other) => other.x !== feet.x || other.z !== feet.z))
          ? WALKING.aside
          : 0;
    officer.detour.left = Math.max(0, officer.detour.left - STEP_SECONDS);
    // Right of the heading: (-z, x).
    const x = heading.x - heading.z * aside;
    const z = heading.z + heading.x * aside;
    heading = { x: x / Math.hypot(x, z), z: z / Math.hypot(x, z) };
    // As fast as they run, but no further than they have left to go (and not so slow they get nowhere).
    const pace = Math.min(speed, Math.max(ARRIVING.slowest, left / STEP_SECONDS));
    move(officer, { x: heading.x * pace, z: heading.z * pace });
    const most = WALKING.turn * STEP_SECONDS;
    officer.facing = angleBetween(0, officer.facing + clamp(angleBetween(officer.facing, Math.atan2(-heading.x, -heading.z)), -most, most));
    // Held up (a wall, a car, a crowd): after a while, round it.
    officer.heldUp = officer.speed < pace * 0.3 ? officer.heldUp + STEP_SECONDS : 0;
    if (officer.heldUp > HELD_UP.seconds) {
      officer.heldUp = 0;
      officer.detour = { side: random() < 0.5 ? -1 : 1, left: HELD_UP.detour };
    }
    return false;
  };

  /** Whether nothing solid is between `from` and the Player's chest: people and the Vehicle the Player is in aside. */
  const open = (from: Vec3, suspect: Suspect) => {
    const length = distance(from, suspect.chest);
    const direction = unit({ x: suspect.chest.x - from.x, y: suspect.chest.y - from.y, z: suspect.chest.z - from.z });
    const ray = new RAPIER.Ray(from, direction);
    return world.castRay(ray, length, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, PAST_PEOPLE, undefined, suspect.vehicle?.chassis) === null;
  };

  /** Whether `officer` sees the Player's chest from their eyes, within `within` (m). */
  const sees = (officer: Officer, suspect: Suspect, within: number) => {
    const feet = feetOf(officer);
    const eye = { x: feet.x, y: feet.y + EYE_HEIGHT, z: feet.z };
    return distance(eye, suspect.chest) <= within && open(eye, suspect);
  };

  /** Where the muzzle of `officer`'s Pistol is, aiming the way `facing`. */
  const muzzleOf = (officer: Officer, facing: number): Vec3 => {
    const feet = feetOf(officer);
    const ahead = { x: -Math.sin(facing), z: -Math.cos(facing) };
    const muzzle = officer.force === 'army' ? RIFLE_MUZZLE : MUZZLE;
    // Right of the way they face: (-z, x).
    return {
      x: feet.x + ahead.x * muzzle.ahead - ahead.z * muzzle.right,
      y: feet.y + muzzle.up,
      z: feet.z + ahead.z * muzzle.ahead + ahead.x * muzzle.right,
    };
  };

  /** Whether `officer` has a clear shot at the Player: from where their muzzle is when they aim at them. */
  const clearShot = (officer: Officer, suspect: Suspect) => {
    const feet = feetOf(officer);
    return open(muzzleOf(officer, Math.atan2(-(suspect.position.x - feet.x), -(suspect.position.z - feet.z))), suspect);
  };

  /**
   * `officer` fires at the Player: a hit (as likely as officerAccuracy has it) takes its Damage from them (`hurt`); a miss
   * flies by them a little off (over their own `car`, beside them), on to whatever is behind them, wearing down a
   * Vehicle it strikes as a bullet of their Firearm would. Either way it is heard and seen.
   */
  const fire = (officer: Officer, suspect: Suspect, car: VehicleBody | undefined, hurt: (damage: number) => void, tick: number, emit: (event: GameEvent) => void) => {
    const feet = feetOf(officer);
    const from = muzzleOf(officer, officer.facing);
    const toChest = { x: suspect.chest.x - from.x, y: suspect.chest.y - from.y, z: suspect.chest.z - from.z };
    const forward = unit(toChest);
    const weapon = WEAPONS[officer.force];
    if (random() < accuracy(weapon, groundDistance(feet, suspect.position), suspect.fast)) {
      emit({ type: 'officer-shot', tick, officer: officer.id, from, direction: forward, hit: true, impact: { point: { ...suspect.chest }, normal: { x: -forward.x, y: -forward.y, z: -forward.z } } });
      hurt(weapon.damage);
      return;
    }
    const [side, upwards] = across(forward);
    const angle = random() * Math.PI * 2;
    const off = MISS.least + random() * (MISS.most - MISS.least);
    const past = {
      x: suspect.chest.x + (side.x * Math.cos(angle) + upwards.x * Math.sin(angle)) * off,
      y: suspect.chest.y + (side.y * Math.cos(angle) + upwards.y * Math.sin(angle)) * off,
      z: suspect.chest.z + (side.z * Math.cos(angle) + upwards.z * Math.sin(angle)) * off,
    };
    const direction = unit({ x: past.x - from.x, y: past.y - from.y, z: past.z - from.z });
    const ray = new RAPIER.Ray(from, direction);
    const hit = world.castRayAndGetNormal(ray, BULLET_RANGE, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, PAST_PEOPLE, undefined, car?.chassis);
    const impact = hit && { point: along(from, direction, hit.timeOfImpact), normal: { ...hit.normal } };
    const vehicle = hit ? vehicleOf(hit.collider) : undefined;
    emit({ type: 'officer-shot', tick, officer: officer.id, from, direction, hit: false, ...(impact && { impact }), ...(vehicle && { vehicle: true }) });
    vehicle?.health.wear(FIREARMS[ARMED[officer.force].weapon].wear, false);
  };

  /**
   * Knocks `officer` down by `blow`: a Vehicle's throws them, limp; any other fells them where they stand. Their Firearm
   * falls to the ground where they stood.
   */
  const knockDown = (officer: Officer, blow: Blow, tick: number, emit: (event: GameEvent) => void) => {
    const { push } = blow;
    const feet = feetOf(officer);
    const fallsTo = groundUnder({ ...feet, y: feet.y + DROP.above }, DROP.above + DROP.below) ?? feet.y;
    officer.health = 0;
    officer.down = 0;
    officer.reeling = 0;
    officer.shove = { x: 0, z: 0 };
    officer.speed = 0;
    officer.collider.setEnabled(false);
    if (officer.guard) {
      const { sentry } = officer.guard;
      const place = sentries.find((each) => each.sentry === sentry);
      if (place) place.relief = GARRISON.relief;
    } else if (officer.force !== 'police') {
      const crew = downed.get(officer.car) ?? { count: 0, of: officer.force === 'swat' ? CREWS.swat.most : CREWS.soldiers.most };
      downed.set(officer.car, { ...crew, count: crew.count + 1 });
    }
    if (blow.byVehicle) officer.ragdoll = throwLimp(world, feet, officer.facing, blow);
    else if (Math.hypot(push.x, push.z) > 0) officer.facing = Math.atan2(push.x, push.z);
    emit({ type: 'officer-knocked-down', tick, officer: officer.id, push: { ...push } });
    const { weapon, rounds } = ARMED[officer.force];
    disarmed(weapon, { x: feet.x, y: fallsTo, z: feet.z }, rounds, tick, emit);
  };

  const byCollider = (collider: RAPIER.Collider) => officers.find((officer) => officer.collider.handle === collider.handle && up(officer));
  const byId = (id: number) => officers.find((officer) => officer.id === id && up(officer));

  const hits: HittablePeople = {
    at: (collider) => byCollider(collider)?.id,
    strikePoint(id, from) {
      const officer = byId(id);
      if (!officer) return undefined;
      const feet = feetOf(officer);
      return { x: feet.x, y: clamp(from.y, feet.y + STRIKE_INSET, feet.y + PEDESTRIAN_SHAPE.height - STRIKE_INSET), z: feet.z };
    },
    damage(id, blow, tick, emit) {
      const officer = byId(id);
      if (!officer) return;
      officer.health -= blow.damage * ARMOUR[officer.force];
      if (officer.health <= 0) return knockDown(officer, blow, tick, emit);
      officer.reeling = HIT.reel;
      officer.shove = { x: blow.push.x * HIT.shove, z: blow.push.z * HIT.shove };
    },
  };

  /**
   * The garrisons, before a step at Wanted Level `level`: calm again once the Player is not wanted; those of a base the
   * Player is far from gone, those of one near on their beats, or put back there: in place of one knocked down, after a
   * while and out of the Player's sight.
   */
  const keepGarrisons = (level: number, onlooker: Onlooker) => {
    if (level === 0) alarmed.clear();
    for (const [base, since] of alarmed) alarmed.set(base, since + STEP_SECONDS);
    for (const base of bases) {
      if (distanceToArea(base.area, onlooker.feet) <= GARRISON.near) {
        nearFor.set(base, (nearFor.get(base) ?? 0) + STEP_SECONDS);
        continue;
      }
      nearFor.delete(base);
      alarmed.delete(base);
      for (const officer of [...officers]) if (officer.guard?.base === base) go(officer);
      for (const place of sentries) if (place.base === base) place.relief = 0;
    }
    for (const place of sentries) {
      const { base, sentry } = place;
      if (distanceToArea(base.area, onlooker.feet) > GARRISON.near) continue;
      if (officers.some((officer) => officer.guard?.sentry === sentry && up(officer))) continue;
      const at = sentry.beat[0]!;
      if (place.relief > 0) {
        if (level === 0) place.relief = Math.max(0, place.relief - STEP_SECONDS);
        continue;
      }
      // Nobody else appears before the Player's eyes.
      const mustering = nearFor.get(base)! <= GARRISON.muster;
      if (!mustering && !outOfSight(world, at, onlooker, EYE_HEIGHT)) continue;
      standAt({ id: 0 }, { ...at, y: at.y + 1 }, DOOR.drop, { x: 0, y: 0, z: 0 }, sentry.facing, undefined, { base, sentry, next: 0, wait: random() * GARRISON.pause, away: 0 });
    }
  };

  /** One of a garrison all calm: on their post, or along their beat; from off it, back to it first. */
  const walkBeat = (officer: Officer, guard: NonNullable<Officer['guard']>, onlooker: Onlooker, everyone: readonly Vec3[]) => {
    const { beat, facing } = guard.sentry;
    const feet = feetOf(officer);
    const to = beat[guard.next]!;
    // Too long on the way (something it cannot get round between them): put there, unseen.
    const longest = beat.length > 1 ? groundDistance(beat[0]!, beat.at(-1)!) / WALKING.speed : 0;
    guard.away = groundDistance(feet, to) > ARRIVING.there ? guard.away + STEP_SECONDS : 0;
    if (guard.away > GARRISON.lost + longest * 2 && outOfSight(world, feet, onlooker, EYE_HEIGHT, officer.body) && outOfSight(world, to, onlooker, EYE_HEIGHT)) {
      go(officer);
      return;
    }
    if (!runTo(officer, to, groundDistance(feet, to), everyone, WALKING.speed)) {
      officer.doing = 'patrolling';
      return;
    }
    officer.doing = 'standing';
    if (beat.length === 1) turnTo(officer, { x: feet.x - Math.sin(facing), y: feet.y, z: feet.z - Math.cos(facing) }, WALKING.turn);
    guard.wait -= STEP_SECONDS;
    if (guard.wait > 0 || beat.length === 1) return;
    guard.wait = GARRISON.pause;
    guard.next = (guard.next + 1) % beat.length;
    guard.away = 0;
  };

  return {
    ...hits,

    /** The Player has harmed the garrison of the base `at` is in or by, or taken or blown up its Vehicle: it is after them. */
    alarm(at: Vec3) {
      for (const base of bases) if (inArea(base.area, at, GARRISON.leash)) alarmBase(base);
    },
    /** The Player has harmed officer `id`: one of a garrison alarms the rest. */
    harmed(id: number) {
      const guard = officers.find((officer) => officer.id === id)?.guard;
      if (guard) alarmBase(guard.base);
    },
    /** Whether any garrison is after the Player. */
    alarmed: () => alarmed.size > 0,

    /** Whether `car`'s officers are out and up (not lying knocked down): it waits for them. */
    waiting: (car: number) => officers.some((officer) => officer.car === car && up(officer)),

    /** Whether all of SWAT van (or army truck) `car`'s crew have been knocked down. */
    spent: (car: number) => {
      const crew = downed.get(car);
      return crew !== undefined && crew.count >= crew.of;
    },

    /** Whether any of them saw the Player this step. */
    seesPlayer: () => seen,

    /**
     * Whether one of them, up and after the Player, stands within `within` (m) of any of `points` (over the ground) at
     * its height: no further below their feet, nor above their head, than LEVEL_GAP (so not on a Parking Garage's
     * storey over or under it, nor down below a roof it is on).
     */
    standingBy: (points: readonly Vec3[], within: number) =>
      officers.some((officer) => {
        if (!up(officer) || officer.doing === 'returning' || officer.reeling > 0) return false;
        if (officer.guard && !alarmed.has(officer.guard.base)) return false;
        const feet = feetOf(officer);
        return points.some(
          (point) =>
            groundDistance(feet, point) <= within &&
            point.y >= feet.y - LEVEL_GAP &&
            point.y <= feet.y + PEDESTRIAN_SHAPE.height + LEVEL_GAP,
        );
      }),

    /** Where the feet of those up and about are: others keep out of their way. */
    feet: () => officers.filter(up).map(feetOf),

    /** Whether all of `car`'s officers up and about are out of the Player's sight (`onlooker`'s). */
    crewUnseen: (car: number, onlooker: Onlooker) =>
      officers.every((officer) => officer.car !== car || !up(officer) || outOfSight(world, feetOf(officer), onlooker, EYE_HEIGHT, officer.body)),

    /**
     * One step, before the world's, at Wanted Level `level`: those lying long enough (or out of the Player's sight) go;
     * out of each of the `cars` standing still near the Player get up to two, and out of one Burning all its crew at
     * once; each runs at the Player (`suspect`) and, from two stars, shoots at them when they see them near enough
     * (`hurt` takes a hit's Damage from them); no longer after them, back to their car (with none, gone once out of
     * sight). `others` are the people to step round (Pedestrians).
     */
    step(
      level: number,
      suspect: Suspect,
      onlooker: Onlooker,
      cars: readonly PatrolCar[],
      others: readonly Vec3[],
      hurt: (damage: number) => void,
      tick: number,
      emit: (event: GameEvent) => void,
    ) {
      for (const officer of [...officers]) {
        if (up(officer)) continue;
        officer.down! += STEP_SECONDS;
        officer.ragdoll?.step(STEP_SECONDS);
        const feet = feetOf(officer);
        const forgotten = groundDistance(feet, onlooker.feet) >= HIT.outOfSight && outOfSight(world, feet, onlooker, LYING_HEIGHT, officer.body);
        if (officer.down! >= HIT.lies || forgotten) go(officer);
      }

      keepGarrisons(level, onlooker);

      /** Those of the garrisons who shoot, short of five stars: the nearest few with a clear shot, once they are ready. */
      const shooting = new Set<Officer>();
      if (alarmed.size > 0 && level < SOLDIERS.from) {
        const ready = officers
          .filter((officer) => officer.guard && up(officer) && (alarmed.get(officer.guard.base) ?? 0) >= GARRISON.ready)
          .map((officer) => ({ officer, off: groundDistance(feetOf(officer), suspect.position) }))
          .filter(({ off }) => off <= SOLDIER_RIFLE.range)
          .sort((a, b) => a.off - b.off);
        for (const { officer } of ready) {
          if (shooting.size === GARRISON.shooting) break;
          if (sees(officer, suspect, OFFICERS.sight) && clearShot(officer, suspect)) shooting.add(officer);
        }
      }
      const byCar = new Map(cars.map((car) => [car.id, car]));
      for (const id of manned) if (!byCar.has(id)) manned.delete(id);
      for (const id of downed.keys()) if (!byCar.has(id)) downed.delete(id);
      for (const id of bailedOut) if (!byCar.has(id)) bailedOut.delete(id);
      /** Room for more Police Officers (the SWAT and the Soldiers are as many as their van or truck holds). */
      const room = () => officers.filter((officer) => officer.force === 'police').length < OFFICERS.most;
      /**
       * Those of `car`'s crew still in it get out: a police car's two again and again, those lying knocked down
       * counted; a SWAT van's or an army truck's four but once.
       */
      const crewOut = (car: PatrolCar) => {
        const crewed = car.crew && CREWS[car.crew];
        const out = officers.filter((officer) => officer.car === car.id && (crewed ? up(officer) : true)).length;
        let crew = out + (crewed ? (downed.get(car.id)?.count ?? 0) : 0);
        const most = crewed ? crewed.most : OFFICERS.perCar;
        while (crew < most && (crewed || room()) && getOut(car, crew % 2 === 0 ? -1 : 1, suspect.position)) crew++;
      };
      for (const car of cars) {
        // A Roadblock's officer is at their post from when it appears.
        if (car.post) {
          if (level > 0 && !manned.has(car.id) && !car.leaving && room()) takeUp(car, car.post);
          manned.add(car.id);
          continue;
        }
        // Out of one Burning (or blown up) they all jump out at once, as many as are still in it; then it is empty.
        if (car.burning) {
          if (!bailedOut.has(car.id)) crewOut(car);
          bailedOut.add(car.id);
          continue;
        }
        if (level === 0 || car.leaving || car.body.flipped() || Math.abs(car.body.speed()) >= OFFICERS.still) continue;
        const crewed = car.crew && CREWS[car.crew];
        if (groundDistance(car.body.position(), suspect.position) > (crewed ? crewed.getOut : OFFICERS.getOut)) continue;
        crewOut(car);
      }

      const everyone = [...others, ...officers.filter(up).map(feetOf)];
      seen = false;
      for (const officer of [...officers]) {
        if (!up(officer)) continue;
        const shove = pushedBy(world, officer.body.translation());
        if (shove) officer.shove = shove;
        const feet = feetOf(officer);
        const { guard } = officer;
        /** One of a garrison after the Player, who is no further off than they go. */
        const hunting = guard !== undefined && level > 0 && alarmed.has(guard.base) && inArea(guard.base.area, suspect.position, GARRISON.leash);
        if (guard && !hunting) {
          officer.seeing = officer.burst = 0;
          officer.cooldown = Math.max(0, officer.cooldown - STEP_SECONDS);
          // Alarmed still, and seen: their Wanted Level does not fall away before the garrison's eyes.
          if (level > 0 && alarmed.has(guard.base) && sees(officer, suspect, OFFICERS.sight)) seen = true;
          if (officer.reeling > 0) {
            officer.reeling -= STEP_SECONDS;
            move(officer, { x: 0, z: 0 });
          } else walkBeat(officer, guard, onlooker, everyone);
          continue;
        }
        if (guard) guard.away = 0;
        const car = guard ? undefined : byCar.get(officer.car);
        if (car?.burning) officer.stranded = true;
        /** The car they get back into: none for those stranded, its Wreck still there or not. */
        const home = officer.stranded ? undefined : car;
        // At a Roadblock they hold their post, the Player near or far.
        const post = car && !car.leaving ? officer.post : undefined;
        // No longer after the Player: back to their car (or, unseen, gone). Their car gone (a Roadblock taken down), they
        // are gone with it, unless stranded: then they hunt on.
        const carGone = !guard && !car && !officer.stranded;
        if (level === 0 || carGone || car?.leaving || (!post && !guard && groundDistance(feet, suspect.position) > OFFICERS.back)) officer.doing = 'returning';
        else if (officer.doing === 'returning' || officer.doing === 'patrolling') officer.doing = post ? 'standing' : 'running';
        const returning = officer.doing === 'returning';
        if (returning && (carGone || outOfSight(world, feet, onlooker, EYE_HEIGHT, officer.body))) {
          go(officer);
          continue;
        }

        const seeing = !returning && sees(officer, suspect, OFFICERS.sight);
        if (seeing) seen = true;
        officer.seeing = seeing ? officer.seeing + STEP_SECONDS : 0;
        officer.cooldown = Math.max(0, officer.cooldown - STEP_SECONDS);
        if (officer.reeling > 0) {
          officer.reeling -= STEP_SECONDS;
          officer.burst = 0;
          move(officer, { x: 0, z: 0 });
          continue;
        }
        if (returning) {
          // With no car to get back into, they stand where they are until the Player looks away.
          if (!home) {
            move(officer, { x: 0, z: 0 });
            continue;
          }
          const door = home.body.toWorld(officer.exit);
          if (runTo(officer, door, groundDistance(feet, door) - OFFICERS.door, everyone)) go(officer);
          continue;
        }
        // From two stars, seeing the Player near enough, with a clear shot at them, they stand and shoot (a Soldier in
        // bursts, the rest of one a round every `gap`).
        const weapon = WEAPONS[officer.force];
        if ((guard && level < SOLDIERS.from ? shooting.has(officer) : level >= weapon.from) && seeing && groundDistance(feet, suspect.position) <= weapon.range && clearShot(officer, suspect)) {
          officer.doing = 'aiming';
          move(officer, { x: 0, z: 0 });
          const off = turnTo(officer, suspect.position, AIM.turn);
          officer.gap -= STEP_SECONDS;
          if (officer.burst > 0) {
            if (officer.gap <= 0) {
              fire(officer, suspect, car?.body, hurt, tick, emit);
              officer.burst--;
              officer.gap = weapon.gap;
            }
          } else if (officer.seeing >= weapon.reaction && officer.cooldown <= 0 && off <= AIM.facing) {
            fire(officer, suspect, car?.body, hurt, tick, emit);
            officer.burst = guard && level < SOLDIERS.from ? 0 : weapon.burst - 1;
            officer.gap = weapon.gap;
            officer.cooldown = weapon.every;
          }
          continue;
        }
        // Not shooting: a burst begun is broken off.
        officer.burst = 0;
        // At their post (back to it, if pushed off it), facing the way the Player comes.
        if (post) {
          if (runTo(officer, post.at, groundDistance(feet, post.at), everyone)) {
            officer.doing = 'standing';
            turnTo(officer, { x: feet.x - Math.sin(post.facing), y: feet.y, z: feet.z - Math.cos(post.facing) }, WALKING.turn);
          } else officer.doing = 'running';
          continue;
        }
        // Otherwise up to the Player (or the Vehicle they are in), to catch them.
        const gap = suspect.vehicle ? suspect.vehicle.distanceTo(feet) : groundDistance(feet, suspect.position);
        if (runTo(officer, suspect.position, gap - OFFICERS.arrest, everyone)) {
          officer.doing = 'standing';
          turnTo(officer, suspect.position, WALKING.turn);
        } else officer.doing = 'running';
      }
    },

    snapshot(): OfficerSnapshot[] {
      return officers.map((officer) => ({
        id: officer.id,
        force: officer.force,
        position: feetOf(officer),
        facing: officer.facing,
        state: !up(officer) ? 'down' : officer.reeling > 0 ? 'reeling' : officer.doing,
        speed: officer.speed,
        ...(officer.ragdoll && { ragdoll: officer.ragdoll.pose() }),
      }));
    },
  };
}

export type Officers = ReturnType<typeof createOfficers>;
