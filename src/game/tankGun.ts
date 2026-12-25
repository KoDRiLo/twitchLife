import RAPIER from '@dimforge/rapier3d-compat';
import { angleBetween } from './angles';
import { PAST_LIMBS } from './collisionGroups';
import { along, distance, unit, type Vec3 } from './geometry';
import { STEP_SECONDS, type GameEvent, type LandmarkName, type Look } from './model';
import { clamp } from './numbers';
import type { VehicleBody } from './vehicle';

/**
 * The Tank's gun (m, s, rad, m/s): its turret turns towards the Player at `turn` rad/s. Seeing them within `range`,
 * nothing solid that stays put in between, for `reaction`, and facing them to within `facing`, it fires, once every
 * `every` at most: its shell flies at `speed` straight to where the Player was (their chest, along the line it saw them
 * by) and bursts there, a Blast; or at the first thing it touches on its way: the ground, a building, a Vehicle, the
 * Player, anyone. The turret turns about a point `up` over the hull's middle and `back` behind it, the gun's muzzle
 * `barrel` ahead of that.
 */
export const TANK_GUN = { range: 120, reaction: 1, every: 6, turn: 1.2, facing: 0.04, speed: 80, up: 0.65, back: 0.31, barrel: 5.5 };

/**
 * The gun of a Tank the Player drives (m, s, rad): the turret turns after their look at `turn` rad/s; what is in the
 * middle of the screen is what they aim at, seen from `sight` over the hull's middle, `range` off at most. Pressing
 * attack fires, once every `every` seconds at most, and the shell flies on the way the gun points until it touches
 * something (or `range` off) and bursts, a Blast of the Player's doing. The gun raises and lowers no steeper than
 * `steepest` (rise over run). Inside, bullets do the Player no harm, and a Blast only `blast` of what it would.
 */
export const PLAYER_TANK_GUN = { turn: 1.8, sight: 2.4, range: 220, every: 2.5, steepest: 0.5, blast: 0.25 };

/** A Tank the Player drives, as its gun knows it: its id (its parking Landmark), its body. */
export interface DrivenTank {
  id: LandmarkName;
  body: VehicleBody;
}

/** A Tank of the Pursuit, as its gun knows it. */
export interface GunTank {
  id: number;
  body: VehicleBody;
  /** It no longer hunts the Player: its turret turns back to its nose. */
  leaving: boolean;
}

/** The Player as the Tanks' guns look for them: their chest, which they fire at; their own body on foot, which hides nothing. */
export interface GunTarget {
  chest: Vec3;
  collider?: RAPIER.Collider;
}

/** A Tank's shell in flight. */
export interface ShellSnapshot {
  /** Its own number, never reused. */
  id: number;
  position: Vec3;
  /** The way it flies (a unit vector). */
  direction: Vec3;
}

interface Shell extends ShellSnapshot {
  /** The Tank that fired it: its chassis, which it never touches. */
  from: RAPIER.RigidBody;
  /** How far it is yet to fly to where it was fired at (m). */
  left: number;
  /** The Player fired it. */
  byPlayer: boolean;
}

