import { groundDistance, type Vec3 } from './geometry';
import type { WorldLayout } from './district';
import { STEP_SECONDS, type Firearm, type GameEvent, type PickupKind, type PickupSnapshot } from './model';

/**
 * Pickups (m, s): how near the Player's feet must come to one to take it, across and up or down; how long one is gone
 * once taken (a Star Pickup not so long); how much Ammo a Firearm's Pickup gives (`rounds`), how much Health a Health
 * Pack.
 */
export const PICKUP = {
  reach: 0.9,
  height: 1.2,
  respawnSeconds: 5 * 60,
  starRespawnSeconds: 3 * 60,
  rounds: { pistol: 24, shotgun: 12, smg: 60, rifle: 60 } satisfies Record<Firearm, number>,
  health: 50,
};

/**
 * Dropped Weapons (s): each lies `seconds` where it fell and is gone, never to Respawn; no more than `most` lie about
 * at once (a new one takes the place of the oldest).
 */
export const DROPPED = { seconds: 60, most: 12 };

/** How long a Pickup of `kind` is gone once taken (s). */
export const pickupRespawnSeconds = (kind: PickupKind) => (kind === 'star' ? PICKUP.starRespawnSeconds : PICKUP.respawnSeconds);

/** What the Player gets from a Pickup: of `kind`, and for a Firearm `rounds` of Ammo. */
export type Give = (kind: PickupKind, rounds: number) => boolean;

/**
 * The Pickups on their Landmarks, and the Dropped Weapons lying where the Police Officers who had them were knocked
 * down. Each step, the Player on foot (`feet`, or none) walking into one that lies there takes it if `give` says it
 * gave them something: one on a Landmark is gone until its Respawn, a Dropped Weapon for good.
 */
export function createPickups(layout: WorldLayout) {
  const pickups = layout.landmarks
    .filter((landmark) => landmark.kind === 'pickup')
    .map((landmark) => ({ id: landmark.name, kind: landmark.pickup!, position: landmark.position, respawnIn: 0 }));
  const dropped: { id: string; kind: Firearm; position: Vec3; rounds: number; secondsLeft: number }[] = [];
  let lastDropped = 0;

  /** Whether the Player's `feet` are at `position`, near enough to take what lies there. */
  const reaches = (feet: Vec3 | undefined, position: Vec3) =>
    feet !== undefined && groundDistance(feet, position) <= PICKUP.reach && Math.abs(feet.y - position.y) <= PICKUP.height;

  return {
    step(tick: number, feet: Vec3 | undefined, give: Give, emit: (event: GameEvent) => void) {
      for (const pickup of pickups) {
        if (pickup.respawnIn > 0) {
          pickup.respawnIn = Math.max(0, pickup.respawnIn - STEP_SECONDS);
          if (pickup.respawnIn === 0) emit({ type: 'respawn', tick, subject: 'pickup', landmark: pickup.id });
          continue;
        }
        const rounds = pickup.kind in PICKUP.rounds ? PICKUP.rounds[pickup.kind as Firearm] : 0;
        if (!reaches(feet, pickup.position) || !give(pickup.kind, rounds)) continue;
        pickup.respawnIn = pickupRespawnSeconds(pickup.kind);
        emit({ type: 'pickup-taken', tick, pickup: pickup.id, kind: pickup.kind });
      }
      for (const weapon of [...dropped]) {
        weapon.secondsLeft -= STEP_SECONDS;
        const taken = weapon.secondsLeft > 0 && reaches(feet, weapon.position) && give(weapon.kind, weapon.rounds);
        if (taken) emit({ type: 'pickup-taken', tick, pickup: weapon.id, kind: weapon.kind });
        if (taken || weapon.secondsLeft <= 0) dropped.splice(dropped.indexOf(weapon), 1);
      }
    },

    /** A Police Officer knocked down lets `kind` fall `at` (on the ground), with `rounds` of Ammo in it: a Dropped Weapon. */
    drop(kind: Firearm, at: Vec3, rounds: number, tick: number, emit: (event: GameEvent) => void) {
      if (dropped.length >= DROPPED.most) dropped.shift();
      const weapon = { id: `dropped-${++lastDropped}`, kind, position: { ...at }, rounds, secondsLeft: DROPPED.seconds };
      dropped.push(weapon);
      emit({ type: 'weapon-dropped', tick, pickup: weapon.id, weapon: kind, at: { ...at }, rounds });
    },

    snapshot: (): PickupSnapshot[] => [
      ...pickups.map(({ id, kind, position, respawnIn }) => ({ id, kind, position: { ...position }, available: respawnIn === 0, respawnIn })),
      ...dropped.map(({ id, kind, position, rounds, secondsLeft }) => ({
        id,
        kind,
        position: { ...position },
        available: true,
        respawnIn: 0,
        dropped: { rounds, secondsLeft },
      })),
    ],
  };
}
