import RAPIER from '@dimforge/rapier3d-compat';
import type { DistrictLayout } from './district';
import type { Vec3 } from './geometry';
import { STEP_SECONDS, type DummySnapshot, type GameEvent, type LandmarkName } from './model';

const DUMMY_RADIUS = 0.3;
const DUMMY_HALF_HEIGHT = 0.55;
/** A Target Dummy's body: a standing capsule on its spot. */
export const DUMMY_SHAPE = {
  radius: DUMMY_RADIUS,
  halfHeight: DUMMY_HALF_HEIGHT,
  height: 2 * (DUMMY_RADIUS + DUMMY_HALF_HEIGHT),
} as const;
const DUMMY_STRENGTH = 100;
const DUMMY_RESPAWN_SECONDS = 10;
/** Gap that must stay free around a Dummy's body for it to Respawn, in metres. */
const SPOT_CLEARANCE = 0.2;

interface Dummy {
  id: LandmarkName;
  spot: Vec3;
  collider: RAPIER.Collider;
  strength: number;
  respawnIn: number;
}

/** What may stand on a knocked-down Dummy's spot and keep it from Respawning. */
export interface SpotBlockers {
  /** The Player on foot: their feet and body radius; absent while they sit in the Vehicle. */
  player?: { feet: Vec3; radius: number };
  /** Ground distance from a point to the Vehicle's outline. */
  vehicleDistanceTo(point: Vec3): number;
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
          position.y + DUMMY_SHAPE.height / 2,
          position.z,
        ),
      ),
      strength: DUMMY_STRENGTH,
      respawnIn: 0,
    }));
  const byCollider = new Map(dummies.map((dummy) => [dummy.collider.handle, dummy]));
  const standing = (dummy: Dummy) => dummy.strength > 0;

  const spotTaken = ({ spot }: Dummy, blockers: SpotBlockers) => {
    const reach = DUMMY_SHAPE.radius + SPOT_CLEARANCE;
    const player = blockers.player;
    const playerThere = player && Math.hypot(player.feet.x - spot.x, player.feet.z - spot.z) < reach + player.radius;
    return playerThere || blockers.vehicleDistanceTo(spot) < reach;
  };

  return {
    /** The standing Dummy a collider belongs to, if any. */
    at(collider: RAPIER.Collider): LandmarkName | undefined {
      const dummy = byCollider.get(collider.handle);
      return dummy && standing(dummy) ? dummy.id : undefined;
    },

    /** Takes `damage` off a standing Dummy; at zero it is knocked down. */
    damage(id: LandmarkName, damage: number, tick: number, emit: (event: GameEvent) => void) {
      const dummy = dummies.find((candidate) => candidate.id === id);
      if (!dummy || !standing(dummy)) return;
      dummy.strength -= damage;
      if (standing(dummy)) return;
      dummy.collider.setEnabled(false);
      dummy.respawnIn = DUMMY_RESPAWN_SECONDS;
      emit({ type: 'dummy-knocked-down', tick, dummy: id });
    },

    /** Counts down knocked-down Dummies; one Respawns when its time is up and nothing stands on its spot. */
    step(tick: number, blockers: SpotBlockers, emit: (event: GameEvent) => void) {
      for (const dummy of dummies) {
        if (standing(dummy)) continue;
        dummy.respawnIn = Math.max(0, dummy.respawnIn - STEP_SECONDS);
        if (dummy.respawnIn > 0 || spotTaken(dummy, blockers)) continue;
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
