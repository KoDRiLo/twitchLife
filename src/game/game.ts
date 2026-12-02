import RAPIER from '@dimforge/rapier3d-compat';

/** Fixed simulation step: every `step` advances the world by exactly this many seconds. */
export const STEP_SECONDS = 1 / 60;

const GRAVITY = -9.81;
const PLAYER_RADIUS = 0.35;
const PLAYER_HALF_HEIGHT = 0.55;

/** The Player's capsule; the renderer draws the same shape. */
export const PLAYER_SHAPE = {
  radius: PLAYER_RADIUS,
  /** Half the length of the capsule's cylindrical part. */
  halfHeight: PLAYER_HALF_HEIGHT,
  /** Distance from the feet to the capsule's centre. */
  feetToCentre: PLAYER_HALF_HEIGHT + PLAYER_RADIUS,
} as const;
const CONTROLLER_SKIN = 0.01;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Data-only description of a District. Grows into the tile grid + Landmarks format in #22. */
export interface DistrictDefinition {
  /** Edge length of the square, flat ground, in metres. */
  size: number;
  /** Where the Player's feet start. */
  playerSpawn: Vec3;
}

/** Device-independent player intent for one step. Fields arrive with the features that need them (#21+). */
export type InputFrame = Record<string, never>;

export const NO_INPUT: InputFrame = {};

export interface PlayerSnapshot {
  /** Position of the Player's feet. */
  position: Vec3;
  onGround: boolean;
}

export interface GameSnapshot {
  tick: number;
  player: PlayerSnapshot;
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

export async function createGame(district: DistrictDefinition): Promise<Game> {
  await initRapier();

  const world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
  world.timestep = STEP_SECONDS;

  const groundHalf = district.size / 2;
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(groundHalf, 0.5, groundHalf).setTranslation(0, -0.5, 0),
  );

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
  controller.enableSnapToGround(0.3);

  let tick = 0;
  let verticalVelocity = 0;
  let onGround = false;
  let events: GameEvent[] = [];

  return {
    step() {
      verticalVelocity = onGround ? 0 : verticalVelocity + GRAVITY * STEP_SECONDS;

      controller.computeColliderMovement(playerCollider, {
        x: 0,
        y: verticalVelocity * STEP_SECONDS,
        z: 0,
      });
      const movement = controller.computedMovement();
      const wasOnGround = onGround;
      onGround = controller.computedGrounded();
      if (onGround && !wasOnGround) events.push({ type: 'player-landed', tick: tick + 1 });

      const current = playerBody.translation();
      playerBody.setNextKinematicTranslation({
        x: current.x + movement.x,
        y: current.y + movement.y,
        z: current.z + movement.z,
      });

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
          onGround,
        },
      };
    },
  };
}
