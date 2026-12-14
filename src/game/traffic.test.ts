import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, type GroundPoint } from './district';
import { oceanStrip } from './districts/oceanStrip';
import { buildWorld, createGame, NO_INPUT, type GameEvent } from './game';
import type { Look } from './model';
import { outOfSight, type Onlooker } from './pedestrians';
import { nearestOnLane, pointAlong, type RoadGraph } from './roads';
import { startingIn } from './testing';
import { createTraffic, DRIVING, TRAFFIC } from './traffic';
import { STEP_SECONDS } from './model';

const city = buildCity(coralBay);
const ground = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z);
const STEPS_PER_SECOND = Math.round(1 / STEP_SECONDS);

beforeAll(() => RAPIER.init());

/** A world of the City with Traffic in it, and a way to run it on with the Player standing at `feet` looking `look`. */
function setUp(options: { appear?: boolean } = {}) {
  const world = buildWorld(city);
  const traffic = createTraffic(world, city, options);
  const events: GameEvent[] = [];
  let tick = 0;
  const run = (onlooker: Onlooker, seconds: number, people: GroundPoint[] = [], minutes = 12 * 60, each?: () => void) => {
    for (let i = 0; i < seconds * STEPS_PER_SECOND; i++) {
      traffic.step(onlooker, minutes, { vehicles: [], people: people.map(({ x, z }) => ({ x, y: 0.2, z })) }, ++tick, (event) => events.push(event));
      world.step();
      each?.();
    }
  };
  return { world, traffic, events, run };
}

/** The longest straight road lane, and where a car on it starts (well back from its end). */
const longest = (graph: RoadGraph) =>
  graph.lanes.filter((lane) => lane.junction === undefined).reduce((best, lane) => (lane.length > best.length ? lane : best));

const onlookerAt = (feet: GroundPoint, look: Look = { yaw: 0, pitch: 0 }): Onlooker => ({ feet: { x: feet.x, y: 0.2, z: feet.z }, look });

