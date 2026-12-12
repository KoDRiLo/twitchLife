import RAPIER from '@dimforge/rapier3d-compat';
import { PAST_LIMBS } from './collisionGroups';
import { along, groundDistance, scaled, unit, type Vec3 } from './geometry';
import { STEP_SECONDS, type CombatSnapshot, type ComboStep, type GameEvent } from './model';
import type { PlayerBody } from './player';
import { hitEvent, type Hittables, type Struck } from './hits';

/** The punches of a Combo, in order: how long each lasts, its damage and the fist(s) thrown. The last one knocks back. */
const COMBO = [
  { seconds: 0.3, damage: 20, hand: 'right' },
  { seconds: 0.3, damage: 20, hand: 'left' },
  { seconds: 0.42, damage: 35, hand: 'both' },
] as const;
/** When, into a punch, the fist strikes. */
const STRIKE_AT = 0.12;
/** After a punch, how long the next press still continues the Combo. */
const COMBO_WINDOW = 0.45;
/**
 * The strike: an upright capsule this far ahead of the Player, from the knees to above the head, so low Props are in
 * reach too; it is thrown from chest height.
 */
const STRIKE_REACH = 0.75;
const STRIKE_RADIUS = 0.45;
const STRIKE_HALF_HEIGHT = 0.45;
const STRIKE_CENTRE_HEIGHT = 0.9;
const CHEST_HEIGHT = 1.2;
/** How hard (m/s) a punch pushes what it breaks; the Combo's finisher pushes harder. */
const PUNCH_PUSH = 2;
const FINISHER_PUSH = 4;

interface Punch {
  step: Exclude<ComboStep, 0>;
  elapsed: number;
  struck: boolean;
  /** Another press came during this punch: carry on with the next one. */
  queued: boolean;
}

/** The Combo's punch for a step. */
const comboPunch = (step: Punch['step']) => COMBO[step - 1]!;

/**
 * The Fists Weapon: a Combo of up to three punches, continued by pressing again during a punch or soon after;
 * the third knocks back, a pause resets it.
 */
export function createFists(world: RAPIER.World, player: PlayerBody, hittables: Hittables) {
  let punch: Punch | undefined;
  /** The last finished punch's step, and how long the Combo can still be continued. */
  let lastStep: ComboStep = 0;
  let windowLeft = 0;

  /** Where the fist meets `struck` (whose body is `collider`), if nothing is in the way from the Player's chest. */
  const landing = (chest: Vec3, struck: Struck, collider: RAPIER.Collider) => {
    const aim = hittables.strikePoint(struck, chest);
    if (!aim) return undefined;
    const towards = { x: aim.x - chest.x, y: aim.y - chest.y, z: aim.z - chest.z };
    const length = Math.hypot(towards.x, towards.y, towards.z);
    const direction = unit(towards);
    const hit = world.castRayAndGetNormal(
      new RAPIER.Ray(chest, direction),
      length,
      true,
      undefined,
      PAST_LIMBS,
      player.collider, // looking past the Player's own body
    );
    if (!hit || hit.collider.handle !== collider.handle) return undefined;
    return { point: along(chest, direction, hit.timeOfImpact), normal: { ...hit.normal }, direction };
  };

  const strike = (current: Punch, tick: number, emit: (event: GameEvent) => void) => {
    const feet = player.feet();
    const ahead = { x: -Math.sin(player.facing), y: 0, z: -Math.cos(player.facing) };
    const chest = { x: feet.x, y: feet.y + CHEST_HEIGHT, z: feet.z };
    const centre = along({ ...feet, y: feet.y + STRIKE_CENTRE_HEIGHT }, ahead, STRIKE_REACH);
    const reach = new RAPIER.Capsule(STRIKE_HALF_HEIGHT, STRIKE_RADIUS);

    // Standing targets and Pedestrians within the strike, nearest first; the first one not behind a wall takes the hit.
    const candidates: { struck: Struck; collider: RAPIER.Collider; distance: number }[] = [];
    world.intersectionsWithShape(centre, { x: 0, y: 0, z: 0, w: 1 }, reach, (collider) => {
      const struck = hittables.at(collider);
      const at = collider.translation();
      if (struck) candidates.push({ struck, collider, distance: groundDistance(at, feet) });
      return true;
    });
    candidates.sort((a, b) => a.distance - b.distance);
    for (const candidate of candidates) {
      const landed = landing(chest, candidate.struck, candidate.collider);
      if (!landed) continue;
      const { damage } = comboPunch(current.step);
      emit({ type: 'punch', tick, comboStep: current.step, hit: true, point: landed.point });
      emit(hitEvent(candidate.struck, { tick, weapon: 'fists', ...landed, knockback: current.step === COMBO.length }));
      const push = current.step === COMBO.length ? FINISHER_PUSH : PUNCH_PUSH;
      hittables.damage(candidate.struck, { damage, push: scaled(landed.direction, push) }, tick, emit);
      return;
    }
    emit({ type: 'punch', tick, comboStep: current.step, hit: false, point: centre });
  };

  const start = (step: Punch['step'], faceYaw: number) => {
    player.face(faceYaw);
    punch = { step, elapsed: 0, struck: false, queued: false };
    windowLeft = 0;
  };
  const next = (step: ComboStep): Punch['step'] | undefined =>
    step < COMBO.length ? ((step + 1) as Punch['step']) : undefined;

  return {
    /** The attack button went down; the Player punches towards `lookYaw`. */
    press(lookYaw: number) {
      if (punch) {
        if (next(punch.step)) punch.queued = true;
        return;
      }
      start((windowLeft > 0 && next(lastStep)) || 1, lookYaw);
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
      if (punch.elapsed < comboPunch(punch.step).seconds) return;

      const finished = punch;
      punch = undefined;
      const following = next(finished.step);
      if (finished.queued && following) return start(following, lookYaw);
      lastStep = following ? finished.step : 0;
      windowLeft = following ? COMBO_WINDOW : 0;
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

    snapshot: (): CombatSnapshot => {
      if (!punch) return { state: 'none', comboStep: lastStep, hand: 'none', progress: 0 };
      const { seconds, hand } = comboPunch(punch.step);
      return { state: 'punching', comboStep: punch.step, hand, progress: punch.elapsed / seconds };
    },
  };
}
