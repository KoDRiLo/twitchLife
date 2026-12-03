import { describe, expect, it } from 'vitest';
import { buildDistrict, type DistrictDefinition } from './district';
import { createGame, NO_INPUT, type Game } from './game';
import { hold } from './testing';

/** Sidewalk, beach, a strip of shallow water, then deep sea to the east. */
const seaside: DistrictDefinition = {
  name: 'Seaside',
  tileSize: 4,
  rows: ['---ss~WW', '---ss~WW', '---ss~WW'],
  landmarks: [
    { name: 'start', kind: 'player-start', at: { col: 4.5, row: 1.5 } },
    { name: 'parking', kind: 'vehicle-parking', at: { col: 0.5, row: 1.5 } },
    { name: 'north-beach', kind: 'shore', at: { col: 3.5, row: 0.5 } },
    { name: 'south-beach', kind: 'shore', at: { col: 3.5, row: 2.5 } },
  ],
};

const eastwards = { ...NO_INPUT, look: { yaw: -Math.PI / 2, pitch: 0 } }; // yaw -90° looks towards +X
const walkEast = { ...NO_INPUT, move: { x: 0, z: 1 } };

async function seasideGame(): Promise<Game> {
  const game = await createGame(buildDistrict(seaside));
  hold(game, NO_INPUT, 0.3);
  game.step(eastwards);
  game.drainEvents();
  return game;
}

describe('Water', () => {
  it('walking into deep water ends with a Respawn on the nearest shore Landmark', async () => {
    const layout = buildDistrict(seaside);
    const game = await seasideGame();

    hold(game, walkEast, 3);
    hold(game, NO_INPUT, 2);

    const events = game.drainEvents().map((event) => event.type);
    expect(events).toContain('player-in-deep-water');
    expect(events).toContain('player-respawned');
    expect(events.indexOf('player-in-deep-water')).toBeLessThan(events.indexOf('player-respawned'));

    const shore = layout.landmarks.find((landmark) => landmark.name === 'north-beach')!;
    const { position, onGround } = game.snapshot().player;
    expect(onGround).toBe(true);
    // Walked along row 1.5, so both shore Landmarks are equally near; the first one listed wins the tie.
    expect(position.x).toBeCloseTo(shore.position.x, 1);
    expect(position.z).toBeCloseTo(shore.position.z, 1);
  });

  it('names the shore Landmark in the Respawn event', async () => {
    const game = await seasideGame();

    hold(game, walkEast, 3);
    hold(game, NO_INPUT, 2);

    const respawn = game.drainEvents().find((event) => event.type === 'player-respawned');
    expect(respawn).toMatchObject({ type: 'player-respawned', landmark: 'north-beach' });
  });

  it('ignores controls while the Player is going under', async () => {
    const game = await seasideGame();
    hold(game, walkEast, 3);
    const inWater = game.drainEvents().some((event) => event.type === 'player-in-deep-water');
    expect(inWater).toBe(true);

    const before = game.snapshot().player.position;
    hold(game, { ...walkEast, move: { x: 0, z: -1 }, run: true }, 0.3);
    const after = game.snapshot().player.position;
    expect(Math.abs(after.x - before.x)).toBeLessThan(0.2);
  });

  it('wading in shallow water is fine: no Respawn', async () => {
    const game = await seasideGame();

    hold(game, walkEast, 0.9); // into the shallow strip only
    hold(game, NO_INPUT, 2);

    expect(game.snapshot().player.position.y).toBeLessThan(0);
    expect(game.drainEvents().map((event) => event.type)).not.toContain('player-respawned');
  });
});
