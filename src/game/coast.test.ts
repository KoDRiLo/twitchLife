import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity } from './district';
import { oceanStrip as oceanStripDefinition } from './districts/oceanStrip';
import { createGame, NO_INPUT } from './game';
import { seabedHeight } from './water';
import { EAST, hold, NORTH, SOUTH, startingIn, tilePoint, travel, walking, where } from './testing';

const city = buildCity(coralBay);
const oceanStrip = city.districts.find(({ name }) => name === 'Ocean Strip')!;
/** Ocean Strip, the Player starting `col` and `row` tiles into it. */
const startingAt = (col: number, row: number) => createGame(buildCity(startingIn(coralBay, oceanStripDefinition, { col, row })));

describe('The coast', () => {
  it('the sand runs on under the water: from the beach the Player wades out some 15 m before it is too deep', async () => {
    const game = await startingAt(42.5, 5.5);
    hold(game, NO_INPUT, 1);
    const water = tilePoint(oceanStrip, 44, 0).x;

    let drowned = false;
    travel(game, EAST, walking, ({ x }) => x > water + 15, 10, () => {
      drowned ||= game.snapshot().player.movement === 'drowning';
    });
    expect(drowned).toBe(false);
    expect(where(game).x).toBeGreaterThan(water + 15);
    expect(where(game).y).toBeLessThan(city.waterLevel - 0.3);

    travel(game, EAST, walking, () => game.snapshot().player.movement === 'drowning', 5);
    expect(game.snapshot().player.movement).toBe('drowning');
    expect(where(game).x).toBeLessThan(water + 26);
  });

  it('the seabed rises from the deep up to the beach across the shallows, and to the island round its shore', () => {
    const water = tilePoint(oceanStrip, 44, 0).x;
    const z = tilePoint(oceanStrip, 0, 5.5).z;
    const seabed = (x: number) => seabedHeight(city, { x, z });
    expect(seabed(water - 2)).toBeUndefined(); // the beach is not under water
    expect(seabed(water + 1)).toBeGreaterThan(-0.15);
    expect(seabed(water + 9)).toBeCloseTo(-0.35, 1);
    expect(seabed(water + 18)).toBeCloseTo(-0.7, 1);
    expect(seabed(water + 24)).toBeCloseTo(-3, 1);
    expect(seabed(water + 40)).toBeCloseTo(-3, 1);
    // Out at sea, the island's beach shelves into the water too.
    const [hill] = city.hills;
    const shore = { x: hill!.centre.x, z: hill!.centre.z - 33 };
    expect(seabedHeight(city, shore)).toBeGreaterThan(-0.6);
  });

  it("the pier is a wooden deck over the water, its railings keep the Player on it", async () => {
    const game = await startingAt(45.5, 13.5);
    hold(game, NO_INPUT, 1);
    const north = tilePoint(oceanStrip, 0, 13).z;
    const south = tilePoint(oceanStrip, 0, 14).z;
    const deck = where(game).y;
    expect(deck).toBeGreaterThan(city.waterLevel);

    for (const yaw of [NORTH, SOUTH]) {
      travel(game, yaw, walking, () => false, 2);
      expect(where(game).z).toBeGreaterThan(north);
      expect(where(game).z).toBeLessThan(south);
      expect(where(game).y).toBeCloseTo(deck, 1);
    }
  });
});
