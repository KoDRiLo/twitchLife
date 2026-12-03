import RAPIER from '@dimforge/rapier3d-compat';
import { angleBetween, lerpAngle } from './angles';
import { playerStart, vehicleParking, type DistrictLayout } from './district';
import type { Vec3 } from './geometry';
import {
  GRAVITY,
  NO_INPUT,
  STEP_SECONDS,
  type GameEvent,
  type GameSnapshot,
  type InputFrame,
  type Look,
  type PlayerMode,
} from './model';
import { clamp } from './numbers';
import { createPlayerBody, PLAYER_SHAPE } from './player';
import { createVehicleBody, VEHICLE_SHAPE, type DriverControls } from './vehicle';
import { isOutOfDepth, nearestShore } from './water';

export * from './model';
export { PLAYER_SHAPE } from './player';
export { VEHICLE_SHAPE } from './vehicle';

const PLAYER_MAX_HEALTH = 100;
const PITCH_MIN = -1.0;
const PITCH_MAX = 0.6;
/** How long Drowning lasts (the screen fades) before the Respawn on the shore, in seconds. */
const DROWNING_SECONDS = 1.2;

/** How close (metres from the car's outline) the Player must stand to Enter the Vehicle. */
const ENTER_REACH = 2.5;
const ENTER_SECONDS = 0.5;
const EXIT_SECONDS = 0.4;
/** Where the Player sits, relative to the chassis centre (the driver sits on the left). */
const SEAT: Vec3 = { x: -0.4, y: -VEHICLE_SHAPE.halfHeight, z: 0.1 };
/** Where the Player's feet go on Exit, relative to the chassis centre: beside the door, a little above the ground. */
const DOOR_GAP = PLAYER_SHAPE.radius + 0.3;
const DRIVER_EXIT: Vec3 = { x: -(VEHICLE_SHAPE.halfWidth + DOOR_GAP), y: -0.3, z: -0.2 };
const PASSENGER_EXIT: Vec3 = { ...DRIVER_EXIT, x: -DRIVER_EXIT.x };
/** In a Vehicle the look swings back behind it once the mouse has been still this long (s)… */
const LOOK_RECENTRE_DELAY = 1;
/** …at this rate (1/s). */
const LOOK_RECENTRE_RATE = 3;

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

