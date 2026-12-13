import RAPIER from '@dimforge/rapier3d-compat';
import { PAST_LIMBS } from './collisionGroups';
import { along, cross, scaled, unit, type Vec3 } from './geometry';
import { STEP_SECONDS, type GameEvent, type PistolSnapshot } from './model';
import { hitEvent, type Hittables } from './hits';

/** The Pistol's Ammo: how many rounds its magazine holds; what it has at the start, in the magazine and in reserve. */
export const AMMO = { capacity: 12, start: { magazine: 12, reserve: 12 } };
const CAPACITY = AMMO.capacity;
const RELOAD_SECONDS = 1.5;
/** Shortest time between shots. */
const FIRE_INTERVAL = 0.15;
const RANGE = 150;
/** The Damage a hit from the Player's Pistol does. */
export const PISTOL_DAMAGE = 34;
/** How hard (m/s) a bullet pushes what it breaks. */
const BULLET_PUSH = 3;
/** Largest angle (radians) a shot from the hip strays from where the Player looks. */
const HIP_SPREAD = 0.06;

/** Two directions at right angles to `forward`, to spread shots around it. */
function across(forward: Vec3): [Vec3, Vec3] {
  const side = unit({ x: -forward.z, y: 0, z: forward.x });
  return [side, cross(side, forward)];
}

/**
 * The Pistol: a 12-round magazine, Reloaded from the Ammo in reserve, on R or by itself when empty; with no Ammo left
 * at all it only clicks. It fires a ray that stops at the first thing in its way; from the hip, shots stray a little.
 */
export function createPistol(world: RAPIER.World, hittables: Hittables, random: () => number) {
  let magazine = AMMO.start.magazine;
  let reserve = AMMO.start.reserve;
  /** Seconds of the current Reload left; null when not reloading. */
  let reloadLeft: number | null = null;
  let cooldown = 0;

  const startReload = (tick: number, emit: (event: GameEvent) => void) => {
    if (reloadLeft !== null || magazine === CAPACITY || reserve === 0) return;
    reloadLeft = RELOAD_SECONDS;
    emit({ type: 'reload-started', tick });
  };

  return {
    /**
     * Pulls the trigger: fires from `from` along `forward` (unit), unless reloading or too soon after a shot; on an
     * empty magazine (its Reload cancelled by a Weapon switch) it starts the Reload instead, and with none in reserve
     * either it clicks.
     */
    fire(from: Vec3, forward: Vec3, aimed: boolean, tick: number, emit: (event: GameEvent) => void) {
      if (magazine === 0 && reserve === 0) return emit({ type: 'dry-fire', tick });
      if (magazine === 0) return startReload(tick, emit);
      if (reloadLeft !== null || cooldown > 0) return;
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

      const hit = world.castRayAndGetNormal(new RAPIER.Ray(from, direction), RANGE, true, undefined, PAST_LIMBS);
      const impact = hit && { point: along(from, direction, hit.timeOfImpact), normal: { ...hit.normal } };
      const struck = hit ? hittables.at(hit.collider) : undefined;
      emit({ type: 'shot', tick, from, direction, ...(impact && { impact }), ...struck });
      if (struck && impact) {
        emit(hitEvent(struck, { tick, weapon: 'pistol', ...impact, direction, knockback: false }));
        hittables.damage(struck, { damage: PISTOL_DAMAGE, push: scaled(direction, BULLET_PUSH) }, tick, emit);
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
      const moved = Math.min(CAPACITY - magazine, reserve);
      magazine += moved;
      reserve -= moved;
      emit({ type: 'reload-finished', tick });
    },

    /** Puts `rounds` of Ammo in the Pistol: what the magazine takes, the rest in reserve. */
    load(rounds: number) {
      reloadLeft = null;
      magazine = Math.min(CAPACITY, rounds);
      reserve = rounds - magazine;
    },

    /** Adds `rounds` of Ammo to the reserve. */
    addAmmo(rounds: number) {
      reserve += rounds;
    },

    /** Lost at Death: no Ammo left in it. */
    empty() {
      reloadLeft = null;
      magazine = 0;
      reserve = 0;
    },

    snapshot: (): PistolSnapshot => ({
      magazine,
      reserve,
      capacity: CAPACITY,
      reloading: reloadLeft === null ? null : 1 - reloadLeft / RELOAD_SECONDS,
    }),
  };
}
