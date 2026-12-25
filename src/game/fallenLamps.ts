import RAPIER from '@dimforge/rapier3d-compat';
import { FALLEN_LAMP_GROUPS, PAST_PEOPLE } from './collisionGroups';
import { FIXTURE_SHAPES, STREET_LAMP } from './fixtures';
import { rotate, type Vec3 } from './geometry';
import { STEP_SECONDS, type FallenLampSnapshot, type GameEvent } from './model';

/**
 * A street lamp knocked down by a Vehicle (see targets.ts), loose: its pole and globe one body, which falls, strikes
 * and bounces off whatever is there (the ground, a kerb, a wall, the Vehicle itself), rolls and comes to rest. Its pole
 * weighs `pole` kg and its globe `globe` kg; it grips what it lies on with `friction` and bounces back `bounce` of the
 * way it struck it; it slows in the air by `air` (1/s) and its turning by `spin` (1/s).
 *
 * The Vehicle strikes it `bumper` metres over its foot and carries that point on with it, as fast as it goes: its foot
 * is kicked on ahead, and the rest swings back over the Vehicle, as a real one does. Its globe smashes on the first thing
 * it strikes at `smashes` m/s or more. It lies there until `lies` seconds after it was knocked down, and then it is
 * gone (the lamp stands again on its spot a little later).
 */
export const FALLEN_LAMP = { pole: 90, globe: 3, friction: 0.6, bounce: 0.2, air: 0.05, spin: 0.3, bumper: 0.5, smashes: 2, lies: 8 };

const HEIGHT = FIXTURE_SHAPES['street-lamp'].height;
/**
 * The pole's corners, from its foot: as drawn (a three.js cylinder of so many sides), so that lying it rests on one of
 * its sides as it is seen to, and does not roll.
 */
const POLE_CORNERS = new Float32Array(
  [
    { y: 0, radius: STREET_LAMP.pole.foot },
    { y: HEIGHT, radius: STREET_LAMP.pole.top },
  ].flatMap(({ y, radius }) =>
    Array.from({ length: STREET_LAMP.pole.sides }, (_, i) => {
      const angle = (i * 2 * Math.PI) / STREET_LAMP.pole.sides;
      return [radius * Math.sin(angle), y, radius * Math.cos(angle)];
    }).flat(),
  ),
);
/** How high the globe's middle is over the foot. */
const GLOBE_UP = HEIGHT + STREET_LAMP.globe.above;
/** How far down (m) the ground its globe's shards fall to is looked for. */
const GROUND_REACH = 50;

interface FallenLamp {
  id: string;
  /** Its origin is the pole's foot. */
  body: RAPIER.RigidBody;
  /** Its globe, while whole. */
  globe?: RAPIER.Collider;
  /** How fast its globe's middle went before the world's last step (m/s). */
  globeVelocity: Vec3;
  secondsLeft: number;
}