/** Driver controls from an InputFrame: forward/back is throttle, left/right steers. */
const driverControls = (input: InputFrame): DriverControls => ({
  throttle: clamp(input.move.z, -1, 1),
  steer: clamp(-input.move.x, -1, 1),
  handbrake: input.handbrake,
});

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
  const vehicle = createVehicleBody(world, vehicleParking(district).position);
  const look: Look = { yaw: 0, pitch: 0 };
  const health = PLAYER_MAX_HEALTH;
  let tick = 0;
  let events: GameEvent[] = [];
  let interactHeld = false;
  let secondsSinceLook = 0;
  /** Set while the Player is Drowning: where they went out of their depth and how long is left. */
  let drowning: { at: Vec3; secondsLeft: number } | undefined;
  let mode: PlayerMode = 'on-foot';
  /** Time left in Entering or Exiting, and for Exiting the door to step out of. */
  let transition: { secondsLeft: number; door?: Vec3 } | undefined;

  const emit = (event: GameEvent) => events.push(event);
  const canEnterVehicle = () =>
    mode === 'on-foot' && !drowning && player.onGround && vehicle.distanceTo(player.feet()) <= ENTER_REACH;

  /** True when the Player's capsule would fit with its feet at `feet`, touching nothing but the Vehicle. */
  const roomFor = (feet: Vec3) =>
    world.intersectionWithShape(
      { x: feet.x, y: feet.y + PLAYER_SHAPE.feetToCentre, z: feet.z },
      { x: 0, y: 0, z: 0, w: 1 },
      new RAPIER.Capsule(PLAYER_SHAPE.halfHeight, PLAYER_SHAPE.radius),
      undefined,
      undefined,
      player.collider,
      vehicle.chassis,
    ) === null;

  /** The door the Player can step out of: the driver's, else the passenger's, else none. */
  const freeDoor = () => [DRIVER_EXIT, PASSENGER_EXIT].map(vehicle.toWorld).find(roomFor);

  /** Handles F: starts Entering or Exiting when the Player may; otherwise ignores it. */
  const interact = () => {
    if (canEnterVehicle()) {
      mode = 'entering';
      transition = { secondsLeft: ENTER_SECONDS };
    } else if (mode === 'in-vehicle') {
      const door = freeDoor();
      if (!door) return;
      mode = 'exiting';
      transition = { secondsLeft: EXIT_SECONDS, door };
    }
  };

  /** Advances Entering / Exiting; at the end the Player is In vehicle / On foot. */
  const advanceTransition = () => {
    if (!transition) return;
    transition.secondsLeft -= STEP_SECONDS;
    if (transition.secondsLeft > 0) return;
    if (mode === 'entering') {
      mode = 'in-vehicle';
      player.setSolid(false);
      secondsSinceLook = LOOK_RECENTRE_DELAY; // the look swings behind the Vehicle straight away
      emit({ type: 'vehicle-entered', tick: tick + 1 });
    } else if (mode === 'exiting' && transition.door) {
      mode = 'on-foot';
      player.setSolid(true);
      player.teleport(transition.door);
      emit({ type: 'vehicle-exited', tick: tick + 1 });
    }
    transition = undefined;
  };

  const updateLook = (input: InputFrame) => {
    look.yaw = angleBetween(0, look.yaw + input.look.yaw);
    look.pitch = clamp(look.pitch + input.look.pitch, PITCH_MIN, PITCH_MAX);
    secondsSinceLook = input.look.yaw !== 0 || input.look.pitch !== 0 ? 0 : secondsSinceLook + STEP_SECONDS;
    const inVehicle = mode === 'in-vehicle' || mode === 'exiting';
    if (inVehicle && secondsSinceLook >= LOOK_RECENTRE_DELAY) {
      look.yaw = angleBetween(0, lerpAngle(look.yaw, vehicle.heading(), LOOK_RECENTRE_RATE * STEP_SECONDS));
    }
  };

  const stepOnFoot = (input: InputFrame) => {
    if (drowning) {
      drowning.secondsLeft -= STEP_SECONDS;
      if (drowning.secondsLeft <= 0) {
        const shore = nearestShore(district, drowning.at);
        player.teleport(shore.position);
        drowning = undefined;
        emit({ type: 'respawn', tick: tick + 1, subject: 'player', landmark: shore.name });
      }
    }

    const stand = drowning || mode === 'entering';
    const { landed } = player.step(stand ? NO_INPUT : input, look.yaw);
    // Sinking onto the seabed while Drowning is not a landing worth telling anyone about.
    if (landed && !drowning) emit({ type: 'player-landed', tick: tick + 1 });

    if (!drowning && isOutOfDepth(district, player.feet())) {
      drowning = { at: player.feet(), secondsLeft: DROWNING_SECONDS };
      emit({ type: 'player-drowning', tick: tick + 1 });
    }
  };

  const seated = () => mode === 'in-vehicle' || mode === 'exiting';

  return {
    step(input) {
      updateLook(input);

      const interactPressed = input.interact && !interactHeld;
      interactHeld = input.interact;
      if (interactPressed) interact();
      advanceTransition();

      if (!seated()) stepOnFoot(input);
      vehicle.step(mode === 'in-vehicle' ? driverControls(input) : seated() ? driverControls(NO_INPUT) : undefined);

      world.step();
      tick++;
    },

    drainEvents() {
      const drained = events;
      events = [];
      return drained;
    },

    snapshot() {
      const inSeat = seated();
      return {
        tick,
        player: {
          position: inSeat ? vehicle.toWorld(SEAT) : player.feet(),
          facing: inSeat ? vehicle.heading() : player.facing,
          onGround: inSeat ? false : player.onGround,
          movement: drowning ? 'drowning' : inSeat ? 'idle' : player.locomotion,
          mode,
          canEnterVehicle: canEnterVehicle(),
          health,
        },
        vehicle: {
          position: vehicle.position(),
          rotation: vehicle.rotation(),
          heading: vehicle.heading(),
          speed: vehicle.speed(),
          steering: vehicle.steering,
          wheelSpin: vehicle.wheelSpin(),
          occupied: mode !== 'on-foot',
        },
        look: { ...look },
      };
    },
  };
}
