import RAPIER from '@dimforge/rapier3d-compat';
import { angleBetween } from './angles';
import { PAST_LIMBS } from './collisionGroups';
import type { GroundPoint, WorldLayout } from './district';
import type { Quat, Vec3 } from './geometry';
import { STEP_SECONDS, type VehicleCondition } from './model';
import { clamp } from './numbers';
import { outOfSight, type Onlooker } from './pedestrians';
import { seededRandom } from './random';
import { buildRoadGraph, headingOf, nearestOnLane, pointAlong, type RoadGraph } from './roads';
import type { PatrolCar } from './officers';
import { createVehicleBody, steerLock, type DriverControls, type VehicleBody } from './vehicle';
import { VEHICLE_TYPES, type VehicleKind } from './vehicleTypes';

/**
 * The police cars that hunt the Player (m, s, m/s): how many at each Wanted Level, from none up to six stars; where they
 * appear (on a road, no nearer the Player than `nearest`, nor further than `radius`, out of sight, `apart` from other
 * Vehicles and `clear` of people); how far off one goes, out of sight, for another to come nearer (`gone`).
 *
 * They drive along the roads, the shortest way to the road by the Player (either side of it: lanes up to `lanesBy`
 * further off than the nearest), planned again every `replan` seconds. With nothing solid between them and the Player
 * (within `sight`), near them (within `direct`) or `arrived` short of that end of their way (the Player off the road),
 * they drive straight at them, over sidewalk, grass or square; with something in the way, they wait at that end of
 * their way. They see the Player within `sight` with nothing solid between.
 *
 * They drive flat out at `speed`, slowing to `turnSpeed` for a turn and braking at most `braking`; but for the Vehicle
 * they ram, they stop `stopShort` from the Player. Standing still `stuck` seconds while meaning to go, they back up for
 * `backUp` (`backUpToRam`, up against the Vehicle they ram); stuck (or sunk) `lost` seconds, out of sight, they go.
 * Leaving, they drive off at `leavingSpeed`. One Burning hunts no more: its crew jump out, and another comes in its
 * place; blown up, its Wreck goes once out of sight.
 */
export const POLICE = {
  cars: [0, 1, 2, 3, 4, 4, 4],
  nearest: 60,
  radius: 150,
  apart: 14,
  clear: 8,
  gone: 220,
  direct: 40,
  arrived: 12,
  lanesBy: 7,
  replan: 1,
  sight: 80,
  speed: 30,
  turnSpeed: 9,
  braking: 7,
  stopShort: 2,
  stuck: 1.5,
  backUp: 1.2,
  backUpToRam: 2,
  lost: 10,
  leavingSpeed: 11,
};

/** From two stars the police ram the Vehicle the Player drives. */
export const RAMMING_FROM = 2;

/**
 * The SWAT van (m, s): from `from` stars `vans` of them hunt the Player along with the police cars, as they do (but for
 * ramming: it comes up to the Player and stops `stopShort` from them, for its SWAT to get out). Once all its SWAT are
 * knocked down it drives off for good, and the next comes no sooner than `again` after; so too after one went, left far
 * behind, or blown up. It wears down and blows up as any Vehicle does.
 */
export const SWAT_VAN = { from: 4, vans: 1, stopShort: 12, again: 30 };

/**
 * The army's truck (m, s): from `from` stars `trucks` of them hunt the Player along with the police, as a SWAT van does,
 * stopping `stopShort` from them for its Soldiers to get out; once all are knocked down it drives off for good, and the
 * next comes no sooner than `again` after (so too after one went, left far behind, or blew up). It wears down and blows
 * up as any Vehicle does.
 */
export const ARMY_TRUCK = { from: 5, trucks: 1, stopShort: 12, again: 30 };

/**
 * The army's Tank (m, s, m/s): from `from` stars `tanks` of them hunt the Player along with the police. It appears on a
 * road `nearest` to `radius` from them, out of their sight, and drives at them as a police car does, but no faster than
 * `speed`: it rams the Vehicle they drive, and stops `stopShort` from them on foot; heavy, it shoves other Vehicles
 * aside. Gone (left far behind), the next comes no sooner than `again` after. Nothing the Player does harms it.
 */
export const TANK = { from: 5, tanks: 1, nearest: 120, radius: 150, speed: 15, stopShort: 15, again: 30 };

/** The kinds of Vehicle in the Pursuit: the police cars, the SWAT's van, and the army's truck and Tank. */
export type PursuitKind = 'police' | 'swat-van' | 'army-truck' | 'tank';

/**
 * How each kind of the Pursuit's Vehicles hunts the Player: how many come at a Wanted Level, how far off they appear,
 * how fast they go, whether they ram the Vehicle the Player drives (from RAMMING_FROM stars), how far short of the
 * Player they stop, how long after one goes the next may come, and who gets out of them (a police car's are its Police
 * Officers).
 */
