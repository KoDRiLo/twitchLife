import type { GameAudio } from './audio';
import type { Game, GameEvent, GameSnapshot, InputFrame, VehicleKind } from '../game/game';
import type { Loop } from './loop';

const EVENT_LOG_LIMIT = 200;

/** Dev-only handle on the Game core, for checks in Chrome through the same seam the tests use. */
export interface DebugHandle {
  snapshot(): GameSnapshot;
  /** Events seen since the last call (at most the latest 200), oldest first. */
  drainEvents(): GameEvent[];
  /** Queues input frames; each queued frame replaces live input for one simulation step. */
  pushInput(...frames: InputFrame[]): void;
  pause(): void;
  resume(): void;
  step(input?: InputFrame): GameSnapshot;
  /** Sets the Time of Day: "HH:MM", or minutes since midnight. */
  setTimeOfDay(time: string | number): void;
  /** Stops the Time of Day where it is (true), or lets it run on (false). */
  freezeTimeOfDay(frozen?: boolean): void;
  /** Makes the named place the Destination, or clears it if it is already (as clicking it on the Map Screen). */
  chooseDestination(place: string): void;
  /** Puts the Player, on foot, with their feet at (x, y, z). */
  placePlayer(x: number, y: number, z: number): void;
  /** Puts a Vehicle of `kind` in Traffic on the road nearest (x, z), going at `speed` m/s; gives its id. */
  placeTraffic(kind: VehicleKind, x: number, z: number, speed?: number): number | undefined;
  /** Lets Traffic appear about the Player of itself (true, as in play) or not (false). */
  trafficAppearing(on: boolean): void;
  /** Sets the Player's Wanted Level: 0 to 6 stars. */
  setWantedLevel(stars: number): void;
  /** Sets off a Blast at (x, y, z), as a Tank's shell bursting there would. */
  blastAt(x: number, y: number, z: number): void;
  /** Wears the Vehicle nearest (x, y, z) (within 10 m) down by `amount` of its Health, as the Player would; which kind it was. */
  wearVehicle(x: number, y: number, z: number, amount: number): string | undefined;
}

declare global {
  interface Window {
    __game?: DebugHandle;
    /** The game's sound, to look at what is sounding (levels()). */
    __audio?: GameAudio;
  }
}

export interface DebugBridge {
  /** Feed every event the loop sees into the log. */
  record(events: GameEvent[]): void;
  /** Next queued input frame, if any. */
  nextQueuedInput(): InputFrame | undefined;
  attach(loop: Loop): void;
}

export function installDebugHandle(game: Game): DebugBridge {
  let log: GameEvent[] = [];
  const queued: InputFrame[] = [];
  let loop: Loop | undefined;

  const requireLoop = () => {
    if (!loop) throw new Error('Game loop has not started yet');
    return loop;
  };

  window.__game = {
    snapshot: () => game.snapshot(),
    drainEvents() {
      const drained = log;
      log = [];
      return drained;
    },
    pushInput: (...frames) => void queued.push(...frames),
    pause: () => requireLoop().pause(),
    resume: () => requireLoop().resume(),
    step(input) {
      requireLoop().stepOnce(input);
      return game.snapshot();
    },
    setTimeOfDay(time) {
      if (typeof time === 'number') return game.setTimeOfDay(time);
      const [hours, minutes] = time.split(':').map(Number);
      game.setTimeOfDay((hours ?? 0) * 60 + (minutes ?? 0));
    },
    freezeTimeOfDay: (frozen = true) => game.freezeTimeOfDay(frozen),
    chooseDestination: (place) => game.chooseDestination(place),
    placePlayer: (x, y, z) => game.placePlayer({ x, y, z }),
    placeTraffic: (kind, x, z, speed) => game.placeTraffic(kind, { x, z }, speed),
    trafficAppearing: (on) => game.setTrafficAppearing(on),
    setWantedLevel: (stars) => game.setWantedLevel(stars),
    blastAt: (x, y, z) => game.blastAt({ x, y, z }),
    wearVehicle: (x, y, z, amount) => game.wearVehicle({ x, y, z }, amount),
  };

  return {
    record(events) {
      log.push(...events);
      if (log.length > EVENT_LOG_LIMIT) log = log.slice(-EVENT_LOG_LIMIT);
    },
    nextQueuedInput: () => queued.shift(),
    attach(started) {
      loop = started;
    },
  };
}
