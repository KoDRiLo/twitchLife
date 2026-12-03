import RAPIER from '@dimforge/rapier3d-compat';
import { angleBetween } from './angles';

/** Fixed simulation step: every `step` advances the world by exactly this many seconds. */
export const STEP_SECONDS = 1 / 60;

const GRAVITY = -9.81;
const PLAYER_RADIUS = 0.35;
const PLAYER_HALF_HEIGHT = 0.55;
const CONTROLLER_SKIN = 0.01;
/** Highest ledge (curb, step) the Player walks up without jumping, in metres. */
const MAX_STEP_HEIGHT = 0.35;
/** Narrowest ledge top the Player can step onto, in metres. */
const MIN_STEP_WIDTH = 0.2;
/** How far down the Player sticks to the ground when walking off small drops, in metres. */
const SNAP_TO_GROUND_DISTANCE = 0.3;
const PLAYER_MAX_HEALTH = 100;

const WALK_SPEED = 3.5;
const RUN_SPEED = 7;
/** How quickly horizontal velocity approaches the wanted velocity on the ground (1/s). */
const GROUND_RESPONSE = 12;
/** How fast the Player's body turns towards the movement direction (rad/s). */
const TURN_SPEED = 10;
/** Upward speed at take-off; gives a jump of about 1.3 m. */
const JUMP_SPEED = 5;

const PITCH_MIN = -1.0;
const PITCH_MAX = 0.6;

/** The Player's capsule; the renderer draws the same shape. */
export const PLAYER_SHAPE = {
  radius: PLAYER_RADIUS,
  /** Half the length of the capsule's cylindrical part. */
  halfHeight: PLAYER_HALF_HEIGHT,
  /** Distance from the feet to the capsule's centre. */
  feetToCentre: PLAYER_HALF_HEIGHT + PLAYER_RADIUS,
} as const;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** A solid axis-aligned box standing in the District (buildings, walls, steps). */
export interface Box {
  center: Vec3;
  halfExtents: Vec3;
}

/** Data-only description of a District. Grows into the tile grid + Landmarks format in #22. */
export interface DistrictDefinition {
  /** Edge length of the square, flat ground, in metres. */
  size: number;
  /** Where the Player's feet start. */
  playerSpawn: Vec3;
  boxes: Box[];
}

/** A view direction in radians. yaw: positive turns left, 0 looks towards -Z; pitch: positive looks up. */
export interface Look {
  yaw: number;
  pitch: number;
}

/** Device-independent Player intent for one step. */
export interface InputFrame {
  /** Wanted movement relative to the look direction: x = right, z = forward; each in -1..1. */
  move: { x: number; z: number };
  run: boolean;
  /** Held jump; a jump starts only on the step it goes from released to held. */
  jump: boolean;
  /** Change of look direction for this step. */
  look: Look;
}

export const NO_INPUT: InputFrame = {
  move: { x: 0, z: 0 },
  run: false,
  jump: false,
  look: { yaw: 0, pitch: 0 },
};

export type Movement = 'idle' | 'walk' | 'run' | 'airborne';

export interface PlayerSnapshot {
  /** Position of the Player's feet. */
  position: Vec3;
  /** Direction the Player's body faces, as a yaw in radians (0 faces -Z). */
  facing: number;
  onGround: boolean;
  movement: Movement;
  health: number;
}

export interface GameSnapshot {
  tick: number;
  player: PlayerSnapshot;
  /** Where the Player looks. */
  look: Look;
}

export type GameEvent = { type: 'player-landed'; tick: number };

export interface Game {
  step(input: InputFrame): void;
  snapshot(): GameSnapshot;
  /** Returns every event since the last call, oldest first, and forgets them. */
  drainEvents(): GameEvent[];
}

let rapierReady: Promise<void> | undefined;