const PURSUIT: Record<
  PursuitKind,
  { count: (level: number) => number; nearest: number; radius: number; speed: number; rams: boolean; stopShort: number; again: number; crew?: 'swat' | 'soldiers' }
> = {
  police: {
    count: (level) => POLICE.cars[Math.max(0, Math.min(POLICE.cars.length - 1, level))]!,
    nearest: POLICE.nearest,
    radius: POLICE.radius,
    speed: POLICE.speed,
    rams: true,
    stopShort: POLICE.stopShort,
    again: 0,
  },
  'swat-van': {
    count: (level) => (level >= SWAT_VAN.from ? SWAT_VAN.vans : 0),
    nearest: POLICE.nearest,
    radius: POLICE.radius,
    speed: POLICE.speed,
    rams: false,
    stopShort: SWAT_VAN.stopShort,
    again: SWAT_VAN.again,
    crew: 'swat',
  },
  'army-truck': {
    count: (level) => (level >= ARMY_TRUCK.from ? ARMY_TRUCK.trucks : 0),
    nearest: POLICE.nearest,
    radius: POLICE.radius,
    speed: POLICE.speed,
    rams: false,
    stopShort: ARMY_TRUCK.stopShort,
    again: ARMY_TRUCK.again,
    crew: 'soldiers',
  },
  tank: {
    count: (level) => (level >= TANK.from ? TANK.tanks : 0),
    nearest: TANK.nearest,
    radius: TANK.radius,
    speed: TANK.speed,
    rams: true,
    stopShort: TANK.stopShort,
    again: TANK.again,
  },
};
const PURSUIT_KINDS = Object.keys(PURSUIT) as PursuitKind[];

/** How many places a step tries to put a new police car at, at most. */
const SPAWN_TRIES = 12;
/** Below this (m/s) a car counts as standing still. */
const STILL = 1;
/** A car's nose is up against something it would touch within this many metres on (m). */
const PRESSING = 0.6;
/**
 * Whether a car's way straight at the Player is clear is looked at with a slab as wide as the car swept along it: this
 * high over the ground at its middle, so high and so deep (m), over a kerb and under a fence's top.
 */
const SWEEP = { height: 0.55, halfHeight: 0.2, halfDepth: 0.3 };
/** Every so often (s) a car that means to go checks it has got at least `CHECK_MOVED` metres on; if not, it is stuck. */
const CHECK_EVERY = 2;
const CHECK_MOVED = 3;
const SEED = 1984;

/** A police car (or a SWAT van, an army truck, a Tank) hunting the Player, or leaving, its Beacons off. */
export interface PoliceCarSnapshot {
  /** Its own number, never reused. */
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
  /** Its Beacons are on, its Siren sounding: while it hunts the Player (the army's have none). */
  beacons: boolean;
  condition: VehicleCondition;
  /** Its Health left, 0–1 of what it can take (unseen in play; the Tank's always 1). */
  health: number;
  /** A Tank's: which way its turret faces, from its nose (rad; positive turns left). */
  turret?: number;
}

/** Where the Player is, for the police to go after and to look for. */
export interface Quarry {
  /** Their feet, or their seat in a Vehicle. */
  position: Vec3;
  /** The Vehicle they drive, if they are at its wheel. */
  vehicle?: VehicleBody;
  /** Their own collider, on foot. */
  collider?: RAPIER.Collider;
}

/** What else is about: the other Vehicles (to keep apart from and steer round), and the people on foot. */
export interface PoliceSurroundings {
  vehicles: readonly VehicleBody[];
  people: readonly Vec3[];
}

interface PoliceCar {
  id: number;
  body: VehicleBody;
  kind: PursuitKind;
  /** A SWAT van (or army truck) whose crew are all knocked down: it leaves for good. */
  spent: boolean;
  wheelbase: number;
  /** The lanes ahead, the one it is on first; planned the shortest way to the Player. */
  route: number[];
  along: number;
  /** Where on its last lane its way ends: the road nearest the Player (none if no way leads there). */
  goal?: { lane: number; along: number };
  /** It saw the Player this step; and nothing stood between it and them, for it to drive straight at them. */
  sees: boolean;
  clear: boolean;
  replanIn: number;
  /** How long it has stood still while meaning to go, and how long more it backs up. */
  stillFor: number;
  backingUp: number;
  /** Whether it means to go somewhere (and is not standing by the Player on purpose). */
  meaning: boolean;
  /** Where it was at the last check (every CHECK_EVERY seconds), how long since, and how long it has got nowhere. */
  check: { at: Vec3; since: number };
  stuckFor: number;
  /** How long it has been stuck, or in the water. */
  lostFor: number;
  /** No longer hunting: its Beacons off, it drives off and goes once out of sight. */
  leaving: boolean;
  /** Burning (or blown up): it hunts the Player no more, nor drives; its Wreck goes once out of sight. */
  burnt: boolean;
}

