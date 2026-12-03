import { describe, expect, it } from 'vitest';
import { buildDistrict, type DistrictDefinition } from './district';
import { createGame, NO_INPUT, type Game } from './game';
import { distanceToWater } from './water';
import { hold } from './testing';

/** Sidewalk, beach, a strip of shallow water, then deep sea to the east. */
const seaside: DistrictDefinition = {
  name: 'Seaside',
  tileSize: 4,
  rows: ['---ss~WW', '---ss~WW', '---ss~WW'],
  landmarks: [
    { name: 'start', kind: 'player-start', at: { col: 4.5, row: 1.5 } },
    { name: 'parking', kind: 'vehicle-parking', vehicle: 'sedan-sports', at: { col: 0.5, row: 1.5 } },
    { name: 'north-beach', kind: 'shore', at: { col: 3.5, row: 0.5 } },
    { name: 'south-beach', kind: 'shore', at: { col: 3.5, row: 2.5 } },
  ],
};

const eastwards = { ...NO_INPUT, look: { yaw: -Math.PI / 2, pitch: 0 } }; // yaw -90° looks towards +X
const walkEast = { ...NO_INPUT, move: { x: 0, z: 1 } };

/** Walks east from the beach into deep water, then waits long enough for the Respawn. */
function walkIntoDeepWaterAndWait(game: Game) {
  hold(game, walkEast, 3);
  hold(game, NO_INPUT, 2);
}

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

    walkIntoDeepWaterAndWait(game);

    // Exactly these, in this order: no stray landings on the seabed or on the shore.
    expect(game.drainEvents().map((event) => event.type)).toEqual(['player-drowning', 'respawn']);

    const shore = layout.landmarks.find((landmark) => landmark.name === 'north-beach')!;
    const { position, onGround } = game.snapshot().player;
    expect(onGround).toBe(true);
    // Walked along row 1.5, so both shore Landmarks are equally near; the first one listed wins the tie.
    expect(position.x).toBeCloseTo(shore.position.x, 1);
    expect(position.z).toBeCloseTo(shore.position.z, 1);
  });

  it('the Respawn event says what came back and on which Landmark', async () => {
    const game = await seasideGame();

    walkIntoDeepWaterAndWait(game);

    const respawn = game.drainEvents().find((event) => event.type === 'respawn');
    expect(respawn).toMatchObject({ type: 'respawn', subject: 'player', landmark: 'north-beach' });
  });

  it('ignores controls while the Player is drowning', async () => {
    // Two games alike up to the drowning: in one the Player then runs north, in the other does nothing.
    const drowning = async () => {
      const game = await seasideGame();
      for (let tick = 0; tick < 300 && game.snapshot().player.movement !== 'drowning'; tick++) game.step(walkEast);
      expect(game.snapshot().player.movement).toBe('drowning');
      return game;
    };
    const [running, still] = [await drowning(), await drowning()];
    hold(running, { ...walkEast, move: { x: 0, z: -1 }, run: true }, 0.3);
    hold(still, NO_INPUT, 0.3);
    expect(running.snapshot().player.position).toEqual(still.snapshot().player.position);
  });

  it('wading in shallow water is fine: no Respawn', async () => {
    const game = await seasideGame();

    hold(game, walkEast, 0.9); // into the shallow strip only
    hold(game, NO_INPUT, 2);

    expect(game.snapshot().player.position.y).toBeLessThan(0);
    expect(game.drainEvents().map((event) => event.type)).not.toContain('respawn');
  });

  it('tells how far a point is from the water, along the ground (so the waves sound louder near it)', () => {
    const district = buildDistrict(seaside); // the water starts 4 m east of the District's centre line
    expect(distanceToWater(district, { x: 0, y: 0, z: 0 })).toBeCloseTo(4);
    expect(distanceToWater(district, { x: -16, y: 0, z: 4 })).toBeCloseTo(20);
    expect(distanceToWater(district, { x: 6, y: -1, z: 0 })).toBe(0);
  });
});