/** The street lamps knocked down: falling, or lying where they fell. */
export function createFallenLamps(world: RAPIER.World) {
  const fallen = new Map<string, FallenLamp>();

  const remove = (lamp: FallenLamp) => {
    world.removeRigidBody(lamp.body);
    fallen.delete(lamp.id);
  };

  /** Where the globe's middle is now. */
  const globeAt = (body: RAPIER.RigidBody): Vec3 => {
    const foot = body.translation();
    const up = rotate(body.rotation(), { x: 0, y: GLOBE_UP, z: 0 });
    return { x: foot.x + up.x, y: foot.y + up.y, z: foot.z + up.z };
  };

  /** Whether `collider` touched anything in the world's last step. */
  const struck = (collider: RAPIER.Collider) => {
    let touching = false;
    world.contactPairsWith(collider, (other) => {
      world.contactPair(collider, other, (manifold) => {
        if (manifold.numContacts() > 0) touching = true;
      });
    });
    return touching;
  };

  /** The height of the ground under `point`: of the first thing fixed in place below it (not a Vehicle, nor a person). */
  const groundUnder = (point: Vec3) => {
    const ray = new RAPIER.Ray(point, { x: 0, y: -1, z: 0 });
    const hit = world.castRay(ray, GROUND_REACH, true, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC, PAST_PEOPLE);
    return hit ? point.y - hit.timeOfImpact : point.y;
  };

  return {
    /**
     * The street lamp `id`, standing with its foot at `foot`, knocked down by a Vehicle going at `push` (m/s): it falls,
     * loose (see FALLEN_LAMP).
     */
    knockDown(id: string, foot: Vec3, push: Vec3) {
      const before = fallen.get(id);
      if (before) remove(before);
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(foot.x, foot.y, foot.z)
          .setLinearDamping(FALLEN_LAMP.air)
          .setAngularDamping(FALLEN_LAMP.spin)
          .setCcdEnabled(true)
          // Vehicles shove it about without feeling it, as they do a thrown Pedestrian.
          .setDominanceGroup(-1),
      );
      const part = (shape: RAPIER.ColliderDesc, mass: number) =>
        world.createCollider(
          shape
            .setMass(mass)
            .setFriction(FALLEN_LAMP.friction)
            .setRestitution(FALLEN_LAMP.bounce)
            // Its own bounce, whatever it strikes (the ground has none of its own).
            .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max)
            .setCollisionGroups(FALLEN_LAMP_GROUPS),
          body,
        );
      part(RAPIER.ColliderDesc.convexHull(POLE_CORNERS)!, FALLEN_LAMP.pole);
      const globe = part(RAPIER.ColliderDesc.ball(STREET_LAMP.globe.radius).setTranslation(0, GLOBE_UP, 0), FALLEN_LAMP.globe);
      body.recomputeMassPropertiesFromColliders();
      const speed = Math.hypot(push.x, push.z);
      if (speed > 0) {
        // The blow that brings the point struck up to the Vehicle's speed, the pole turning about its middle as it goes:
        // the point goes at J/m + J·d²/I for a blow J that far (d) below the middle.
        const struckAt = { x: foot.x, y: foot.y + FALLEN_LAMP.bumper, z: foot.z };
        const below = body.worldCom().y - struckAt.y;
        const { x, y, z } = body.principalInertia();
        // About a level axis: the largest (about its own axis it turns far more easily).
        const blow = speed / (1 / body.mass() + (below * below) / Math.max(x, y, z));
        body.applyImpulseAtPoint({ x: (push.x / speed) * blow, y: 0, z: (push.z / speed) * blow }, struckAt, true);
      }
      fallen.set(id, { id, body, globe, globeVelocity: { x: 0, y: 0, z: 0 }, secondsLeft: FALLEN_LAMP.lies });
    },

    /**
     * One step, before the world's: a globe that struck something in the world's last step, fast enough, smashes, and
     * its pole drops; one that has lain long enough is gone.
     */
    step(tick: number, emit: (event: GameEvent) => void) {
      for (const lamp of [...fallen.values()]) {
        lamp.secondsLeft -= STEP_SECONDS;
        if (lamp.secondsLeft <= 0) {
          remove(lamp);
          continue;
        }
        const { body, globe } = lamp;
        if (!globe) continue;
        const at = globeAt(body);
        const { x, y, z } = lamp.globeVelocity;
        if (Math.hypot(x, y, z) >= FALLEN_LAMP.smashes && struck(globe)) {
          emit({ type: 'street-lamp-globe-smashed', tick, lamp: lamp.id, at, velocity: { x, y, z }, ground: groundUnder(at) });
          world.removeCollider(globe, true);
          body.recomputeMassPropertiesFromColliders();
          lamp.globe = undefined;
          continue;
        }
        lamp.globeVelocity = { ...body.velocityAtPoint(at) };
      }
    },

    snapshot: (): FallenLampSnapshot[] =>
      [...fallen.values()].map(({ id, body, globe, secondsLeft }) => ({
        id,
        foot: { ...body.translation() },
        rotation: { ...body.rotation() },
        globe: globe !== undefined,
        secondsLeft,
      })),
  };
}
