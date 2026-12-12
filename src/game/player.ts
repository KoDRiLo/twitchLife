import RAPIER from '@dimforge/rapier3d-compat';
import { angleBetween } from './angles';
import { PAST_LIMBS, WALKER_GROUPS } from './collisionGroups';
import type { Vec3 } from './geometry';
import { STEP_SECONDS, GRAVITY, type InputFrame } from './model';
import { clamp } from './numbers';

const PLAYER_RADIUS = 0.35;
const PLAYER_HALF_HEIGHT = 0.55;
const CONTROLLER_SKIN = 0.01;
/** Highest ledge (curb, step) the Player walks up without jumping, in metres. */
const MAX_STEP_HEIGHT = 0.35;
/** Narrowest ledge top the Player can step onto, in metres. */
const MIN_STEP_WIDTH = 0.2;
/** How far below a point to look for ground the Player could stand on, in metres. */
const STAND_SEARCH_DEPTH = 3;
/** How far down the Player sticks to the ground when walking off small drops, in metres. */
const SNAP_TO_GROUND_DISTANCE = 0.3;

export const WALK_SPEED = 3.5;
export const RUN_SPEED = 7;
/** How quickly horizontal velocity approaches the wanted velocity (1/s). */
const GROUND_RESPONSE = 12;
/** How fast the Player's body turns towards the movement direction (rad/s). */
const TURN_SPEED = 10;
/** Upward speed at take-off; gives a jump of about 1.3 m. */
const JUMP_SPEED = 5;

/** The Player's capsule; the renderer draws the same shape. */
export const PLAYER_SHAPE = {
  radius: PLAYER_RADIUS,
  /** Half the length of the capsule's cylindrical part. */
  halfHeight: PLAYER_HALF_HEIGHT,
  /** Distance from the feet to the capsule's centre. */
  feetToCentre: PLAYER_HALF_HEIGHT + PLAYER_RADIUS,
} as const;

export type Locomotion = 'idle' | 'walk' | 'run' | 'airborne';

/** The Player's body on foot: a Rapier kinematic character controller driven by InputFrames. */
export interface PlayerBody {
  /**
   * Moves the body for one step; `lookYaw` makes movement relative to the look direction. With `turn` false the body
   * keeps facing where it faces (e.g. while punching). Returns whether it landed.
   */
  step(input: Pick<InputFrame, 'move' | 'run' | 'jump'>, lookYaw: number, turn?: boolean): { landed: boolean };
  /** Turns the body to face `yaw` at once. */
  face(yaw: number): void;
  /** Turns the body's collider on or off (off while the Player sits in a Vehicle). */
  setSolid(solid: boolean): void;
  /** Puts the body's feet at `feet`, standing still on the ground there. */
  teleport(feet: Vec3): void;
  feet(): Vec3;
  /** The body's collider, for queries that should look past the Player. */
  readonly collider: RAPIER.Collider;
  readonly facing: number;
  readonly onGround: boolean;
  readonly locomotion: Locomotion;
  /** The furthest point from `from` towards `to` that is not inside a wall, keeping `margin` metres clear of it. */
  clearPoint(from: Vec3, to: Vec3, margin: number): Vec3;
  /** Where the Player could stand at `point`: on the ground below it, with room for the body, touching nothing but `ignoring`. */
  standingSpotAt(point: Vec3, ignoring: RAPIER.RigidBody): Vec3 | undefined;
}

