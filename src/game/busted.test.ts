import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { BUSTED, createArrest } from './busted';
import { coralBay } from './coralBay';
import { buildCity, playerRespawn, type GroundPoint } from './district';
import { oceanStrip } from './districts/oceanStrip';
import { buildWorld, createGame, DEATH, NO_INPUT, STEP_SECONDS, type Game, type GameEvent } from './game';
import { createPolice } from './police';
import { nearestLane } from './roads';
import { hold, startingIn } from './testing';

const city = buildCity(coralBay);
const ground = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z);
const STEPS = Math.round(BUSTED.seconds / STEP_SECONDS);

beforeAll(() => RAPIER.init());

describe('Busted, the rule', () => {
  /** Steps a new arrest `steps` times as `each` step has it; whether and at which step the Player was Busted. */
  const holding = (steps: number, each: (step: number) => { level?: number; still?: boolean; by?: boolean }) => {
    const arrest = createArrest();
    for (let step = 1; step <= steps; step++) {
      const { level = 1, still = true, by = true } = each(step);
      if (arrest.step(level, still, by)) return step;
    }
    return undefined;
  };

  it('at one to three stars, held still two seconds with the police by them, the Player is Busted; not a step sooner', () => {
    for (const level of [1, 2, 3]) expect(holding(STEPS * 2, () => ({ level }))).toBe(STEPS);
  });

  it('from four stars they are never Busted, however long they stand by the police; nor at none', () => {
    for (const level of [0, 4, 5, 6]) expect(holding(STEPS * 20, () => ({ level }))).toBeUndefined();
  });

  it('moving, or with no police by them, they are not Busted', () => {
    expect(holding(STEPS * 20, () => ({ still: false }))).toBeUndefined();
    expect(holding(STEPS * 20, () => ({ by: false }))).toBeUndefined();
  });

  it('moving off after a second and a half, or the police leaving them, the count starts again', () => {
    const almost = Math.round(1.5 / STEP_SECONDS);
    expect(holding(almost * 2 + 1, (step) => ({ still: step !== almost + 1 }))).toBeUndefined();
    expect(holding(almost * 2 + 1, (step) => ({ by: step !== almost + 1 }))).toBeUndefined();
    expect(holding(almost + 1 + STEPS, (step) => ({ still: step !== almost + 1 }))).toBe(almost + 1 + STEPS);
  });
});

describe('The police by the Player', () => {
  it('a police car standing still counts within 4 m of its bodywork, and not further', () => {
    const world = buildWorld(city);
    const police = createPolice(world, city);
    const near = nearestLane(police.graph, { x: 63, z: -170 })!;
    police.place(near.lane, near.along);
    const [body] = police.bodies();
    // The Player just in front of it: it stays where it is, as close as it means to be.
    const ahead = { x: near.point.x - Math.sin(near.heading) * 4, y: 0.2, z: near.point.z - Math.cos(near.heading) * 4 };
    const onlooker = { feet: ahead, look: { yaw: 0, pitch: 0 } };
    for (let i = 0; i < 120; i++) {
      police.step(1, { position: ahead }, onlooker, { vehicles: [], people: [] });
      world.step();
    }
    expect(Math.abs(body!.speed())).toBeLessThan(0.5);
    const side = (metres: number) => {
      const centre = body!.position();
      const right = { x: Math.cos(body!.heading()), z: -Math.sin(body!.heading()) };
      const out = body!.type.halfWidth + metres;
      return { x: centre.x + right.x * out, y: 0.2, z: centre.z + right.z * out };
    };
    expect(Math.abs(body!.distanceTo(side(3.8)) - 3.8)).toBeLessThan(0.15);
    expect(police.standingBy([side(3.8)], BUSTED.carWithin, BUSTED.carStill)).toBe(true);
    expect(police.standingBy([side(4.3)], BUSTED.carWithin, BUSTED.carStill)).toBe(false);
    expect(police.standingBy([side(6), side(3.8)], BUSTED.carWithin, BUSTED.carStill)).toBe(true);
  });
});

describe('Where the Player is brought after Busted', () => {
  it('before the Police Station doors, facing the yard to the north, on open ground; Death still leads to a Hospital', () => {
    const world = buildWorld(city);
    // The world's queries know of its solids once it has stepped.
    world.step();
    for (const from of [{ x: 0, z: 0 }, { x: 150, z: 3 }, { x: -95, z: -738 }, { x: 48, z: 234 }]) {
      const spot = playerRespawn(city, from, 'player-busted');
      expect(spot.name).toBe('police-station-entrance');
      expect(spot.heading).toBe(0);
      expect(playerRespawn(city, from).name).not.toBe('police-station-entrance');
    }
    const { position } = playerRespawn(city, { x: 0, z: 0 }, 'player-busted');
    // Nothing solid where they stand, up to over their head.
    const body = new RAPIER.Capsule(0.6, 0.35);
    let inside = false;
    world.intersectionsWithShape({ x: position.x, y: position.y + 0.96, z: position.z }, { x: 0, y: 0, z: 0, w: 1 }, body, () => {
      inside = true;
      return false;
    });
    expect(inside).toBe(false);
    // A few steps from the doors: the building's front is just south of them, either side of the doorway they face...
    for (const aside of [-1.8, 1.8]) {
      const front = new RAPIER.Ray({ x: position.x + aside, y: position.y + 1, z: position.z }, { x: 0, y: 0, z: 1 });
      expect(world.castRay(front, 6, true)?.timeOfImpact).toBeGreaterThan(3);
      expect(world.castRay(front, 6, true)?.timeOfImpact).toBeLessThan(4);
    }
    // ...and the way in straight ahead, through the doorway into the lobby.
    const doors = new RAPIER.Ray({ x: position.x, y: position.y + 1, z: position.z }, { x: 0, y: 0, z: 1 });
    expect(world.castRay(doors, 8, true)).toBeNull();
  });
});

