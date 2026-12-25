import RAPIER from '@dimforge/rapier3d-compat';
import { angleBetween } from './angles';
import { distanceToArea } from './designs';
import type { Vec3 } from './geometry';
import { createLapCounter } from './laps';
import { STEP_SECONDS } from './model';
import { clamp } from './numbers';
import { outOfSight, type Onlooker } from './pedestrians';
import { seededRandom } from './random';
import { alongTrack, besideTrack, GANTRY, onTrack, trackPoint, type GridBox, type Speedway, type Track } from './speedway';
import type { TrafficSnapshot } from './traffic';
import { createVehicleBody, steerLock, type DriverControls, type VehicleBody } from './vehicle';
import { VEHICLE_TYPES, type VehicleKind } from './vehicleTypes';

/**
 * A Race (s, m, m/s): `laps` round the track. The Rivals stand on the grid while the Player is within `near` of the
 * Speedway, and are gone from `gone` on. The Player's Vehicle standing `settle` seconds in the last box, no further out
 * of its middle than `box` and no more than `turned` (rad) off its way, brings on the lights: the red lamps one by one,
 * `lamp` seconds each, then, `holdLeast` to `holdMost` after the last, all out: go. Moving off before that is a false
 * start. Out of their Vehicle, or further than `off` from the track's middle, for `quit` seconds, the Player has given
 * up. The Race over, how it went is shown for `results` seconds; a Rival not back on the grid `back` seconds later is put there.
 */
export const RACE = {
  laps: 3,
  near: 330,
  gone: 420,
  settle: 0.8,
  box: { along: 3.2, left: 1.7, turned: 0.4 },
  lamp: 1,
  holdLeast: 0.5,
  holdMost: 1.6,
  off: 70,
  quit: 8,
  results: 14,
  back: 110,
};

/** Who races the Player, the quickest first: how quick they are (1 as quick as can be), and which livery their car has. */
export const RIVALS: readonly { name: string; skill: number }[] = [
  { name: 'Лола Рейна', skill: 0.99 },
  { name: 'Декстер Крейн', skill: 0.975 },
  { name: 'Рікі Вальдес', skill: 0.96 },
  { name: 'Міа Торн', skill: 0.945 },
  { name: 'Гас Молотов', skill: 0.93 },
];
const RIVAL_KIND: VehicleKind = 'race-gt';

/**
 * How a Rival drives (m/s², m/s, m): round corners at `corner` sideways at most, braking at `braking`; `aside` of the
 * track's edge at least; passing whatever is in their way `pass` from it, middle to middle. A lap after the Race and
 * back to the grid at `cool`. Behind the Player they go up to `catchUp` faster than they would, ahead of them up to
 * `ease` slower, all of it from `gap` metres on. One stopped, upside down or off the track for `stuck` seconds is put back on it.
 */
export const RIVAL_DRIVING = { corner: 38, braking: 14, aside: 1.9, pass: 3, cool: 30, catchUp: 0.08, ease: 0.05, gap: 220, stuck: 4 };

/** Where the Race stands: the Rivals wait on the grid; the lights are on; on; over, the Rivals on their way back to the grid. */
export type RacePhase = 'grid' | 'lights' | 'racing' | 'over';

/** A Rival's car, as it is. */
export interface RivalSnapshot extends Omit<TrafficSnapshot, 'keptWaiting' | 'horn'> {
  /** Which of RIVALS drives it: their name, and its livery. */
  rival: number;
}

/** One line of the order they are in, or came in. */
export interface Standing {
  /** Which of RIVALS; the Player, with none. */
  rival?: number;
  /** Laps done. */
  laps: number;
  /** How long their Race took (s), once they have finished; out of it, for good. */
  time?: number;
  out: boolean;
}

export interface RaceSnapshot {
  phase: RacePhase;
  /** How many of the red lamps are lit; and whether the lights have just gone out: go. */
  lamps: number;
  go: boolean;
  /** How long the Race has run (s), up to the Player's finish. */
  time: number;
  laps: number;
  rivals: RivalSnapshot[];
  /** Everyone in the Race, the first first; empty with none run yet. */
  standings: Standing[];
  /** The Player is in the Race; or it is over and how it went is to be shown. */
  taking: boolean;
  showing: boolean;
  /** Why the last start or Race came to nothing, for a while after. */
  called?: 'false-start' | 'given-up';
  /** The Player's lap, driving on the track: how long it has run (s), if one is running; they have missed a part of the track; they drive the wrong way. */
  lap?: { time?: number; missed: boolean; wrongWay: boolean };
  /** The Player's last lap's time and their best one (s). */
  last?: number;
  best?: number;
  /** The Player is at the wheel close behind the grid or on it, no Race on: they may line up. */
  mayLineUp: boolean;
}

