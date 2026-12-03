import RAPIER from '@dimforge/rapier3d-compat';
import { angleBetween } from './angles';
import { playerStart, type DistrictLayout } from './district';
import type { Vec3 } from './geometry';
import { GRAVITY, NO_INPUT, STEP_SECONDS, type GameEvent, type GameSnapshot, type InputFrame, type Look } from './model';
import { createPlayerBody } from './player';
import { isOutOfDepth, nearestShore } from './water';

export * from './model';
export { PLAYER_SHAPE } from './player';

const PLAYER_MAX_HEALTH = 100;
const PITCH_MIN = -1.0;
const PITCH_MAX = 0.6;
/** How long the Player goes under (screen fades) before the Respawn on the shore, in seconds. */
const DROWNING_SECONDS = 1.2;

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

/** Starts a simulation of a built District; the Player starts on its player-start Landmark. */
export async function createGame(district: DistrictLayout): Promise<Game> {
  await initRapier();

  const world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
  world.timestep = STEP_SECONDS;
  for (const { box: { center, halfExtents } } of district.solids) {
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(halfExtents.x, halfExtents.y, halfExtents.z).setTranslation(center.x, center.y, center.z),
    );
  }

  const player = createPlayerBody(world, playerStart(district).position);
  const look: Look = { yaw: 0, pitch: 0 };
  const health = PLAYER_MAX_HEALTH;
  let tick = 0;
  let events: GameEvent[] = [];
  /** Set while the Player is going under in deep water: where they went in and how long is left. */
  let drowning: { at: Vec3; secondsLeft: number } | undefined;

  return {
    step(input) {
      look.yaw = angleBetween(0, look.yaw + input.look.yaw);
      look.pitch = clamp(look.pitch + input.look.pitch, PITCH_MIN, PITCH_MAX);

      if (drowning) {
        drowning.secondsLeft -= STEP_SECONDS;
        if (drowning.secondsLeft <= 0) {
          const shore = nearestShore(district, drowning.at);
          player.teleport(shore.position);
          drowning = undefined;
          events.push({ type: 'player-respawned', tick: tick + 1, landmark: shore.name });
        }
      }

      const { landed } = player.step(drowning ? NO_INPUT : input, look.yaw);
      if (landed) events.push({ type: 'player-landed', tick: tick + 1 });

      if (!drowning && isOutOfDepth(district, player.feet())) {
        drowning = { at: player.feet(), secondsLeft: DROWNING_SECONDS };
        events.push({ type: 'player-in-deep-water', tick: tick + 1 });
      }

      world.step();
      tick++;
    },

    drainEvents() {
      const drained = events;
      events = [];
      return drained;
    },

    snapshot() {
      return {
        tick,
        player: {
          position: player.feet(),
          facing: player.facing,
          onGround: player.onGround,
          movement: drowning ? 'drowning' : player.locomotion,
          health,
        },
        look: { ...look },
      };
    },
  };
}
