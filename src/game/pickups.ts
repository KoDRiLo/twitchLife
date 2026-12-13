import { groundDistance, type Vec3 } from './geometry';
import type { WorldLayout } from './district';
import { STEP_SECONDS, type GameEvent, type PickupKind, type PickupSnapshot } from './model';

/**
 * Pickups (m, s): how near the Player's feet must come to one to take it, across and up or down; how long one is gone
 * once taken (a Star Pickup not so long); how much Ammo a Pistol Pickup gives, how much Health a Health Pack.
 */
export const PICKUP = { reach: 0.9, height: 1.2, respawnSeconds: 5 * 60, starRespawnSeconds: 3 * 60, pistolRounds: 24, health: 50 };

/** How long a Pickup of `kind` is gone once taken (s). */
export const pickupRespawnSeconds = (kind: PickupKind) => (kind === 'star' ? PICKUP.starRespawnSeconds : PICKUP.respawnSeconds);

/**
 * The Pickups on their Landmarks. Each step, the Player on foot (`feet`, or none) walking into one that lies there
 * takes it if `give` says it gave them something; taken, it is gone until its Respawn.
 */
export function createPickups(layout: WorldLayout) {
  const pickups = layout.landmarks
    .filter((landmark) => landmark.kind === 'pickup')
    .map((landmark) => ({ id: landmark.name, kind: landmark.pickup!, position: landmark.position, respawnIn: 0 }));

  return {
    step(tick: number, feet: Vec3 | undefined, give: (kind: PickupKind) => boolean, emit: (event: GameEvent) => void) {
      for (const pickup of pickups) {
        if (pickup.respawnIn > 0) {
          pickup.respawnIn = Math.max(0, pickup.respawnIn - STEP_SECONDS);
          if (pickup.respawnIn === 0) emit({ type: 'respawn', tick, subject: 'pickup', landmark: pickup.id });
          continue;
        }
        if (!feet || groundDistance(feet, pickup.position) > PICKUP.reach || Math.abs(feet.y - pickup.position.y) > PICKUP.height) continue;
        if (!give(pickup.kind)) continue;
        pickup.respawnIn = pickupRespawnSeconds(pickup.kind);
        emit({ type: 'pickup-taken', tick, pickup: pickup.id, kind: pickup.kind });
      }
    },

    snapshot: (): PickupSnapshot[] =>
      pickups.map(({ id, kind, position, respawnIn }) => ({ id, kind, position: { ...position }, available: respawnIn === 0, respawnIn })),
  };
}
