import RAPIER from '@dimforge/rapier3d-compat';
import { angleBetween, lerpAngle } from './angles';
import { playerStart, vehicleParking, type DistrictLayout } from './district';
import type { Vec3 } from './geometry';
import { GRAVITY, NO_INPUT, STEP_SECONDS, type GameEvent, type GameSnapshot, type InputFrame, type Look } from './model';
import { clamp } from './numbers';
import { createPlayerBody, PLAYER_SHAPE } from './player';
import { createVehicleBody, type DriverControls } from './vehicle';
import { createVehicleSeat } from './vehicleSeat';
import { createTargetDummies } from './targetDummies';
import { createFists } from './fists';
import { createVehicleRespawn } from './vehicleRespawn';
import { isOutOfDepth, nearestShore } from './water';

export * from './model';
export { PLAYER_SHAPE } from './player';
export { VEHICLE_SHAPE } from './vehicle';
export { DUMMY_SHAPE } from './targetDummies';
export type { Vec3 } from './geometry';

const PLAYER_MAX_HEALTH = 100;
const PITCH_MIN = -1.0;
const PITCH_MAX = 0.6;
/** How long Drowning lasts (the screen fades) before the Respawn on the shore, in seconds. */
const DROWNING_SECONDS = 1.2;
/** While punching the Player still moves, at this fraction of walking speed. */
const PUNCHING_PACE = 0.4;
/** In a Vehicle the look swings back behind it once the mouse has been still this long (s)… */
const LOOK_RECENTRE_DELAY = 1;
/** …at this rate (1/s)… */
const LOOK_RECENTRE_RATE = 3;
/** …to this pitch: slightly down at the road. */
const VEHICLE_LOOK_PITCH = -0.15;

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
  const parking = vehicleParking(district);
  const vehicle = createVehicleBody(world, parking.position);
  /** The Vehicle lies in water too deep to drive out of. */
  const vehicleSunk = () => isOutOfDepth(district, vehicle.position());
  const vehicleRespawn = createVehicleRespawn(vehicle, parking, vehicleSunk);
  const look: Look = { yaw: 0, pitch: 0 };
  const health = PLAYER_MAX_HEALTH;
  let tick = 0;
  let events: GameEvent[] = [];
  const emit = (event: GameEvent) => events.push(event);
  let interactHeld = false;
  let secondsSinceLook = 0;
  /** Set while the Player is Drowning: where they went out of their depth and how long is left. */
  let drowning: { at: Vec3; secondsLeft: number } | undefined;
  const seat = createVehicleSeat({
    player,
    vehicle,
    canStandAt: (feet) => !isOutOfDepth(district, feet),
    usable: () => !vehicleSunk(),
    emit,
  });
  const standing = () => !drowning && player.onGround;
  const dummies = createTargetDummies(world, district);
  const fists = createFists(world, player, dummies);
  let attackHeld = false;
  const updateLook = (input: InputFrame) => {
    look.yaw = angleBetween(0, look.yaw + input.look.yaw);
    look.pitch = clamp(look.pitch + input.look.pitch, PITCH_MIN, PITCH_MAX);
    const looked = input.look.yaw !== 0 || input.look.pitch !== 0;
    secondsSinceLook = looked ? 0 : secondsSinceLook + STEP_SECONDS;
    if (seat.seated() && secondsSinceLook >= LOOK_RECENTRE_DELAY) {
      const alpha = LOOK_RECENTRE_RATE * STEP_SECONDS;
      look.yaw = angleBetween(0, lerpAngle(look.yaw, vehicle.heading(), alpha));
      look.pitch += (VEHICLE_LOOK_PITCH - look.pitch) * alpha;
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

    const stand = drowning || seat.mode === 'entering';
    const moving = fists.punching
      ? { ...input, run: false, move: { x: input.move.x * PUNCHING_PACE, z: input.move.z * PUNCHING_PACE } }
      : input;
    // While punching the body keeps facing the punch.
    const { landed } = player.step(stand ? NO_INPUT : moving, look.yaw, !fists.punching);
    // Sinking onto the seabed while Drowning is not a landing worth telling anyone about.
    if (landed && !drowning) emit({ type: 'player-landed', tick: tick + 1 });

    if (!drowning && isOutOfDepth(district, player.feet())) {
      drowning = { at: player.feet(), secondsLeft: DROWNING_SECONDS };
      seat.cancelEntering();
      emit({ type: 'player-drowning', tick: tick + 1 });
    }
  };

  /** Only the driver drives; while Exiting (and with nobody in it) the Vehicle brakes. */
  const driving = (input: InputFrame) => (seat.mode === 'in-vehicle' ? driverControls(input) : undefined);

  return {
    step(input) {
      const wasSeated = seat.seated();
      updateLook(input);

      const interactPressed = input.interact && !interactHeld;
      interactHeld = input.interact;
      if (interactPressed) seat.interact(standing());
      seat.step(tick + 1);
      // Just sat down: the look swings behind the Vehicle straight away.
      if (seat.seated() && !wasSeated) secondsSinceLook = LOOK_RECENTRE_DELAY;

      const attackPressed = input.attack && !attackHeld;
      attackHeld = input.attack;
      // Fighting is for the Player on foot only: no punches while Drowning, Entering or in the Vehicle.
      const canFight = seat.mode === 'on-foot' && !drowning;
      if (!canFight) fists.stop();
      else if (attackPressed) fists.press(look.yaw);
      fists.step(tick + 1, look.yaw, emit);

      // Driven into deep water: the Player is thrown out into the sea (and Drowns, then Respawns on the shore).
      if (seat.occupied() && vehicleSunk()) {
        seat.forceExit(tick + 1);
        vehicleRespawn.driverLeftInWater();
      }
      if (!seat.seated()) stepOnFoot(input);
      vehicleRespawn.step(tick + 1, { inVehicle: seat.occupied(), feet: player.feet() }, emit);
      dummies.step(
        tick + 1,
        {
          player: seat.seated() ? undefined : { feet: player.feet(), radius: PLAYER_SHAPE.radius },
          vehicleDistanceTo: vehicle.distanceTo,
        },
        emit,
      );
      vehicle.step(driving(input));

      world.step();
      tick++;
    },

    drainEvents() {
      const drained = events;
      events = [];
      return drained;
    },

    snapshot() {
      const seated = seat.seated();
      return {
        tick,
        player: {
          position: seated ? seat.seatPosition() : player.feet(),
          facing: seated ? vehicle.heading() : player.facing,
          onGround: seated ? false : player.onGround,
          movement: drowning ? 'drowning' : seated ? 'idle' : player.locomotion,
          mode: seat.mode,
          canEnterVehicle: seat.canEnter(standing()),
          health,
          weapon: 'fists',
          combat: fists.snapshot(),
        },
        vehicle: {
          position: vehicle.position(),
          rotation: vehicle.rotation(),
          heading: vehicle.heading(),
          speed: vehicle.speed(),
          steering: vehicle.steering,
          wheelSpin: vehicle.wheelSpin(),
          occupied: seat.occupied(),
          flipped: vehicle.flipped(),
        },
        dummies: dummies.snapshot(),
        look: { ...look },
      };
    },
  };
}
