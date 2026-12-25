import { STEP_SECONDS, type VehicleCondition } from './model';
import { SAFE_CRASH_SPEED } from './damage';

/**
 * A Vehicle's Health (see GLOSSARY.md) and what wearing it down does (s): it is Smoking from `smoking` of its Health
 * down, its smoke black from `blackSmoke`; Burning once it has none left, or once it has lain `flipped` seconds on its
 * side or roof, whatever its Health; Burning, it blows up `burning` seconds later, in a Blast, and is a Wreck. In deep
 * water its fire goes out (it sinks), and it never blows up.
 */
export const VEHICLE_HEALTH = { smoking: 0.5, blackSmoke: 0.25, flipped: 5, burning: 5 };

/**
 * A crash wears a Vehicle down as it harms its driver: from a speed change of SAFE_CRASH_SPEED (m/s) on, by `perSpeed`
 * of Health for each m/s past it; a car's full-speed crash into a wall takes about a third of its Health.
 */
export const CRASH_WEAR = { perSpeed: 2.4 };

/** The Health a crash that changes a Vehicle's velocity by `speedChange` m/s wears off it. */
export const crashWear = (speedChange: number) => Math.max(0, speedChange - SAFE_CRASH_SPEED) * CRASH_WEAR.perSpeed;

/** What became of a Vehicle this step: it caught fire (Burning), blew up (a Wreck), or its fire went out in deep water. */
export type HealthChange = 'caught-fire' | 'blew-up' | 'went-out';

/** Where the Vehicle is this step, for its Health to take its course. */
export interface VehicleState {
  /** On its side or roof. */
  flipped: boolean;
  /** In water too deep to drive out of. */
  sunk: boolean;
}

/**
 * The Health of a Vehicle that can take `most` of it (Infinity: the Tank's, which nothing wears down). Worn down to
 * nothing, or left on its side or roof, it is Burning, then blows up; who harmed it last set it Burning (see GLOSSARY.md).
 */
export function createVehicleHealth(most: number) {
  let left = most;
  /** Whether the Player harmed it last; Burning, whether they set it Burning. */
  let byPlayer = false;
  /** How long it has lain on its side or roof (s). */
  let flippedFor = 0;
  /** Burning: how long until it blows up (s). */
  let burning: number | undefined;
  let wreck = false;
  /** Its fire went out in deep water: it no longer burns, nor ever blows up. */
  let out = false;
  const unharmed = !Number.isFinite(most);

  return {
    /** Its Health left, 0–1 of what it can take (1 for the Tank). */
    left: () => (unharmed ? 1 : Math.max(0, left) / most),

    condition(): VehicleCondition {
      if (unharmed) return 'whole';
      if (wreck) return 'wreck';
      if (burning !== undefined) return 'burning';
      if (left <= most * VEHICLE_HEALTH.blackSmoke) return 'smoking-black';
      if (left <= most * VEHICLE_HEALTH.smoking) return 'smoking';
      return 'whole';
    },

    /** Burning, or blown up: it drives no more of itself, no one is in it but the Player, if they stay. */
    gone: () => burning !== undefined || wreck,

    /** Whether the Player set it Burning (so far: harmed it last). */
    byPlayer: () => byPlayer,

    /**
     * Wears it down by `amount` of Health (Infinity: all it has left), harmed by the Player or not (`player`); once
     * Burning, or for the Tank, nothing more comes of it.
     */
    wear(amount: number, player: boolean) {
      if (unharmed || amount <= 0 || burning !== undefined || wreck || out) return;
      left = Math.max(0, left - amount);
      byPlayer = player;
    },

    /** What the Player did to it is theirs no more (after their Death, or Busted). */
    forgive() {
      byPlayer = false;
    },

    /** One step, `state` as the Vehicle is: what became of it, if anything. */
    step({ flipped, sunk }: VehicleState): HealthChange | undefined {
      if (unharmed || wreck || out) return undefined;
      if (burning !== undefined) {
        if (sunk) {
          burning = undefined;
          out = true;
          return 'went-out';
        }
        burning -= STEP_SECONDS;
        if (burning > 1e-9) return undefined;
        burning = undefined;
        wreck = true;
        return 'blew-up';
      }
      flippedFor = flipped && !sunk ? flippedFor + STEP_SECONDS : 0;
      if (sunk || (left > 0 && flippedFor < VEHICLE_HEALTH.flipped - 1e-9)) return undefined;
      // Worn down to nothing, or on its side or roof long enough whatever its Health: whoever harmed it last set it Burning.
      burning = VEHICLE_HEALTH.burning;
      return 'caught-fire';
    },

    /** Back whole, at its Respawn. */
    restore() {
      left = most;
      byPlayer = false;
      flippedFor = 0;
      burning = undefined;
      wreck = false;
      out = false;
    },
  };
}

export type VehicleHealth = ReturnType<typeof createVehicleHealth>;