export function createPlayerBody(world: RAPIER.World, start: Vec3): PlayerBody {
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(start.x, start.y + PLAYER_SHAPE.feetToCentre, start.z),
  );
  const collider = world.createCollider(
    RAPIER.ColliderDesc.capsule(PLAYER_SHAPE.halfHeight, PLAYER_SHAPE.radius).setCollisionGroups(WALKER_GROUPS),
    body,
  );
  const controller = world.createCharacterController(CONTROLLER_SKIN);
  controller.enableSnapToGround(SNAP_TO_GROUND_DISTANCE);
  controller.enableAutostep(MAX_STEP_HEIGHT, MIN_STEP_WIDTH, false);

  const velocity = { x: 0, y: 0, z: 0 };
  let onGround = false;
  let jumpHeld = false;
  let facing = 0;
  let locomotion: Locomotion = 'airborne';

  /** Wanted horizontal velocity for the input, relative to the look direction (yaw 0 looks towards -Z). */
  const wantedVelocity = (input: Pick<InputFrame, 'move' | 'run'>, lookYaw: number) => {
    const length = Math.hypot(input.move.x, input.move.z);
    const scale = length > 1 ? 1 / length : 1;
    const right = input.move.x * scale;
    const ahead = input.move.z * scale;
    const speed = input.run ? RUN_SPEED : WALK_SPEED;
    const sin = Math.sin(lookYaw);
    const cos = Math.cos(lookYaw);
    return { x: (right * cos - ahead * sin) * speed, z: (-right * sin - ahead * cos) * speed, moving: length > 0 };
  };

  const turnTowards = (x: number, z: number) => {
    const turn = angleBetween(facing, Math.atan2(-x, -z));
    const maxTurn = TURN_SPEED * STEP_SECONDS;
    facing = angleBetween(0, facing + clamp(turn, -maxTurn, maxTurn));
  };

  return {
    collider,
    step(input, lookYaw, turn = true) {
      const wanted = wantedVelocity(input, lookYaw);
      if (wanted.moving && turn) turnTowards(wanted.x, wanted.z);

      const response = Math.min(1, GROUND_RESPONSE * STEP_SECONDS);
      velocity.x += (wanted.x - velocity.x) * response;
      velocity.z += (wanted.z - velocity.z) * response;
      velocity.y = onGround ? 0 : velocity.y + GRAVITY * STEP_SECONDS;

      const jumpPressed = input.jump && !jumpHeld;
      jumpHeld = input.jump;
      if (jumpPressed && onGround) {
        velocity.y = JUMP_SPEED;
        onGround = false;
      }

      const wantedRise = velocity.y * STEP_SECONDS;
      controller.computeColliderMovement(
        collider,
        {
          x: velocity.x * STEP_SECONDS,
          y: wantedRise,
          z: velocity.z * STEP_SECONDS,
        },
        undefined,
        PAST_LIMBS,
      );
      const moved = controller.computedMovement();
      // Bumped into something overhead: the jump is over.
      if (wantedRise > 0 && moved.y < wantedRise / 2) velocity.y = 0;

      const wasOnGround = onGround;
      onGround = controller.computedGrounded();

      const current = body.translation();
      body.setNextKinematicTranslation({ x: current.x + moved.x, y: current.y + moved.y, z: current.z + moved.z });

      locomotion = !onGround ? 'airborne' : !wanted.moving ? 'idle' : input.run ? 'run' : 'walk';
      return { landed: onGround && !wasOnGround };
    },

    face(yaw) {
      facing = angleBetween(0, yaw);
    },

    setSolid(solid) {
      collider.setEnabled(solid);
    },

    teleport(feet) {
      const centre = { x: feet.x, y: feet.y + PLAYER_SHAPE.feetToCentre, z: feet.z };
      body.setTranslation(centre, true);
      body.setNextKinematicTranslation(centre);
      // Move the collider now too, so this step's movement starts from the new place.
      world.propagateModifiedBodyPositionsToColliders();
      velocity.x = velocity.y = velocity.z = 0;
      onGround = true;
    },

    feet() {
      const centre = body.translation();
      return { x: centre.x, y: centre.y - PLAYER_SHAPE.feetToCentre, z: centre.z };
    },

    get facing() {
      return facing;
    },
    get onGround() {
      return onGround;
    },
    get locomotion() {
      return locomotion;
    },
    clearPoint(from, to, margin) {
      const offset = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
      const length = Math.hypot(offset.x, offset.y, offset.z);
      if (length === 0) return to;
      const direction = { x: offset.x / length, y: offset.y / length, z: offset.z / length };
      const hit = world.castRay(new RAPIER.Ray(from, direction), length + margin, true, undefined, PAST_LIMBS, collider);
      if (!hit) return to;
      const reach = Math.max(0, hit.timeOfImpact - margin);
      return { x: from.x + direction.x * reach, y: from.y + direction.y * reach, z: from.z + direction.z * reach };
    },

    standingSpotAt(point, ignoring) {
      const ground = world.castRay(
        new RAPIER.Ray({ x: point.x, y: point.y + 1, z: point.z }, { x: 0, y: -1, z: 0 }),
        1 + STAND_SEARCH_DEPTH,
        true,
        undefined,
        PAST_LIMBS,
        collider,
        ignoring,
      );
      if (!ground) return undefined;
      const feet = { x: point.x, y: point.y + 1 - ground.timeOfImpact, z: point.z };
      const lift = CONTROLLER_SKIN * 5; // just clear of the ground
      const blocked = world.intersectionWithShape(
        { x: feet.x, y: feet.y + PLAYER_SHAPE.feetToCentre + lift, z: feet.z },
        { x: 0, y: 0, z: 0, w: 1 },
        new RAPIER.Capsule(PLAYER_SHAPE.halfHeight, PLAYER_SHAPE.radius),
        undefined,
        PAST_LIMBS,
        collider,
        ignoring,
      );
      return blocked ? undefined : feet;
    },
  };
}
