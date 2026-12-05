import { describe, expect, it } from 'vitest';
import { buildDistrict, SURFACE_TOP, type DistrictDefinition } from './district';
import { createGame, NO_INPUT, PLAYER_SHAPE, type Game } from './game';
import { distanceToWater } from './water';
import { hold } from './testing';

/** From the Player's feet to the top of their head (m). */
const PLAYER_HEIGHT = 2 * PLAYER_SHAPE.feetToCentre;
/** How much lower (m) the head hangs treading water than standing, as the Player's figure is drawn. */
const TREADING_SAG = 0.4;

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
    { name: 'first-aid', kind: 'player-respawn', facing: 'west', at: { col: 1.5, row: 0.5 } },
  ],
};

const eastwards = { ...NO_INPUT, look: { yaw: -Math.PI / 2, pitch: 0 } }; // yaw -90° looks towards +X
const walkEast = { ...NO_INPUT, move: { x: 0, z: 1 } };

/** Walks east from the beach into deep water, then waits long enough to Drown, die and Respawn. */
function walkIntoDeepWaterAndWait(game: Game) {
  hold(game, walkEast, 3);
  hold(game, NO_INPUT, 10);
}

async function seasideGame(): Promise<Game> {
  const game = await createGame(buildDistrict(seaside));
  hold(game, NO_INPUT, 0.3);
  game.step(eastwards);
  game.drainEvents();
  return game;
}

describe('Water', () => {
  it('Drowning takes 20 of Health a second', async () => {
    const game = await seasideGame();
    for (let tick = 0; tick < 300 && game.snapshot().player.movement !== 'drowning'; tick++) game.step(walkEast);
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.health).toBeCloseTo(80, 0);
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.health).toBeCloseTo(60, 0);
  });

  it('Drowning always ends in Death, and the Player Respawns at the player-respawn Landmark, not on the shore', async () => {
    const layout = buildDistrict(seaside);
    const game = await seasideGame();

    walkIntoDeepWaterAndWait(game);

    // No stray landings on the seabed or on the shore; Damage all the way down, then Death and the Respawn.
    const types = game.drainEvents().map((event) => event.type).filter((type) => type !== 'player-damaged');
    expect(types).toEqual(['player-drowning', 'player-died', 'respawn']);

    const spot = layout.landmarks.find((landmark) => landmark.name === 'first-aid')!;
    const { position, onGround, health, movement, facing } = game.snapshot().player;
    expect(onGround).toBe(true);
    expect(movement).not.toBe('drowning');
    expect(health).toBe(100);
    expect(position.x).toBeCloseTo(spot.position.x, 1);
    expect(position.z).toBeCloseTo(spot.position.z, 1);
    expect(facing).toBeCloseTo(Math.PI / 2, 1);
  });

  it('the Respawn event says what came back and on which Landmark', async () => {
    const game = await seasideGame();

    walkIntoDeepWaterAndWait(game);

    const respawn = game.drainEvents().find((event) => event.type === 'respawn');
    expect(respawn).toMatchObject({ type: 'respawn', subject: 'player', landmark: 'first-aid' });
  });

  it('Drowning, the Player struggles just under the surface: head under the water, raised hands out of it, off the seabed', async () => {
    const layout = buildDistrict(seaside);
    const game = await seasideGame();
    for (let tick = 0; tick < 300 && game.snapshot().player.movement !== 'drowning'; tick++) game.step(walkEast);
    hold(game, NO_INPUT, 2);
    const feet = game.snapshot().player.position.y;
    // Treading water, the figure hangs lower than standing: its head some 0.4 m below a standing head,
    // and its raised hands some 0.5 m above that.
    const head = feet + PLAYER_HEIGHT - TREADING_SAG;
    expect(head).toBeLessThan(layout.waterLevel);
    expect(head).toBeGreaterThan(layout.waterLevel - 0.6);
    expect(head + 0.5).toBeGreaterThan(layout.waterLevel);
    expect(feet).toBeGreaterThan(SURFACE_TOP['deep-water'] + 0.3);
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
