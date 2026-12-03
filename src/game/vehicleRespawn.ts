import type { Landmark } from './district';
import { groundDistance, type Vec3 } from './geometry';
import { STEP_SECONDS, type GameEvent } from './model';
import { VEHICLE_SHAPE, type VehicleBody } from './vehicle';

/** How long the Vehicle must be lost (flipped or sunk, and left alone) before its Respawn, in seconds. */
const LOST_SECONDS = 2;
/** A lost Vehicle Respawns only once the Player is at least this far away (m), so it never vanishes before their eyes. */
const OUT_OF_SIGHT = 40;
/** The parking spot counts as taken while the Player is this close to it, in metres. */
const SPOT_CLEARANCE = VEHICLE_SHAPE.halfLength + 0.7;

/** What the Vehicle's Respawn needs to know about the Player this step. */
export interface PlayerWhereabouts {
  /** The Player is in, or getting in or out of, the Vehicle. */
  inVehicle: boolean;
  feet: Vec3;
}

/**
 * Brings a lost Vehicle back to its parking Landmark: one flipped or sunk where the Player cannot see it, or one the
 * Player drove into deep water; it waits while the Player is on the parking spot.
 */
export function createVehicleRespawn(vehicle: VehicleBody, parking: Landmark, sunk: () => boolean) {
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
      const lost = !player.inVehicle && (sunk() || vehicle.flipped()) && (outOfSight || drivenIntoWater);
      lostFor = lost ? lostFor + STEP_SECONDS : 0;
      if (lostFor < LOST_SECONDS) return;

      if (groundDistance(player.feet, parking.position) < SPOT_CLEARANCE) return; // the spot is taken
      vehicle.park(parking.position);
      lostFor = 0;
      drivenIntoWater = false;
      emit({ type: 'respawn', tick, subject: 'vehicle', landmark: parking.name });
    },
  };
}
