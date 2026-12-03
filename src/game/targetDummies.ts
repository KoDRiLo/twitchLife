import RAPIER from '@dimforge/rapier3d-compat';
import type { DistrictLayout } from './district';
import type { Vec3 } from './geometry';
import { STEP_SECONDS, type DummySnapshot, type GameEvent, type LandmarkName } from './model';

/** A Target Dummy's body: a standing capsule on its spot. */
export const DUMMY_SHAPE = { radius: 0.3, halfHeight: 0.55 } as const;
const DUMMY_HEIGHT = 2 * (DUMMY_SHAPE.radius + DUMMY_SHAPE.halfHeight);
const DUMMY_STRENGTH = 100;
const DUMMY_RESPAWN_SECONDS = 10;

interface Dummy {
  id: LandmarkName;
  spot: Vec3;
  collider: RAPIER.Collider;
  strength: number;
  respawnIn: number;
}

/** The Target Dummies standing on the District's target-dummy Landmarks. */
export function createTargetDummies(world: RAPIER.World, district: DistrictLayout) {
  const dummies: Dummy[] = district.landmarks
    .filter((landmark) => landmark.kind === 'target-dummy')
    .map(({ name, position }) => ({
      id: name,
      spot: position,
      collider: world.createCollider(
        RAPIER.ColliderDesc.capsule(DUMMY_SHAPE.halfHeight, DUMMY_SHAPE.radius).setTranslation(
          position.x,
          position.y + DUMMY_HEIGHT / 2,
          position.z,
        ),
      ),
      strength: DUMMY_STRENGTH,
      respawnIn: 0,
    }));
  const byCollider = new Map(dummies.map((dummy) => [dummy.collider.handle, dummy]));
  const standing = (dummy: Dummy) => dummy.strength > 0;

  return {
    /** The standing Dummy a collider belongs to, if any. */
    at(collider: RAPIER.Collider): LandmarkName | undefined {
      const dummy = byCollider.get(collider.handle);
      return dummy && standing(dummy) ? dummy.id : undefined;
    },

    /** Takes `damage` off a standing Dummy; at zero it falls down. */
    damage(id: LandmarkName, damage: number, tick: number, emit: (event: GameEvent) => void) {
      const dummy = dummies.find((candidate) => candidate.id === id);
      if (!dummy || !standing(dummy)) return;
      dummy.strength -= damage;
      if (standing(dummy)) return;
      dummy.collider.setEnabled(false);
      dummy.respawnIn = DUMMY_RESPAWN_SECONDS;
      emit({ type: 'dummy-knocked-down', tick, dummy: id });
    },

    /** Counts down knocked-down Dummies; one Respawns when its time is up and `occupied` says its spot is free. */
    step(tick: number, occupied: (spot: Vec3) => boolean, emit: (event: GameEvent) => void) {
      for (const dummy of dummies) {
        if (standing(dummy)) continue;
        dummy.respawnIn = Math.max(0, dummy.respawnIn - STEP_SECONDS);
        if (dummy.respawnIn > 0 || occupied(dummy.spot)) continue;
        dummy.strength = DUMMY_STRENGTH;
        dummy.collider.setEnabled(true);
        emit({ type: 'respawn', tick, subject: 'target-dummy', landmark: dummy.id });
      }
    },

    snapshot: (): DummySnapshot[] =>
      dummies.map((dummy) => ({
        id: dummy.id,
        position: { ...dummy.spot },
        state: standing(dummy) ? 'standing' : 'down',
        respawnIn: dummy.respawnIn,
      })),
  };
}

export type TargetDummies = ReturnType<typeof createTargetDummies>;

/** How close something may be to a Dummy's spot before the spot counts as taken, in metres. */
export const DUMMY_CLEARANCE = DUMMY_SHAPE.radius + 0.2;
