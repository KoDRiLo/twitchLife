import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, tileAt, tileKindAt, type CityLayout } from './district';
import { oceanStrip as oceanStripDefinition } from './districts/oceanStrip';
import { palmGrove as palmGroveDefinition } from './districts/palmGrove';
import { createGame, NO_INPUT, type Game, type PedestrianSnapshot } from './game';
import { PEDESTRIAN_SHAPE, PEDESTRIANS, sidewalkGraph } from './pedestrians';
import { PLAYER_SHAPE } from './player';
import { hold, startingIn } from './testing';

const city = buildCity(coralBay);
const graph = sidewalkGraph(city);
const ground = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** A game with the Player on the sidewalk at Ocean Strip's north-west corner, at `minutes` past midnight. */
async function onOceanStrip(minutes = 12 * 60, at = { col: 2.5, row: 2.5 }) {
  const game = await createGame(buildCity(startingIn(coralBay, oceanStripDefinition, at)));
  game.setTimeOfDay(minutes);
  game.freezeTimeOfDay(true);
  return game;
}

const near = (game: Game) => {
  const { player, pedestrians } = game.snapshot();
  return pedestrians.filter(({ position }) => ground(position, player.position) <= PEDESTRIANS.radius);
};

/**
 * The road tiles Pedestrians may cross on: those on the straight line between two corners joined over the road (a
 * crossing), as "district row,col".
 */
function crossingTiles(layout: CityLayout) {
  const tiles = new Set<string>();
  const key = (point: { x: number; z: number }) => {
    const district = layout.districts.findIndex((d) => d.grid.kinds[tileAt(d, point).row]?.[tileAt(d, point).col] !== undefined);
    const { row, col } = tileAt(layout.districts[district]!, point);
    return `${district} ${row},${col}`;
  };
  for (const node of graph) {
    for (const { node: other, crossing } of node.next) {
      if (!crossing) continue;
      const to = graph[other]!.position;
      for (let t = 0; t <= 1; t += 0.02) {
        tiles.add(key({ x: node.position.x + (to.x - node.position.x) * t, z: node.position.z + (to.z - node.position.z) * t }));
      }
    }
  }
  return { tiles, key };
}