/**
 * The game in the City, the Player starting on Ocean Strip's road with Armor at their feet (and, `withCar`, a car parked
 * by them); and where they are brought after Busted.
 */
async function onTheRoad(withCar = false) {
  const at = { col: 25, row: 7 };
  const layout = buildCity(
    startingIn(coralBay, oceanStrip, at, [
      { name: 'test-armor', kind: 'pickup', pickup: 'armor', at },
      ...(withCar ? [{ name: 'test-car', kind: 'vehicle-parking' as const, vehicle: 'sedan' as const, facing: 'north' as const, at: { col: 25.5, row: 7 } }] : []),
    ]),
  );
  const game = await createGame(layout);
  hold(game, NO_INPUT, 1);
  return { game, station: playerRespawn(layout, { x: 0, z: 0 }, 'player-busted') };
}

/** Runs the game on with no controls touched until an event of `type` comes, for at most `seconds`; the events seen. */
function until(game: Game, type: GameEvent['type'], seconds: number) {
  const seen: GameEvent[] = [];
  for (let t = 0; t < seconds; t += STEP_SECONDS) {
    game.step(NO_INPUT);
    seen.push(...game.drainEvents());
    if (seen.some((event) => event.type === type)) break;
  }
  return seen;
}

describe('Busted in the game', () => {
  it('standing still at one star, the police car comes, stands by the Player, and they are Busted; they come out before the Police Station', async () => {
    const { game, station } = await onTheRoad();
    expect(game.snapshot().player.armor).toBeGreaterThan(0);
    game.step({ ...NO_INPUT, selectWeapon: 'pistol' });
    hold(game, NO_INPUT, 0.5);
    game.setWantedLevel(1);
    game.drainEvents();
    const caught = until(game, 'player-busted', 60);
    expect(caught.some(({ type }) => type === 'player-busted')).toBe(true);
    const health = game.snapshot().player.health;
    expect(caught.filter((event) => event.type === 'wanted-level-changed').at(-1)).toMatchObject({ from: 1, to: 0, cause: 'busted' });
    expect(game.snapshot().player).toMatchObject({ busted: true, wantedLevel: 0, armor: 0, weapons: ['fists'] });
    expect(caught.some(({ type }) => type === 'player-died')).toBe(false);

    // Controls do nothing while the screen is black.
    const there = game.snapshot().player.position;
    hold(game, { ...NO_INPUT, move: { x: 0, z: 1 }, run: true }, DEATH.fadeOut);
    expect(ground(game.snapshot().player.position, there)).toBeLessThan(0.1);

    const back = until(game, 'respawn', DEATH.caption + 1);
    expect(back.find(({ type }) => type === 'respawn')).toMatchObject({ subject: 'player', landmark: 'police-station-entrance' });
    hold(game, NO_INPUT, 0.5);
    const { player } = game.snapshot();
    expect(ground(player.position, station.position)).toBeLessThan(0.5);
    expect(Math.abs(player.facing)).toBeLessThan(0.05);
    expect(player).toMatchObject({ busted: false, dead: false, mode: 'on-foot', health, armor: 0, weapon: 'fists', weapons: ['fists'], wantedLevel: 0 });
  });

  it('Busted at the wheel, the Player comes out before the Police Station on foot; the Vehicle stays where it was', async () => {
    const { game, station } = await onTheRoad(true);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1.5);
    expect(game.snapshot().player).toMatchObject({ mode: 'in-vehicle', vehicle: 'test-car' });
    game.setWantedLevel(1);
    const caught = until(game, 'player-busted', 60);
    expect(caught.some(({ type }) => type === 'player-busted')).toBe(true);
    const car = () => game.snapshot().vehicles.find(({ id }) => id === 'test-car')!;
    const where = car().position;
    until(game, 'respawn', DEATH.fadeOut + DEATH.caption + 1);
    hold(game, NO_INPUT, 0.5);
    const { player } = game.snapshot();
    expect(player).toMatchObject({ mode: 'on-foot', busted: false });
    expect(player.vehicle).toBeUndefined();
    expect(ground(player.position, station.position)).toBeLessThan(0.5);
    expect(car().occupied).toBe(false);
    expect(ground(car().position, where)).toBeLessThan(1);
  });

  it('at four stars the police come round the Player standing still, and they are never Busted: shot dead, rather', async () => {
    const { game } = await onTheRoad();
    game.setWantedLevel(4);
    let near = 0;
    const seen: GameEvent[] = [];
    for (let t = 0; t < 60 && !seen.some(({ type }) => type === 'player-died'); t += STEP_SECONDS) {
      game.step(NO_INPUT);
      seen.push(...game.drainEvents());
      const { player, police } = game.snapshot();
      near = Math.max(near, police.filter((car) => ground(car.position, player.position) < 10).length);
    }
    expect(near).toBeGreaterThan(0);
    expect(seen.some(({ type }) => type === 'player-busted')).toBe(false);
    expect(seen.some(({ type }) => type === 'player-died')).toBe(true);
  });
});
