import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { BRIDGE_DECK_TOP, buildCity, type LandmarkDefinition } from './district';
import { oceanStrip } from './districts/oceanStrip';
import { createGame, NO_INPUT, type Game, type InputFrame } from './game';
import { rotate } from './geometry';
import { hold, startingIn } from './testing';

/**
 * Where the Bridge is in the City (m): its roadway runs north from Ocean Strip's road along the promenade
 * (x 81..93), between a sidewalk on either side (x 75..81 and 93..99). Its southern ramp climbs from Ocean Strip's
 * northern edge (z -78) to the deck over the river (z -102..-126); the northern ramp comes down to Coral Heights' road
 * at z -150.
 */
const BRIDGE = { west: 75, east: 99, deck: { south: -102, north: -126 }, northEnd: -150, southEnd: -78 };

/** A sports car parked for the test on the road south of the Bridge, facing north (none is parked there in play). */
const SPORTS_CAR: LandmarkDefinition = { name: 'test-car', kind: 'vehicle-parking', vehicle: 'sedan-sports', at: { col: 38.5, row: 10.5 } };

async function gameStartingAt(at: LandmarkDefinition['at'], extra: LandmarkDefinition[] = []) {
  const game = await createGame(buildCity(startingIn(coralBay, oceanStrip, at, extra)));
  hold(game, NO_INPUT, 1);
  return game;
}

/** Turns the look to `yaw` (0 north, +90° west). */
const look = (game: Game, yaw: number) =>
  game.step({ ...NO_INPUT, look: { yaw: yaw - game.snapshot().look.yaw, pitch: 0 } });

/** Steps with `input` until `done`, for at most `seconds`; returns the highest the Player or their Vehicle got. */
function until(game: Game, input: InputFrame, done: (game: Game) => boolean, seconds: number) {
  let highest = -Infinity;
  for (let tick = 0; tick < seconds * 60 && !done(game); tick++) {
    game.step(input);
    highest = Math.max(highest, where(game).y);
  }
  return highest;
}

/** Where the Player is: their Vehicle, while they sit in one. */
const where = (game: Game) => {
  const { player, vehicles } = game.snapshot();
  return vehicles.find(({ id }) => id === player.vehicle)?.position ?? player.position;
};

const forward = { ...NO_INPUT, move: { x: 0, z: 1 } };
const back = { ...NO_INPUT, move: { x: 0, z: -1 } };
const running = { ...forward, run: true };

describe('Coral Bay', () => {
  it('holds the Player in along its outer edge, in the west and in the south', async () => {
    // At Ocean Strip's north-west, north of the Mall, running west.
    let game = await gameStartingAt({ col: 0.5, row: 0.5 });
    look(game, Math.PI / 2);
    hold(game, running, 2);
    expect(where(game).x).toBeGreaterThan(-147);

    game = await gameStartingAt({ col: 5.5, row: 25.5 });
    look(game, Math.PI);
    hold(game, running, 2);
    expect(where(game).z).toBeLessThan(78);
  });
});

