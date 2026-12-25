/**
 * Who touches whom, as Rapier's interaction groups (the upper 16 bits what a collider is, the lower 16 what it
 * touches): most things are everything and touch everything. A thrown Pedestrian's limbs (see ragdoll.ts) touch only
 * the world and, while it flies and tumbles, the Vehicles: not each other, nor the upright bodies of the Player and the
 * Pedestrians, who walk through them; once it lies still, Vehicles drive through it too. A knocked-down street lamp
 * (see fallenLamps.ts) touches everything but those upright bodies, who walk through it too; Vehicles' wheels bump over
 * it. What else looks for walls, the ground or someone to hit looks past limbs and fallen lamps.
 */

const ALL = 0xffff;
const groups = (memberships: number, filter: number) => (((memberships & ALL) << 16) | (filter & ALL)) >>> 0;

/** A thrown Pedestrian's limb. */
const LIMB = 1 << 1;
/** The upright body of the Player, a Pedestrian or a Police Officer. */
const WALKER = 1 << 2;
/** A Vehicle's chassis. */
const VEHICLE = 1 << 3;
/** A knocked-down street lamp. */
const FALLEN_LAMP = 1 << 4;

/** A limb of a body flying or tumbling: touches the world and the Vehicles. */
export const LIMB_GROUPS = groups(LIMB, ALL & ~LIMB & ~WALKER);
/** A limb of a body lying still: touches the world only. */
export const LYING_LIMB_GROUPS = groups(LIMB, ALL & ~LIMB & ~WALKER & ~VEHICLE);
/** A knocked-down street lamp: touches everything but upright bodies. */
export const FALLEN_LAMP_GROUPS = groups(FALLEN_LAMP, ALL & ~WALKER);
/** The Player's or a Pedestrian's upright body: touches everything but limbs and fallen lamps. */
export const WALKER_GROUPS = groups(WALKER, ALL & ~LIMB & ~FALLEN_LAMP);
/** A Vehicle's chassis: touches everything (but the limbs of a body lying still, which do not touch it). */
export const VEHICLE_GROUPS = groups(VEHICLE, ALL);
/** For a query (a ray, a shape, a step of a character controller) that looks past limbs and fallen lamps. */
export const PAST_LIMBS = groups(ALL, ALL & ~LIMB & ~FALLEN_LAMP);
/** For a Vehicle's wheels, which roll over limbs as if they were not there, but bump over a fallen lamp. */
export const WHEEL_RAYS = groups(ALL, ALL & ~LIMB);
/**
 * For a query that looks past people (limbs and upright bodies alike: the police's bullets fly by them harmlessly), and
 * past fallen lamps.
 */
export const PAST_PEOPLE = groups(ALL, ALL & ~LIMB & ~WALKER & ~FALLEN_LAMP);