const ground = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z);

/** The police cars about the Player: as many as their Wanted Level calls for, hunting them along the roads. */
export function createPolice(world: RAPIER.World, layout: WorldLayout, options: { graph?: RoadGraph; ids?: () => number } = {}) {
  const graph = options.graph ?? buildRoadGraph(layout);
  const lane = (id: number) => graph.lanes[id]!;
  const roadLanes = graph.lanes.filter((l) => l.junction === undefined);
  const random = seededRandom(SEED);
  const cars: PoliceCar[] = [];
  let lastId = 0;
  /** Each car's own number, never reused: from `options.ids` where the Roadblocks' cars take theirs too. */
  const nextId = options.ids ?? (() => ++lastId);
  let seen = false;
  /** How long until another SWAT van, army truck or Tank may come (s). */
  const comeIn = new Map<PursuitKind, number>();

  /** How high the road is at `point`: the top of whatever is highest there (a Bridge's deck over the water). */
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
   * The shortest way along the lanes from `from` (that far `along` it) to the nearest of `goals` (each a lane, and how
   * far along it), as the lanes to drive, `from` first, and the goal it leads to; none if no way leads to any. A goal
   * behind the car on its own lane is reached round the block, its lane on the way twice.
   */
  const shortestWay = (from: number, along: number, goals: ReadonlyMap<number, number>) => {
    /** Where the way starts: `from`, where the car is on it (a lane is reached again at its own start). */
    const START = -1;
    // A small binary heap of [how far, lane, goal]: how far to the lane's start, or (goal) to the goal on it.
    const heap: [number, number, boolean][] = [];
    const push = (item: [number, number, boolean]) => {
      heap.push(item);
      for (let i = heap.length - 1; i > 0; ) {
        const parent = (i - 1) >> 1;
        if (heap[parent]![0] <= heap[i]![0]) break;
        [heap[parent], heap[i]] = [heap[i]!, heap[parent]!];
        i = parent;
      }
    };
    const pop = () => {
      const top = heap[0]!;
      const last = heap.pop()!;
      if (heap.length > 0) {
        heap[0] = last;
        for (let i = 0; ; ) {
          const [l, r] = [2 * i + 1, 2 * i + 2];
          let least = i;
          if (l < heap.length && heap[l]![0] < heap[least]![0]) least = l;
          if (r < heap.length && heap[r]![0] < heap[least]![0]) least = r;
          if (least === i) break;
          [heap[least], heap[i]] = [heap[i]!, heap[least]!];
          i = least;
        }
      }
      return top;
    };
    const cost = new Map<number, number>();
    const previous = new Map<number, number>();
    const settled = new Set<number>();
    const reach = (next: number, far: number, by: number) => {
      if (far >= (cost.get(next) ?? Infinity)) return;
      cost.set(next, far);
      previous.set(next, by);
      push([far, next, false]);
    };
    // A goal ahead on its own lane: straight on to it.
    const own = goals.get(from);
    if (own !== undefined && own >= along) push([own - along, START, true]);
    for (const next of lane(from).next) reach(next, lane(from).length - along, START);
    while (heap.length > 0) {
      const [far, id, goal] = pop();
      if (goal) {
        if (id === START) return { way: [from], goal: { lane: from, along: own! } };
        const way = [id];
        for (let back = previous.get(id)!; back !== START; back = previous.get(back)!) way.push(back);
        way.push(from);
        return { way: way.reverse(), goal: { lane: id, along: goals.get(id)! } };
      }
      if (settled.has(id)) continue;
      settled.add(id);
      const toGoal = goals.get(id);
      if (toGoal !== undefined) push([far + toGoal, id, true]);
      for (const next of lane(id).next) reach(next, far + lane(id).length, id);
    }
    return undefined;
  };

  /**
   * The lanes by `point`, and how far along each it is nearest: the nearest, and any other as near give or take
   * `POLICE.lanesBy` (the other side of the road).
   */
  const lanesBy = (point: GroundPoint) => {
    const near = graph.lanes.map((l) => nearestOnLane(l, point));
    const nearest = Math.min(...near.map(({ distance }) => distance));
    return new Map(near.filter(({ distance }) => distance <= nearest + POLICE.lanesBy).map((on) => [on.lane, on.along]));
  };

  /** The lane nearest `point` that runs about the way `heading` points (any lane, a way through a junction too). */
  const laneAt = (point: GroundPoint, heading?: number) => {
    let best: ReturnType<typeof nearestOnLane> | undefined;
    for (const l of graph.lanes) {
      const near = nearestOnLane(l, point);
      if (heading !== undefined && Math.abs(angleBetween(heading, near.heading)) > Math.PI / 2) continue;
      if (!best || near.distance < best.distance) best = near;
    }
    return best;
  };

  /** The point `distance` ahead of the car along its way. */
  const ahead = (car: PoliceCar, distance: number) => {
    let left = car.along + distance;
    for (const id of car.route) {
      const l = lane(id);
      if (left <= l.length) return pointAlong(l, left).point;
      left -= l.length;
    }
    return pointAlong(lane(car.route.at(-1)!), Infinity).point;
  };

  /** The car's way on from where it is: the shortest to `target`, or (leaving, or with no way there) any way on. */
  const replan = (car: PoliceCar, target: GroundPoint | undefined) => {
    const position = car.body.position();
    const here = laneAt(position, car.body.heading()) ?? laneAt(position);
    if (!here) return;
    car.along = here.along;
    const found = target && graph.lanes.length > 0 ? shortestWay(here.lane, here.along, lanesBy(target)) : undefined;
    car.route = found?.way ?? [here.lane];
    car.goal = found?.goal;
    // Leaving, or with no way to the Player: on at random, never back the way it came if it can help it.
    for (let ahead = lane(car.route[0]!).length - car.along; ahead < 80 && !found; ) {
      const last = lane(car.route.at(-1)!);
      const ways = last.next.filter((id) => lane(id).turn !== 'back');
      const choices = ways.length > 0 ? ways : last.next;
      if (choices.length === 0) break;
      const next = choices[Math.floor(random() * choices.length)]!;
      car.route.push(next);
      ahead += lane(next).length;
    }
  };

  /** How far along its way the car has to go to its end, by the road nearest the Player (Infinity with no way there). */
  const wayLeft = (car: PoliceCar) => {
    if (!car.goal || car.route.at(-1) !== car.goal.lane) return Infinity;
    if (car.route.length === 1) return car.goal.along - car.along;
    let left = lane(car.route[0]!).length - car.along + car.goal.along;
    for (const id of car.route.slice(1, -1)) left += lane(id).length;
    return left;
  };

  /** Moves the car on along its lanes, as far as it has got. */
  const progress = (car: PoliceCar) => {
    const position = car.body.position();
    for (;;) {
      const here = nearestOnLane(lane(car.route[0]!), position);
      car.along = here.along;
      const next = car.route[1];
      if (next === undefined) return here.distance;
      const there = nearestOnLane(lane(next), position);
      const done = here.along >= lane(car.route[0]!).length - 0.05;
      if (!(done || (there.along > 0.05 && there.distance <= here.distance))) return here.distance;
      car.route.shift();
      car.along = there.along;
    }
  };

  /** How fast the car may go now to slow to `speed` by `distance` ahead. */
  const slowingFor = (speed: number, distance: number) => Math.sqrt(speed * speed + 2 * POLICE.braking * Math.max(0, distance));

  /** The fastest the car may go along its way: slowing for the turns ahead. */
  const roadSpeed = (car: PoliceCar) => {
    let wanted = POLICE.speed;
    let distance = -car.along;
    for (const id of car.route) {
      const l = lane(id);
      if (distance > 70) break;
      if (l.turn !== undefined && l.turn !== 'straight') wanted = Math.min(wanted, slowingFor(l.turn === 'back' ? 4 : POLICE.turnSpeed, distance));
      distance += l.length;
    }
    return wanted;
  };

  /** The Vehicle nearest in front of the car, within `reach`: how far ahead its middle is, how far to the left, and half its length (m). */
  const inTheWay = (car: PoliceCar, vehicles: readonly VehicleBody[], reach: number) => {
    const position = car.body.position();
    const heading = car.body.heading();
    const forward = { x: -Math.sin(heading), z: -Math.cos(heading) };
    let nearest: { ahead: number; left: number; halfLength: number } | undefined;
    for (const body of vehicles) {
      if (body === car.body) continue;
      const other = body.position();
      const d = { x: other.x - position.x, z: other.z - position.z };
      const along = d.x * forward.x + d.z * forward.z;
      const left = d.x * forward.z - d.z * forward.x;
      const width = car.body.type.halfWidth + body.type.halfWidth + 0.6;
      if (along <= 0 || along > reach || Math.abs(left) > width || Math.abs(other.y - position.y) > 3) continue;
      if (!nearest || along < nearest.ahead) nearest = { ahead: along, left, halfLength: body.type.halfLength };
    }
    return nearest;
  };

  /** Whether the car's nose is up against another Vehicle (or anything else that moves): it would touch it going on. */
  const pressingOn = (car: PoliceCar) => {
    const heading = car.body.heading();
    let pressing = false;
    car.body.touching({ x: -Math.sin(heading) * PRESSING, y: 0, z: -Math.cos(heading) * PRESSING }, 0.1, (collider) => {
      if (collider.parent()?.isDynamic()) pressing = true;
    });
    return pressing;
  };

  /** What the car's driver does this step to go after the Player at `target`, or, leaving, to drive off. */
  const drive = (car: PoliceCar, level: number, quarry: Quarry, target: GroundPoint, around: PoliceSurroundings): DriverControls => {
    const position = car.body.position();
    const speed = car.body.speed();
    const heading = car.body.heading();
    const distance = ground(position, target);
    // Straight at the Player, with nothing solid in the way: near them, or at the end of its way by the road nearest them
    // (or with no way there at all). With something in the way, it waits at that end of its way.
    const left = wayLeft(car);
    const direct = !car.leaving && ((car.clear && (distance < POLICE.direct || left < POLICE.arrived)) || !car.goal);
    const rules = PURSUIT[car.kind];
    const ramming = !car.leaving && rules.rams && level >= RAMMING_FROM && quarry.vehicle !== undefined;

    let aim: GroundPoint;
    let wanted: number;
    const reach = clamp(Math.abs(speed) * 0.6 + 3, 4, 14);
    // Ramming, flat out into the Player's Vehicle; else stopping short of the Player, beside them (a SWAT van, an army
    // truck, a Tank further off).
    const { stopShort } = rules;
    const gap = distance - car.body.type.halfLength - (quarry.vehicle?.type.halfLength ?? 0.5) - stopShort;
    const shortOfThem = ramming ? POLICE.speed : Math.sqrt(2 * POLICE.braking * Math.max(0, gap));
    if (direct) {
      aim = target;
      wanted = shortOfThem;
    } else {
      aim = ahead(car, reach);
      const shortOfTheEnd = Math.sqrt(2 * POLICE.braking * Math.max(0, left - 1));
      wanted = car.leaving ? POLICE.leavingSpeed : Math.min(roadSpeed(car), shortOfTheEnd, shortOfThem);
    }
    const bearing = Math.atan2(-(aim.x - position.x), -(aim.z - position.z));
    const alpha = angleBetween(heading, bearing);

    // Backing up out of where it is stuck, turning its nose the other way; never back into the Player on foot.
    const playerBehind = !quarry.vehicle && distance < 10 && Math.abs(alpha) > Math.PI / 2;
    if (car.backingUp > 0 && !playerBehind) {
      car.backingUp -= STEP_SECONDS;
      return { throttle: -0.8, steer: -Math.sign(alpha || 1), handbrake: false };
    }
    car.backingUp = 0;
    // The Vehicle it rams close behind it: it turns round backwards, to come at it again.
    if (ramming && direct && Math.abs(alpha) > 2 && distance < 15) return { throttle: -0.7, steer: -Math.sign(alpha), handbrake: false };

    // A sharp turn wants a slow car.
    if (Math.abs(alpha) > 0.5) wanted = Math.min(wanted, Math.max(6, POLICE.speed * (1 - Math.abs(alpha) / Math.PI)));

    const turn = Math.atan2(2 * car.wheelbase * Math.sin(alpha), Math.max(direct ? distance : reach, 1));
    let steer = clamp(turn / steerLock(speed), -1, 1);
    // Round anything in its way (but the Vehicle it rams).
    const others = around.vehicles.filter((body) => !(ramming && body === quarry.vehicle));
    const obstacle = inTheWay(car, [...others, ...cars.filter((other) => other !== car).map(({ body }) => body)], 16);
    if (obstacle && !(direct && obstacle.ahead > distance)) {
      steer = clamp(steer - Math.sign(obstacle.left || 1) * 0.7 * (1 - obstacle.ahead / 16), -1, 1);
      if (obstacle.ahead < 7) wanted = Math.min(wanted, 8);
      // Near the Player, but for the Vehicle it rams, it shoves nothing into them: it stops short of what is in its way.
      if (!ramming && distance < POLICE.direct / 2) {
        const gap = obstacle.ahead - car.body.type.halfLength - obstacle.halfLength - 1;
        wanted = Math.min(wanted, Math.sqrt(2 * POLICE.braking * Math.max(0, gap)));
      }
    }
    // Nor does it push on against a Vehicle it is up against there.
    if (!ramming && distance < POLICE.direct / 2 && wanted > 0 && pressingOn(car)) wanted = 0;
    // The Player on foot in its way (driving off, say): it stops short of them, and steers round them.
    if (!quarry.vehicle) {
      const forward = { x: -Math.sin(heading), z: -Math.cos(heading) };
      const d = { x: target.x - position.x, z: target.z - position.z };
      const before = d.x * forward.x + d.z * forward.z;
      const aside = d.x * forward.z - d.z * forward.x;
      if (before > 0 && before < 20 && Math.abs(aside) < car.body.type.halfWidth + 1.2) {
        wanted = Math.min(wanted, Math.sqrt(2 * POLICE.braking * Math.max(0, before - car.body.type.halfLength - stopShort)));
        if (!direct) steer = clamp(steer - Math.sign(aside || 1) * 0.6, -1, 1);
      }
    }

    // No faster than it goes (a Tank).
    wanted = Math.min(wanted, rules.speed);
    // Stuck against something while it means to go: it backs up.
    const meaning = wanted > 2;
    car.meaning = meaning;
    car.stillFor = meaning && Math.abs(speed) < STILL ? car.stillFor + STEP_SECONDS : 0;
    if (car.stillFor >= POLICE.stuck) {
      car.stillFor = 0;
      // Up against the Vehicle it rams, it backs up further, to come at it again at speed.
      car.backingUp = ramming && distance < 10 ? POLICE.backUpToRam : POLICE.backUp;
    }

    if (!meaning && Math.abs(speed) < STILL) return { throttle: 0, steer, handbrake: true };
    // Braking hard: a metre a second too fast is the brakes full on.
    const throttle = wanted < speed ? clamp(wanted - speed, -1, 0) : clamp((wanted - speed) * 0.5, 0, 1);
    return { throttle, steer, handbrake: false };
  };

  /** Puts a police car (or a SWAT van, ...) on lane `laneId`, `along` it, moving at `speed`; gives its id (none if no road is there). */
  const place = (laneId: number, along: number, speed = 0, kind: PursuitKind = 'police') => {
    const l = lane(laneId);
    const { point, direction } = pointAlong(l, along);
    const y = roadHeight(point);
    if (y === undefined) return undefined;
    const type = VEHICLE_TYPES[kind];
    const body = createVehicleBody(world, type, { x: point.x, y, z: point.z }, headingOf(direction));
    if (speed > 0) body.chassis.setLinvel({ x: direction.x * speed, y: 0, z: direction.z * speed }, true);
    const zs = type.wheels.map((wheel) => wheel.z);
    cars.push({
      id: nextId(),
      body,
      kind,
      spent: false,
      wheelbase: Math.max(...zs) - Math.min(...zs) || type.halfLength,
      route: [laneId],
      along,
      sees: false,
      clear: false,
      replanIn: 0,
      stillFor: 0,
      backingUp: 0,
      meaning: true,
      check: { at: { x: point.x, y, z: point.z }, since: 0 },
      stuckFor: 0,
      lostFor: 0,
      leaving: false,
      burnt: false,
    });
    return cars.at(-1)!.id;
  };

  const go = (car: PoliceCar) => {
    car.body.remove();
    cars.splice(cars.indexOf(car), 1);
    // A SWAT van, an army truck or a Tank gone, left behind (one emptied waits from when it was, one set Burning from its
    // Blast): the next a while after.
    if (PURSUIT[car.kind].again > 0 && !car.spent && !car.burnt) comeIn.set(car.kind, PURSUIT[car.kind].again);
  };

  const unseen = (car: PoliceCar, onlooker: Onlooker) => {
    const position = car.body.position();
    return outOfSight(world, { ...position, y: position.y - car.body.type.rideHeight }, onlooker, 1.2, car.body.chassis);
  };

  /** Puts a new police car (or SWAT van, ...) on a road out of the Player's sight, heading their way if it can; whether there was room. */
  const appear = (onlooker: Onlooker, around: PoliceSurroundings, kind: PursuitKind) => {
    const { nearest, radius } = PURSUIT[kind];
    const near = roadLanes.filter((l) => {
      if (l.length < 14) return false;
      const closest = nearestOnLane(l, onlooker.feet).distance;
      const furthest = Math.max(ground(l.points[0]!, onlooker.feet), ground(l.points.at(-1)!, onlooker.feet));
      return closest <= radius && furthest >= nearest;
    });
    // Those that run towards the Player first.
    const towards = near.filter((l) => ground(l.points.at(-1)!, onlooker.feet) < ground(l.points[0]!, onlooker.feet));
    for (let tries = 0; tries < SPAWN_TRIES && near.length > 0; tries++) {
      const pool = tries < SPAWN_TRIES / 2 && towards.length > 0 ? towards : near;
      const l = pool[Math.floor(random() * pool.length)]!;
      const along = 7 + random() * (l.length - 14);
      const { point } = pointAlong(l, along);
      const distance = ground(point, onlooker.feet);
      if (distance < nearest || distance > radius) continue;
      // Up on a Bridge, there.
      if (!outOfSight(world, { x: point.x, y: Math.max(onlooker.feet.y, roadHeight(point) ?? 0), z: point.z }, onlooker, 1.2)) continue;
      const bodies = [...around.vehicles, ...cars.map(({ body }) => body)];
      if (bodies.some((body) => ground(body.position(), point) < POLICE.apart)) continue;
      if (around.people.some((person) => ground(person, point) < POLICE.clear)) continue;
      if (place(l.id, along, 15, kind) !== undefined) return true;
    }
    return false;
  };

  /** Whether `car` sees the Player: near enough, nothing solid between its roof and them. */
  const sees = (car: PoliceCar, quarry: Quarry) => {
    const to = quarry.vehicle ? quarry.vehicle.toWorld({ x: 0, y: 0.6, z: 0 }) : { ...quarry.position, y: quarry.position.y + 1.5 };
    return unblocked(car.body.toWorld({ x: 0, y: 1, z: 0 }), to, POLICE.sight, quarry.collider);
  };

  /**
   * Whether the car could drive straight at the Player, within `sight`: nothing that stays put (a fence, a low wall, a
   * post, a building) in its way, as wide as it is, between knee and bonnet height.
   */
  const clearWay = (car: PoliceCar, quarry: Quarry) => {
    const position = car.body.position();
    const { halfWidth, halfLength } = car.body.type;
    const target = quarry.vehicle?.position() ?? quarry.position;
    const floor = quarry.vehicle ? groundUnder(target) : target.y;
    const from = { x: position.x, y: groundUnder(position) + SWEEP.height, z: position.z };
    const d = { x: target.x - from.x, y: floor + SWEEP.height - from.y, z: target.z - from.z };
    const length = Math.hypot(d.x, d.y, d.z);
    if (length > POLICE.sight) return false;
    // Up to the Player (or the Vehicle they are in), not into them.
    const reach = length - (quarry.vehicle ? quarry.vehicle.type.halfLength + 0.5 : 1);
    if (reach <= halfLength) return true;
    const bearing = Math.atan2(-d.x, -d.z);
    const hit = world.castShape(
      from,
      { x: 0, y: Math.sin(bearing / 2), z: 0, w: Math.cos(bearing / 2) },
      { x: d.x / length, y: d.y / length, z: d.z / length },
      new RAPIER.Cuboid(halfWidth, SWEEP.halfHeight, SWEEP.halfDepth),
      0,
      reach,
      true,
      RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      PAST_LIMBS,
      quarry.collider,
      car.body.chassis,
    );
    return hit === null;
  };

  /** How high the ground is under `point` (the centre of a Vehicle, say): the top of whatever stays put below it. */
  const groundUnder = (point: Vec3) => {
    const ray = new RAPIER.Ray(point, { x: 0, y: -1, z: 0 });
    const flags = RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS;
    const hit = world.castRay(ray, 4, true, flags, PAST_LIMBS);
    return hit ? point.y - hit.timeOfImpact : point.y - 1;
  };

  /**
   * Whether nothing solid that stays put (a building, a wall, a fence: not a Vehicle, not someone) is between `from` and
   * `to`, no further apart than `within`; the Player's own body, `collider`, aside.
   */
  const unblocked = (from: Vec3, to: Vec3, within: number, collider?: RAPIER.Collider) => {
    const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
    const length = Math.hypot(d.x, d.y, d.z);
    if (length > within) return false;
    if (length < 0.5) return true;
    const ray = new RAPIER.Ray(from, { x: d.x / length, y: d.y / length, z: d.z / length });
    const flags = RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS;
    return world.castRay(ray, length - 0.3, true, flags, PAST_LIMBS, collider) === null;
  };

  return {
    graph,

    /** The police cars, for the Traffic to stop for, the Pedestrians to be scared of and the Player to bump into. */
    bodies: () => cars.map(({ body }) => body),

    /** Whether any police car hunting the Player saw them this step. */
    seesPlayer: () => seen,

    /**
     * Whether a police car hunting the Player, slower than `still` (m/s), has its bodywork within `within` (m) of any of
     * `points` (the Player's feet, or round the bodywork of the Vehicle they drive).
     */
    standingBy: (points: readonly Vec3[], within: number, still: number) =>
      cars.some(
        (car) => !car.leaving && !car.burnt && Math.abs(car.body.speed()) < still && points.some((point) => car.body.distanceTo(point) <= within),
      ),

    /** Puts a police car on lane `laneId` (for checks). */
    place,

    /**
     * The police cars, for their Police Officers (a SWAT van's are SWAT, an army truck's Soldiers): each one's id, its
     * body, whether it leaves, and whether it is Burning (or blown up). No one gets out of a Tank.
     */
    cars: (): PatrolCar[] =>
      cars.flatMap((car) => {
        if (car.kind === 'tank') return [];
        const { crew } = PURSUIT[car.kind];
        return [{ id: car.id, body: car.body, leaving: car.leaving, ...(car.burnt && { burning: true }), ...(crew && { crew }) }];
      }),

    /** The Tanks hunting the Player (or leaving), for their guns. */
    tanks: () => cars.flatMap((car) => (car.kind === 'tank' ? [{ id: car.id, body: car.body, leaving: car.leaving }] : [])),

    /**
     * One step, before the world's: as many police cars (and SWAT vans, army trucks, Tanks) hunt the Player as `level`
     * calls for (new ones appearing out of sight, those too many leaving); a SWAT van (or army truck) whose crew are all
     * `spent` (knocked down) leaves for good; one Burning hunts no more, and another comes in its place (a SWAT van or an
     * army truck no sooner than it may); those far off or stuck, and the Wrecks, go out of sight; every one drives on,
     * but those `waiting` for their crew to get back in, which stand where they are, and those Burning.
     */
    step(
      level: number,
      quarry: Quarry,
      onlooker: Onlooker,
      around: PoliceSurroundings,
      waiting: (car: number) => boolean = () => false,
      spent: (car: number) => boolean = () => false,
    ) {
      for (const [kind, left] of comeIn) comeIn.set(kind, Math.max(0, left - STEP_SECONDS));
      for (const car of cars) {
        if (!car.body.health.gone()) continue;
        car.burnt = true;
        // A SWAT van or an army truck Burning holds the next back: it comes no sooner than `again` after the Blast.
        if (PURSUIT[car.kind].again > 0 && car.body.health.condition() === 'burning') comeIn.set(car.kind, PURSUIT[car.kind].again);
      }
      for (const car of cars) {
        if (!PURSUIT[car.kind].crew || car.spent || !spent(car.id)) continue;
        car.spent = true;
        car.leaving = true;
        car.replanIn = 0;
        comeIn.set(car.kind, PURSUIT[car.kind].again);
      }
      for (const car of [...cars]) {
        const position = car.body.position();
        // Burning, it stays; blown up (its Wreck), or sunk with its fire out, it goes once out of sight.
        if (car.burnt) {
          const done = car.body.health.condition() === 'wreck' || position.y < layout.waterLevel;
          if (done && unseen(car, onlooker)) go(car);
          continue;
        }
        // Waiting for its officers, it is neither stuck nor going anywhere.
        if (waiting(car.id)) {
          car.check = { at: position, since: 0 };
          car.stuckFor = 0;
          car.lostFor = 0;
          continue;
        }
        // Getting nowhere while it means to go, it is stuck.
        car.check.since += STEP_SECONDS;
        if (car.check.since >= CHECK_EVERY) {
          const moved = ground(position, car.check.at);
          car.stuckFor = car.meaning && moved < CHECK_MOVED ? car.stuckFor + car.check.since : 0;
          car.check = { at: position, since: 0 };
        }
        const sunk = position.y < layout.waterLevel;
        car.lostFor = sunk ? car.lostFor + STEP_SECONDS : car.stuckFor;
        const far = ground(position, onlooker.feet) > POLICE.gone;
        if ((car.leaving || far || car.lostFor >= POLICE.lost) && unseen(car, onlooker)) go(car);
      }
      // Too many: the furthest leave. Too few: those leaving turn back, the nearest first (never a spent van or truck),
      // and then new ones come (a SWAT van, an army truck, a Tank once it may).
      const away = (car: PoliceCar) => ground(car.body.position(), onlooker.feet);
      const muster = (kind: PursuitKind, wanted: number) => {
        const ofKind = cars.filter((car) => car.kind === kind && !car.spent && !car.burnt);
        const hunting = ofKind.filter((car) => !car.leaving).sort((a, b) => away(a) - away(b));
        const leaving = ofKind.filter((car) => car.leaving).sort((a, b) => away(a) - away(b));
        for (const car of [...hunting.slice(wanted), ...leaving.slice(0, Math.max(0, wanted - hunting.length))]) {
          car.leaving = !car.leaving;
          car.replanIn = 0;
        }
        return ofKind.filter((car) => !car.leaving).length;
      };
      for (const kind of PURSUIT_KINDS) {
        const wanted = PURSUIT[kind].count(level);
        let count = muster(kind, wanted);
        while (count < wanted && (comeIn.get(kind) ?? 0) <= 0 && appear(onlooker, around, kind)) count++;
      }

      const target = quarry.vehicle?.position() ?? quarry.position;
      seen = false;
      for (const car of cars) {
        if (car.burnt || car.body.flipped()) {
          car.sees = false;
          car.body.step(undefined);
          continue;
        }
        if (waiting(car.id)) {
          car.sees = !car.leaving && sees(car, quarry);
          if (car.sees) seen = true;
          car.body.step({ throttle: 0, steer: 0, handbrake: true });
          continue;
        }
        car.replanIn -= STEP_SECONDS;
        if (car.replanIn <= 0 || car.route.length === 0) {
          car.replanIn = POLICE.replan;
          replan(car, car.leaving ? undefined : target);
        }
        if (progress(car) > 6 && !car.leaving) car.replanIn = Math.min(car.replanIn, 0.25);
        car.sees = !car.leaving && sees(car, quarry);
        car.clear = !car.leaving && clearWay(car, quarry);
        if (car.sees) seen = true;
        car.body.step(drive(car, level, quarry, target, around));
      }
    },

    snapshot(): PoliceCarSnapshot[] {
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
        beacons: !car.leaving && !car.burnt && car.body.type.beacons,
        condition: car.body.health.condition(),
        health: car.body.health.left(),
      }));
    },
  };
}

export type Police = ReturnType<typeof createPolice>;
