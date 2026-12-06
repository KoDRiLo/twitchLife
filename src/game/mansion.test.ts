import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, tileKindAt } from './district';
import { sunsetHills as sunsetHillsDefinition } from './districts/sunsetHills';
import { createGame, NO_INPUT, type Game } from './game';
import { GARAGE_DOOR } from './garageDoor';
import type { Box } from './geometry';
import { FLAT_FURNITURE, MANSION, mazeCells, mansionParts } from './mansion';
import { EAST, hold, NORTH, SOUTH, startingIn, tilePoint, travel, walking, WEST, where, driving } from './testing';

const city = buildCity(coralBay);
const sunsetHills = city.districts.find(({ name }) => name === 'Sunset Hills')!;
const palmGrove = city.districts.find(({ name }) => name === 'Palm Grove')!;
const [mansion] = city.mansions;
const { grounds, levels, house, garage } = mansion!;
const parts = mansionParts(mansion!);
/** A point in the grounds, in metres from their north-west corner (as MANSION has them). */
const at = (x: number, z: number) => ({ x: grounds.west + x, z: grounds.north + z });
const toTiles = ({ x, z }: { x: number; z: number }) => ({
  col: (x - tilePoint(sunsetHills, 0, 0).x) / sunsetHills.grid.tileSize,
  row: (z - tilePoint(sunsetHills, 0, 0).z) / sunsetHills.grid.tileSize,
});
const startingAt = async (point: { x: number; z: number }) => {
  const game = await createGame(buildCity(startingIn(coralBay, sunsetHillsDefinition, toTiles(point))));
  hold(game, NO_INPUT, 0.5);
  return game;
};
const within = ({ x, z }: { x: number; z: number }, box: Box, inset = 0) =>
  Math.abs(x - box.center.x) < box.halfExtents.x - inset && Math.abs(z - box.center.z) < box.halfExtents.z - inset;
const overlap = (a: Box, b: Box, gap = 0) =>
  (['x', 'y', 'z'] as const).every((axis) => Math.abs(a.center[axis] - b.center[axis]) < a.halfExtents[axis] + b.halfExtents[axis] + gap);
/** The Player's position, and the y of the floor they stand on. */
const feet = (game: Game) => game.snapshot().player.position;

