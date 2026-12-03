import RAPIER from '@dimforge/rapier3d-compat';
import { angleBetween, lerpAngle } from './angles';
import { playerStart, vehicleParkings, type WorldLayout } from './district';
import { scaled, type Vec3 } from './geometry';
import { canFight, GRAVITY, NO_INPUT, STEP_SECONDS, type GameEvent, type GameSnapshot, type InputFrame, type Look } from './model';
import { clamp } from './numbers';
import { createPlayerBody } from './player';
import { createVehicleBody, type DriverControls } from './vehicle';
import { createVehicleSeat, type SeatVehicle } from './vehicleSeat';
import { VEHICLE_TYPES } from './vehicleTypes';
import { createTargets } from './targets';
import { hillMesh } from './island';
import { addFixtures } from './fixtures';
import { createCombat } from './combat';
import { createVehicleRespawn } from './vehicleRespawn';
import { isOutOfDepth, nearestShore } from './water';

export * from './model';
export { PLAYER_SHAPE, RUN_SPEED, WALK_SPEED } from './player';
export { MODEL_SCALE as VEHICLE_MODEL_SCALE, VEHICLE_KINDS, VEHICLE_TYPES, type VehicleKind, type VehicleType } from './vehicleTypes';
export { DUMMY_SHAPE, PROP_SHAPES, type PropShape } from './targets';
export type { PropKind } from './district';
export { FIXTURE_SHAPES, fixtureRotation, type Fixture, type FixtureKind } from './fixtures';
export type { Vec3 } from './geometry';

const PLAYER_MAX_HEALTH = 100;
const PITCH_MIN = -1.0;
const PITCH_MAX = 0.6;
/** How long Drowning lasts (the screen fades) before the Respawn on the shore, in seconds. */
const DROWNING_SECONDS = 1.2;
/** At this ground speed (m/s) or more the Vehicle rams: it smashes through Breakable Props and knocks Target Dummies down. */
const RAMMING_SPEED = 5;
/** Ramming looks this many steps ahead along the Vehicle's way, so it breaks what it hits before bumping into it. */
const RAMMING_LOOKAHEAD_STEPS = 2;
/** …and this far (m) around the chassis there. */
const RAMMING_MARGIN = 0.1;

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

