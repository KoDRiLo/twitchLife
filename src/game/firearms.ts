import RAPIER from '@dimforge/rapier3d-compat';
import { PAST_LIMBS } from './collisionGroups';
import { along, cross, scaled, unit, type Vec3 } from './geometry';
import { STEP_SECONDS, type Firearm, type FirearmSnapshot, type GameEvent } from './model';
import { hitEvent, type Hittables, type Struck } from './hits';
import { vehicleOf } from './vehicle';

/**
 * How a Firearm shoots (m, s, rad): its magazine holds `capacity` rounds, a Reload takes `reload`; shots come no closer
 * than `interval` apart, one a trigger pull or, `automatic`, for as long as it is held; each shot is `pellets` bullets
 * (a Shotgun's many), each doing `damage` to what it hits, as far off as `range`, pushing what it breaks at `push` m/s;
 * each wears `wear` of Health off a Vehicle it strikes. Bullets stray from where the Player looks by up to `hip` from
 * the hip, or `aimed` aiming.
 */
export interface FirearmSpec {
  capacity: number;
  reload: number;
  interval: number;
  automatic: boolean;
  pellets: number;
  damage: number;
  range: number;
  push: number;
  wear: number;
  spread: { hip: number; aimed: number };
}

/**
 * The Firearms. The Pistol: 12 rounds, a shot a pull, dead on aimed. The Shotgun: 6 shells of 8 pellets each, slow and
 * close, a blast at hand enough to knock down a Pedestrian. The SMG: 30 rounds as fast as it is held, light and loose.
 * The Rifle: 30 rounds as it is held, hard, far and straight. A car (100 of Health) is Burning after about two of the
 * Pistol's magazines, one of the SMG's or the Rifle's, or two or three Shotgun shells at hand.
 */
export const FIREARMS: Record<Firearm, FirearmSpec> = {
  pistol: { capacity: 12, reload: 1.5, interval: 0.15, automatic: false, pellets: 1, damage: 34, range: 150, push: 3, wear: 4.2, spread: { hip: 0.06, aimed: 0 } },
  shotgun: { capacity: 6, reload: 2.4, interval: 0.85, automatic: false, pellets: 8, damage: 12, range: 40, push: 2, wear: 5, spread: { hip: 0.1, aimed: 0.06 } },
  smg: { capacity: 30, reload: 1.8, interval: 0.08, automatic: true, pellets: 1, damage: 18, range: 100, push: 2, wear: 3.4, spread: { hip: 0.09, aimed: 0.025 } },
  rifle: { capacity: 30, reload: 2, interval: 0.12, automatic: true, pellets: 1, damage: 36, range: 200, push: 3, wear: 4.2, spread: { hip: 0.07, aimed: 0.008 } },
};

/** The Pistol's Ammo: how many rounds its magazine holds; what it has at the start, in the magazine and in reserve. */
export const AMMO = { capacity: FIREARMS.pistol.capacity, start: { magazine: 12, reserve: 12 } };
/** The Damage a hit from the Player's Pistol does. */
export const PISTOL_DAMAGE = FIREARMS.pistol.damage;

/** Two directions at right angles to `forward`, to spread shots around it. */
function across(forward: Vec3): [Vec3, Vec3] {
  const side = unit({ x: -forward.z, y: 0, z: forward.x });
  return [side, cross(side, forward)];
}

/**
 * A Firearm of `kind`: its magazine, Reloaded from the Ammo in reserve, on R or by itself when empty; with no Ammo left
 * at all it is spent, and the Player no longer has it. Each bullet is a ray that stops at the first thing in its way, straying as FIREARMS has it
 * (`random` decides how). It starts empty, as one the Player does not have.
 */
