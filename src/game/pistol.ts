import RAPIER from '@dimforge/rapier3d-compat';
import type { Vec3 } from './geometry';
import { STEP_SECONDS, type GameEvent, type PistolSnapshot } from './model';
import type { TargetDummies } from './targetDummies';

const CAPACITY = 12;
const RELOAD_SECONDS = 1.5;
/** Shortest time between shots. */
const FIRE_INTERVAL = 0.15;
const RANGE = 150;
const DAMAGE = 34;
/** Largest angle (radians) a shot from the hip strays from where the Player looks. */
const HIP_SPREAD = 0.06;

const unit = (v: Vec3): Vec3 => {
  const length = Math.hypot(v.x, v.y, v.z);
  return { x: v.x / length, y: v.y / length, z: v.z / length };
};

/** Two directions at right angles to `forward`, to spread shots around it. */
function across(forward: Vec3): [Vec3, Vec3] {
  const side = unit({ x: -forward.z, y: 0, z: forward.x });
  const up = {
    x: side.y * forward.z - side.z * forward.y,
    y: side.z * forward.x - side.x * forward.z,
    z: side.x * forward.y - side.y * forward.x,
  };
  return [side, up];
}

/**
 * The Pistol: a 12-round magazine with unlimited reserve; Reloads on R or by itself when empty; fires a ray that stops
 * at the first thing in its way; from the hip, shots stray a little.
 */
export function createPistol(world: RAPIER.World, dummies: TargetDummies, random: () => number) {
  let magazine = CAPACITY;
  /** Seconds of the current Reload left; null when not reloading. */
  let reloadLeft: number | null = null;
  let cooldown = 0;

  const startReload = (tick: number, emit: (event: GameEvent) => void) => {
    if (reloadLeft !== null || magazine === CAPACITY) return;
    reloadLeft = RELOAD_SECONDS;
    emit({ type: 'reload-started', tick });
  };

  return {
    /** Pulls the trigger: fires from `from` along `forward` (unit), unless reloading, empty or too soon after a shot. */
    fire(from: Vec3, forward: Vec3, aimed: boolean, tick: number, emit: (event: GameEvent) => void) {
      if (reloadLeft !== null || magazine === 0 || cooldown > 0) return;
      let direction = forward;
      if (!aimed) {
        const [side, up] = across(forward);
        const angle = random() * Math.PI * 2;
        const stray = Math.tan(HIP_SPREAD * Math.sqrt(random()));
        direction = unit({
          x: forward.x + (side.x * Math.cos(angle) + up.x * Math.sin(angle)) * stray,
          y: forward.y + (side.y * Math.cos(angle) + up.y * Math.sin(angle)) * stray,
          z: forward.z + (side.z * Math.cos(angle) + up.z * Math.sin(angle)) * stray,
        });
      }

      const hit = world.castRayAndGetNormal(new RAPIER.Ray(from, direction), RANGE, true);
      const impact = hit && {
        point: {
          x: from.x + direction.x * hit.timeOfImpact,
          y: from.y + direction.y * hit.timeOfImpact,
          z: from.z + direction.z * hit.timeOfImpact,
        },
        normal: { ...hit.normal },
      };
      const target = hit ? dummies.at(hit.collider) : undefined;
      emit({ type: 'shot', tick, from, direction, ...(impact && { impact }), ...(target && { target }) });
      if (target && impact) {
        emit({ type: 'target-hit', tick, target, weapon: 'pistol', ...impact, direction, knockback: false });
        dummies.damage(target, DAMAGE, tick, emit);
      }

      magazine--;
      cooldown = FIRE_INTERVAL;
      if (magazine === 0) startReload(tick, emit);
    },

    /** R: starts a Reload if the magazine is not full. */
    reload: startReload,

    /** Drops a Reload in progress (e.g. on a Weapon switch); the magazine stays as it was. */
    cancelReload() {
      reloadLeft = null;
    },

    step(tick: number, emit: (event: GameEvent) => void) {
      cooldown = Math.max(0, cooldown - STEP_SECONDS);
      if (reloadLeft === null) return;
      reloadLeft -= STEP_SECONDS;
      if (reloadLeft > 0) return;
      reloadLeft = null;
      magazine = CAPACITY;
      emit({ type: 'reload-finished', tick });
    },

    snapshot: (): PistolSnapshot => ({
      magazine,
      capacity: CAPACITY,
      reloading: reloadLeft === null ? null : 1 - reloadLeft / RELOAD_SECONDS,
    }),
  };
}