describe('Bridge', () => {
  it('the Player walks over the Bridge from Ocean Strip into Coral Heights, and back', async () => {
    const game = await gameStartingAt({ col: 38.5, row: 1.5 });
    look(game, 0);

    const highest = until(game, running, (g) => where(g).z < BRIDGE.northEnd - 3, 20);
    expect(where(game).z).toBeLessThan(BRIDGE.northEnd - 3);
    expect(highest).toBeGreaterThan(BRIDGE_DECK_TOP - 0.1);

    until(game, { ...back, run: true }, (g) => where(g).z > BRIDGE.southEnd + 3, 20);
    expect(where(game).z).toBeGreaterThan(BRIDGE.southEnd + 3);
    expect(game.snapshot().player.movement).not.toBe('drowning');
  });

  it('a Vehicle drives over the Bridge into Coral Heights, and back', async () => {
    // Right beside the sports car parked on the road south of the Bridge, facing north.
    const game = await gameStartingAt({ col: 39.05, row: 10.5 }, [SPORTS_CAR]);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.mode).toBe('in-vehicle');

    const highest = until(game, forward, (g) => where(g).z < BRIDGE.northEnd - 10, 20);
    expect(where(game).z).toBeLessThan(BRIDGE.northEnd - 10);
    expect(highest).toBeGreaterThan(BRIDGE_DECK_TOP);

    until(game, back, (g) => where(g).z > BRIDGE.southEnd + 5, 40);
    expect(where(game).z).toBeGreaterThan(BRIDGE.southEnd + 5);
    expect(game.drainEvents().filter(({ type }) => type === 'respawn')).toEqual([]);
  });

  it.each([
    ['west', 1],
    ['east', -1],
  ] as const)('a Vehicle steered into the %s railing stays on the Bridge', async (side, steer) => {
    const game = await gameStartingAt({ col: 39.05, row: 10.5 }, [SPORTS_CAR]);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1);

    until(game, forward, (g) => where(g).z < BRIDGE.deck.south - 6, 20);
    let closest = Infinity;
    for (let tick = 0; tick < 180; tick++) {
      game.step({ ...NO_INPUT, move: { x: -steer, z: 1 } }); // steer: positive turns left (west)
      const { x } = where(game);
      expect(x).toBeGreaterThan(BRIDGE.west);
      expect(x).toBeLessThan(BRIDGE.east);
      closest = Math.min(closest, side === 'west' ? x - BRIDGE.west : BRIDGE.east - x);
    }
    expect(closest).toBeLessThan(3); // it did reach the railing
    expect(game.drainEvents().filter(({ type }) => type === 'respawn')).toEqual([]);
  });

  it('the Player jumps over the railing into the river, Drowns, and Respawns at the Hospital in Coral Heights', async () => {
    // On Ocean Strip's road, in line with the Bridge's western sidewalk.
    const game = await gameStartingAt({ col: 37.5, row: 1.5 });
    look(game, 0);
    until(game, running, (g) => where(g).z < (BRIDGE.deck.south + BRIDGE.deck.north) / 2, 20);
    expect(where(game).y).toBeGreaterThan(BRIDGE_DECK_TOP);

    look(game, Math.PI / 2);
    hold(game, { ...running, look: { yaw: 0, pitch: 0 } }, 0.15);
    game.step({ ...running, jump: true });
    hold(game, running, 2.5); // over the railing, and a fall of some 7 m into the river
    expect(where(game).x).toBeLessThan(BRIDGE.west);
    expect(game.snapshot().player.movement).toBe('drowning');

    game.drainEvents();
    hold(game, NO_INPUT, 10);
    const respawn = game.drainEvents().find(({ type }) => type === 'respawn');
    expect(respawn).toMatchObject({ subject: 'player', landmark: 'heights-hospital-entrance' });
  });

  it("every Bridge's railings meet where a ramp reaches the deck, with no gap at the top between them", () => {
    const railings = buildCity(coralBay).solids.filter(({ kind }) => kind === 'railing');
    const sloped = railings.filter(({ rotation }) => rotation);
    expect(sloped.length).toBeGreaterThan(0);
    for (const { box, rotation } of sloped) {
      // The way it runs: from north to south, or, the Great Bridge's, from east to west.
      const [along, across] = box.halfExtents.x > box.halfExtents.z ? (['x', 'z'] as const) : (['z', 'x'] as const);
      const level = railings.find(
        (flat) =>
          !flat.rotation &&
          Math.abs(flat.box.center[across] - box.center[across]) < 0.01 &&
          Math.abs(Math.abs(flat.box.center[along] - box.center[along]) - flat.box.halfExtents[along] - box.halfExtents[along]) < 1,
      )!;
      expect(level).toBeDefined();
      // The top edge of the ramp's railing, at its end towards the deck's.
      const towards = Math.sign(level.box.center[along] - box.center[along]);
      const end = rotate(rotation!, { x: 0, z: 0, y: box.halfExtents.y, [along]: towards * box.halfExtents[along] });
      const reaches = box.center[along] + end[along];
      const deckEnd = level.box.center[along] - towards * level.box.halfExtents[along];
      expect(towards * (reaches - deckEnd)).toBeGreaterThanOrEqual(-0.01);
    }
  });
});