export function createFirearm(kind: Firearm, world: RAPIER.World, hittables: Hittables, random: () => number) {
  const spec = FIREARMS[kind];
  let magazine = 0;
  let reserve = 0;
  /** Seconds of the current Reload left; null when not reloading. */
  let reloadLeft: number | null = null;
  let cooldown = 0;

  const startReload = (tick: number, emit: (event: GameEvent) => void) => {
    if (reloadLeft !== null || magazine === spec.capacity || reserve === 0) return;
    reloadLeft = spec.reload;
    emit({ type: 'reload-started', tick, weapon: kind });
  };

  /** `forward` (unit) strayed at random by up to `spread` (rad). */
  const stray = (forward: Vec3, spread: number) => {
    if (spread === 0) return forward;
    const [side, up] = across(forward);
    const angle = random() * Math.PI * 2;
    const off = Math.tan(spread * Math.sqrt(random()));
    return unit({
      x: forward.x + (side.x * Math.cos(angle) + up.x * Math.sin(angle)) * off,
      y: forward.y + (side.y * Math.cos(angle) + up.y * Math.sin(angle)) * off,
      z: forward.z + (side.z * Math.cos(angle) + up.z * Math.sin(angle)) * off,
    });
  };

  return {
    kind,
    automatic: spec.automatic,

    /**
     * The trigger, pulled this step (or held, for an automatic): fires from `from` along `forward` (unit), unless
     * reloading or too soon after a shot; on an empty magazine (its Reload cancelled by a Weapon switch) it starts the
     * Reload instead, and spent it does nothing. Each of a Shotgun's pellets is a shot of its own, but what several of
     * them strike takes one blow, of them all. A Vehicle struck is worn down, by the Player.
     */
    fire(from: Vec3, forward: Vec3, aimed: boolean, tick: number, emit: (event: GameEvent) => void) {
      if (magazine === 0 && reserve === 0) return;
      if (magazine === 0) return startReload(tick, emit);
      if (reloadLeft !== null || cooldown > 0) return;

      const blows = new Map<string, { struck: Struck; pellets: number; direction: Vec3; impact: { point: Vec3; normal: Vec3 } }>();
      for (let pellet = 0; pellet < spec.pellets; pellet++) {
        const direction = stray(forward, aimed ? spec.spread.aimed : spec.spread.hip);
        const hit = world.castRayAndGetNormal(new RAPIER.Ray(from, direction), spec.range, true, undefined, PAST_LIMBS);
        const impact = hit && { point: along(from, direction, hit.timeOfImpact), normal: { ...hit.normal } };
        const struck = hit ? hittables.at(hit.collider) : undefined;
        const vehicle = hit && !struck ? vehicleOf(hit.collider) : undefined;
        emit({ type: 'shot', tick, weapon: kind, ...(spec.pellets > 1 && { pellet }), from, direction, ...(impact && { impact }), ...struck, ...(vehicle && { vehicle: true }) });
        vehicle?.health.wear(spec.wear, true);
        if (!struck || !impact) continue;
        const key = JSON.stringify(struck);
        const blow = blows.get(key);
        if (blow) blow.pellets++;
        else blows.set(key, { struck, pellets: 1, direction, impact });
      }
      for (const { struck, pellets, direction, impact } of blows.values()) {
        emit(hitEvent(struck, { tick, weapon: kind, ...impact, direction, knockback: false }));
        hittables.damage(struck, { damage: spec.damage * pellets, push: scaled(direction, spec.push * pellets) }, tick, emit);
      }

      magazine--;
      cooldown = spec.interval;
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
      const moved = Math.min(spec.capacity - magazine, reserve);
      magazine += moved;
      reserve -= moved;
      emit({ type: 'reload-finished', tick, weapon: kind });
    },

    /** Puts `rounds` of Ammo in it: what the magazine takes, the rest in reserve. */
    load(rounds: number) {
      reloadLeft = null;
      magazine = Math.min(spec.capacity, rounds);
      reserve = rounds - magazine;
    },

    /** Adds `rounds` of Ammo to the reserve. */
    addAmmo(rounds: number) {
      reserve += rounds;
    },

    /** No Ammo left in it at all, in the magazine or in reserve: the Player no longer has it. */
    spent: () => magazine === 0 && reserve === 0,

    /** Lost at Death: no Ammo left in it. */
    empty() {
      reloadLeft = null;
      magazine = 0;
      reserve = 0;
    },

    snapshot: (): FirearmSnapshot => ({
      magazine,
      reserve,
      capacity: spec.capacity,
      reloading: reloadLeft === null ? null : 1 - reloadLeft / spec.reload,
    }),
  };
}

export type FirearmBody = ReturnType<typeof createFirearm>;
