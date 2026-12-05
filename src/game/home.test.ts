import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, tileKindAt } from './district';
import { oceanStrip as oceanStripDefinition } from './districts/oceanStrip';
import { createGame, NO_INPUT } from './game';
import { HOME } from './home';
import { EAST, hold, NORTH, SOUTH, startingIn, tilePoint, travel, walking, WEST, where, driving } from './testing';

const city = buildCity(coralBay);
const oceanStrip = city.districts.find(({ name }) => name === 'Ocean Strip')!;
const [home] = city.homes;
const { house, garage } = home!;
const [west, split, east] = [house.center.x - house.halfExtents.x, garage.center.x - garage.halfExtents.x, garage.center.x + garage.halfExtents.x];
const [north, south] = [house.center.z - house.halfExtents.z, house.center.z + house.halfExtents.z];
const inside = ({ x, z }: { x: number; z: number }, box: typeof house) =>
  Math.abs(x - box.center.x) < box.halfExtents.x - HOME.wall && Math.abs(z - box.center.z) < box.halfExtents.z - HOME.wall;
/** Ocean Strip's tile units of a point. */
const toTiles = ({ x, z }: { x: number; z: number }) => ({
  col: (x - tilePoint(oceanStrip, 0, 0).x) / oceanStrip.grid.tileSize,
  row: (z - tilePoint(oceanStrip, 0, 0).z) / oceanStrip.grid.tileSize,
});
const startingAt = (point: { x: number; z: number }) => createGame(buildCity(startingIn(coralBay, oceanStripDefinition, toTiles(point))));

describe('The Home', () => {
  it("stands in Ocean Strip's top row of blocks, where the low block was, and over the road that ran east of it", () => {
    expect(city.homes).toHaveLength(1);
    expect(west).toBeCloseTo(tilePoint(oceanStrip, 29, 0).x);
    expect(east).toBeCloseTo(tilePoint(oceanStrip, 33, 0).x);
    expect(north).toBeCloseTo(tilePoint(oceanStrip, 0, 3).z);
    expect(south).toBeCloseTo(tilePoint(oceanStrip, 0, 5).z);
    // No road left there, between it and the next block east: the pavement runs on round it.
    for (let row = 2; row <= 5; row++) {
      for (const col of [32, 33]) {
        const { x, z } = tilePoint(oceanStrip, col + 0.5, row + 0.5);
        expect(tileKindAt(city, { x, z })).toBe('sidewalk');
      }
    }
    // Nothing of the old block's buildings stands there.
    const within = ({ x, z }: { x: number; z: number }) => x > west && x < east && z > north && z < south;
    expect(city.solids.filter(({ kind, box }) => kind === 'building' && within(box.center))).toEqual([]);
  });

  it('is a two-storey house with a one-storey garage at its east end', () => {
    const height = (box: typeof house) => 2 * box.halfExtents.y;
    expect(height(house)).toBeCloseTo(2 * HOME.storey + HOME.roof);
    expect(height(garage)).toBeCloseTo(HOME.storey + HOME.roof);
    expect(east - split).toBeCloseTo(HOME.garageWidth);
    expect(split - west).toBeGreaterThan(15);
  });

  it('the Player starts in front of its door, facing it', async () => {
    const game = await createGame(city);
    hold(game, NO_INPUT, 0.5);
    const { position, facing } = game.snapshot().player;
    const door = (home!.door.from + home!.door.to) / 2;
    expect(Math.abs(position.x - door)).toBeLessThan(0.5);
    expect(position.z - south).toBeGreaterThan(1);
    expect(position.z - south).toBeLessThan(5);
    expect(facing).toBeCloseTo(NORTH);
  });

  it('the Player walks in through its open front door, and on through the doorway into the garage', async () => {
    const game = await createGame(city);
    hold(game, NO_INPUT, 0.5);
    travel(game, NORTH, walking, ({ z }) => z < south - 3, 3);
    expect(inside(where(game), house)).toBe(true);
    // Across the house to the doorway into the garage, and through it.
    const doorway = (home!.innerDoor.from + home!.innerDoor.to) / 2;
    travel(game, SOUTH, walking, ({ z }) => z > doorway, 2);
    travel(game, EAST, walking, ({ x }) => x > split + 1.5, 6);
    expect(inside(where(game), garage)).toBe(true);
  });

  it('its walls are solid: walking at the front wall beside the door, the Player stays outside', async () => {
    const game = await startingAt({ x: home!.door.to + 2, z: south + 2 });
    hold(game, NO_INPUT, 0.5);
    travel(game, NORTH, { ...walking, jump: true }, () => false, 3);
    expect(where(game).z).toBeGreaterThan(south);
  });

  it('the Player climbs the stairs along its north wall to the upper floor', async () => {
    const [bottom] = home!.stairs;
    const stairsMiddle = bottom!.center.z;
    const game = await startingAt({ x: bottom!.center.x - bottom!.halfExtents.x - 1, z: stairsMiddle });
    hold(game, NO_INPUT, 0.5);
    travel(game, EAST, walking, ({ x }) => x > bottom!.center.x + bottom!.halfExtents.x + 1.5, 6);
    const { x, y, z } = where(game);
    expect(y).toBeCloseTo(home!.upstairs, 1);
    expect(inside({ x, z }, house)).toBe(true);
    // Upstairs, they walk about the floor, and the railing keeps them from the stairwell.
    travel(game, SOUTH, walking, ({ z }) => z > stairsMiddle + 3, 2);
    travel(game, WEST, walking, () => false, 2);
    expect(where(game).y).toBeCloseTo(home!.upstairs, 1);
  });

  it('the sports car waits in the garage, facing out, and drives out through the open garage door onto the street', async () => {
    const game = await startingAt({ x: split + 1.2, z: garage.center.z });
    hold(game, NO_INPUT, 1);
    const car = game.snapshot().vehicles.find(({ id }) => id === 'home-car')!;
    expect(car.kind).toBe('sedan-sports');
    expect(inside(car.position, garage)).toBe(true);
    expect(Math.abs(Math.cos(car.heading) - Math.cos(SOUTH))).toBeLessThan(0.01);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1.5);
    expect(game.snapshot().player.vehicle).toBe('home-car');
    hold(game, driving, 3);
    const { position, flipped } = game.snapshot().vehicles.find(({ id }) => id === 'home-car')!;
    expect(position.z).toBeGreaterThan(south + 4);
    expect(flipped).toBe(false);
  });
});