function initRapier(): Promise<void> {
  rapierReady ??= RAPIER.init();
  return rapierReady;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export async function createGame(district: DistrictDefinition): Promise<Game> {
  await initRapier();

  const world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
  world.timestep = STEP_SECONDS;

  const groundHalf = district.size / 2;
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(groundHalf, 0.5, groundHalf).setTranslation(0, -0.5, 0),
  );
  for (const { center, halfExtents } of district.boxes) {
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(halfExtents.x, halfExtents.y, halfExtents.z).setTranslation(
        center.x,
        center.y,
        center.z,
      ),
    );
  }

  const spawn = district.playerSpawn;
  const playerBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      spawn.x,
      spawn.y + PLAYER_SHAPE.feetToCentre,
      spawn.z,
    ),
  );
  const playerCollider = world.createCollider(
    RAPIER.ColliderDesc.capsule(PLAYER_SHAPE.halfHeight, PLAYER_SHAPE.radius),
    playerBody,
  );
  const controller = world.createCharacterController(CONTROLLER_SKIN);
  controller.enableSnapToGround(SNAP_TO_GROUND_DISTANCE);
  controller.enableAutostep(MAX_STEP_HEIGHT, MIN_STEP_WIDTH, false);

  let tick = 0;
  let events: GameEvent[] = [];
  const look: Look = { yaw: 0, pitch: 0 };
  const health = PLAYER_MAX_HEALTH;
  const velocity = { x: 0, y: 0, z: 0 };
  let onGround = false;
  let jumpHeld = false;
  let facing = 0;
  let movement: Movement = 'airborne';

  return {
    step(input) {
      look.yaw = angleBetween(0, look.yaw + input.look.yaw);
      look.pitch = clamp(look.pitch + input.look.pitch, PITCH_MIN, PITCH_MAX);

      // Wanted horizontal velocity, relative to the look direction (yaw 0 looks towards -Z).
      const sin = Math.sin(look.yaw);
      const cos = Math.cos(look.yaw);
      const length = Math.hypot(input.move.x, input.move.z);
      const scale = length > 1 ? 1 / length : 1;
      const right = input.move.x * scale;
      const ahead = input.move.z * scale;
      const speed = input.run ? RUN_SPEED : WALK_SPEED;
      const wantedX = (right * cos - ahead * sin) * speed;
      const wantedZ = (-right * sin - ahead * cos) * speed;

      if (length > 0) {
        const turn = angleBetween(facing, Math.atan2(-wantedX, -wantedZ));
        const maxTurn = TURN_SPEED * STEP_SECONDS;
        facing = angleBetween(0, facing + clamp(turn, -maxTurn, maxTurn));
      }

      const response = Math.min(1, GROUND_RESPONSE * STEP_SECONDS);
      velocity.x += (wantedX - velocity.x) * response;
      velocity.z += (wantedZ - velocity.z) * response;
      velocity.y = onGround ? 0 : velocity.y + GRAVITY * STEP_SECONDS;
      const jumpPressed = input.jump && !jumpHeld;
      jumpHeld = input.jump;
      if (jumpPressed && onGround) {
        velocity.y = JUMP_SPEED;
        onGround = false;
      }

      const wantedRise = velocity.y * STEP_SECONDS;
      controller.computeColliderMovement(playerCollider, {
        x: velocity.x * STEP_SECONDS,
        y: wantedRise,
        z: velocity.z * STEP_SECONDS,
      });
      const moved = controller.computedMovement();
      // Bumped into something overhead: the jump is over.
      if (wantedRise > 0 && moved.y < wantedRise / 2) velocity.y = 0;
      const wasOnGround = onGround;
      onGround = controller.computedGrounded();
      if (onGround && !wasOnGround) events.push({ type: 'player-landed', tick: tick + 1 });

      const current = playerBody.translation();
      playerBody.setNextKinematicTranslation({
        x: current.x + moved.x,
        y: current.y + moved.y,
        z: current.z + moved.z,
      });

      movement = !onGround ? 'airborne' : length === 0 ? 'idle' : input.run ? 'run' : 'walk';

      world.step();
      tick++;
    },

    drainEvents() {
      const drained = events;
      events = [];
      return drained;
    },

    snapshot() {
      const body = playerBody.translation();
      return {
        tick,
        player: {
          position: { x: body.x, y: body.y - PLAYER_SHAPE.feetToCentre, z: body.z },
          facing,
          onGround,
          movement,
          health,
        },
        look: { ...look },
      };
    },
  };
}
