import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { PAST_LIMBS } from './collisionGroups';
import { coralBay } from './coralBay';
import { buildCity, type GroundPoint } from './district';
import { oceanStrip } from './districts/oceanStrip';
import { buildWorld, createGame, NO_INPUT } from './game';
import type { Vec3 } from './geometry';
import type { Look } from './model';
import { STEP_SECONDS } from './model';
import { outOfSight, type Onlooker } from './pedestrians';
import { createPolice, POLICE, SWAT_VAN, type PursuitKind, type Quarry } from './police';
import { nearestLane, pointAlong, type RoadGraph } from './roads';
import { coralBayAshore, hold, longestRoad, startingIn } from './testing';
import { createVehicleBody, type VehicleBody } from './vehicle';
import { VEHICLE_TYPES } from './vehicleTypes';

const city = buildCity(coralBayAshore);
const ground = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z);
const STEPS_PER_SECOND = Math.round(1 / STEP_SECONDS);
/** Somewhere in the middle of the City, roads all round (a building there: the road nearest it, for the Player). */
const MIDTOWN = { x: 63, z: -170 };

beforeAll(() => RAPIER.init());

/** A world of the City with the police in it, and a way to run it on with the Player at `quarry`. */
function setUp() {
  const world = buildWorld(city);
  const police = createPolice(world, city);
  const run = (
    level: number,
    quarry: Quarry,
    onlooker: Onlooker,
    seconds: number,
    each: { before?: () => void; after?: () => boolean | void } = {},
  ) => {
    for (let i = 0; i < seconds * STEPS_PER_SECOND; i++) {
      if (quarry.vehicle) {
        quarry.vehicle.step(undefined);
        quarry.position = quarry.vehicle.position();
      }
      each.before?.();
      police.step(level, quarry, onlooker, { vehicles: quarry.vehicle ? [quarry.vehicle] : [], people: [] });
      world.step();
      if (each.after?.()) return;
    }
  };
  /** Each police car, with its body. */
  const cars = () => {
    const bodies = police.bodies();
    return police.snapshot().map((car, index) => ({ ...car, body: bodies[index]! }));
  };
  return { world, police, run, cars };
}

const onlookerAt = (feet: GroundPoint, look: Look = { yaw: 0, pitch: 0 }): Onlooker => ({ feet: { x: feet.x, y: 0.2, z: feet.z }, look });

/** Whether the police car `body` came where the Player could not see it, and no nearer them than it may. */
const appearedFairly = (world: RAPIER.World, body: VehicleBody, onlooker: Onlooker) => {
  const centre = body.position();
  const feet = { ...centre, y: centre.y - body.type.rideHeight };
  return ground(feet, onlooker.feet) >= POLICE.nearest - 1 && outOfSight(world, feet, onlooker, 1.2, body.chassis);
};

/** The longest straight road lane. */
const longest = (graph: RoadGraph) => longestRoad(city, graph);

