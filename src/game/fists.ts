import RAPIER from '@dimforge/rapier3d-compat';
import { STEP_SECONDS, type CombatSnapshot, type GameEvent } from './model';
import type { PlayerBody } from './player';
import type { TargetDummies } from './targetDummies';

/** How long each punch of the Combo lasts; the last one is a slower finisher. */
const PUNCH_SECONDS = [0.3, 0.3, 0.42] as const;
/** When, into a punch, the fist strikes. */
const STRIKE_AT = 0.12;
/** After a punch, how long the next press still continues the Combo. */
const COMBO_WINDOW = 0.45;
const DAMAGE = [20, 20, 35] as const;
/** The strike: a ball this far ahead of the Player, at chest height. */
const STRIKE_REACH = 0.75;
const STRIKE_RADIUS = 0.45;
const STRIKE_HEIGHT = 1.2;

interface Punch {
  /** 1–3 */
  step: number;
  elapsed: number;
  struck: boolean;
  /** Another press came during this punch: carry on with the next one. */
  queued: boolean;
}

/**
 * The Fists Weapon: a Combo of up to three punches, continued by pressing again during a punch or soon after;
 * the third knocks back, a pause resets it.
 */
export function createFists(world: RAPIER.World, player: PlayerBody, dummies: TargetDummies) {
  let punch: Punch | undefined;
  /** The last finished punch's step, and how long the Combo can still be continued. */
  let lastStep = 0;
  let windowLeft = 0;

  const strike = (current: Punch, tick: number, emit: (event: GameEvent) => void) => {
    const feet = player.feet();
    const ahead = { x: -Math.sin(player.facing), y: 0, z: -Math.cos(player.facing) };
    const centre = {
      x: feet.x + ahead.x * STRIKE_REACH,
      y: feet.y + STRIKE_HEIGHT,
      z: feet.z + ahead.z * STRIKE_REACH,
    };
    let target: string | undefined;
    let nearest = Infinity;
    world.intersectionsWithShape(
      centre,
      { x: 0, y: 0, z: 0, w: 1 },
      new RAPIER.Ball(STRIKE_RADIUS),
      (collider) => {
        const id = dummies.at(collider);
        const at = collider.translation();
        const distance = Math.hypot(at.x - feet.x, at.z - feet.z);
        if (id && distance < nearest) {
          target = id;
          nearest = distance;
        }
        return true;
      },
    );

    emit({ type: 'punch', tick, comboStep: current.step, hit: target !== undefined, point: centre });
    if (!target) return;
    const knockback = current.step === PUNCH_SECONDS.length;
    emit({ type: 'target-hit', tick, target, weapon: 'fists', point: centre, direction: ahead, knockback });
    dummies.damage(target, DAMAGE[current.step - 1]!, tick, emit);
  };

  const start = (step: number, faceYaw: number) => {
    player.face(faceYaw);
    punch = { step, elapsed: 0, struck: false, queued: false };
    windowLeft = 0;
  };

  return {
    /** The attack button went down; the Player punches towards `lookYaw`. */
    press(lookYaw: number) {
      if (punch) {
        if (punch.step < PUNCH_SECONDS.length) punch.queued = true;
        return;
      }
      start(windowLeft > 0 ? lastStep + 1 : 1, lookYaw);
    },

    /** Advances the current punch by one step. */
    step(tick: number, lookYaw: number, emit: (event: GameEvent) => void) {
      if (!punch) {
        windowLeft = Math.max(0, windowLeft - STEP_SECONDS);
        if (windowLeft === 0) lastStep = 0;
        return;
      }
      punch.elapsed += STEP_SECONDS;
      if (!punch.struck && punch.elapsed >= STRIKE_AT) {
        punch.struck = true;
        strike(punch, tick, emit);
      }
      if (punch.elapsed < PUNCH_SECONDS[punch.step - 1]!) return;

      const finished = punch;
      punch = undefined;
      if (finished.queued) return start(finished.step + 1, lookYaw);
      const finisher = finished.step === PUNCH_SECONDS.length;
      lastStep = finisher ? 0 : finished.step;
      windowLeft = finisher ? 0 : COMBO_WINDOW;
    },

    /** Drops any punch and Combo, e.g. on Entering a Vehicle. */
    stop() {
      punch = undefined;
      lastStep = 0;
      windowLeft = 0;
    },

    get punching() {
      return punch !== undefined;
    },

    snapshot: (): CombatSnapshot =>
      punch
        ? { state: 'punching', comboStep: punch.step, progress: punch.elapsed / PUNCH_SECONDS[punch.step - 1]! }
        : { state: 'none', comboStep: lastStep, progress: 0 },
  };
}