/** Starts a simulation of a built City (or one District on its own); the Player starts on its player-start Landmark. */
export async function createGame(layout: WorldLayout): Promise<Game> {
  await initRapier();

  const world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
  world.timestep = STEP_SECONDS;
  for (const { box: { center, halfExtents }, rotation } of layout.solids) {
    const solid = RAPIER.ColliderDesc.cuboid(halfExtents.x, halfExtents.y, halfExtents.z).setTranslation(
      center.x,
      center.y,
      center.z,
    );
    world.createCollider(rotation ? solid.setRotation(rotation) : solid);
  }

  for (const hill of layout.hills) {
    const { vertices, indices } = hillMesh(hill);
    world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices));
  }

  addFixtures(world, layout);

  const player = createPlayerBody(world, playerStart(layout).position);
  /** Every Vehicle, parked on its Landmark (its id), with its Respawn there. */
  const vehicles = vehicleParkings(layout).map((parking) => {
    const body = createVehicleBody(world, VEHICLE_TYPES[parking.vehicle], parking.position, parking.heading);
    /** It lies in water too deep to drive out of. */
    const sunk = () => isOutOfDepth(layout, body.position());
    return { id: parking.name, body, sunk, usable: () => !sunk(), respawn: createVehicleRespawn(body, parking, sunk) };
  });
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
    vehicles: vehicles satisfies SeatVehicle[],
    canStandAt: (feet) => !isOutOfDepth(layout, feet),
    emit,
  });
  const standing = () => !drowning && player.onGround;
  const targets = createTargets(world, layout);
  const combat = createCombat(world, player, targets);
  const updateLook = (input: InputFrame) => {
    look.yaw = angleBetween(0, look.yaw + input.look.yaw);
    look.pitch = clamp(look.pitch + input.look.pitch, PITCH_MIN, PITCH_MAX);
    const looked = input.look.yaw !== 0 || input.look.pitch !== 0;
    secondsSinceLook = looked ? 0 : secondsSinceLook + STEP_SECONDS;
    const driven = seat.vehicle;
    if (driven && seat.seated() && secondsSinceLook >= LOOK_RECENTRE_DELAY) {
      const alpha = LOOK_RECENTRE_RATE * STEP_SECONDS;
      look.yaw = angleBetween(0, lerpAngle(look.yaw, driven.body.heading(), alpha));
      look.pitch += (VEHICLE_LOOK_PITCH - look.pitch) * alpha;
    }
  };

  const stepOnFoot = (input: InputFrame) => {
    if (drowning) {
      drowning.secondsLeft -= STEP_SECONDS;
      if (drowning.secondsLeft <= 0) {
        const shore = nearestShore(layout, drowning.at);
        player.teleport(shore.position);
        drowning = undefined;
        emit({ type: 'respawn', tick: tick + 1, subject: 'player', landmark: shore.name });
      }
    }

    const stand = drowning || seat.mode === 'entering';
    const fighting = combat.restrain(input);
    const { landed } = player.step(stand ? NO_INPUT : fighting.input, look.yaw, fighting.turn);
    // Sinking onto the seabed while Drowning is not a landing worth telling anyone about.
    if (landed && !drowning) emit({ type: 'player-landed', tick: tick + 1 });

    if (!drowning && isOutOfDepth(layout, player.feet())) {
      drowning = { at: player.feet(), secondsLeft: DROWNING_SECONDS };
      seat.cancelEntering();
      emit({ type: 'player-drowning', tick: tick + 1 });
    }
  };

  /** At speed a Vehicle breaks the targets it is about to hit, so it goes straight through them. */
  const ram = (vehicle: (typeof vehicles)[number]['body']) => {
    const velocity = vehicle.velocity();
    if (Math.hypot(velocity.x, velocity.z) < RAMMING_SPEED) return;
    vehicle.touching(scaled(velocity, STEP_SECONDS * RAMMING_LOOKAHEAD_STEPS), RAMMING_MARGIN, (collider) => {
      const id = targets.at(collider);
      if (id) targets.damage(id, { damage: Infinity, push: velocity }, tick + 1, emit);
    });
  };

  /** Only the driver drives their Vehicle; while Exiting (and with nobody in it) a Vehicle brakes. */
  const driving = (input: InputFrame, vehicle: SeatVehicle) =>
    seat.mode === 'in-vehicle' && seat.vehicle === vehicle ? driverControls(input) : undefined;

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

      // Fighting is for the Player on foot only: not while Drowning, Entering or in the Vehicle.
      combat.step(input, canFight(seat.mode, drowning ? 'drowning' : player.locomotion), look, tick + 1, emit);

      // Driven into deep water: the Player is thrown out into the sea (and Drowns, then Respawns on the shore).
      const occupied = vehicles.find((vehicle) => vehicle === seat.vehicle);
      if (occupied?.sunk()) {
        seat.forceExit(tick + 1);
        occupied.respawn.driverLeftInWater();
      }
      if (!seat.seated()) stepOnFoot(input);
      for (const vehicle of vehicles) {
        vehicle.respawn.step(tick + 1, { inVehicle: seat.vehicle === vehicle, feet: player.feet() }, emit);
      }
      targets.step(tick + 1, emit);
      for (const vehicle of vehicles) {
        vehicle.body.step(driving(input, vehicle));
        ram(vehicle.body);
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
      const seated = seat.seated();
      return {
        tick,
        player: {
          position: seated ? seat.seatPosition() : player.feet(),
          facing: seated && seat.vehicle ? seat.vehicle.body.heading() : player.facing,
          onGround: seated ? false : player.onGround,
          movement: drowning ? 'drowning' : seated ? 'idle' : player.locomotion,
          mode: seat.mode,
          canEnterVehicle: seat.canEnter(standing()),
          ...(seat.vehicle && { vehicle: seat.vehicle.id }),
          health,
          ...combat.snapshot(look),
        },
        vehicles: vehicles.map((vehicle) => ({
          id: vehicle.id,
          kind: vehicle.body.type.kind,
          position: vehicle.body.position(),
          rotation: vehicle.body.rotation(),
          heading: vehicle.body.heading(),
          speed: vehicle.body.speed(),
          steering: vehicle.body.steering,
          wheelSpin: vehicle.body.wheelSpin(),
          occupied: seat.vehicle === vehicle,
          flipped: vehicle.body.flipped(),
        })),
        dummies: targets.dummies(),
        props: targets.props(),
        look: { ...look },
      };
    },
  };
}
