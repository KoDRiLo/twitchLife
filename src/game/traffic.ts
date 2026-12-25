import RAPIER from '@dimforge/rapier3d-compat';
import { angleBetween } from './angles';
import { PAST_LIMBS } from './collisionGroups';
import type { GroundPoint, WorldLayout } from './district';
import type { Quat, Vec3 } from './geometry';
import { STEP_SECONDS, type GameEvent, type VehicleCondition } from './model';
import { clamp } from './numbers';
import { outOfSight, PEDESTRIANS, type Onlooker } from './pedestrians';
import { seededRandom } from './random';
import { buildRoadGraph, headingOf, nearestLane, nearestOnLane, pointAlong, type RoadGraph, type RoadLane } from './roads';
import { createVehicleBody, steerLock, type DriverControls, type VehicleBody } from './vehicle';
import { VEHICLE_TYPES, type VehicleKind } from './vehicleTypes';

/**
 * How much Traffic there is about the Player (m, s): so many by day, so many at night (the Pedestrians' night); none
 * appear nearer the Player than `nearest`, nor further than `radius`, nor near another Vehicle (`apart`) or someone
 * (`clear`); further than `gone`, they go. A Driver kept waiting `horn` seconds sounds the Horn; one stuck `stuck`
 * seconds or knocked `offRoad` metres off its lane is gone once the Player cannot see it, as is a Wreck. One Burning
 * (a flipped one is, before long) drives no more: its Driver has jumped out.
 */
export const TRAFFIC = {
  day: 8,
  night: 4,
  nearest: 60,
  radius: 150,
  gone: 170,
  apart: 14,
  clear: 8,
  horn: 2,
  stuck: 15,
  offRoad: 6,
};

/**
 * How a Driver drives (m/s, m/s², m): along the road at `speed` (the slow kinds at `slowSpeed`); through a junction at
 * `turnSpeed` turning, `straightSpeed` going straight on; braking at most `braking`, stopping `gap` behind whatever is
 * in its lane; taking a junction as its own (so those crossing its way wait) within `claim` of it.
 */
export const DRIVING = {
  speed: 11,
  slowSpeed: 9,
  turnSpeed: 4.2,
  straightSpeed: 7,
  braking: 3.5,
  gap: 2.5,
  claim: 14,
};

/** A Driver kept waiting sounds the Horn in short blasts (s): one so long, so often, for as long as it waits. */
export const HONKING = { blast: 0.45, every: 1.6 };

/** The kinds of Vehicle in Traffic: the town's own; the slow ones are the big ones. */
export const TRAFFIC_KINDS: readonly VehicleKind[] = [
  'sedan',
  'sedan-sports',
  'hatchback-sports',
  'suv',
  'suv-luxury',
  'taxi',
  'delivery',
  'delivery-flat',
  'truck',
  'garbage-truck',
];
const SLOW_KINDS: readonly VehicleKind[] = ['delivery', 'delivery-flat', 'truck', 'garbage-truck'];

/** How far ahead a Driver keeps its way planned, and looks for what is in it (m). */
const PLAN_AHEAD = 60;
const LOOK_STEP = 1;
/** Below this (m/s) a Vehicle counts as standing still. */
const STILL = 0.5;
/** How many places a step tries to put new Traffic at, at most. */
const SPAWN_TRIES = 8;
const SEED = 4711;

export interface TrafficSnapshot {
  /** Its own number, never reused: the same one from when it appears until it goes. */
  id: number;
  kind: VehicleKind;
  /** Centre of the chassis. */
  position: Vec3;
  rotation: Quat;
  /** Yaw of the nose in radians; 0 faces -Z, positive turns left. */
  heading: number;
  /** Forward speed in m/s; negative when reversing. */
  speed: number;
  /** Front wheels' steering angle in radians; positive turns left. */
  steering: number;
  /** How far the wheels have rolled, as an angle in radians. */
  wheelSpin: number;
  flipped: boolean;
  /** Its Driver has been kept waiting long enough to sound the Horn. */
  keptWaiting: boolean;
  /** Its Horn is sounding: a blast of it, while its Driver is kept waiting. */
  horn: boolean;
  condition: VehicleCondition;
  /** Its Health left, 0–1 of what it can take (unseen in play). */
  health: number;
}