describe('Traffic', () => {
  it('drives about the Player, eight by day and four at night, appearing far off and out of sight', () => {
    const { world, traffic, run } = setUp();
    const onlooker = onlookerAt({ x: 63, z: -170 }, { yaw: 0, pitch: 0 });
    const known = new Set<number>();
    let most = 0;
    run(onlooker, 40, [], 12 * 60, () => {
      const cars = traffic.snapshot();
      most = Math.max(most, cars.length);
      expect(cars.length).toBeLessThanOrEqual(TRAFFIC.day);
      for (const car of cars) {
        if (known.has(car.id)) continue;
        known.add(car.id);
        // Seen the step it appears: it has moved but a fraction of a metre.
        const feet = { ...car.position, y: car.position.y - 0.5 };
        expect(ground(feet, onlooker.feet)).toBeGreaterThanOrEqual(TRAFFIC.nearest - 1);
        expect(outOfSight(world, feet, onlooker, 1.2)).toBe(true);
      }
      onlooker.look.yaw += 0.01;
    });
    expect(most).toBe(TRAFFIC.day);

    const night = setUp();
    let mostAtNight = 0;
    night.run(onlooker, 20, [], 23 * 60, () => {
      mostAtNight = Math.max(mostAtNight, night.traffic.snapshot().length);
    });
    expect(mostAtNight).toBe(TRAFFIC.night);
  });

  it('keeps to the right of the road along a straight lane, at about its speed', () => {
    const { traffic, run } = setUp({ appear: false });
    const lane = longest(traffic.graph);
    const start = pointAlong(lane, 5).point;
    traffic.place('sedan', lane.id, 5, DRIVING.speed);
    const onlooker = onlookerAt(start);
    const speeds: number[] = [];
    run(onlooker, (lane.length - 25) / DRIVING.speed, [], 12 * 60, () => {
      const [car] = traffic.snapshot();
      const [where] = traffic.debug();
      expect(where!.lane).toBe(lane.id);
      expect(nearestOnLane(lane, car!.position).distance).toBeLessThan(1);
      speeds.push(car!.speed);
    });
    const later = speeds.slice(speeds.length / 2);
    for (const speed of later) expect(speed).toBeCloseTo(DRIVING.speed, -0.5);
  });

  it('never has two Vehicles on crossing ways through a junction at once', () => {
    const { traffic, run } = setUp();
    const onlooker = onlookerAt({ x: 0, z: -300 });
    let throughJunctions = 0;
    run(onlooker, 90, [], 12 * 60, () => {
      const on = traffic.debug().map(({ lane }) => traffic.graph.lanes[lane]!).filter((lane) => lane.junction !== undefined);
      throughJunctions += on.length;
      for (const a of on) for (const b of on) expect(a.conflicts).not.toContain(b.id);
      onlooker.look.yaw += 0.003;
    });
    expect(throughJunctions).toBeGreaterThan(0);
  });

  it('two Vehicles coming to a crossroads across each other: the one that came later waits for the other', () => {
    const { traffic, run } = setUp({ appear: false });
    const { graph } = traffic;
    // A crossroads with long enough roads into it from the south and from the east.
    const junction = graph.junctions.find((j) => {
      if (j.ways !== 4) return false;
      const into = graph.lanes.filter((lane) => lane.junction === undefined && lane.next.some((next) => graph.lanes[next]!.junction === j.id));
      return into.every((lane) => lane.length > 17);
    })!;
    const into = graph.lanes.filter((lane) => lane.junction === undefined && lane.next.some((next) => graph.lanes[next]!.junction === junction.id));
    const fromSouth = into.find((lane) => lane.points[1]!.z < lane.points[0]!.z)!;
    const fromEast = into.find((lane) => lane.points[1]!.x < lane.points[0]!.x)!;
    const straightOn = (from: (typeof into)[number]) => {
      const way = graph.lanes.find((lane) => lane.turn === 'straight' && from.next.includes(lane.id))!;
      return [way.id, way.next[0]!];
    };
    // The one from the south a little nearer: it gets there first.
    const first = traffic.place('sedan', fromSouth.id, fromSouth.length - 14, 6, straightOn(fromSouth))!;
    const second = traffic.place('sedan', fromEast.id, fromEast.length - 18, 6, straightOn(fromEast))!;
    const onlooker = onlookerAt({ x: junction.position.x + 60, z: junction.position.z });
    let secondWaited = false;
    const passed = new Set<number>();
    run(onlooker, 10, [], 12 * 60, () => {
      const cars = traffic.debug();
      const lanes = cars.map(({ lane }) => graph.lanes[lane]!);
      // Never both on their ways through it at once: they cross.
      expect(lanes.every((lane) => lane.junction === junction.id)).toBe(false);
      for (const car of cars) if (graph.lanes[car.lane]!.junction === junction.id) passed.add(car.id);
      const b = cars.find(({ id }) => id === second)!;
      const secondStill = Math.abs(traffic.snapshot().find(({ id }) => id === second)!.speed) < 0.5;
      if (passed.has(first) && !passed.has(second) && secondStill && graph.lanes[b.lane]!.junction === undefined) secondWaited = true;
    });
    expect(secondWaited).toBe(true);
    // Both got through, and drove on.
    expect(passed).toEqual(new Set([first, second]));
    expect(traffic.debug().every(({ lane }) => graph.lanes[lane]!.junction !== junction.id)).toBe(true);
  });

  it('stops short of someone standing in its lane, and its Driver sounds the Horn after two seconds', () => {
    const { traffic, events, run } = setUp({ appear: false });
    const lane = longest(traffic.graph);
    traffic.place('suv', lane.id, 5, DRIVING.speed);
    const person = pointAlong(lane, 50).point;
    const onlooker = onlookerAt({ x: person.x + 30, z: person.z });
    run(onlooker, 8, [person]);
    const [car] = traffic.snapshot();
    expect(Math.abs(car!.speed)).toBeLessThan(0.5);
    // Its nose short of them, not touching.
    const nose = ground(car!.position, person) - 2.4;
    expect(nose).toBeGreaterThan(0.5);
    expect(nose).toBeLessThan(DRIVING.gap + 3);
    expect(events.filter(({ type }) => type === 'traffic-kept-waiting')).toHaveLength(1);
    expect(car!.keptWaiting).toBe(true);
  });

  it('a Vehicle stuck too long goes once the Player cannot see it, and not while they can', () => {
    const { traffic, run } = setUp({ appear: false });
    const lane = longest(traffic.graph);
    const stuck = traffic.place('sedan', lane.id, 10)!;
    const person = pointAlong(lane, 16).point;
    const watcher = pointAlong(lane, 40).point;
    // Looking straight at it, along the lane: it stays however long it stands there.
    const looking = onlookerAt(watcher, { yaw: Math.atan2(-(person.x - watcher.x), -(person.z - watcher.z)), pitch: 0 });
    run(looking, TRAFFIC.stuck + 3, [person]);
    expect(traffic.snapshot().map(({ id }) => id)).toContain(stuck);
    // Looking away, it goes.
    run({ ...looking, look: { yaw: looking.look.yaw + Math.PI, pitch: 0 } }, 1, [person]);
    expect(traffic.snapshot().map(({ id }) => id)).not.toContain(stuck);
  });

  it('one Burning drives no more and stays, out of sight too, until it blows up; then its Wreck goes once the Player cannot see it', () => {
    const { traffic, run } = setUp({ appear: false });
    const lane = longest(traffic.graph);
    const burning = traffic.place('sedan', lane.id, 30)!;
    const watcher = pointAlong(lane, 70).point;
    const there = pointAlong(lane, 30).point;
    const looking = onlookerAt(watcher, { yaw: Math.atan2(-(there.x - watcher.x), -(there.z - watcher.z)), pitch: 0 });
    const away = { ...looking, look: { yaw: looking.look.yaw + Math.PI, pitch: 0 } };
    run(away, 0.5);
    const body = traffic.bodies()[0]!;
    // Worn down to nothing, its Health takes its course, as the game has it, while the car is there.
    body.health.wear(Infinity, false);
    const burn = () => void (traffic.bodies().includes(body) && body.health.step({ flipped: body.flipped(), sunk: false }));
    run(away, 1, [], 12 * 60, burn);
    const at = traffic.snapshot().find(({ id }) => id === burning)!;
    expect(at.condition).toBe('burning');
    run(away, 3, [], 12 * 60, burn);
    const still = traffic.snapshot().find(({ id }) => id === burning)!;
    expect(still.condition).toBe('burning');
    expect(ground(still.position, at.position)).toBeLessThan(1.5);
    run(looking, 2, [], 12 * 60, burn);
    expect(traffic.snapshot().find(({ id }) => id === burning)?.condition).toBe('wreck');
    run(away, 1, [], 12 * 60, burn);
    expect(traffic.snapshot().map(({ id }) => id)).not.toContain(burning);
  });
});

describe('Traffic in the game', () => {
  it('the Player cannot Enter a Vehicle with a Driver in it', async () => {
    const game = await createGame(buildCity(startingIn(coralBay, oceanStrip, { col: 25, row: 7 })));
    game.setTrafficAppearing(false);
    const feet = game.snapshot().player.position;
    // On the road beside the Player, stopped.
    game.placeTraffic('sedan', { x: feet.x, z: feet.z - 8 });
    for (let i = 0; i < 30; i++) game.step(NO_INPUT);
    const [car] = game.snapshot().traffic;
    expect(car).toBeDefined();
    game.placePlayer({ x: car!.position.x + 2.2, y: car!.position.y, z: car!.position.z });
    for (let i = 0; i < 10; i++) game.step(NO_INPUT);
    expect(game.snapshot().player.canEnterVehicle).toBe(false);
    game.step({ ...NO_INPUT, interact: true });
    for (let i = 0; i < 60; i++) game.step(NO_INPUT);
    expect(game.snapshot().player.mode).toBe('on-foot');
  });
});
