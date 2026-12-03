import type { Vec3 } from './geometry';
import { isSeated, STEP_SECONDS, type GameEvent, type PlayerMode } from './model';
import { PLAYER_SHAPE, type PlayerBody } from './player';
import { VEHICLE_SHAPE, type VehicleBody } from './vehicle';

/** How close (metres from the Vehicle's outline) the Player must stand to Enter it. */
const ENTER_REACH = 2.5;
const ENTER_SECONDS = 0.5;
/** Shortest Exiting; it also lasts until the Vehicle is below EXIT_SPEED. */
const EXIT_SECONDS = 0.4;
const EXIT_SPEED = 1;
/** Where the Player sits, relative to the chassis centre (the driver sits on the left). */
const SEAT: Vec3 = { x: -0.4, y: -VEHICLE_SHAPE.halfHeight, z: 0.1 };
/** Beside each door, relative to the chassis centre: the driver's first. */
const DOOR_GAP = PLAYER_SHAPE.radius + 0.3;
const DOORS: Vec3[] = [-1, 1].map((side) => ({ x: side * (VEHICLE_SHAPE.halfWidth + DOOR_GAP), y: 0, z: -0.2 }));

/** On top of the Vehicle, relative to the chassis centre. */
const ROOF: Vec3 = { x: 0, y: VEHICLE_SHAPE.halfHeight * 2.5, z: 0 };

type Seat =
  | { mode: 'on-foot' }
  | { mode: 'entering'; secondsLeft: number }
  | { mode: 'in-vehicle' }
  | { mode: 'exiting'; secondsLeft: number };

/**
 * The Player's place relative to the Vehicle: On foot ↔ Entering → In vehicle → Exiting → On foot.
 * F starts Entering or Exiting when allowed and is ignored otherwise.
 */
export function createVehicleSeat(options: {
  player: PlayerBody;
  vehicle: VehicleBody;
  /** False where the Player must not be put down (out of their depth in water). */
  canStandAt: (feet: Vec3) => boolean;
  /** False while the Vehicle cannot be driven (sunk). */
  usable: () => boolean;
  emit: (event: GameEvent) => void;
}) {
  const { player, vehicle, canStandAt, usable, emit } = options;
  let seat: Seat = { mode: 'on-foot' };

  /** Where the Player can step out: beside the driver's door, else the passenger's, else nowhere. */
  const exitSpot = () =>
    DOORS.map(vehicle.toWorld)
      .map((door) => player.standingSpotAt(door, vehicle.chassis))
      .find((feet) => feet !== undefined && canStandAt(feet));

  /** On foot, standing, and close enough to the Vehicle. */
  const canEnter = (standing: boolean) =>
    seat.mode === 'on-foot' && standing && usable() && vehicle.distanceTo(player.feet()) <= ENTER_REACH;

  return {
    get mode(): PlayerMode {
      return seat.mode;
    },

    canEnter,

    interact(standing: boolean) {
      if (canEnter(standing)) seat = { mode: 'entering', secondsLeft: ENTER_SECONDS };
      else if (seat.mode === 'in-vehicle' && exitSpot()) seat = { mode: 'exiting', secondsLeft: EXIT_SECONDS };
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
        seat = { mode: 'in-vehicle' };
        player.setSolid(false);
        emit({ type: 'vehicle-entered', tick });
      } else if (seat.mode === 'exiting') {
        seat.secondsLeft -= STEP_SECONDS;
        if (seat.secondsLeft > 0 || Math.abs(vehicle.speed()) > EXIT_SPEED) return;
        const feet = exitSpot();
        if (!feet) {
          seat = { mode: 'in-vehicle' }; // the doors got blocked while stopping
          return;
        }
        seat = { mode: 'on-foot' };
        player.setSolid(true);
        player.teleport(feet);
        emit({ type: 'vehicle-exited', tick });
      }
    },

    /**
     * An Exit at once, e.g. as the Vehicle sinks: beside a door with room for the Player (water or not), else on the
     * roof.
     */
    forceExit(tick: number) {
      if (seat.mode === 'on-foot') return;
      const wasSeated = isSeated(seat.mode);
      seat = { mode: 'on-foot' };
      player.setSolid(true);
      if (!wasSeated) return; // still Entering: the Player is outside anyway
      const beside = DOORS.map(vehicle.toWorld)
        .map((door) => player.standingSpotAt(door, vehicle.chassis))
        .find((feet) => feet !== undefined);
      player.teleport(beside ?? vehicle.toWorld(ROOF));
      emit({ type: 'vehicle-exited', tick });
    },

    /** The Player is in the Vehicle or getting in or out. */
    occupied: () => seat.mode !== 'on-foot',

    seated: () => isSeated(seat.mode),
    seatPosition: () => vehicle.toWorld(SEAT),
  };
}
