import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, tileKindAt } from './district';
import { sunsetHills as sunsetHillsDefinition } from './districts/sunsetHills';
import { createGame, NO_INPUT, type Game } from './game';
import { GARAGE_DOOR } from './garageDoor';
import type { Box } from './geometry';
import { MANSION, mansionParts } from './mansion';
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

  it('furniture stands clear of the walls, the stairs, the parapets and each other', () => {
    const solid = [...parts.walls, ...parts.partitions, ...parts.stairs, ...parts.railings, ...parts.parapets, ...parts.stairHouse, ...parts.poolSteps];
    mansion!.furniture.forEach(({ kind, box }, i) => {
      for (const other of solid) expect(overlap(box, other, -0.001), `${kind} ${i}`).toBe(false);
      mansion!.furniture.forEach((other, j) => {
        if (j !== i) expect(overlap(box, other.box, -0.001), `${kind} ${i} and ${other.kind} ${j}`).toBe(false);
      });
    });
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
