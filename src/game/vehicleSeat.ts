import type { Vec3 } from './geometry';
import { isSeated, STEP_SECONDS, type GameEvent, type LandmarkName, type PlayerMode } from './model';
import { PLAYER_SHAPE, type PlayerBody } from './player';
import type { VehicleBody } from './vehicle';
import type { VehicleType } from './vehicleTypes';

/** How close (metres from the Vehicle's outline) the Player must stand to Enter it. */
const ENTER_REACH = 2.5;
const ENTER_SECONDS = 0.5;
/** Shortest Exiting; it also lasts until the Vehicle is below EXIT_SPEED. */
const EXIT_SECONDS = 0.4;
const EXIT_SPEED = 1;
/** Where the Player sits, relative to the chassis centre (the driver sits on the left), a little above its floor. */
const seatIn = (type: VehicleType): Vec3 => ({ x: -Math.min(0.4, type.halfWidth / 2), y: 0.2 - type.halfHeight, z: 0.1 });
/** Beside each door, relative to the chassis centre: the driver's first. */
const DOOR_GAP = PLAYER_SHAPE.radius + 0.3;
const doorsOf = (type: VehicleType): Vec3[] =>
  [-1, 1].map((side) => ({ x: side * (type.halfWidth + DOOR_GAP), y: 0, z: -0.2 }));
/** On top of the Vehicle, relative to the chassis centre. */
const roofOf = (type: VehicleType): Vec3 => ({ x: 0, y: type.halfHeight + 0.5, z: 0 });

/** A Vehicle the Player can get into: its id (its parking Landmark), its body, and whether it can be driven now. */
export interface SeatVehicle {
  id: LandmarkName;
  body: VehicleBody;
  /** False while it cannot be driven (sunk). */
  usable(): boolean;
}

type Seat =
  | { mode: 'on-foot' }
  | { mode: 'entering'; vehicle: SeatVehicle; secondsLeft: number }
  | { mode: 'in-vehicle'; vehicle: SeatVehicle }
  | { mode: 'exiting'; vehicle: SeatVehicle; secondsLeft: number };

/**
 * The Player's place relative to the Vehicles: On foot ↔ Entering → In vehicle → Exiting → On foot. F next to Vehicles
 * starts Entering the nearest one that can be driven, F in one starts Exiting when allowed; otherwise it is ignored.
 */
export function createVehicleSeat(options: {
  player: PlayerBody;
  vehicles: SeatVehicle[];
  /** False where the Player must not be put down (out of their depth in water). */
  canStandAt: (feet: Vec3) => boolean;
  emit: (event: GameEvent) => void;
}) {
  const { player, vehicles, canStandAt, emit } = options;
  let seat: Seat = { mode: 'on-foot' };

  /** Where the Player can step out of `body`: beside the driver's door, else the passenger's, else nowhere. */
  const exitSpot = (body: VehicleBody) =>
    doorsOf(body.type)
      .map(body.toWorld)
      .map((door) => player.standingSpotAt(door, body.chassis))
      .find((feet) => feet !== undefined && canStandAt(feet));

  /** The Vehicle the Player would Enter: on foot, standing, and the nearest drivable one within reach. */
  const toEnter = (standing: boolean) => {
    if (seat.mode !== 'on-foot' || !standing) return undefined;
    const feet = player.feet();
    return vehicles
      .filter((vehicle) => vehicle.usable())
      .map((vehicle) => ({ vehicle, distance: vehicle.body.distanceTo(feet) }))
      .filter(({ distance }) => distance <= ENTER_REACH)
      .sort((a, b) => a.distance - b.distance)[0]?.vehicle;
  };

  return {
    get mode(): PlayerMode {
      return seat.mode;
    },

    /** The Vehicle the Player is in or getting in or out of. */
    get vehicle(): SeatVehicle | undefined {
      return seat.mode === 'on-foot' ? undefined : seat.vehicle;
    },

    canEnter: (standing: boolean) => toEnter(standing) !== undefined,

    interact(standing: boolean) {
      const vehicle = toEnter(standing);
      if (vehicle) seat = { mode: 'entering', vehicle, secondsLeft: ENTER_SECONDS };
      else if (seat.mode === 'in-vehicle' && exitSpot(seat.vehicle.body)) {
        seat = { mode: 'exiting', vehicle: seat.vehicle, secondsLeft: EXIT_SECONDS };
      }
    },

    /** Gives up Entering, e.g. when the Player starts Drowning. */
    cancelEntering() {
      if (seat.mode === 'entering') seat = { mode: 'on-foot' };
    },

    /** Advances Entering / Exiting by one step; `tick` is the step's number for events. */
    step(tick: number) {
      if (seat.mode === 'entering') {
        seat.secondsLeft -= STEP_SECONDS;
        if (seat.secondsLeft > 0) return;
        seat = { mode: 'in-vehicle', vehicle: seat.vehicle };
        player.setSolid(false);
        emit({ type: 'vehicle-entered', tick, vehicle: seat.vehicle.id });
      } else if (seat.mode === 'exiting') {
        const { vehicle } = seat;
        seat.secondsLeft -= STEP_SECONDS;
        if (seat.secondsLeft > 0 || Math.abs(vehicle.body.speed()) > EXIT_SPEED) return;
        const feet = exitSpot(vehicle.body);
        if (!feet) {
          seat = { mode: 'in-vehicle', vehicle }; // the doors got blocked while stopping
          return;
        }
        seat = { mode: 'on-foot' };
        player.setSolid(true);
        player.teleport(feet);
        emit({ type: 'vehicle-exited', tick, vehicle: vehicle.id });
      }
    },

    /**
     * An Exit at once, e.g. as the Vehicle sinks: beside a door with room for the Player (water or not), else on the
     * roof.
     */
    forceExit(tick: number) {
      if (seat.mode === 'on-foot') return;
      const wasSeated = isSeated(seat.mode);
      const { body, id } = seat.vehicle;
      seat = { mode: 'on-foot' };
      player.setSolid(true);
      if (!wasSeated) return; // still Entering: the Player is outside anyway
      const beside = doorsOf(body.type)
        .map(body.toWorld)
        .map((door) => player.standingSpotAt(door, body.chassis))
        .find((feet) => feet !== undefined);
      player.teleport(beside ?? body.toWorld(roofOf(body.type)));
      emit({ type: 'vehicle-exited', tick, vehicle: id });
    },

    /** The Player is in the Vehicle or getting in or out. */
    occupied: () => seat.mode !== 'on-foot',

    seated: () => isSeated(seat.mode),
    /** Where the Player sits in the Vehicle they are in. */
    seatPosition: () => {
      if (seat.mode === 'on-foot') return player.feet();
      const { body } = seat.vehicle;
      return body.toWorld(seatIn(body.type));
    },
  };
}
