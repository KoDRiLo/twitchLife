import type { DamageCause } from './model';

/** Damage to the Player: how much Health a hard fall, a crash at the wheel, Drowning or a bullet takes. */

/** A drop of up to this many metres does no harm… */
export const SAFE_FALL = 4;
/** …and each metre past it takes this much Health. */
export const FALL_DAMAGE_PER_METRE = 15;

/** The Health a fall of `drop` metres takes. */
export const fallDamage = (drop: number) => Math.max(0, drop - SAFE_FALL) * FALL_DAMAGE_PER_METRE;

/** Drowning takes this much Health a second. */
export const DROWNING_DAMAGE_PER_SECOND = 20;

/** A Vehicle's speed changing by up to this much (m/s) in a crash does its driver no harm… */
export const SAFE_CRASH_SPEED = 20;
/** …and each m/s past it takes this much Health. */
export const CRASH_DAMAGE_PER_SPEED = 1;

/** The Health a crash that changes the driver's Vehicle's velocity by `speedChange` m/s takes. */
export const crashDamage = (speedChange: number) => Math.max(0, speedChange - SAFE_CRASH_SPEED) * CRASH_DAMAGE_PER_SPEED;

/**
 * How `amount` of Damage from `cause` falls on the Player with `armor` and `health`: from a fall, a crash or a bullet
 * Armor takes what it can first, and Health the rest; Drowning takes Health only.
 */
export function sufferDamage(amount: number, cause: DamageCause, { armor, health }: { armor: number; health: number }) {
  const absorbed = cause === 'drowning' ? 0 : Math.min(amount, armor);
  const taken = Math.min(amount - absorbed, health);
  return { armor: armor - absorbed, health: health - taken, absorbed, taken };
}
