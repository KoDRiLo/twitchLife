import type RAPIER from '@dimforge/rapier3d-compat';
import type { Vec3 } from './geometry';
import type { GameEvent, LandmarkName, Weapon } from './model';
import type { Blow, Targets } from './targets';

/**
 * What a blow lands on: a Target (by its Landmark), a Pedestrian or a Police Officer (by its id). Neither of those is a
 * Target.
 */
export type Struck = { target: LandmarkName } | { pedestrian: number } | { officer: number };

/** Anything Fists, the Firearms and Ramming can hit, by its body. */
export interface Hittables {
  /** What standing thing the collider belongs to, if any. */
  at(collider: RAPIER.Collider): Struck | undefined;
  /** The point on its upright axis to strike at from `from`: level with it, within its height. */
  strikePoint(struck: Struck, from: Vec3): Vec3 | undefined;
  /** Lands a blow on it. */
  damage(struck: Struck, blow: Blow, tick: number, emit: (event: GameEvent) => void): void;
}

/** People's side of being hit, by their ids: the Pedestrians' (see pedestrians.ts), the Police Officers' (officers.ts). */
export interface HittablePeople {
  at(collider: RAPIER.Collider): number | undefined;
  strikePoint(id: number, from: Vec3): Vec3 | undefined;
  damage(id: number, blow: Blow, tick: number, emit: (event: GameEvent) => void): void;
}

/** The Targets, the Pedestrians and the Police Officers, as one thing to hit. */
export function hittables(targets: Targets, pedestrians: HittablePeople, officers?: HittablePeople): Hittables {
  return {
    at(collider) {
      const target = targets.at(collider);
      if (target) return { target };
      const pedestrian = pedestrians.at(collider);
      if (pedestrian !== undefined) return { pedestrian };
      const officer = officers?.at(collider);
      return officer === undefined ? undefined : { officer };
    },
    strikePoint: (struck, from) =>
      'target' in struck
        ? targets.strikePoint(struck.target, from)
        : 'pedestrian' in struck
          ? pedestrians.strikePoint(struck.pedestrian, from)
          : officers?.strikePoint(struck.officer, from),
    damage(struck, blow, tick, emit) {
      if ('target' in struck) targets.damage(struck.target, blow, tick, emit);
      else if ('pedestrian' in struck) pedestrians.damage(struck.pedestrian, blow, tick, emit);
      else officers?.damage(struck.officer, blow, tick, emit);
    },
  };
}

/** The event for a hit on `struck`: a Target's, a Pedestrian's or a Police Officer's. */
export function hitEvent(
  struck: Struck,
  hit: { tick: number; weapon: Weapon; point: Vec3; normal: Vec3; direction: Vec3; knockback: boolean },
): GameEvent {
  return 'target' in struck
    ? { type: 'target-hit', target: struck.target, ...hit }
    : 'pedestrian' in struck
      ? { type: 'pedestrian-hit', pedestrian: struck.pedestrian, ...hit }
      : { type: 'officer-hit', officer: struck.officer, ...hit };
}
