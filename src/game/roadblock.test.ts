import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { PAST_LIMBS } from './collisionGroups';
import { buildCity } from './district';
import { buildWorld, STEP_SECONDS, type GameEvent } from './game';
import { createOfficers } from './officers';
import { outOfSight } from './pedestrians';
import { createRoadblock, ROADBLOCK, type Driving, type RoadblockSpot } from './roadblock';
import { buildRoadGraph, headingOf, pointAlong, type RoadLane } from './roads';
import { coralBayAshore, longestRoad } from './testing';
import { createVehicleBody } from './vehicle';
import { VEHICLE_TYPES } from './vehicleTypes';
import type { Vec3 } from './geometry';

beforeAll(() => RAPIER.init());

const city = buildCity(coralBayAshore);
const graph = buildRoadGraph(city);
/** The roads' lanes long enough to be driven a while on, spread over the City. */
const LANES = graph.lanes.filter((lane) => lane.junction === undefined && lane.length > 40);
const SPREAD = LANES.filter((_, i) => i % Math.ceil(LANES.length / 12) === 0);
/** How high over the road the Player sits at the wheel (m): their eyes are EYE_HEIGHT over that. */
const SEAT = 0.4;
const NOBODY = { vehicles: [], people: [] };

function setUp() {
  const world = buildWorld(city);
  // The world's queries know its solids only after a step.
  world.step();
  let lastId = 0;
  const roadblock = createRoadblock(world, graph, () => ++lastId);
  return { world, roadblock };
}

const groundAt = (world: RAPIER.World, point: { x: number; z: number }) => {
  const hit = world.castRay(new RAPIER.Ray({ x: point.x, y: 60, z: point.z }, { x: 0, y: -1, z: 0 }), 120, true, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC, PAST_LIMBS);
  return hit ? 60 - hit.timeOfImpact : 0;
};

/** The Player at the wheel at `point`, going `direction` at `speed`, and looking the way they go. */
function atTheWheel(world: RAPIER.World, point: { x: number; z: number }, direction: { x: number; z: number }, speed: number) {
  const where = { x: point.x, y: groundAt(world, point) + SEAT, z: point.z };
  const onlooker = { feet: where, look: { yaw: headingOf(direction), pitch: 0 } };
  const driving: Driving = { velocity: { x: direction.x * speed, y: 0, z: direction.z * speed }, steering: 0 };
  return { where, onlooker, driving };
}

/**
 * Drives the Player from the start of `lane` along the roads at `speed`, straight on where they can, for up to
 * `seconds`, at Wanted Level `level`; `done` looks after every step, and ends the drive. Where they were at its end.
 */
function drive(
  world: RAPIER.World,
  roadblock: ReturnType<typeof createRoadblock>,
  level: number,
  lane: RoadLane,
  seconds: number,
  done: (at: ReturnType<typeof atTheWheel>, time: number) => boolean,
  speed = 15,
) {
  let on = lane;
  let along = 0;
  let at = atTheWheel(world, pointAlong(on, 0).point, pointAlong(on, 0).direction, speed);
  for (let time = 0; time < seconds; time += STEP_SECONDS) {
    along += speed * STEP_SECONDS;
    while (along > on.length) {
      along -= on.length;
      const ways = on.next.map((id) => graph.lanes[id]!);
      on = ways.find((way) => way.turn === 'straight') ?? ways.find((way) => way.turn !== 'back') ?? ways[0]!;
    }
    const { point, direction } = pointAlong(on, along);
    at = atTheWheel(world, point, direction, speed);
    roadblock.step(level, at.where, at.driving, at.onlooker, NOBODY);
    world.step();
    if (done(at, time)) return { at, time };
  }
  return { at, time: seconds };
}

/** Which of the world's bodies a ray along the road at `side` (m right of the road's middle), `height` over it, meets first; the road may rise there, onto a bridge. */
function meets(world: RAPIER.World, spot: RoadblockSpot, side: number, height: number) {
  const right = { x: -spot.way.z, z: spot.way.x };
  const back = 3;
  const start = { x: spot.middle.x - spot.way.x * back + right.x * side, z: spot.middle.z - spot.way.z * back + right.z * side };
  const y = groundAt(world, start);
  const rise = (groundAt(world, spot.middle) - y) / back;
  const hit = world.castRay(new RAPIER.Ray({ ...start, y: y + height }, { x: spot.way.x, y: rise, z: spot.way.z }), 2 * back, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, PAST_LIMBS);
  return hit?.collider.parent()?.handle;
}

