import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity } from './district';
import { oceanStrip as oceanStripDefinition } from './districts/oceanStrip';
import { createGame, NO_INPUT } from './game';
import { groundDistance } from './geometry';
import { hillHeight, LIGHTHOUSE } from './island';
import { EAST, hold, NORTH, SOUTH, startingIn, travel, walking, where } from './testing';

const city = buildCity(coralBay);
const hill = city.hills.find(({ lighthouse }) => lighthouse)!;
/** The Player starting `col` and `row` tiles into Ocean Strip. */
const startingAt = (col: number, row: number) => createGame(buildCity(startingIn(coralBay, oceanStripDefinition, { col, row })));
/** On the pier, west of the stairs up to the rope bridge. */
const onThePier = () => startingAt(45.5, 13.5);
/** The open water between the pier's end and the island, which the rope bridge spans. */
const gap = { west: 156, east: 185 };

describe('The lighthouse island', () => {
  it('stands out at sea: a hill with the lighthouse on top, well away from the beach', () => {
    const beach = city.districts[0]!;
    expect(hill.centre.x - beach.centre.x).toBeGreaterThan(100);
    expect(hill.height).toBeGreaterThan(6);
    expect(city.landmarks.find(({ label }) => label === 'Маяк')).toBeDefined();
  });

  it("palms grow on the island's slopes, out of the water, but not on the way from the rope bridge to the lighthouse", () => {
    const palms = city.fixtures.filter(({ kind, position }) => kind !== 'street-lamp' && groundDistance(position, { ...hill.centre, y: 0 }) < hill.foot);
    expect(palms.length).toBeGreaterThan(4);
    const [bridge] = city.ropeBridges;
    for (const { position } of palms) {
      expect(position.y).toBeCloseTo(hillHeight(hill, position)!, 1);
      expect(position.y).toBeGreaterThan(city.waterLevel + 1);
      // The way up: from where the bridge reaches the hill to the lighthouse, along z.
      const onTheWay = position.x > bridge!.to.x - 2 && position.x < hill.centre.x && Math.abs(position.z - hill.centre.z) < 3;
      expect(onTheWay).toBe(false);
    }
  });

  it('from the pier the Player climbs the stairs, crosses the rope bridge and walks up the hill to the lighthouse', async () => {
    const game = await onThePier();
    hold(game, NO_INPUT, 1);
    let lowestOverWater = Infinity;
    let drowned = false;
    travel(game, EAST, walking, ({ x }) => x > hill.centre.x, 30, (at) => {
      if (at.x > gap.west && at.x < gap.east) lowestOverWater = Math.min(lowestOverWater, at.y);
      drowned ||= game.snapshot().player.movement === 'drowning';
    });

    expect(drowned).toBe(false);
    expect(lowestOverWater).toBeGreaterThan(3);
    // On the hill's top, stopped by the lighthouse's wall.
    expect(where(game).y).toBeCloseTo(hill.height, 0);
    const fromLighthouse = groundDistance(where(game), { ...hill.centre, y: 0 });
    expect(fromLighthouse).toBeGreaterThan(LIGHTHOUSE.radius);
    expect(fromLighthouse).toBeLessThan(LIGHTHOUSE.radius + 1);
  }, 20_000);

  it("the rope bridge's nets keep the Player from stepping off its sides", async () => {
    const game = await onThePier();
    hold(game, NO_INPUT, 1);
    const middle = (gap.west + gap.east) / 2;
    travel(game, EAST, walking, ({ x }) => x > middle, 20);
    const across = where(game).z;
    for (const yaw of [NORTH, SOUTH]) {
      travel(game, yaw, walking, () => false, 2);
      expect(where(game).y).toBeGreaterThan(3);
      expect(Math.abs(where(game).z - across)).toBeLessThan(1);
    }
  });

  it("drowning off the island, the Player Respawns on the island's shore", async () => {
    // On the hill's northern slope, then down into the sea.
    const game = await startingAt(60.5, 9.5);
    hold(game, NO_INPUT, 1);
    expect(where(game).y).toBeGreaterThan(1);
    travel(game, NORTH, walking, () => game.snapshot().player.movement === 'drowning', 15);
    expect(game.snapshot().player.movement).toBe('drowning');
    game.drainEvents();
    hold(game, NO_INPUT, 4);
    const respawn = game.drainEvents().find(({ type }) => type === 'respawn');
    expect(respawn).toMatchObject({ subject: 'player', landmark: 'island-shore' });
  });
});