describe('Police', () => {
  it('at one star a police car comes from out of sight, 60 m off or more, and stands by the Player on a road without touching them', () => {
    const { world, police, run, cars } = setUp();
    const spot = nearestLane(police.graph, MIDTOWN)!.point;
    const onlooker = onlookerAt(spot);
    const quarry: Quarry = { position: onlooker.feet };
    const known = new Set<number>();
    run(1, quarry, onlooker, 60, {
      after: () => {
        for (const car of cars()) {
          if (!known.has(car.id)) {
            known.add(car.id);
            expect(appearedFairly(world, car.body, onlooker)).toBe(true);
          }
          expect(car.body.distanceTo(onlooker.feet)).toBeGreaterThan(0.5);
          expect(car.beacons).toBe(true);
        }
      },
    });
    const [car, ...more] = police.snapshot();
    expect(more).toHaveLength(0);
    expect(ground(car!.position, spot)).toBeLessThan(6);
    expect(Math.abs(car!.speed)).toBeLessThan(0.5);
  });

  it('from two stars the police ram the Vehicle the Player sits in; at one they stop beside it', () => {
    const shoves = (level: number) => {
      const { world, police, run } = setUp();
      const near = nearestLane(police.graph, MIDTOWN)!;
      const sedan = createVehicleBody(world, VEHICLE_TYPES.sedan, { x: near.point.x, y: 0, z: near.point.z }, near.heading);
      const quarry: Quarry = { position: sedan.position(), vehicle: sedan };
      let hardest = 0;
      let before = sedan.velocity();
      run(level, quarry, onlookerAt(near.point), 45, {
        after: () => {
          const after = sedan.velocity();
          hardest = Math.max(hardest, Math.hypot(after.x - before.x, after.y - before.y, after.z - before.z));
          before = after;
          return hardest > 5;
        },
      });
      // How far the nearest police car's nose is from the Player's Vehicle.
      const noses = police.snapshot().map((car) => {
        const half = VEHICLE_TYPES[car.kind].halfLength;
        return sedan.distanceTo({ ...car.position, x: car.position.x - Math.sin(car.heading) * half, z: car.position.z - Math.cos(car.heading) * half });
      });
      return { hardest, nose: Math.min(...noses) };
    };
    // Driven into: the Player's Vehicle is knocked about, all at once.
    expect(shoves(2).hardest).toBeGreaterThan(5);
    const one = shoves(1);
    expect(one.hardest).toBeLessThan(1);
    expect(one.nose).toBeGreaterThan(0.5);
    expect(one.nose).toBeLessThan(POLICE.stopShort + 1.5);
  });

  it('never runs the Player over on foot: however many come, they stop round them', () => {
    const { police, run, cars } = setUp();
    const onlooker = onlookerAt(nearestLane(police.graph, MIDTOWN)!.point);
    const quarry: Quarry = { position: onlooker.feet };
    let closest = Infinity;
    run(4, quarry, onlooker, 45, {
      after: () => {
        for (const car of cars()) closest = Math.min(closest, car.body.distanceTo(onlooker.feet));
      },
    });
    expect(closest).toBeGreaterThan(0.5);
    expect(cars().filter((car) => ground(car.position, onlooker.feet) < 10).length).toBeGreaterThanOrEqual(2);
  });

  it('as many hunt the Player as their Wanted Level calls for (from four stars a SWAT van too), each coming from out of sight, and those too many leave', () => {
    const { world, police, run, cars } = setUp();
    const onlooker = onlookerAt(nearestLane(police.graph, MIDTOWN)!.point);
    const quarry: Quarry = { position: onlooker.feet };
    const known = new Set<number>();
    const hunting = (kind: PursuitKind = 'police') => cars().filter((car) => car.beacons && car.kind === kind).length;
    for (const level of [1, 2, 3, 4, 5, 6, 2]) {
      let most = 0;
      run(level, quarry, onlooker, 6, {
        after: () => {
          for (const car of cars()) {
            if (known.has(car.id)) continue;
            known.add(car.id);
            expect(appearedFairly(world, car.body, onlooker)).toBe(true);
          }
          most = Math.max(most, hunting());
          onlooker.look.yaw += 0.01;
        },
      });
      expect(most).toBe(POLICE.cars[level]);
      expect(hunting()).toBe(POLICE.cars[level]);
      expect(hunting('swat-van')).toBe(level >= SWAT_VAN.from ? SWAT_VAN.vans : 0);
    }
  });

  it('sees the Player 50 m off along an open road, and not with a building between them', () => {
    const { world, police, run } = setUp();
    const lane = longest(police.graph);
    police.place(lane.id, 10);
    const at = pointAlong(lane, 10).point;
    const along = pointAlong(lane, 60).point;
    run(1, { position: { x: along.x, y: 0.2, z: along.z } }, onlookerAt(along), 0.1);
    expect(police.seesPlayer()).toBe(true);

    // Somewhere on a road as near, with something solid in the way.
    const roof = { x: at.x, y: 1.5, z: at.z };
    const hidden = police.graph.lanes
      .flatMap((other) => Array.from({ length: Math.ceil(other.length / 3) }, (_, i) => pointAlong(other, i * 3).point))
      .find((point) => {
        const d = { x: point.x - roof.x, y: 1.7 - roof.y, z: point.z - roof.z };
        const length = Math.hypot(d.x, d.y, d.z);
        if (length < 30 || length > 60) return false;
        const ray = new RAPIER.Ray(roof, { x: d.x / length, y: d.y / length, z: d.z / length });
        return world.castRay(ray, length, true, undefined, PAST_LIMBS, undefined, police.bodies()[0]!.chassis) !== null;
      })!;
    expect(hidden).toBeDefined();
    run(1, { position: { x: hidden.x, y: 0.2, z: hidden.z } }, onlookerAt(hidden), 1 / 60);
    expect(police.seesPlayer()).toBe(false);
  });

  it('at no stars none come, and those there turn their Beacons off, drive off round the Player and go where they cannot see them', () => {
    const { world, police, run, cars } = setUp();
    const spot = nearestLane(police.graph, MIDTOWN)!.point;
    const onlooker = onlookerAt(spot);
    const quarry: Quarry = { position: onlooker.feet };
    run(2, quarry, onlooker, 30);
    const there = new Set(cars().map(({ id }) => id));
    expect(there.size).toBe(2);
    let visible = new Set<number>();
    run(0, quarry, onlooker, 30, {
      before: () => {
        visible = new Set(cars().filter((car) => !outOfSight(world, feetOf(car.body), onlooker, 1.2, car.body.chassis)).map(({ id }) => id));
      },
      after: () => {
        const now = cars();
        for (const car of now) {
          expect(there.has(car.id)).toBe(true);
          expect(car.beacons).toBe(false);
          expect(car.body.distanceTo(onlooker.feet)).toBeGreaterThan(0.5);
        }
        // Gone only where the Player could not see it.
        for (const id of visible) expect(now.some((car) => car.id === id)).toBe(true);
        onlooker.look.yaw += 0.02;
      },
    });
    expect(cars()).toHaveLength(0);
  });

  it('one leaving that the Player still sees turns back if they are wanted again, and none other comes', () => {
    const { police, run } = setUp();
    const spot = nearestLane(police.graph, MIDTOWN)!.point;
    const onlooker = onlookerAt(spot);
    const quarry: Quarry = { position: onlooker.feet };
    run(1, quarry, onlooker, 40);
    const [car] = police.snapshot();
    expect(ground(car!.position, spot)).toBeLessThan(6);
    // Looking at it.
    onlooker.look.yaw = Math.atan2(-(car!.position.x - spot.x), -(car!.position.z - spot.z));
    run(0, quarry, onlooker, 0.5);
    expect(police.snapshot().map(({ id, beacons }) => ({ id, beacons }))).toEqual([{ id: car!.id, beacons: false }]);
    run(1, quarry, onlooker, 0.5);
    expect(police.snapshot().map(({ id, beacons }) => ({ id, beacons }))).toEqual([{ id: car!.id, beacons: true }]);
  });

  it('a police car Burning hunts no more: another comes in its place; blown up, its Wreck goes once the Player cannot see it', () => {
    const { police, run } = setUp();
    const lane = longest(police.graph);
    // The watcher nearer the road's end, where others come from: none of them stops between the two.
    const first = police.place(lane.id, 45)!;
    const watcher = pointAlong(lane, 20).point;
    const car = pointAlong(lane, 45).point;
    const looking = onlookerAt(watcher, { yaw: Math.atan2(-(car.x - watcher.x), -(car.z - watcher.z)), pitch: 0 });
    run(1, { position: looking.feet }, looking, 0.2);
    const body = police.bodies()[0]!;
    // Worn down to nothing, its Health takes its course, as the game has it, while the car is there.
    body.health.wear(Infinity, false);
    const burn = { after: () => void (police.bodies().includes(body) && body.health.step({ flipped: body.flipped(), sunk: false })) };
    run(1, { position: looking.feet }, looking, 1, burn);
    const burning = police.snapshot().find(({ id }) => id === first)!;
    expect(burning).toMatchObject({ condition: 'burning', beacons: false });
    // Watched, it burns, blows up and its Wreck stays; another has come to hunt the Player.
    run(1, { position: looking.feet }, looking, 6, burn);
    expect(police.snapshot().find(({ id }) => id === first)?.condition).toBe('wreck');
    expect(police.snapshot().filter(({ id }) => id !== first)).toHaveLength(1);
    // Looking away, the Wreck goes.
    const away = { ...looking, look: { yaw: looking.look.yaw + Math.PI, pitch: 0 } };
    run(1, { position: away.feet }, away, 1, burn);
    const ids = police.snapshot().map(({ id }) => id);
    expect(ids).not.toContain(first);
    expect(ids).toHaveLength(1);
  });

  it('a police car Burning shoved into deep water, its fire out, goes once the Player cannot see it', () => {
    const { police, run } = setUp();
    const lane = longest(police.graph);
    const first = police.place(lane.id, 20)!;
    const watcher = pointAlong(lane, 45).point;
    const car = pointAlong(lane, 20).point;
    const looking = onlookerAt(watcher, { yaw: Math.atan2(-(car.x - watcher.x), -(car.z - watcher.z)), pitch: 0 });
    run(1, { position: looking.feet }, looking, 0.2);
    const body = police.bodies()[0]!;
    body.health.wear(Infinity, false);
    // Under the water there (held there, as the sea's bottom would), its Health takes its course as the game has it.
    const at = body.position();
    const under = () => {
      if (!police.bodies().includes(body)) return;
      body.chassis.setTranslation({ x: at.x, y: city.waterLevel - 4, z: at.z }, true);
      body.chassis.setLinvel({ x: 0, y: 0, z: 0 }, true);
    };
    const sink = { before: under, after: () => void (police.bodies().includes(body) && body.health.step({ flipped: false, sunk: true })) };
    body.health.step({ flipped: false, sunk: false });
    expect(body.health.condition()).toBe('burning');
    run(1, { position: looking.feet }, looking, 0.5, sink);
    expect(police.bodies().includes(body) && body.health.condition()).not.toBe('burning');
    // Looking away, it goes for good; it never blows up.
    const away = { ...looking, look: { yaw: looking.look.yaw + Math.PI, pitch: 0 } };
    run(1, { position: away.feet }, away, 1, sink);
    expect(police.snapshot().map(({ id }) => id)).not.toContain(first);
  });
});

/** Where the police car `body` stands on the ground. */
const feetOf = (body: VehicleBody): Vec3 => {
  const centre = body.position();
  return { ...centre, y: centre.y - body.type.rideHeight };
};

describe('Police in the game', () => {
  it('while the police see the Player their Wanted Level does not fall away', async () => {
    const game = await createGame(buildCity(startingIn(coralBay, oceanStrip, { col: 25, row: 7 })));
    game.setWantedLevel(1);
    // Longer than it takes a star to fall away unseen; walking round a little square all the while, never held still
    // long enough to be Busted.
    const ways = [{ x: 0, z: 1 }, { x: 1, z: 0 }, { x: 0, z: -1 }, { x: -1, z: 0 }];
    for (let second = 0; second < 35; second++) hold(game, { ...NO_INPUT, move: ways[second % ways.length]! }, 1);
    const { player, police } = game.snapshot();
    expect(player.wantedLevel).toBe(1);
    expect(police).toHaveLength(1);
    expect(police[0]!.beacons).toBe(true);
    expect(ground(police[0]!.position, player.position)).toBeLessThan(15);
  });
});