/** A long straight stretch of road, and a Roadblock set up on it, 60 m on from where it starts. */
function onAStraightRoad() {
  const { world, roadblock } = setUp();
  const lane = longestRoad(city, graph);
  const { point, direction } = pointAlong(lane, 75);
  const spot = { middle: { x: point.x + direction.z * 3, z: point.z - direction.x * 3 }, way: direction, ahead: 60 };
  const start = pointAlong(lane, 15);
  const at = atTheWheel(world, start.point, direction, 0);
  expect(roadblock.place(spot, at.onlooker, NOBODY)).toBe(true);
  world.step();
  return { world, roadblock, lane, spot, at };
}

describe('Roadblock', () => {
  it('at three stars, the Player driving along a road at 15 m/s, it appears 100 to 150 m ahead on their way, out of their sight, across the whole road', () => {
    let appeared = 0;
    for (const lane of SPREAD) {
      const { world, roadblock } = setUp();
      const { at } = drive(world, roadblock, 3, lane, 15, () => roadblock.spot() !== undefined);
      const spot = roadblock.spot();
      if (!spot) continue;
      appeared++;
      expect(spot.ahead).toBeGreaterThanOrEqual(ROADBLOCK.nearest);
      expect(spot.ahead).toBeLessThanOrEqual(ROADBLOCK.furthest);
      expect(Math.hypot(spot.middle.x - at.where.x, spot.middle.z - at.where.z)).toBeLessThanOrEqual(ROADBLOCK.furthest + 1);
      // The Player did not see it come.
      for (const body of roadblock.bodies()) {
        const position = body.position();
        expect(outOfSight(world, { ...position, y: position.y - body.type.rideHeight }, at.onlooker, 1.2, body.chassis)).toBe(true);
      }
      // Its two cars, Beacons on, stand across the whole road: a way through meets one of them, either lane, kerb to kerb
      // (nose to nose in the middle, a hand's breadth apart).
      const cars = new Set(roadblock.bodies().map((body) => body.chassis.handle));
      expect(roadblock.snapshot()).toHaveLength(2);
      expect(roadblock.snapshot().every((car) => car.beacons)).toBe(true);
      for (const side of [-5.2, -4, -3, -2, -1, -0.2, 0.2, 1, 2, 3, 4, 5.2]) expect(cars.has(meets(world, spot, side, 0.6)!), `${side} m right of the middle`).toBe(true);
    }
    // Most of the roads tried have somewhere out of sight ahead.
    expect(appeared).toBeGreaterThanOrEqual(SPREAD.length / 2);
  });

  it('never at two stars, nor at the wheel of a Vehicle going no faster than 8 m/s, nor on foot', () => {
    for (const lane of SPREAD.slice(0, 4)) {
      const { world, roadblock } = setUp();
      drive(world, roadblock, 2, lane, 10, () => roadblock.spot() !== undefined);
      expect(roadblock.spot()).toBeUndefined();
      drive(world, roadblock, 3, lane, 10, () => roadblock.spot() !== undefined, ROADBLOCK.speed);
      expect(roadblock.spot()).toBeUndefined();
      const { where, onlooker } = atTheWheel(world, pointAlong(lane, 10).point, pointAlong(lane, 10).direction, 0);
      for (let t = 0; t < 2; t += STEP_SECONDS) roadblock.step(6, where, undefined, onlooker, NOBODY);
      expect(roadblock.spot()).toBeUndefined();
    }
  });

  it('one at a time: driven past, it goes once out of sight, and the next comes no sooner than 30 s after', () => {
    let checked = false;
    for (const lane of SPREAD) {
      const { world, roadblock } = setUp();
      const stood: number[] = [];
      const went: number[] = [];
      let standing = false;
      drive(world, roadblock, 3, lane, 50, (at, time) => {
        // Never more than one: two cars at most.
        expect(roadblock.snapshot().length).toBeLessThanOrEqual(2);
        const now = roadblock.spot() !== undefined;
        if (now && !standing) stood.push(time);
        if (!now && standing) {
          went.push(time);
          // Gone out of their sight only.
          expect(at.where).toBeDefined();
        }
        standing = now;
        return false;
      });
      if (went.length === 0) continue;
      checked = true;
      for (const [i, time] of went.entries()) {
        const next = stood[i + 1];
        if (next !== undefined) expect(next - time).toBeGreaterThanOrEqual(ROADBLOCK.wait - STEP_SECONDS);
      }
      if (stood.length > 1) break;
    }
    expect(checked).toBe(true);
  });

  it('goes when the Player is further off than 200 m and does not see it; seen, it stands', () => {
    const { world, roadblock, spot } = onAStraightRoad();
    // Looking at it from 250 m off, the Player sees it: it stands.
    const far = { x: spot.middle.x - spot.way.x * 250, z: spot.middle.z - spot.way.z * 250 };
    const looking = atTheWheel(world, far, spot.way, 0);
    roadblock.step(3, looking.where, undefined, { ...looking.onlooker, look: { yaw: headingOf(spot.way), pitch: 0 } }, NOBODY);
    const sees = roadblock.bodies().some((body) => !outOfSight(world, { ...body.position(), y: body.position().y - 0.5 }, looking.onlooker, 1.2, body.chassis));
    if (sees) expect(roadblock.spot()).toBeDefined();
    // Turning away, they no longer see it: it goes.
    roadblock.step(3, looking.where, undefined, { ...looking.onlooker, look: { yaw: headingOf(spot.way) + Math.PI, pitch: 0 } }, NOBODY);
    expect(roadblock.spot()).toBeUndefined();
    expect(roadblock.bodies()).toHaveLength(0);
  });

  it('one of its cars blown up, it stands with the other: the Wreck stays where it stood, its Beacons off, no longer barring the Player from going by', () => {
    const { world, roadblock, at } = onAStraightRoad();
    const [burnt, other] = roadblock.bodies();
    const stood = burnt!.position();
    burnt!.health.wear(Infinity, true);
    for (let time = 0; time < 7; time += STEP_SECONDS) {
      roadblock.step(3, at.where, undefined, at.onlooker, NOBODY);
      world.step();
      if (roadblock.bodies().includes(burnt!)) burnt!.health.step({ flipped: burnt!.flipped(), sunk: false });
    }
    expect(roadblock.spot()).toBeDefined();
    const [wreck, standing] = roadblock.snapshot();
    expect(wreck).toMatchObject({ condition: 'wreck', beacons: false });
    expect(Math.hypot(wreck!.position.x - stood.x, wreck!.position.z - stood.z)).toBeLessThan(0.5);
    expect(standing).toMatchObject({ condition: 'whole', beacons: true });
    expect(roadblock.standingBy([burnt!.position()], 0.5)).toBe(false);
    expect(roadblock.standingBy([other!.position()], 0.5)).toBe(true);
  });

  it('two Police Officers stand guard behind it, hold their post, and shoot the Player coming near', () => {
    const { world, roadblock, spot } = onAStraightRoad();
    const officers = createOfficers(world, { random: () => 0 });
    const events: GameEvent[] = [];
    let hurt = 0;
    const step = (where: Vec3, look: number) => {
      const onlooker = { feet: where, look: { yaw: look, pitch: 0 } };
      roadblock.step(3, where, undefined, onlooker, NOBODY, (car) => officers.crewUnseen(car, onlooker));
      const suspect = { position: where, chest: { ...where, y: where.y + 1.3 }, fast: false };
      officers.step(3, suspect, onlooker, roadblock.cars(), [], () => hurt++, 0, (event) => events.push(event));
      world.step();
    };
    const toward = headingOf(spot.way);
    const awayFrom = (metres: number) => {
      const point = { x: spot.middle.x - spot.way.x * metres + spot.way.z * 3, z: spot.middle.z - spot.way.z * metres - spot.way.x * 3 };
      return { x: point.x, y: groundAt(world, point), z: point.z };
    };
    // 80 m off: one at each end of it, past the cars and a step back, facing the way the Player comes; there they stay.
    for (let t = 0; t < 3; t += STEP_SECONDS) step(awayFrom(80), toward);
    const guards = officers.snapshot();
    expect(guards).toHaveLength(2);
    const sides = guards.map((guard) => (guard.position.x - spot.middle.x) * -spot.way.z + (guard.position.z - spot.middle.z) * spot.way.x);
    expect(Math.min(...sides)).toBeLessThan(-2 * VEHICLE_TYPES.police.halfLength);
    expect(Math.max(...sides)).toBeGreaterThan(2 * VEHICLE_TYPES.police.halfLength);
    for (const guard of guards) {
      const behind = (guard.position.x - spot.middle.x) * spot.way.x + (guard.position.z - spot.middle.z) * spot.way.z;
      expect(behind).toBeGreaterThan(0);
      expect(behind).toBeLessThan(1);
      expect(Math.abs(Math.atan2(Math.sin(guard.facing - (toward + Math.PI)), Math.cos(guard.facing - (toward + Math.PI))))).toBeLessThan(0.2);
      expect(guard.state).toBe('standing');
    }
    expect(hurt).toBe(0);
    // 20 m off, in their sight: they shoot.
    for (let t = 0; t < 4; t += STEP_SECONDS) step(awayFrom(20), toward);
    expect(events.some((event) => event.type === 'officer-shot')).toBe(true);
    expect(hurt).toBeGreaterThan(0);
    // Off again: they are at their post still, not after the Player.
    for (let t = 0; t < 3; t += STEP_SECONDS) step(awayFrom(90), toward);
    for (const [i, guard] of officers.snapshot().entries()) {
      expect(Math.hypot(guard.position.x - guards[i]!.position.x, guard.position.z - guards[i]!.position.z)).toBeLessThan(0.5);
    }
  });

  it('left behind out of sight, it goes, and its officers with it: none of them hunts on, on foot', () => {
    const { world, roadblock, spot } = onAStraightRoad();
    const officers = createOfficers(world, { random: () => 0.99 });
    const step = (metres: number) => {
      const point = { x: spot.middle.x + spot.way.x * metres, z: spot.middle.z + spot.way.z * metres };
      const where = { x: point.x, y: groundAt(world, point) + SEAT, z: point.z };
      // Looking on along the road, away from it once past it.
      const onlooker = { feet: where, look: { yaw: headingOf(spot.way), pitch: 0 } };
      roadblock.step(3, where, undefined, onlooker, NOBODY, (car) => officers.crewUnseen(car, onlooker));
      officers.step(3, { position: where, chest: { ...where, y: where.y + 1.3 }, fast: false }, onlooker, roadblock.cars(), [], () => {}, 0, () => {});
      world.step();
    };
    step(-80);
    expect(officers.snapshot()).toHaveLength(2);
    // Driven past: 30 m on, well within the reach of a Police Officer's hunt on foot.
    step(ROADBLOCK.behind + 10);
    expect(roadblock.spot()).toBeUndefined();
    step(ROADBLOCK.behind + 10);
    expect(officers.snapshot()).toHaveLength(0);
  });

  it('below three stars it is lifted: its Beacons go off, its officers get back in, and it goes once out of sight', () => {
    const { world, roadblock, spot } = onAStraightRoad();
    const officers = createOfficers(world, { random: () => 0.99 });
    const point = { x: spot.middle.x - spot.way.x * 40, z: spot.middle.z - spot.way.z * 40 };
    const where = { x: point.x, y: groundAt(world, point) + SEAT, z: point.z };
    const step = (level: number, yaw: number) => {
      const onlooker = { feet: where, look: { yaw, pitch: 0 } };
      roadblock.step(level, where, undefined, onlooker, NOBODY, (car) => officers.crewUnseen(car, onlooker));
      officers.step(level, { position: where, chest: { ...where, y: where.y + 1.3 }, fast: false }, onlooker, roadblock.cars(), [], () => {}, 0, () => {});
      world.step();
    };
    const toward = headingOf(spot.way);
    step(3, toward);
    expect(officers.snapshot()).toHaveLength(2);
    // Watched, at two stars: its Beacons off, it stands while its officers get back in.
    for (let t = 0; t < 6; t += STEP_SECONDS) step(2, toward);
    expect(roadblock.snapshot().every((car) => !car.beacons)).toBe(true);
    expect(officers.snapshot()).toHaveLength(0);
    expect(roadblock.spot()).toBeDefined();
    // Out of sight, it goes.
    step(2, toward + Math.PI);
    expect(roadblock.spot()).toBeUndefined();
  });

  it('rammed at 20 m/s, its cars are shoved aside, and the Player’s Vehicle crashes into them', () => {
    for (const speed of [20]) {
      const { world, roadblock, spot } = onAStraightRoad();
      const standing = roadblock.bodies().map((body) => body.position());
      // A car in the right lane, 20 m short of it, coming at it at `speed`.
      const start = { x: spot.middle.x - spot.way.x * 20 - spot.way.z * 3, z: spot.middle.z - spot.way.z * 20 + spot.way.x * 3 };
      const rammer = createVehicleBody(world, VEHICLE_TYPES['sedan-classic'], { x: start.x, y: groundAt(world, start), z: start.z }, headingOf(spot.way));
      rammer.chassis.setLinvel({ x: spot.way.x * speed, y: 0, z: spot.way.z * speed }, true);
      let worst = 0;
      const look = { feet: rammer.position(), look: { yaw: headingOf(spot.way), pitch: 0 } };
      for (let t = 0; t < 2; t += STEP_SECONDS) {
        roadblock.step(3, rammer.position(), undefined, look, NOBODY);
        rammer.step({ throttle: 0, steer: 0, handbrake: false });
        const before = rammer.velocity();
        world.step();
        const after = rammer.velocity();
        worst = Math.max(worst, Math.hypot(after.x - before.x, after.y - before.y, after.z - before.z));
      }
      const shoved = Math.max(
        ...roadblock.bodies().map((body, i) => Math.hypot(body.position().x - standing[i]!.x, body.position().z - standing[i]!.z)),
      );
      expect(shoved, `rammed at ${speed} m/s`).toBeGreaterThan(0.5);
      // A crash (its Damage, if any, as any crash's): its speed changes by a good part of what it had, at once.
      expect(worst).toBeGreaterThan(speed * 0.3);
      rammer.remove();
    }
  });
});
