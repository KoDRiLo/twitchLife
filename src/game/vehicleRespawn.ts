import type { Landmark } from './district';
import type { Vec3 } from './geometry';
import { STEP_SECONDS, type GameEvent } from './model';
import type { VehicleBody } from './vehicle';
import { VEHICLE_SHAPE } from './vehicle';

/** How long the Vehicle must be lost (flipped or sunk, and left alone) before its Respawn, in seconds. */
const LOST_SECONDS = 2;
/** A flipped Vehicle Respawns only once the Player is at least this far away, so it never vanishes before their eyes. */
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
 * Brings a lost Vehicle back to its parking Landmark: one flipped where the Player cannot see it, or one sunk in deep
 * water; it waits while the Player is on the parking spot.
 */
export function createVehicleRespawn(vehicle: VehicleBody, parking: Landmark, sunk: (point: Vec3) => boolean) {
  let lostFor = 0;

  return {
    /** True when the Vehicle lies in water too deep to drive out of. */
    sunk: () => sunk(vehicle.position()),

    step(tick: number, player: PlayerWhereabouts, emit: (event: GameEvent) => void) {
      const at = vehicle.position();
      const awayFromPlayer = Math.hypot(at.x - player.feet.x, at.z - player.feet.z) >= OUT_OF_SIGHT;
      const lost = !player.inVehicle && (sunk(at) || (vehicle.flipped() && awayFromPlayer));
      lostFor = lost ? lostFor + STEP_SECONDS : 0;
      if (lostFor < LOST_SECONDS) return;

      const spot = parking.position;
      const spotTaken = Math.hypot(player.feet.x - spot.x, player.feet.z - spot.z) < SPOT_CLEARANCE;
      if (spotTaken) return;
      vehicle.park(spot);
      lostFor = 0;
      emit({ type: 'respawn', tick, subject: 'vehicle', landmark: parking.name });
    },
  };
}