/** The Player as the Race sees them: where they are and look, and the Vehicle they drive; `away`, dead or Busted. */
export interface RaceStep {
  onlooker: Onlooker;
  driving?: VehicleBody;
  away: boolean;
  /** Every other Vehicle about, and the people on foot: to be driven round. */
  vehicles: readonly VehicleBody[];
  people: readonly Vec3[];
}

interface Rival {
  id: number;
  rival: number;
  body: VehicleBody;
  counter: ReturnType<typeof createLapCounter>;
  /** How long after the lights go out they do (s). */
  reaction: number;
  finished?: number;
  out: boolean;
  /** The box on the grid they stand in, or are on their way to; and whether they stand in it. */
  box?: number;
  parked: boolean;
  /** Which side of something in their way they pass it on. */
  passing?: -1 | 1;
  stuck: number;
}

/** Something on the track to be driven round. */
interface InTheWay {
  body?: VehicleBody;
  along: number;
  left: number;
  speed: number;
  halfWidth: number;
  halfLength: number;
}

/** The quickest way round a track: how far left of its middle to drive (m), and how fast at most (m/s), point by point. */
export function racingLine(track: Track, { corner, braking, aside }: { corner: number; braking: number; aside: number }) {
  const { points, step, width } = track;
  const count = points.length;
  const most = width / 2 - aside;
  const left = new Float64Array(count);
  const at = (i: number) => {
    const n = (i + count) % count;
    const { x, z, dx, dz } = points[n]!;
    return { x: x + dz * left[n]!, z: z - dx * left[n]! };
  };
  // Pulled taut like a string between the track's edges: it cuts across the corners, and so bends less.
  // (Where the line is at each point is kept, and moved with it: this goes round hundreds of times before play.)
  const [lineX, lineZ] = [Float64Array.from(points, ({ x }) => x), Float64Array.from(points, ({ z }) => z)];
  for (const reach of [16, 8, 4, 2]) {
    for (let pass = 0; pass < 120; pass++) {
      for (let i = 0; i < count; i++) {
        const [a, b] = [(i - reach + count) % count, (i + reach) % count];
        const { x, z, dx, dz } = points[i]!;
        const pulled = ((lineX[a]! + lineX[b]!) / 2 - x) * dz - ((lineZ[a]! + lineZ[b]!) / 2 - z) * dx;
        left[i] = clamp(left[i]! + (pulled - left[i]!) * 0.5, -most, most);
        lineX[i] = x + dz * left[i]!;
        lineZ[i] = z - dx * left[i]!;
      }
    }
  }
  const fast = Float64Array.from({ length: count }, (_, i) => {
    const [a, b, c] = [at(i - 4), at(i), at(i + 4)];
    const area = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
    const bend = (2 * area) / (Math.hypot(b.x - a.x, b.z - a.z) * Math.hypot(c.x - b.x, c.z - b.z) * Math.hypot(c.x - a.x, c.z - a.z));
    return Math.min(90, Math.sqrt(corner / Math.max(bend, 1e-4)));
  });
  // Slow enough before each corner to brake for it: twice round, as the end leads on into the start.
  for (let i = 2 * count - 1; i >= 0; i--) {
    const [here, next] = [i % count, (i + 1) % count];
    fast[here] = Math.min(fast[here]!, Math.sqrt(fast[next]! ** 2 + 2 * braking * step));
  }
  const between = (values: Float64Array, along: number) => {
    const n = (((along / step) % count) + count) % count;
    const i = Math.floor(n);
    return values[i % count]! + (values[(i + 1) % count]! - values[i % count]!) * (n - i);
  };
  return { left: (along: number) => between(left, along), speed: (along: number) => between(fast, along) };
}