/** The Tanks' guns, and their shells in flight. */
export function createTankGuns(world: RAPIER.World) {
  /** Each Tank's turret (rad from its nose), how long it has seen the Player on end, and how long until it may fire (s). */
  const turrets = new Map<number, { turret: number; seeing: number; reload: number }>();
  /** The parked Tanks' guns the Player has used: which way each turret was left facing, and how long until it may fire (s). */
  const driven = new Map<LandmarkName, { turret: number; reload: number }>();
  const shells: Shell[] = [];
  let lastShell = 0;

  /** Where `tank`'s turret turns about, in the world. */
  const pivotOf = (tank: Pick<GunTank, 'body'>) => tank.body.toWorld({ x: 0, y: TANK_GUN.up, z: TANK_GUN.back });

  /** Whether nothing solid that stays put is between `from` and the Player's chest, within the gun's range. */
  const sees = (from: Vec3, target: GunTarget) => {
    const length = distance(from, target.chest);
    if (length > TANK_GUN.range) return false;
    const ray = new RAPIER.Ray(from, unit({ x: target.chest.x - from.x, y: target.chest.y - from.y, z: target.chest.z - from.z }));
    const flags = RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS;
    return world.castRay(ray, length - 0.3, true, flags, PAST_LIMBS, target.collider) === null;
  };

  return {
    /** Which way `tank`'s turret faces, from its nose (rad; positive turns left). */
    turret: (tank: number) => turrets.get(tank)?.turret ?? 0,

    /** The same of the parked Tank `id`, as the Player left it. */
    drivenTurret: (id: LandmarkName) => driven.get(id)?.turret ?? 0,
    /** How far through reloading the gun of the parked Tank `id` is (0–1); null when it may fire. */
    reloading(id: LandmarkName) {
      const reload = driven.get(id)?.reload ?? 0;
      return reload > 0 ? 1 - reload / PLAYER_TANK_GUN.every : null;
    },
    /** Tank `id` stands on its Landmark again, its turret over its nose. */
    reset: (id: LandmarkName) => void driven.delete(id),

    /**
     * One step, before the others' (see `step`), of the Tank the Player drives, if they are in one: its turret turns
     * after `look`, and, `trigger` pulled, it fires as PLAYER_TANK_GUN has it. The guns of those left reload meanwhile.
     */
    drive(tank: DrivenTank | undefined, look: Look, trigger: boolean, tick: number, emit: (event: GameEvent) => void) {
      for (const gun of driven.values()) gun.reload = Math.max(0, gun.reload - STEP_SECONDS);
      if (!tank) return;
      const { turn, sight, range, every, steepest } = PLAYER_TANK_GUN;
      const gun = driven.get(tank.id) ?? { turret: 0, reload: 0 };
      driven.set(tank.id, gun);
      // What is in the middle of the screen: nearest along the look from over the turret.
      const centre = tank.body.position();
      const eye = { x: centre.x, y: centre.y + sight, z: centre.z };
      const forward = { x: -Math.sin(look.yaw) * Math.cos(look.pitch), y: Math.sin(look.pitch), z: -Math.cos(look.yaw) * Math.cos(look.pitch) };
      const seen = world.castRay(new RAPIER.Ray(eye, forward), range, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, tank.body.chassis);
      const aim = along(eye, forward, seen?.timeOfImpact ?? range);

      const pivot = pivotOf(tank);
      const heading = tank.body.heading();
      // Too near to turn the gun at, it follows the look alone.
      const near = Math.hypot(aim.x - pivot.x, aim.z - pivot.z) < TANK_GUN.barrel;
      const wanted = angleBetween(heading, near ? look.yaw : Math.atan2(-(aim.x - pivot.x), -(aim.z - pivot.z)));
      const most = turn * STEP_SECONDS;
      gun.turret = angleBetween(0, gun.turret + clamp(angleBetween(gun.turret, wanted), -most, most));
      if (!trigger || gun.reload > 0) return;

      // Out along the gun as it is turned now, raised to what is aimed at.
      const yaw = heading + gun.turret;
      const run = Math.max(TANK_GUN.barrel, Math.hypot(aim.x - pivot.x, aim.z - pivot.z));
      const direction = unit({ x: -Math.sin(yaw), y: clamp((aim.y - pivot.y) / run, -steepest, steepest), z: -Math.cos(yaw) });
      const muzzle = along(pivot, direction, TANK_GUN.barrel);
      // Its muzzle through a wall, the shell bursts on this side of it.
      const wall = world.castRay(new RAPIER.Ray(pivot, direction), TANK_GUN.barrel, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, tank.body.chassis);
      const from = wall ? along(pivot, direction, Math.max(0, wall.timeOfImpact - 0.2)) : muzzle;
      shells.push({ id: ++lastShell, position: from, direction, from: tank.body.chassis, left: range, byPlayer: true });
      gun.reload = every;
      emit({ type: 'tank-fired', tick, tank: tank.id, from: { ...muzzle }, direction: { ...direction } });
    },

    /**
     * One step, before the world's: each of `tanks` turns its turret towards the Player (`target`) and fires at them as
     * TANK_GUN has it; each shell flies on, and where it touches anything it bursts (`burst`, told whether the Player fired it).
     */
    step(tanks: readonly GunTank[], target: GunTarget | undefined, burst: (at: Vec3, byPlayer: boolean) => void, tick: number, emit: (event: GameEvent) => void) {
      for (const id of turrets.keys()) if (!tanks.some((tank) => tank.id === id)) turrets.delete(id);
      for (const tank of tanks) {
        const gun = turrets.get(tank.id) ?? { turret: 0, seeing: 0, reload: 0 };
        turrets.set(tank.id, gun);
        gun.reload = Math.max(0, gun.reload - STEP_SECONDS);
        const pivot = pivotOf(tank);
        const heading = tank.body.heading();
        const hunting = !tank.leaving && target !== undefined;
        const seeing = hunting && sees(pivot, target);
        gun.seeing = seeing ? gun.seeing + STEP_SECONDS : 0;
        // Towards the Player while it hunts them; back to its nose once it leaves.
        const wanted = hunting ? angleBetween(heading, Math.atan2(-(target.chest.x - pivot.x), -(target.chest.z - pivot.z))) : 0;
        const most = TANK_GUN.turn * STEP_SECONDS;
        gun.turret = angleBetween(0, gun.turret + clamp(angleBetween(gun.turret, wanted), -most, most));
        if (!seeing || gun.seeing < TANK_GUN.reaction || gun.reload > 0 || Math.abs(angleBetween(gun.turret, wanted)) > TANK_GUN.facing) continue;
        // Fire: from the muzzle, straight to where the Player is.
        const yaw = heading + gun.turret;
        const from = { x: pivot.x - Math.sin(yaw) * TANK_GUN.barrel, y: pivot.y, z: pivot.z - Math.cos(yaw) * TANK_GUN.barrel };
        const to = target.chest;
        const direction = unit({ x: to.x - from.x, y: to.y - from.y, z: to.z - from.z });
        shells.push({ id: ++lastShell, position: from, direction, from: tank.body.chassis, left: distance(from, to), byPlayer: false });
        gun.reload = TANK_GUN.every;
        emit({ type: 'tank-fired', tick, tank: tank.id, from: { ...from }, direction: { ...direction } });
      }

      for (const shell of [...shells]) {
        const step = Math.min(TANK_GUN.speed * STEP_SECONDS, shell.left);
        const ray = new RAPIER.Ray(shell.position, shell.direction);
        const hit = world.castRay(ray, step, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, shell.from);
        // Where it touched something (just short of it, not inside it), or where it was fired at.
        const at = hit ? along(shell.position, shell.direction, Math.max(0, hit.timeOfImpact - 0.05)) : along(shell.position, shell.direction, step);
        shell.position = at;
        shell.left -= step;
        if (!hit && shell.left > 1e-6) continue;
        shells.splice(shells.indexOf(shell), 1);
        burst(at, shell.byPlayer);
      }
    },

    /** The shells in flight. */
    shells: (): ShellSnapshot[] => shells.map(({ id, position, direction }) => ({ id, position: { ...position }, direction: { ...direction } })),
  };
}

export type TankGuns = ReturnType<typeof createTankGuns>;
