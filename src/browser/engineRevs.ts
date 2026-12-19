/**
 * How an engine revs: from the Vehicle's speed, through its gears, to how high, how bright and how loud it sounds.
 */

export interface Gearbox {
  /** How fast (m/s) the Vehicle goes flat out in each gear, lowest gear first. */
  gears: readonly number[];
  /** Its revs at a standstill, as a share of its highest. */
  idle: number;
}

/** It changes up this near the top of a gear, and back down only once this far below the top of the gear under it, so as not to hunt between two. */
const CHANGE = { up: 0.97, down: 0.8 };
/** Slowing down harder than this (m/s²), it is off the throttle. */
const COASTING = 1;
/** It looks at how the speed changes over at least this long (s). */
const LOOK = 0.05;

export interface Revs {
  /** 0..1, 1 being its highest revs. */
  revs: number;
  /** Whether it is pulling, or holding its speed; not at a standstill nor slowing down. */
  pulling: boolean;
}

/** Follows one Vehicle's speed: give it the speed (m/s, either way) and the time (s) at every moment. */
export function createRevs({ gears, idle }: Gearbox): (speed: number, now: number) => Revs {
  let gear = 0;
  let pulling = false;
  let last: { speed: number; at: number } | undefined;
  return (velocity, now) => {
    const speed = Math.abs(velocity);
    while (gear < gears.length - 1 && speed > gears[gear]! * CHANGE.up) gear++;
    while (gear > 0 && speed < gears[gear - 1]! * CHANGE.down) gear--;
    if (!last) last = { speed, at: now };
    else if (now - last.at >= LOOK) {
      pulling = speed > 0.5 && (speed - last.speed) / (now - last.at) > -COASTING;
      last = { speed, at: now };
    }
    return { revs: Math.min(1, Math.max(idle, speed / gears[gear]!)), pulling };
  };
}
