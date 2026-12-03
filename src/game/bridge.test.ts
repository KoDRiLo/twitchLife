import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { BRIDGE_DECK_TOP, buildCity, type CityDefinition, type LandmarkDefinition } from './district';
import { oceanStrip } from './districts/oceanStrip';
import { createGame, NO_INPUT, type Game, type InputFrame } from './game';
import { hold } from './testing';

/**
 * Where the Bridge is in the City (m): its roadway runs north from Ocean Strip's road along the promenade
 * (x 81..93), between a sidewalk on either side (x 75..81 and 93..99). Its southern ramp climbs from Ocean Strip's
 * northern edge (z -78) to the deck over the river (z -102..-126); the northern ramp comes down to Coral Heights' road
 * at z -150.
 */
const BRIDGE = { west: 75, east: 99, deck: { south: -102, north: -126 }, northEnd: -150, southEnd: -78 };

/** Coral Bay, with the Player starting at `at` in Ocean Strip (tile units) instead. */
function startingAt(at: LandmarkDefinition['at']): CityDefinition {
  const landmarks = oceanStrip.landmarks.map((landmark) => (landmark.kind === 'player-start' ? { ...landmark, at } : landmark));
  return {
    ...coralBay,
    districts: coralBay.districts.map((placed) =>
      placed.district === oceanStrip ? { ...placed, district: { ...oceanStrip, landmarks } } : placed,
    ),
  };
}

async function gameStartingAt(at: LandmarkDefinition['at']) {
  const game = await createGame(buildCity(startingAt(at)));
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
  it('holds the Player in along its outer edge, where Coral Heights does not reach and in the south', async () => {
    // At Ocean Strip's north-west, north of the Mall: Coral Heights only begins at x = -63, so this edge is outer.
    let game = await gameStartingAt({ col: 5.5, row: 0.5 });
    look(game, 0);
    hold(game, running, 2);
    expect(where(game).z).toBeGreaterThan(BRIDGE.southEnd);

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
    const game = await gameStartingAt({ col: 39.05, row: 10.5 });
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
    const game = await gameStartingAt({ col: 39.05, row: 10.5 });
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

  it('the Player jumps over the railing into the river, and Respawns on the nearest shore, in Coral Heights', async () => {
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
    hold(game, NO_INPUT, 4);
    const respawn = game.drainEvents().find(({ type }) => type === 'respawn');
    expect(respawn).toMatchObject({ subject: 'player', landmark: 'river-south-bank' });
  });
});
