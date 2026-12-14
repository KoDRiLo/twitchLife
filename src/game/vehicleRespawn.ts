import type { Landmark } from './district';
import { groundDistance, type Vec3 } from './geometry';
import { STEP_SECONDS, type GameEvent } from './model';
import type { VehicleBody } from './vehicle';

/** How long the Vehicle must be lost (sunk or blown up, and left alone) before its Respawn, in seconds. */
const LOST_SECONDS = 2;
/** A lost Vehicle Respawns only once the Player is at least this far away (m), so it never vanishes before their eyes. */
const OUT_OF_SIGHT = 40;
/** The parking spot counts as taken while the Player is this much further (m) than half the Vehicle's length from it. */
const SPOT_CLEARANCE = 0.7;

/** What the Vehicle's Respawn needs to know about the Player this step. */
export interface PlayerWhereabouts {
  /** The Player is in, or getting in or out of, this Vehicle. */
  inVehicle: boolean;
  feet: Vec3;
}

/**
 * Brings a lost Vehicle back to its parking Landmark (facing its `heading`), whole: one sunk or blown up (its Wreck)
 * where the Player cannot see it, or one the Player drove into deep water; it waits while the Player is on the parking
 * spot. One on its side or roof is not lost: it is Burning before long (see vehicleHealth.ts).
 */
export function createVehicleRespawn(
  vehicle: VehicleBody,
  parking: Landmark & { heading: number },
  sunk: () => boolean,
) {
  let lostFor = 0;
  /** The Player was in the Vehicle when it sank: it comes back regardless of distance. */
  let drivenIntoWater = false;

  return {
    /** The Player was thrown out of the Vehicle as it sank. */
    driverLeftInWater() {
      drivenIntoWater = true;
    },

    step(tick: number, player: PlayerWhereabouts, emit: (event: GameEvent) => void) {
      const outOfSight = groundDistance(vehicle.position(), player.feet) >= OUT_OF_SIGHT;
      const wreck = vehicle.health.condition() === 'wreck';
      const lost = !player.inVehicle && (sunk() || wreck) && (outOfSight || drivenIntoWater);
      lostFor = lost ? lostFor + STEP_SECONDS : 0;
      if (lostFor < LOST_SECONDS) return;

      if (groundDistance(player.feet, parking.position) < vehicle.type.halfLength + SPOT_CLEARANCE) return; // taken
      vehicle.park(parking.position, parking.heading);
      vehicle.health.restore();
      lostFor = 0;
      drivenIntoWater = false;
      emit({ type: 'respawn', tick, subject: 'vehicle', landmark: parking.name });
    },
  };
}