interface Car {
  id: number;
  body: VehicleBody;
  /** The lanes ahead, the one it is on first. */
  route: number[];
  /** How far along the lane it is on. */
  along: number;
  cruise: number;
  wheelbase: number;
  /** The way through a junction it has taken as its own. */
  claimed?: number;
  /** How long it has stood waiting for something in its way, and how long it has stood still at all. */
  waiting: number;
  still: number;
  /** Knocked off its lane: it drives no more. */
  lost: boolean;
}

/** What is about the Traffic this step, for it to stop for: the other Vehicles, and the people on foot. */
export interface Surroundings {
  vehicles: readonly VehicleBody[];
  people: readonly Vec3[];
}

/** The Traffic about the Player: Drivers driving Vehicles along the City's roads, appearing and going out of sight. */
export function createTraffic(world: RAPIER.World, layout: WorldLayout, options: { appear?: boolean; graph?: RoadGraph } = {}) {
  const graph = options.graph ?? buildRoadGraph(layout);
  const roadLanes = graph.lanes.filter((lane) => lane.junction === undefined && !lane.restricted);
  const random = seededRandom(SEED);
  const cars: Car[] = [];
  let nextId = 1;
  let appearing = options.appear ?? true;

  const ground = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z);
  const lane = (id: number) => graph.lanes[id]!;

  /** A road's lane that ends at a dead end: all there is to do there is turn back. */
  const deadEnd = (l: RoadLane) => l.next.length > 0 && l.next.every((id) => lane(id).turn === 'back');
  /**
   * The way on from `from`: any but back the way it came, unless that is the only one (a dead end); and never into a
   * dead end, nor in at a Military Base's gate, while there is another way.
   */
  const choose = (from: RoadLane) => {
    const ways = from.next.filter((id) => lane(id).turn !== 'back');
    const open = ways.filter((id) => lane(id).next.every((exit) => !deadEnd(lane(exit)) && !lane(exit).restricted));
    const choices = open.length > 0 ? open : ways.length > 0 ? ways : from.next;
    return choices[Math.floor(random() * choices.length)]!;
  };

  /** Plans the car's way on until it reaches far enough ahead. */
  const plan = (car: Car) => {
    let ahead = lane(car.route[0]!).length - car.along;
    for (const id of car.route.slice(1)) ahead += lane(id).length;
    while (ahead < PLAN_AHEAD) {
      const last = lane(car.route.at(-1)!);
      if (last.next.length === 0) break;
      const next = choose(last);
      car.route.push(next);
      ahead += lane(next).length;
    }
  };

  /** The point `distance` ahead of the car along its way, and which way the way runs there. */
  const ahead = (car: Car, distance: number) => {
    let left = car.along + distance;
    for (const id of car.route) {
      const l = lane(id);
      if (left <= l.length) return pointAlong(l, left);
      left -= l.length;
    }
    return pointAlong(lane(car.route.at(-1)!), Infinity);
  };

  /** How high the road is at `point`: the top of whatever solid is highest there (a Bridge's deck over the water). */
  const roadHeight = (point: GroundPoint) => {
    const ray = new RAPIER.Ray({ x: point.x, y: 60, z: point.z }, { x: 0, y: -1, z: 0 });
    const hit = world.castRay(ray, 120, true, undefined, PAST_LIMBS);
    if (hit) return 60 - hit.timeOfImpact;
    // Before the world's first step its queries know nothing yet: ask the solids themselves.
    let nearest = Infinity;
    world.forEachCollider((collider) => {
      if (collider.parent()?.isDynamic()) return;
      const toi = collider.castRay(ray, 120, true);
      if (toi >= 0 && toi < nearest) nearest = toi;
    });
    return Number.isFinite(nearest) ? 60 - nearest : undefined;
  };

  /**
   * Puts a Vehicle of `kind` in Traffic on `laneId`, `along` it, moving at `speed`, its way on planned through the lanes
   * `then` (and on from there at random); gives its id (none if no road is there).
   */
  const place = (kind: VehicleKind, laneId: number, along: number, speed = 0, then: readonly number[] = []) => {
    const l = lane(laneId);
    const { point, direction } = pointAlong(l, along);
    const y = roadHeight(point);
    if (y === undefined) return undefined;
    const type = VEHICLE_TYPES[kind];
    const body = createVehicleBody(world, type, { x: point.x, y, z: point.z }, headingOf(direction));
    if (speed > 0) body.chassis.setLinvel({ x: direction.x * speed, y: 0, z: direction.z * speed }, true);
    const zs = type.wheels.map((wheel) => wheel.z);
    const car: Car = {
      id: nextId++,
      body,
      route: [laneId, ...then],
      along,
      cruise: SLOW_KINDS.includes(kind) ? DRIVING.slowSpeed : DRIVING.speed,
      wheelbase: Math.max(...zs) - Math.min(...zs) || type.halfLength,
      waiting: 0,
      still: 0,
      lost: false,
    };
    plan(car);
    cars.push(car);
    return car.id;
  };

  const go = (car: Car) => {
    car.body.remove();
    cars.splice(cars.indexOf(car), 1);
  };

  const unseen = (point: Vec3, onlooker: Onlooker, itself?: RAPIER.RigidBody) => outOfSight(world, point, onlooker, 1.2, itself);

  /** Puts new Traffic on a road out of the Player's sight, if there is room somewhere. */
  const appear = (onlooker: Onlooker, around: Surroundings) => {
    const near = roadLanes.filter((l) => {
      if (l.length < 14 || deadEnd(l)) return false;
      const [a, b] = [l.points[0]!, l.points.at(-1)!];
      const closest = nearestOnLane(l, onlooker.feet).distance;
      const furthest = Math.max(ground(a, onlooker.feet), ground(b, onlooker.feet));
      return closest <= TRAFFIC.radius && furthest >= TRAFFIC.nearest;
    });
    for (let tries = 0; tries < SPAWN_TRIES && near.length > 0; tries++) {
      const l = near[Math.floor(random() * near.length)]!;
      const along = 7 + random() * (l.length - 14);
      const { point } = pointAlong(l, along);
      const distance = ground(point, onlooker.feet);
      if (distance < TRAFFIC.nearest || distance > TRAFFIC.radius) continue;
      // Up on a Bridge, there.
      const spot = { x: point.x, y: Math.max(onlooker.feet.y, roadHeight(point) ?? 0), z: point.z };
      if (!unseen(spot, onlooker)) continue;
      const vehicles = [...around.vehicles, ...cars.map(({ body }) => body)];
      if (vehicles.some((body) => ground(body.position(), point) < TRAFFIC.apart)) continue;
      if (around.people.some((person) => ground(person, point) < TRAFFIC.clear)) continue;
      const kind = TRAFFIC_KINDS[Math.floor(random() * TRAFFIC_KINDS.length)]!;
      if (place(kind, l.id, along, SLOW_KINDS.includes(kind) ? DRIVING.slowSpeed : DRIVING.speed) === undefined) continue;
      return true;
    }
    return false;
  };

  /** Moves the car on along its lanes, as far as it has got; lets go of a junction it has left. */
  const progress = (car: Car) => {
    const position = car.body.position();
    for (;;) {
      const here = nearestOnLane(lane(car.route[0]!), position);
      car.along = here.along;
      const next = car.route[1];
      if (next === undefined) return here.distance;
      const there = nearestOnLane(lane(next), position);
      const done = here.along >= lane(car.route[0]!).length - 0.05;
      if (!(done || (there.along > 0.05 && there.distance <= here.distance))) return here.distance;
      const left = car.route.shift()!;
      if (car.claimed === left) car.claimed = undefined;
      car.along = there.along;
    }
  };

  /** The fastest the car may go to stop within `distance` (m). */
  const stoppingSpeed = (distance: number) => (distance <= 0 ? 0 : Math.sqrt(2 * DRIVING.braking * distance));

  /** How far ahead along its way the first thing in it is, for the car's nose (m), or Infinity. */
  const clearAhead = (car: Car, around: Surroundings, looking: number) => {
    const { type } = car.body;
    const centre = car.body.position();
    const vehicles = [...around.vehicles, ...cars.filter((other) => other !== car).map(({ body }) => body)].filter(
      (body) => ground(body.position(), centre) < looking + 10,
    );
    const people = around.people.filter((person) => ground(person, centre) < looking + 5 && Math.abs(person.y - centre.y) < 3);
    for (let s = LOOK_STEP; s <= looking; s += LOOK_STEP) {
      const { point } = ahead(car, s);
      const sample = { x: point.x, y: centre.y, z: point.z };
      if (vehicles.some((body) => body.distanceTo(sample) < type.halfWidth + 0.3)) return s - type.halfLength;
      if (people.some((person) => ground(person, sample) < type.halfWidth + 0.6)) return s - type.halfLength - 0.3;
    }
    return Infinity;
  };

  /** The way through a junction the car comes to next, and how far off its start is (m), within `within`. */
  const nextJunction = (car: Car, within: number) => {
    let distance = lane(car.route[0]!).junction === undefined ? lane(car.route[0]!).length - car.along : 0;
    if (lane(car.route[0]!).junction !== undefined) return { way: car.route[0]!, distance: 0 };
    for (const id of car.route.slice(1)) {
      if (distance > within) return undefined;
      if (lane(id).junction !== undefined) return { way: id, distance };
      distance += lane(id).length;
    }
    return undefined;
  };

  /** Whether another car has taken a way through the junction that crosses `way`. */
  const crossed = (car: Car, way: number) =>
    cars.some((other) => other !== car && other.claimed !== undefined && lane(way).conflicts.includes(other.claimed));

  /** What the Driver does this step: how fast it wants to go, then the controls that get it there along its way. */
  const drive = (car: Car, around: Surroundings, emit: (event: GameEvent) => void, tick: number): DriverControls | undefined => {
    const speed = car.body.speed();
    let wanted = car.cruise;

    const on = lane(car.route[0]!);
    if (on.junction !== undefined) wanted = Math.min(wanted, on.turn === 'straight' ? DRIVING.straightSpeed : DRIVING.turnSpeed);
    const junction = nextJunction(car, DRIVING.claim + 40);
    if (junction && junction.way !== car.route[0]) {
      const through = lane(junction.way);
      const slow = through.turn === 'straight' ? DRIVING.straightSpeed : DRIVING.turnSpeed;
      wanted = Math.min(wanted, Math.sqrt(slow * slow + 2 * DRIVING.braking * junction.distance));
      if (car.claimed !== junction.way && junction.distance <= DRIVING.claim) {
        if (crossed(car, junction.way)) wanted = Math.min(wanted, stoppingSpeed(junction.distance - 0.5));
        else car.claimed = junction.way;
      }
    }

    // Whatever is in its lane ahead: it stops short of it, and waits.
    const looking = car.body.type.halfLength + DRIVING.gap + (car.cruise * car.cruise) / (2 * DRIVING.braking) + 4;
    const gap = clearAhead(car, around, looking);
    const forObstacle = stoppingSpeed(gap - DRIVING.gap);
    const blocked = forObstacle < wanted;
    wanted = Math.min(wanted, forObstacle);

    const standing = Math.abs(speed) < STILL;
    const before = car.waiting;
    car.waiting = blocked && wanted < STILL && standing ? car.waiting + STEP_SECONDS : 0;
    if (before < TRAFFIC.horn && car.waiting >= TRAFFIC.horn) emit({ type: 'traffic-kept-waiting', tick, traffic: car.id });

    if (wanted < STILL && Math.abs(speed) < 1) return undefined;

    // Steering: towards a point on its way ahead, further the faster it goes.
    const reach = clamp(Math.abs(speed) * 0.6 + 2.5, 3.5, 10);
    const { point } = ahead(car, reach);
    const position = car.body.position();
    const bearing = Math.atan2(-(point.x - position.x), -(point.z - position.z));
    const alpha = angleBetween(car.body.heading(), bearing);
    const turn = Math.atan2(2 * car.wheelbase * Math.sin(alpha), Math.max(reach, 1));
    const steer = clamp(turn / steerLock(speed), -1, 1);

    let throttle = clamp((wanted - speed) * 0.6, -1, 1);
    // Never into reverse: once (nearly) stopped, it just stands.
    if (throttle < 0 && speed < STILL + 0.1) return undefined;
    if (throttle > 0 && wanted - speed < 0.3) throttle = Math.min(throttle, 0.25);
    return { throttle, steer, handbrake: false };
  };

  return {
    graph,

    /** How much Traffic there should be about the Player at the Time of Day `minutes`. */
    wanted(minutes: number) {
      const night = minutes >= PEDESTRIANS.nightFrom || minutes < PEDESTRIANS.nightTo;
      return night ? TRAFFIC.night : TRAFFIC.day;
    },

    /** Whether new Traffic appears about the Player of itself (for checks: none does, but what is put there). */
    setAppearing(on: boolean) {
      appearing = on;
    },

    /** Puts a Vehicle of `kind` in Traffic on the road lane nearest `point`, there; gives its id. */
    placeNear(kind: VehicleKind, point: GroundPoint, speed = 0) {
      const near = nearestLane(graph, point);
      return near ? place(kind, near.lane, near.along, speed) : undefined;
    },
    place,

    /** The Vehicles in Traffic: for the Pedestrians to be scared of, and the Player to bump into. */
    bodies: () => cars.map(({ body }) => body),

    /**
     * One step, before the world's: those far off, and those stuck, knocked off the road or blown up that the Player
     * cannot see, go (not those Burning, which blow up first); new ones appear out of sight (up to as many as are
     * wanted); every Driver drives on, but those out of a Burning Vehicle, or one on its side or roof.
     */
    step(onlooker: Onlooker, minutes: number, around: Surroundings, tick: number, emit: (event: GameEvent) => void) {
      for (const car of [...cars]) {
        const position = car.body.position();
        if (ground(position, onlooker.feet) > TRAFFIC.gone) {
          go(car);
          continue;
        }
        const off = car.lost ? Infinity : progress(car);
        // Knocked off its lane, or off a Bridge into the water.
        if (off > TRAFFIC.offRoad || position.y < layout.waterLevel) car.lost = true;
        car.still = Math.abs(car.body.speed()) < STILL ? car.still + STEP_SECONDS : 0;
        const condition = car.body.health.condition();
        const done = condition === 'wreck' || (condition !== 'burning' && (car.lost || car.still >= TRAFFIC.stuck));
        if (done && unseen({ ...position, y: position.y - car.body.type.rideHeight }, onlooker, car.body.chassis)) go(car);
      }
      if (appearing) {
        const wanted = this.wanted(minutes);
        while (cars.length < wanted && appear(onlooker, around));
      }
      for (const car of cars) {
        if (car.lost || car.body.flipped() || car.body.health.gone()) {
          car.claimed = undefined;
          car.waiting = 0;
          car.body.step(undefined);
          continue;
        }
        plan(car);
        car.body.step(drive(car, around, emit, tick));
      }
    },

    snapshot(): TrafficSnapshot[] {
      return cars.map((car) => ({
        id: car.id,
        kind: car.body.type.kind,
        position: car.body.position(),
        rotation: car.body.rotation(),
        heading: car.body.heading(),
        speed: car.body.speed(),
        steering: car.body.steering,
        wheelSpin: car.body.wheelSpin(),
        flipped: car.body.flipped(),
        keptWaiting: car.waiting >= TRAFFIC.horn,
        horn: car.waiting >= TRAFFIC.horn && (car.waiting - TRAFFIC.horn) % HONKING.every < HONKING.blast,
        condition: car.body.health.condition(),
        health: car.body.health.left(),
      }));
    },

    /** For checks: which lane each car is on, the way through a junction it has taken, and whether it is lost. */
    debug: () => cars.map((car) => ({ id: car.id, lane: car.route[0]!, along: car.along, claimed: car.claimed, lost: car.lost })),
  };
}
