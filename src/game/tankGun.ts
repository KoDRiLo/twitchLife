import RAPIER from '@dimforge/rapier3d-compat';
import { angleBetween } from './angles';
import { PAST_LIMBS } from './collisionGroups';
import { along, distance, unit, type Vec3 } from './geometry';
import { STEP_SECONDS, type GameEvent } from './model';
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
}

/** The Tanks' guns, and their shells in flight. */
export function createTankGuns(world: RAPIER.World) {
  /** Each Tank's turret (rad from its nose), how long it has seen the Player on end, and how long until it may fire (s). */
  const turrets = new Map<number, { turret: number; seeing: number; reload: number }>();
  const shells: Shell[] = [];
  let lastShell = 0;

  /** Where `tank`'s turret turns about, in the world. */
  const pivotOf = (tank: GunTank) => tank.body.toWorld({ x: 0, y: TANK_GUN.up, z: TANK_GUN.back });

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

    /**
     * One step, before the world's: each of `tanks` turns its turret towards the Player (`target`) and fires at them as
     * TANK_GUN has it; each shell flies on, and where it touches anything it bursts (`burst`).
     */
    step(tanks: readonly GunTank[], target: GunTarget | undefined, burst: (at: Vec3) => void, tick: number, emit: (event: GameEvent) => void) {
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
        shells.push({ id: ++lastShell, position: from, direction, from: tank.body.chassis, left: distance(from, to) });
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
        burst(at);
      }
    },

    /** The shells in flight. */
    shells: (): ShellSnapshot[] => shells.map(({ id, position, direction }) => ({ id, position: { ...position }, direction: { ...direction } })),
  };
}

export type TankGuns = ReturnType<typeof createTankGuns>;
