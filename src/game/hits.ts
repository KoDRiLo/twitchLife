import type RAPIER from '@dimforge/rapier3d-compat';
import type { Vec3 } from './geometry';
import type { GameEvent, LandmarkName, Weapon } from './model';
import type { Blow, Targets } from './targets';

/** What a blow lands on: a Target (by its Landmark) or a Pedestrian (by its id). A Pedestrian is not a Target. */
export type Struck = { target: LandmarkName } | { pedestrian: number };

/** Anything Fists, the Pistol and Ramming can hit, by its body. */
export interface Hittables {
  /** What standing thing the collider belongs to, if any. */
  at(collider: RAPIER.Collider): Struck | undefined;
  /** The point on its upright axis to strike at from `from`: level with it, within its height. */
  strikePoint(struck: Struck, from: Vec3): Vec3 | undefined;
  /** Lands a blow on it. */
  damage(struck: Struck, blow: Blow, tick: number, emit: (event: GameEvent) => void): void;
}

/** The Pedestrians' side of being hit (see pedestrians.ts). */
export interface HittablePedestrians {
  at(collider: RAPIER.Collider): number | undefined;
  strikePoint(id: number, from: Vec3): Vec3 | undefined;
  damage(id: number, blow: Blow, tick: number, emit: (event: GameEvent) => void): void;
}

/** The Targets and the Pedestrians, as one thing to hit. */
export function hittables(targets: Targets, pedestrians: HittablePedestrians): Hittables {
  return {
    at(collider) {
      const target = targets.at(collider);
      if (target) return { target };
      const pedestrian = pedestrians.at(collider);
      return pedestrian === undefined ? undefined : { pedestrian };
    },
    strikePoint: (struck, from) =>
      'target' in struck ? targets.strikePoint(struck.target, from) : pedestrians.strikePoint(struck.pedestrian, from),
    damage(struck, blow, tick, emit) {
      if ('target' in struck) targets.damage(struck.target, blow, tick, emit);
      else pedestrians.damage(struck.pedestrian, blow, tick, emit);
    },
  };
}

/** The event for a hit on `struck`: a Target's or a Pedestrian's. */
export function hitEvent(
  struck: Struck,
  hit: { tick: number; weapon: Weapon; point: Vec3; normal: Vec3; direction: Vec3; knockback: boolean },
): GameEvent {
  return 'target' in struck
    ? { type: 'target-hit', target: struck.target, ...hit }
    : { type: 'pedestrian-hit', pedestrian: struck.pedestrian, ...hit };
}