describe('Pedestrians', () => {
  it('walk the sidewalks: every sidewalk tile is a corner they can walk on from, and crossings join blocks over the road', () => {
    expect(graph.length).toBeGreaterThan(500);
    expect(graph.every(({ next }) => next.length > 0)).toBe(true);
    expect(graph.some(({ next }) => next.some(({ crossing }) => crossing))).toBe(true);
    for (const node of graph) expect(tileKindAt(city, node.position)).toBe('sidewalk');
  });

  it('a dozen or so walk about the Player by day, half as many at night', async () => {
    const day = await onOceanStrip(12 * 60);
    hold(day, NO_INPUT, 2);
    expect(near(day).length).toBe(PEDESTRIANS.day);
    expect(PEDESTRIANS.day).toBeGreaterThanOrEqual(12);
    expect(PEDESTRIANS.day).toBeLessThanOrEqual(16);

    const night = await onOceanStrip(23 * 60);
    hold(night, NO_INPUT, 2);
    expect(near(night).length).toBe(PEDESTRIANS.night);
    expect(PEDESTRIANS.night).toBe(PEDESTRIANS.day / 2);
  });

  it('appear out of the Player\'s way, never near them, and go when the Player leaves them far behind', async () => {
    const game = await onOceanStrip();
    const seen = new Set<number>();
    for (let step = 0; step < 600; step++) {
      game.step({ ...NO_INPUT, look: { yaw: step % 120 === 0 ? 0.8 : 0, pitch: 0 } });
      const { player, pedestrians } = game.snapshot();
      for (const { id, position } of pedestrians) {
        if (seen.has(id)) continue;
        seen.add(id);
        expect(ground(position, player.position), `Pedestrian ${id}`).toBeGreaterThanOrEqual(PEDESTRIANS.nearest - 1);
      }
    }
    const before = game.snapshot().pedestrians.map(({ id }) => id);
    expect(before.length).toBeGreaterThan(0);
    // Far off, in Coral Heights: everyone from before is gone, and new ones walk there.
    const heights = city.districts.find(({ name }) => name === 'Coral Heights')!;
    const there = graph.find(({ position }) => ground(position, heights.centre) < 30)!.position;
    game.placePlayer(there);
    hold(game, NO_INPUT, 1);
    const after = game.snapshot().pedestrians;
    expect(after.some(({ id }) => before.includes(id))).toBe(false);
    expect(after.length).toBe(PEDESTRIANS.day);
  });

  it('keep to the sidewalks a whole minute: on the road only where they cross it at a junction, never in water or a building', async () => {
    const game = await onOceanStrip(12 * 60, { col: 22.5, row: 9 });
    const { tiles, key } = crossingTiles(city);
    let crossed = 0;
    for (let step = 0; step < 60 * 60; step++) {
      game.step(NO_INPUT);
      if (step % 10 !== 0) continue;
      for (const { id, position } of game.snapshot().pedestrians) {
        const kind = tileKindAt(city, position);
        if (kind === 'road') {
          crossed++;
          expect(tiles.has(key(position)), `Pedestrian ${id} on the road at ${position.x.toFixed(1)}, ${position.z.toFixed(1)}`).toBe(true);
        } else {
          expect(kind, `Pedestrian ${id} at ${position.x.toFixed(1)}, ${position.z.toFixed(1)}`).toBe('sidewalk');
        }
        // On the ground, not sunk into it nor floating over it.
        expect(position.y).toBeGreaterThan(-0.1);
        expect(position.y).toBeLessThan(0.5);
      }
    }
    expect(crossed).toBeGreaterThan(0);
  });

  it('are solid: they never walk through each other', async () => {
    const game = await onOceanStrip(12 * 60, { col: 22.5, row: 9 });
    let closest = Infinity;
    for (let step = 0; step < 40 * 60; step++) {
      game.step(NO_INPUT);
      const pedestrians = game.snapshot().pedestrians;
      for (let i = 0; i < pedestrians.length; i++) {
        for (let j = i + 1; j < pedestrians.length; j++) closest = Math.min(closest, ground(pedestrians[i]!.position, pedestrians[j]!.position));
      }
    }
    expect(closest).toBeGreaterThan(PEDESTRIAN_SHAPE.radius * 2 - 0.05);
  });

  it('never appear on top of each other, even where there are few corners to appear on', async () => {
    const rows = ['........', '-----ssW', '.......W', '-----ssW', '........'];
    const tiny = buildCity({
      name: 'Tiny',
      districts: [
        {
          district: {
            name: 'South',
            tileSize: 4,
            rows,
            landmarks: [
              { name: 'start', kind: 'player-start', at: { col: 0.5, row: 2.5 } },
              { name: 'parking', kind: 'vehicle-parking', vehicle: 'sedan-sports', at: { col: 3.5, row: 2.5 } },
            ],
          },
          centre: { x: 0, z: 0 },
        },
        { district: { name: 'North', tileSize: 4, rows, landmarks: [] }, centre: { x: 0, z: -20 } },
      ],
    });
    const game = await createGame(tiny);
    // Up north, so the corners down south are far enough off to appear on.
    hold(game, { ...NO_INPUT, move: { x: 0, z: 1 }, run: true }, 4);
    const pedestrians = game.snapshot().pedestrians;
    expect(pedestrians.length).toBeGreaterThan(1);
    for (let i = 0; i < pedestrians.length; i++) {
      for (let j = i + 1; j < pedestrians.length; j++) {
        expect(ground(pedestrians[i]!.position, pedestrians[j]!.position)).toBeGreaterThan(PEDESTRIAN_SHAPE.radius * 2 - 0.05);
      }
    }
  });

  it('the Player walking straight at a Pedestrian stops against them', async () => {
    const game = await onOceanStrip();
    hold(game, NO_INPUT, 1);
    const someone = (): PedestrianSnapshot => game.snapshot().pedestrians[0]!;
    const { id, position } = someone();
    // Just behind them, walking after them faster than they walk.
    game.placePlayer({ x: position.x + 1.5, y: position.y, z: position.z });
    let closest = Infinity;
    for (let step = 0; step < 120; step++) {
      const { player } = game.snapshot();
      const them = game.snapshot().pedestrians.find((p) => p.id === id)!;
      const yaw = Math.atan2(-(them.position.x - player.position.x), -(them.position.z - player.position.z));
      game.step({ ...NO_INPUT, move: { x: 0, z: 1 }, run: true, look: { yaw: yaw - game.snapshot().look.yaw, pitch: 0 } });
      closest = Math.min(closest, ground(game.snapshot().player.position, game.snapshot().pedestrians.find((p) => p.id === id)!.position));
    }
    expect(closest).toBeGreaterThan(PLAYER_SHAPE.radius + PEDESTRIAN_SHAPE.radius - 0.05);
  });

  it('there are none about the Player far from any sidewalk: on the beach at the north end of Palm Grove', async () => {
    const grove = city.districts.find(({ name }) => name === 'Palm Grove')!;
    const beach = { col: 29.5, row: 0.5 };
    const spot = { x: grove.centre.x - grove.width / 2 + beach.col * grove.grid.tileSize, z: grove.centre.z - grove.depth / 2 + beach.row * grove.grid.tileSize };
    expect(tileKindAt(city, spot)).toBe('beach');
    expect(graph.every(({ position }) => ground(position, spot) > PEDESTRIANS.radius)).toBe(true);
    const game = await createGame(buildCity(startingIn(coralBay, palmGroveDefinition, beach)));
    hold(game, NO_INPUT, 2);
    expect(game.snapshot().pedestrians).toEqual([]);
  });
});
