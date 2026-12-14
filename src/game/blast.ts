import RAPIER from '@dimforge/rapier3d-compat';
import { distance, type Vec3 } from './geometry';
import type { Hittables } from './hits';
import type { GameEvent } from './model';
import { clamp } from './numbers';
import { vehicleOf } from './vehicle';

/**
 * A Blast (m, m/s): what a Tank's shell does where it bursts, or a Vehicle blowing up. Within `radius` of it the Player
 * takes Damage, `damage` at its middle and less and less further off, none at its edge (Armor taking it first);
 * everyone on foot there is knocked down, thrown away from it (at `throw` m/s from its middle, `throwEdge` from its
 * edge); every Vehicle there is shoved away from it (by up to `push` m/s, `lift` of that upwards) and worn down: one
 * within `burning` of it (its bodywork) is Burning at once, one further off loses up to `wear` of Health, less and less
 * further off, none at its edge; the Breakable Props there break and the Target Dummies fall. A Vehicle's is `vehicle`
 * times as big as that, a shell's: it reaches as much further, and sets Burning as much further off.
 */
export const BLAST = { radius: 7, damage: 80, throw: 12, throwEdge: 4, push: 8, lift: 0.5, burning: 4, wear: 50, vehicle: 1.5 };

/** How tall the Player is (m), from their feet (or their seat): a Blast hurts them by how near it is to any of that. */
const PLAYER_HEIGHT = 1.75;

/** The Damage a Blast `size` times a shell's (see BLAST) takes from the Player `metres` from it. */
export const blastDamage = (metres: number, size = 1) => BLAST.damage * clamp(1 - metres / (BLAST.radius * size), 0, 1);

/**
 * The Health a Blast `size` times a shell's (see BLAST) wears off a Vehicle whose bodywork is `metres` from it: all it
 * has, within its `burning`.
 */
export function blastWear(metres: number, size = 1) {
  const radius = BLAST.radius * size;
  const burning = BLAST.burning * size;
  return metres <= burning ? Infinity : BLAST.wear * clamp((radius - metres) / (radius - burning), 0, 1);
}

/** How near (m) `point` is to the upright line `height` tall from `feet`. */
function nearUpright(point: Vec3, feet: Vec3, height: number) {
  return distance(point, { x: feet.x, y: clamp(point.y, feet.y, feet.y + height), z: feet.z });
}

/** The Player, as a Blast finds them: where their feet are (or their seat, in a Vehicle), and what hurts them. */
export interface BlastVictim {
  feet: Vec3;
  hurt(damage: number): void;
}

/**
 * Blasts in `world`: what `struck` (the Targets, the Pedestrians, the Police Officers; struck so by no one, no Crime)
 * and the Vehicles there suffer from one; what `struckByPlayer` does, the Player's doing (a Vehicle they set Burning
 * blowing up). For the Tank's shells, the Fighter's missile, and the Vehicles that blow up.
 */
export function createBlasts(world: RAPIER.World, struck: Hittables, struckByPlayer: Hittables = struck) {
  return {
    /**
     * A Blast at `at`, `size` times a shell's (a Vehicle's, BLAST.vehicle): it hurts the Player (`player`), knocks down,
     * breaks, shoves and wears down what is near it; the Player's doing if `byPlayer`.
     */
    burst(
      at: Vec3,
      player: BlastVictim,
      tick: number,
      emit: (event: GameEvent) => void,
      { byPlayer = false, size = 1 }: { byPlayer?: boolean; size?: number } = {},
    ) {
      const radius = BLAST.radius * size;
      emit({ type: 'blast', tick, at: { ...at }, radius });
      player.hurt(blastDamage(nearUpright(at, player.feet, PLAYER_HEIGHT), size));

      // What is within it, gathered first: the world is not to be changed while it is being searched.
      const within: RAPIER.Collider[] = [];
      world.intersectionsWithShape(at, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Ball(radius), (collider) => {
        within.push(collider);
        return true;
      });

      const pushed = new Set<number>();
      const hittable = byPlayer ? struckByPlayer : struck;
      for (const collider of within) {
        const centre = collider.translation();
        const near = 1 - Math.min(radius, distance(at, centre)) / radius;
        // Away from the Blast, over the ground (straight up from right under it).
        const dx = centre.x - at.x;
        const dz = centre.z - at.z;
        const across = Math.hypot(dx, dz);
        const away = across > 1e-3 ? { x: dx / across, z: dz / across } : { x: 0, z: 0 };
        const hit = hittable.at(collider);
        if (hit) {
          const speed = BLAST.throwEdge + (BLAST.throw - BLAST.throwEdge) * near;
          const push = { x: away.x * speed, y: 0, z: away.z * speed };
          hittable.damage(hit, { damage: Infinity, push, byVehicle: true, from: at }, tick, emit);
          continue;
        }
        const body = collider.parent();
        if (!body?.isDynamic() || pushed.has(body.handle)) continue;
        pushed.add(body.handle);
        const vehicle = vehicleOf(collider);
        vehicle?.health.wear(blastWear(vehicle.distanceTo(at), size), byPlayer);
        const shove = BLAST.push * near * body.mass();
        body.applyImpulse({ x: away.x * shove, y: shove * BLAST.lift, z: away.z * shove }, true);
      }
    },
  };
}

export type Blasts = ReturnType<typeof createBlasts>;