describe('Sunset Hills and its Mansion', () => {
  it("is new land west of Palm Grove's north end, the Mansion's grounds in it, its street running on from Palm Grove's", () => {
    expect(sunsetHills.centre.x + sunsetHills.width / 2).toBeCloseTo(palmGrove.centre.x - palmGrove.width / 2);
    expect(city.mansions).toHaveLength(1);
    expect(grounds.west).toBeGreaterThan(sunsetHills.centre.x - sunsetHills.width / 2);
    expect(grounds.east).toBeLessThan(palmGrove.centre.x - palmGrove.width / 2);
    expect(grounds.east - grounds.west).toBeCloseTo(102);
    expect(grounds.south - grounds.north).toBeCloseTo(96);
    // The street before the gates reaches Palm Grove's road.
    const street = grounds.south + 1.5 * sunsetHills.grid.tileSize;
    expect(tileKindAt(city, { x: palmGrove.centre.x - palmGrove.width / 2 - 1, z: street })).toBe('road');
    expect(tileKindAt(city, { x: palmGrove.centre.x - palmGrove.width / 2 + 1, z: street })).toBe('road');
  });

  it('a Hedge closes in its grounds, too high to jump, open only at its two gates on the street', () => {
    expect(parts.hedge.every(({ halfExtents: h }) => 2 * h.y >= 2.2)).toBe(true);
    const south = parts.hedge.filter(({ center, halfExtents: h }) => Math.abs(center.z + h.z - grounds.south) < 0.01 && h.z < 1);
    // Along the south side: three pieces round the two gates.
    expect(south).toHaveLength(3);
    expect(mansion!.gates.map(({ from, to }) => to - from)).toEqual([4, 16]);
  });

  it('the Player cannot jump over the Hedge', async () => {
    const game = await startingAt(at(20, 96 + 3));
    travel(game, NORTH, { ...walking, jump: true }, () => false, 3);
    expect(where(game).z).toBeGreaterThan(grounds.south);
  });

  it('the Player walks from the street through the gate, up the path and in at the front door', async () => {
    const middle = (MANSION.frontDoor.from + MANSION.frontDoor.to) / 2;
    const game = await startingAt(at(middle, 96 + 3));
    travel(game, NORTH, walking, ({ z }) => z < house.center.z, 8);
    expect(within(where(game), house, MANSION.wall)).toBe(true);
    expect(feet(game).y).toBeCloseTo(levels[0], 1);
  });

  it('two flights of stairs go up from the living room to the upper floor and on to the roof, out through the stair house onto the terrace', async () => {
    const { stairs } = MANSION;
    const flight1 = 54 + MANSION.wall + stairs.width / 2;
    const flight2 = flight1 + stairs.width;
    const game = await startingAt(at(stairs.west - 1, flight1));
    travel(game, EAST, walking, ({ x }) => x > grounds.west + stairs.west + stairs.steps * stairs.tread + 0.7, 6);
    expect(feet(game).y).toBeCloseTo(levels[1], 1);
    travel(game, SOUTH, walking, ({ z }) => z > grounds.north + flight2 - 0.3, 1);
    travel(game, WEST, walking, ({ x }) => x < grounds.west + MANSION.stairHouse.west - 1.5, 8);
    const { x, y } = feet(game);
    expect(y).toBeCloseTo(levels[2], 1);
    expect(x).toBeLessThan(grounds.west + MANSION.stairHouse.west);
    // Out on the terrace, the parapet keeps them from falling off the roof.
    travel(game, SOUTH, { ...walking, jump: true }, () => false, 6);
    expect(feet(game).y).toBeGreaterThan(levels[2] - 0.2);
    expect(within(where(game), house)).toBe(true);
  });

  it('upstairs, a door from the hall opens onto the garage roof, a terrace of its own', async () => {
    const door = (MANSION.roofDoorway.from + MANSION.roofDoorway.to) / 2;
    const game = await startingAt(at(56, door));
    game.placePlayer({ ...at(56, door), y: levels[1] });
    hold(game, NO_INPUT, 0.3);
    travel(game, EAST, walking, ({ x }) => x > grounds.west + 63, 3);
    expect(feet(game).y).toBeCloseTo(levels[1], 1);
    expect(within(where(game), garage)).toBe(true);
  });

  it('furniture stands clear of the walls, the stairs, the parapets and each other; rugs lie under it, not solid', () => {
    const solid = [...parts.walls, ...parts.partitions, ...parts.stairs, ...parts.railings, ...parts.parapets, ...parts.stairHouse, ...parts.poolSteps];
    const standing = mansion!.furniture.filter(({ kind }) => !FLAT_FURNITURE.has(kind));
    standing.forEach(({ kind, box }, i) => {
      for (const other of solid) expect(overlap(box, other, -0.001), `${kind} ${i}`).toBe(false);
      standing.forEach((other, j) => {
        if (j !== i) expect(overlap(box, other.box, -0.001), `${kind} ${i} and ${other.kind} ${j}`).toBe(false);
      });
    });
    const rugs = mansion!.furniture.filter(({ kind }) => FLAT_FURNITURE.has(kind));
    expect(rugs.length).toBeGreaterThan(0);
    for (const { box } of rugs) expect(parts.furniture).not.toContainEqual(box);
  });

  it('upstairs, a bar in the hall and a bathroom with a bath, a shower, a toilet and a basin under a mirror', () => {
    const upstairs = (kind: string) => mansion!.furniture.filter((piece) => piece.kind === kind && Math.abs(piece.box.center.y - piece.box.halfExtents.y - levels[1]) < 0.01);
    for (const kind of ['bar', 'bar-shelf', 'bathtub', 'shower', 'toilet', 'sink', 'mirror']) expect(upstairs(kind), kind).toHaveLength(1);
    expect(upstairs('bar-stool').length).toBeGreaterThanOrEqual(3);
  });

  it('a railing runs along both sides of the flight up to the roof, and round the stairwell up there', async () => {
    const { stairs } = MANSION;
    const flight2 = 54 + MANSION.wall + stairs.width * 1.5;
    // Half way up the second flight, walking off its open side towards the hall's front: the railing holds them on it.
    const game = await startingAt(at(stairs.west + 3, flight2));
    game.placePlayer({ ...at(stairs.west + 3, flight2), y: levels[1] + 1.9 });
    hold(game, NO_INPUT, 0.3);
    travel(game, SOUTH, walking, () => false, 1.5);
    expect(feet(game).y).toBeGreaterThan(levels[1] + 1);
  });

  it('a hedge maze fills the garden east of the pool: one way in from the south, one way out to the north, every corner of it reachable', () => {
    const { west, north, columns, rows, cell } = MANSION.maze;
    const { east, south, entrance, exit } = mazeCells();
    const seen = new Set<string>([`${rows - 1},${entrance}`]);
    const queue: [number, number][] = [[rows - 1, entrance]];
    while (queue.length) {
      const [r, c] = queue.shift()!;
      const ways: [number, number, boolean][] = [
        [r, c + 1, east[r]![c] ?? false],
        [r, c - 1, c > 0 && east[r]![c - 1]!],
        [r + 1, c, r < rows - 1 && south[r]![c]!],
        [r - 1, c, r > 0 && south[r - 1]![c]!],
      ];
      for (const [nr, nc, open] of ways) {
        if (open && !seen.has(`${nr},${nc}`)) {
          seen.add(`${nr},${nc}`);
          queue.push([nr, nc]);
        }
      }
    }
    expect(seen.size).toBe(columns * rows);
    expect(seen.has(`0,${exit}`)).toBe(true);
    // Its hedges stand clear of the pool's paving and of the Hedge round the grounds, too high to jump.
    for (const hedge of mansion!.maze) {
      expect(hedge.center.x - hedge.halfExtents.x).toBeGreaterThan(grounds.west + MANSION.house.east);
      expect(hedge.center.z - hedge.halfExtents.z).toBeGreaterThan(grounds.north + MANSION.hedge.thickness);
      expect(2 * hedge.halfExtents.y).toBeGreaterThan(2);
    }
    // No tree grows in it.
    const [x0, z0] = [grounds.west + west, grounds.north + north];
    const trees = city.fixtures.filter(({ kind, position: p }) => kind === 'shade-tree' && p.x > x0 - 1 && p.x < x0 + columns * cell + 1 && p.z > z0 - 1 && p.z < z0 + rows * cell + 1);
    expect(trees).toEqual([]);
  });

  it('the Player walks into the maze from the south, and cannot walk straight through it', async () => {
    const { west, north, rows, cell } = MANSION.maze;
    const { entrance } = mazeCells();
    const middle = west + (entrance + 0.5) * cell;
    const game = await startingAt(at(middle, north + rows * cell + 2));
    travel(game, NORTH, walking, () => false, 6);
    const { z } = where(game);
    expect(z).toBeLessThan(grounds.north + north + rows * cell);
    expect(z).toBeGreaterThan(grounds.north + north + cell);
  });

  it('has tables on its terraces: on the roof and on the garage roof', () => {
    const tables = (level: number) => mansion!.furniture.filter(({ kind, box }) => kind === 'patio-table' && Math.abs(box.center.y - box.halfExtents.y - level) < 0.01);
    expect(tables(levels[2]).length).toBeGreaterThanOrEqual(4);
    expect(tables(levels[1]).length).toBeGreaterThanOrEqual(2);
  });

  it('the Player jumps into the pool behind the house, stands in its water, and walks out up its steps', async () => {
    const { pool } = MANSION;
    const game = await startingAt(at(42, pool.north - 3));
    travel(game, SOUTH, walking, ({ z }) => z > grounds.north + pool.north + 3, 3);
    hold(game, NO_INPUT, 0.5);
    expect(feet(game).y).toBeLessThan(mansion!.water - 1);
    expect(game.snapshot().player.movement).not.toBe('drowning');
    travel(game, WEST, walking, ({ x }) => x < grounds.west + pool.west - 1.5, 8);
    expect(feet(game).y).toBeCloseTo(levels[0], 1);
  });

  it("four cars wait in the garage's bays, behind its doors, which open as the Player comes; one drives out to the street", async () => {
    const cars = city.landmarks.filter(({ name }) => name.startsWith('mansion-car'));
    expect(cars).toHaveLength(4);
    for (const { position } of cars) expect(within(position, garage, MANSION.wall)).toBe(true);
    expect(mansion!.garageDoors).toHaveLength(4);

    const [first] = mansion!.garageDoors;
    const game = await startingAt({ x: first!.x - 1.6, z: garage.center.z });
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1.5);
    expect(game.snapshot().player.vehicle).toBe('mansion-car-1');
    hold(game, NO_INPUT, GARAGE_DOOR.seconds);
    hold(game, driving, 4);
    expect(where(game).z).toBeGreaterThan(garage.center.z + garage.halfExtents.z + 4);
  });
});