/** The Race at a Speedway: the Rivals on its grid while the Player is about, the lights, the laps, the order. */
export function createRace(world: RAPIER.World, speedway: Speedway) {
  const { track, grid } = speedway;
  const { cool, pass } = RIVAL_DRIVING;
  const line = racingLine(track, RIVAL_DRIVING);
  const random = seededRandom(1987);
  const playersBox = grid.length - 1;
  let rivals: Rival[] = [];
  let nextId = 1;
  let phase: RacePhase = 'grid';
  let about = false;
  /** How long this phase has gone on (s); how long the Player has stood in their box; since when they are out of it all. */
  let clock = 0;
  let settled = 0;
  let quitting = 0;
  let wrong = 0;
  /** When all the lamps go out (s into the lights). */
  let goAt = 0;
  let taking = false;
  let called: { why: 'false-start' | 'given-up'; left: number } | undefined;
  /** The Race just run: its standings when it ended for the Player. */
  let result: { standings: Standing[]; time: number } | undefined;
  let now = 0;
  let last: number | undefined;
  let best: number | undefined;
  /** The Player's laps, whether in a Race or not; and the Vehicle they drive them in. */
  const counter = createLapCounter(track);
  let car: VehicleBody | undefined;
  let finishedLaps = 0;
  let mayLineUp = false;

  const put = (rival: number, box: number): Rival => {
    const { x, z, heading } = grid[box]!;
    const body = createVehicleBody(world, VEHICLE_TYPES[RIVAL_KIND], { x, y: 0, z }, heading);
    return { id: nextId++, rival, body, counter: createLapCounter(track), reaction: 0, out: false, box, parked: true, stuck: 0 };
  };
  const enter = (next: RacePhase) => {
    phase = next;
    clock = 0;
    settled = 0;
  };
  const clear = () => {
    for (const { body } of rivals) body.remove();
    rivals = [];
    about = false;
    taking = false;
    result = undefined;
    called = undefined;
    enter('grid');
  };

  const standings = (): Standing[] => {
    const all = [
      ...rivals.map(({ rival, counter: laps, finished, out }) => ({ rival, laps: laps.laps(), time: finished, out, progress: laps.progress() })),
      { rival: undefined, laps: counter.laps(), time: undefined, out: false, progress: counter.progress() },
    ];
    return all
      .sort((a, b) => Number(a.out) - Number(b.out) || (a.time ?? Infinity) - (b.time ?? Infinity) || b.progress - a.progress)
      .map(({ rival, laps, time, out }) => ({ ...(rival !== undefined && { rival }), laps, ...(time !== undefined && { time }), out }));
  };

  /** The Player's Vehicle stands in their box, the way it goes. */
  const inBox = (body: VehicleBody, box: GridBox, { along, left, turned }: typeof RACE.box) => {
    const at = onTrack(track, body.position());
    return (
      Math.abs(alongTrack(track, box.along, at.along)) < along && Math.abs(at.left - box.left) < left && Math.abs(angleBetween(box.heading, body.heading())) < turned
    );
  };

  /** What stands or drives on the track, or close to it: what a Rival has to drive round. */
  const inTheWay = ({ vehicles, people }: RaceStep): InTheWay[] => {
    const near = track.width / 2 + 3;
    const found: InTheWay[] = [];
    const add = (position: Vec3, thing: Omit<InTheWay, 'along' | 'left' | 'speed'>, velocity: Vec3) => {
      if (distanceToArea(speedway.area, position) > 0) return;
      const at = onTrack(track, position);
      if (Math.abs(at.left) > near) return;
      const { dx, dz } = trackPoint(track, at.along);
      found.push({ ...thing, ...at, speed: velocity.x * dx + velocity.z * dz });
    };
    for (const body of [...vehicles, ...rivals.map(({ body }) => body)]) add(body.position(), { body, halfWidth: body.type.halfWidth, halfLength: body.type.halfLength }, body.velocity());
    for (const person of people) add(person, { halfWidth: 0.4, halfLength: 0.4 }, { x: 0, y: 0, z: 0 });
    return found;
  };

  /** What a Rival does this step to go as fast as `wanted` (m/s) at most, `left` of the track's middle, round what is in the way. */
  const drive = (rival: Rival, things: readonly InTheWay[], wanted: number, left: number): DriverControls => {
    const { body } = rival;
    const { type } = body;
    const speed = body.speed();
    const here = { along: rival.counter.along(), left: rival.counter.left() };
    const edge = track.width / 2 - RIVAL_DRIVING.aside;
    const looking = 9 + Math.max(0, speed) * 1.1;
    /** The nearest thing in their way: how far it is, from bumper to bumper. */
    let nearest: { thing: InTheWay; gap: number } | undefined;
    let [least, most] = [-edge, edge];
    for (const thing of things) {
      if (thing.body === body) continue;
      const ahead = alongTrack(track, here.along, thing.along);
      const gap = ahead - type.halfLength - thing.halfLength;
      const beside = thing.left - here.left;
      const needed = type.halfWidth + thing.halfWidth;
      if (ahead > -type.halfLength - thing.halfLength - 1 && gap < 1.5) {
        // Side by side: no nearer to it.
        if (beside > 0) most = Math.min(most, thing.left - needed - 0.5);
        else least = Math.max(least, thing.left + needed + 0.5);
      } else if (gap >= 1.5 && gap < looking && thing.speed < speed + 1 && (Math.abs(beside) < needed + 0.4 || Math.abs(thing.left - left) < needed + 0.4) && (!nearest || gap < nearest.gap)) nearest = { thing, gap };
    }
    if (nearest) {
      const { thing, gap } = nearest;
      const room = (side: -1 | 1) => (side > 0 ? edge - thing.left : thing.left + edge);
      if (rival.passing === undefined || room(rival.passing) < pass) rival.passing = room(1) - (here.left < thing.left ? 2 : 0) > room(-1) - (here.left > thing.left ? 2 : 0) ? 1 : -1;
      left = thing.left + rival.passing * pass;
      // Until clear of it, no faster than to stay behind it.
      if (Math.abs(thing.left - here.left) < type.halfWidth + thing.halfWidth + 0.2) wanted = Math.min(wanted, Math.max(0, thing.speed) + Math.sqrt(2 * RIVAL_DRIVING.braking * Math.max(0, gap - 2)));
    } else rival.passing = undefined;
    left = clamp(left, Math.min(least, most), Math.max(least, most));

    const reach = clamp(Math.abs(speed) * 0.42 + 4, 6, 24);
    // Towards that far left, not all at once.
    const to = besideTrack(track, here.along + reach, here.left + clamp(left - here.left, -reach * 0.22, reach * 0.22));
    const position = body.position();
    const bearing = Math.atan2(-(to.x - position.x), -(to.z - position.z));
    const alpha = angleBetween(body.heading(), bearing);
    const zs = type.wheels.map((wheel) => wheel.z);
    const steer = clamp(Math.atan2(2 * (Math.max(...zs) - Math.min(...zs)) * Math.sin(alpha), reach) / steerLock(speed), -1, 1);
    const throttle = clamp((wanted - speed) * 0.5, -1, 1);
    if (throttle < 0 && speed < 0.6) return { throttle: 0, steer, handbrake: true };
    return { throttle, steer, handbrake: false };
  };

  /** Puts a Rival back on the track where they left it, unless something stands there. */
  const putBack = (rival: Rival, things: readonly InTheWay[]) => {
    const along = rival.counter.along();
    if (things.some((thing) => thing.body !== rival.body && Math.abs(alongTrack(track, along, thing.along)) < 7 && Math.abs(thing.left) < 3)) return;
    const { x, z, dx, dz } = trackPoint(track, along);
    rival.body.park({ x, y: 0, z }, Math.atan2(-dx, -dz));
    rival.stuck = 0;
  };

  /** A Rival's step on the track: racing, or on their way round and back to the grid. */
  const stepRival = (rival: Rival, things: readonly InTheWay[]) => {
    const { body, counter: laps } = rival;
    const lap = laps.step(body.position(), now);
    if (body.health.gone()) rival.out = true;
    if (rival.out) return body.step(undefined);
    const racing = phase === 'racing' && rival.finished === undefined;
    if (racing && lap && laps.laps() >= RACE.laps) rival.finished = clock;

    if (rival.parked) return body.step(undefined);
    const off = Math.abs(laps.left()) > track.width / 2 + 7;
    rival.stuck = Math.abs(body.speed()) < 1 || body.flipped() || off ? rival.stuck + STEP_SECONDS : 0;
    if (rival.stuck > RIVAL_DRIVING.stuck) putBack(rival, things);

    if (racing) {
      const gap = laps.progress() - counter.progress();
      const eager = 1 - clamp(gap / RIVAL_DRIVING.gap, -RIVAL_DRIVING.catchUp / RIVAL_DRIVING.ease, 1) * RIVAL_DRIVING.ease;
      return body.step(drive(rival, things, line.speed(laps.along() + 2) * RIVALS[rival.rival]!.skill * eager, line.left(laps.along() + 14)));
    }
    // Back round to the grid: the first one there takes the front box, the Player's stays free.
    if (phase === 'over' && rival.box === undefined) {
      const free = grid.findIndex((_, i) => i !== playersBox && !rivals.some(({ box, out }) => !out && box === i));
      const ahead = (grid[free]!.along - laps.along() + track.length) % track.length;
      if (ahead < 160 && ahead > 40) rival.box = free;
    }
    if (rival.box === undefined) return body.step(drive(rival, things, Math.min(cool, line.speed(laps.along())), 0));
    const box = grid[rival.box]!;
    const ahead = alongTrack(track, laps.along(), box.along);
    if (ahead < 0.4 || (ahead < 2 && Math.abs(body.speed()) < 0.3)) {
      rival.parked = true;
      return body.step(undefined);
    }
    // Only what is right before them makes them stop, coming into their box.
    body.step(drive(rival, ahead < 25 ? [] : things, Math.min(cool, Math.sqrt(2 * 4 * Math.max(0, ahead - 0.3)) + 0.3), ahead < 70 ? box.left : 0));
  };

  /** The Race ends for the Player: how it went, or given up; the Rivals drive back to the grid. */
  const end = (finished: boolean) => {
    if (finished) {
      const order = standings();
      order.find(({ rival }) => rival === undefined)!.time = clock;
      // Whoever is still racing comes after them.
      order.sort((a, b) => Number(a.out) - Number(b.out) || (a.time ?? Infinity) - (b.time ?? Infinity));
      result = { standings: order, time: clock };
    } else {
      result = undefined;
      called = { why: 'given-up', left: 4 };
    }
    taking = false;
    counter.reset();
    enter('over');
    for (const rival of rivals) {
      // Still on the grid (a Race given up at once), they stay there.
      if (!rival.parked) rival.box = undefined;
    }
  };

  /** Fills the grid once everyone driving back stands on it: whoever is out of the Race comes back in a new car, unseen if it can be. */
  const refill = ({ onlooker }: RaceStep) => {
    for (const rival of [...rivals]) {
      const { x, y, z } = rival.body.position();
      const late = clock > RACE.back && !rival.parked;
      const unseen = outOfSight(world, { x, y: y - rival.body.type.rideHeight, z }, onlooker, 1.2, rival.body.chassis);
      if ((rival.out && rival.body.health.condition() === 'wreck' && (unseen || clock > RACE.results)) || (late && (unseen || clock > RACE.back * 1.3))) {
        rival.body.remove();
        rivals.splice(rivals.indexOf(rival), 1);
      }
    }
    if (rivals.some(({ parked }) => !parked)) return;
    for (const [i] of RIVALS.entries()) {
      if (rivals.some(({ rival }) => rival === i)) continue;
      const free = grid.findIndex((_, n) => n !== playersBox && !rivals.some(({ box }) => box === n));
      const { x, z } = grid[free]!;
      if (clock < RACE.results && !outOfSight(world, { x, y: 0, z }, onlooker, 1)) return;
      if (rivals.some(({ body }) => Math.hypot(body.position().x - x, body.position().z - z) < 5)) return;
      rivals.push(put(i, free));
    }
    if (clock > 3) enter('grid');
  };

  return {
    /** The Rivals' cars. */
    bodies: () => rivals.map(({ body }) => body),

    /** One step, before the world's. */
    step(given: RaceStep) {
      const { onlooker, driving, away } = given;
      now += STEP_SECONDS;
      const far = distanceToArea(speedway.area, onlooker.feet);
      if (about && far > RACE.gone) clear();
      if (!about && far < RACE.near) {
        about = true;
        rivals = RIVALS.map((_, i) => put(i, i));
      }
      if (called && (called.left -= STEP_SECONDS) <= 0) called = undefined;
      if (!about) return;
      clock += STEP_SECONDS;

      // The Player's own laps, in one and the same Vehicle.
      if (driving !== car && !(taking && driving === undefined)) {
        car = driving;
        if (!taking) counter.reset();
      }
      const at = car?.position();
      const lap = at && driving ? counter.step(at, now) : undefined;
      if (lap) {
        last = lap.time;
        best = Math.min(best ?? Infinity, lap.time);
        finishedLaps = counter.laps();
      }
      const offTrack = !at || Math.abs(counter.left()) > track.width / 2 + 25;
      if (!taking && (counter.missed() || offTrack)) counter.reset();
      const velocity = driving?.velocity();
      const way = trackPoint(track, counter.along());
      wrong = driving && !offTrack && velocity && velocity.x * way.dx + velocity.z * way.dz < -3 ? wrong + STEP_SECONDS : 0;

      const box = grid[playersBox]!;
      const behind = alongTrack(track, counter.along(), box.along);
      mayLineUp = phase === 'grid' && !!driving && !offTrack && behind > -60 && behind < 160 && !inBox(driving, box, RACE.box);

      if (phase === 'grid') {
        settled = driving && !away && Math.abs(driving.speed()) < 0.5 && inBox(driving, box, RACE.box) ? settled + STEP_SECONDS : 0;
        if (settled >= RACE.settle) {
          enter('lights');
          result = undefined;
          called = undefined;
          goAt = GANTRY.lamps * RACE.lamp + RACE.holdLeast + random() * (RACE.holdMost - RACE.holdLeast);
        }
      } else if (phase === 'lights') {
        if (!driving || away) enter('grid');
        else if (!inBox(driving, box, { ...RACE.box, along: RACE.box.along + 1 }) || Math.abs(driving.speed()) > 3) {
          called = { why: 'false-start', left: 4 };
          enter('grid');
        } else if (clock >= goAt) {
          enter('racing');
          taking = true;
          quitting = 0;
          finishedLaps = 0;
          counter.reset();
          for (const rival of rivals) {
            rival.counter.reset();
            rival.finished = undefined;
            rival.box = undefined;
            rival.stuck = 0;
            rival.reaction = 0.12 + random() * 0.3;
          }
        }
      } else if (phase === 'racing') {
        for (const rival of rivals) if (rival.parked && clock >= rival.reaction) rival.parked = false;
        const wrecked = car?.health.condition() === 'wreck';
        quitting = !driving || wrecked || Math.abs(counter.left()) > RACE.off ? quitting + STEP_SECONDS : 0;
        if (lap && finishedLaps >= RACE.laps) end(true);
        else if (away || wrecked || quitting > RACE.quit) end(false);
      }

      const things = rivals.some(({ parked }) => !parked) ? inTheWay(given) : [];
      for (const rival of rivals) stepRival(rival, things);
      if (phase === 'over') refill(given);
    },

    snapshot(): RaceSnapshot | undefined {
      if (!about) return undefined;
      const running = car && counter.lapStarted();
      return {
        phase,
        lamps: phase === 'lights' ? Math.min(GANTRY.lamps, Math.floor(clock / RACE.lamp)) : 0,
        go: phase === 'racing' && clock < 2,
        time: phase === 'racing' ? clock : (result?.time ?? 0),
        laps: RACE.laps,
        rivals: rivals.map(({ id, rival, body }) => ({
          id,
          rival,
          kind: body.type.kind,
          position: body.position(),
          rotation: body.rotation(),
          heading: body.heading(),
          speed: body.speed(),
          steering: body.steering,
          wheelSpin: body.wheelSpin(),
          flipped: body.flipped(),
          condition: body.health.condition(),
          health: body.health.left(),
        })),
        standings: phase === 'racing' ? standings() : (result?.standings ?? []),
        taking,
        showing: phase === 'over' && result !== undefined && clock < RACE.results,
        ...(called && { called: called.why }),
        ...(car && (taking || running !== undefined) && { lap: { ...(running !== undefined && { time: now - running }), missed: taking && counter.missed(), wrongWay: wrong > 1 } }),
        ...(last !== undefined && { last }),
        ...(best !== undefined && { best }),
        mayLineUp,
      };
    },
  };
}
