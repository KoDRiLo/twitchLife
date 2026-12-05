import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, type CityDefinition, type LandmarkDefinition } from './district';
import { oceanStrip as oceanStripDefinition } from './districts/oceanStrip';
import { createGame, NO_INPUT } from './game';
import { groundDistance, rotate } from './geometry';
import { garageBays, PARKING_GARAGE, parkingGarageParts } from './parkingGarage';
import { driving, EAST, hold, NORTH, SOUTH, startingIn, travel, walking, WEST, where } from './testing';

const city = buildCity(coralBay);
const oceanStrip = city.districts.find(({ name }) => name === 'Ocean Strip')!;
const garage = city.parkingGarages[0]!;
const [, deck, roof] = garage.levels as [number, number, number];
const [toFirstDeck, toRoof] = garage.ramps as [(typeof garage.ramps)[0], (typeof garage.ramps)[0]];
/** Where a tile edge (or a point between) lies, in metres. */
const x = (col: number) => oceanStrip.centre.x - oceanStrip.width / 2 + col * oceanStrip.grid.tileSize;
const z = (row: number) => oceanStrip.centre.z - oceanStrip.depth / 2 + row * oceanStrip.grid.tileSize;
const col = (metres: number) => (metres - x(0)) / oceanStrip.grid.tileSize;
const row = (metres: number) => (metres - z(0)) / oceanStrip.grid.tileSize;

const sedan = (at: LandmarkDefinition['at'], facing: LandmarkDefinition['facing'], level?: number): LandmarkDefinition => ({
  name: 'test-sedan',
  kind: 'vehicle-parking',
  vehicle: 'sedan',
  facing,
  at,
  ...(level && { level }),
});

/** A game of `definition`, the Player having got into the test sedan parked beside them. */
async function inTheSedan(definition: CityDefinition) {
  const game = await createGame(buildCity(definition));
  hold(game, NO_INPUT, 1);
  game.step({ ...NO_INPUT, interact: true });
  hold(game, NO_INPUT, 1);
  expect(game.snapshot().player.vehicle).toBe('test-sedan');
  return game;
}

describe('The Parking Garage', () => {
  it('fences its ground floor round, but for the ways in and out at each ramp strip, north and south', () => {
    const { fences, walls } = parkingGarageParts(garage);
    const { inset, height } = PARKING_GARAGE.fence;
    /** Whether a fence (or the wall of the ramp up from the ground) stands at (x, z) on the ground floor, up to the fence's top. */
    const closed = (px: number, pz: number) =>
      [...fences, ...walls].some(
        ({ center: c, halfExtents: h }) =>
          Math.abs(px - c.x) <= h.x + 0.2 && Math.abs(pz - c.z) <= h.z + 0.2 && c.y - h.y <= garage.floor + 0.1 && c.y + h.y >= garage.floor + height - 0.01,
      );
    const middleX = (garage.west + garage.east) / 2;
    const middleZ = (garage.north + garage.south) / 2;
    const [northLine, southLine] = [garage.north + inset, garage.south - inset];
    for (const along of [northLine, southLine]) {
      expect(closed(middleX, along)).toBe(true);
      for (const ramp of [toFirstDeck, toRoof]) expect(closed((ramp.west + ramp.east) / 2, along)).toBe(false);
    }
    for (const side of [garage.west + inset, garage.east - inset]) {
      for (const along of [garage.north + 8, middleZ, garage.south - 8]) expect(closed(side, along)).toBe(true);
    }
  });

  it('a Vehicle driven at the fence round the ground floor stops at it', async () => {
    // Between the two columns along the south side nearest its middle, clear of both.
    const xs = [...new Set(parkingGarageParts(garage).columns.filter(({ center }) => center.y < deck).map(({ center }) => center.x))].sort((p, q) => p - q);
    const nearest = xs.findIndex((at) => at > (garage.west + garage.east) / 2);
    const middle = col((xs[nearest - 1]! + xs[nearest]!) / 2);
    const game = await inTheSedan(startingIn(coralBay, oceanStripDefinition, { col: middle - 0.4, row: row(garage.south) + 1 }, [sedan({ col: middle, row: row(garage.south) + 1 }, 'north')]));
    hold(game, driving, 4);
    // Its middle still out past the garage's edge: the nose stopped at the fence, short of the Vehicles parked inside.
    expect(where(game).z).toBeGreaterThan(garage.south);
  });

  it("a ramp rising from a deck nowhere sticks out under it: the ground floor's ceiling stays flat", () => {
    const { ramps, railings, fill } = parkingGarageParts(garage);
    const lowest = ({ box: { center, halfExtents: h }, rotation }: (typeof ramps)[0]) =>
      Math.min(...[-1, 1].flatMap((sy) => [-1, 1].map((sz) => center.y + rotate(rotation, { x: 0, y: sy * h.y, z: sz * h.z }).y)));
    const underDeck = deck - PARKING_GARAGE.slab;
    expect(lowest(ramps[1]!)).toBeGreaterThanOrEqual(underDeck - 1e-6);
    expect(lowest(railings[1]!)).toBeGreaterThanOrEqual(deck - 1e-6);
    for (const box of fill.filter(({ center }) => center.x < (garage.west + garage.east) / 2)) {
      expect(box.center.y - box.halfExtents.y).toBeGreaterThanOrEqual(deck - 1e-6);
    }
  });

  it('stands over the parking lot south of the Mall: a deck under a roof, and the open roof deck over it', () => {
    expect(city.parkingGarages).toHaveLength(1);
    expect([garage.west, garage.east, garage.north, garage.south]).toEqual([x(2), x(14), z(14), z(24)]);
    expect(garage.levels).toEqual([0, PARKING_GARAGE.storey, 2 * PARKING_GARAGE.storey]);
  });

  it('every Vehicle parked on its deck and its roof deck stands there, upright', async () => {
    const game = await createGame(city);
    hold(game, NO_INPUT, 2);
    const parked = city.landmarks.filter(({ kind, name }) => kind === 'vehicle-parking' && /^(garage|roof)-/.test(name));
    expect(parked.filter(({ position }) => position.y === deck).length).toBeGreaterThan(3);
    expect(parked.filter(({ position }) => position.y === roof).length).toBeGreaterThan(3);
    for (const { name, position } of parked) {
      const vehicle = game.snapshot().vehicles.find(({ id }) => id === name)!;
      expect(groundDistance(vehicle.position, position), name).toBeLessThan(0.3);
      expect(vehicle.position.y, name).toBeGreaterThan(position.y);
      expect(vehicle.position.y, name).toBeLessThan(position.y + 2);
      expect(vehicle.flipped, name).toBe(false);
    }
  });

  it('has bays painted on all three levels, and every Vehicle parked in it stands in one, facing out of it', () => {
    const bays = garageBays(garage);
    for (const level of [0, 1, 2]) expect(bays.filter((bay) => bay.level === level).length, `level ${level}`).toBeGreaterThan(40);
    const inside = city.landmarks.filter(
      ({ kind, position: p }) => kind === 'vehicle-parking' && p.x > garage.west && p.x < garage.east && p.z > garage.north && p.z < garage.south,
    );
    expect(inside.length).toBeGreaterThan(30);
    for (const { name, position, heading } of inside) {
      const bay = bays.find((bay) => garage.levels[bay.level] === position.y && Math.hypot(bay.x - position.x, bay.z - position.z) < 0.1);
      expect(bay, name).toBeDefined();
      expect(heading, name).toBeCloseTo(bay!.facing === 'north' ? 0 : Math.PI);
    }
  });

  it("F on a deck does not get the Player into a Vehicle parked under it on the level below", async () => {
    const game = await createGame(buildCity(startingIn(coralBay, oceanStripDefinition, { col: 9.3, row: 18.6 }, [sedan({ col: 9.3, row: 18.6 }, 'north')], 1)));
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.position.y).toBeGreaterThan(deck - 0.5);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.vehicle).toBeUndefined();
    expect(game.snapshot().player.position.y).toBeGreaterThan(deck - 0.5);
  });

  it('a Vehicle drives up the ramp from the ground floor onto the deck', async () => {
    // At the foot of the ramp along the east side, facing up it (north), the Player beside it.
    const middle = col((toFirstDeck.west + toFirstDeck.east) / 2);
    const foot = row(toFirstDeck.low);
    const game = await inTheSedan(startingIn(coralBay, oceanStripDefinition, { col: middle - 0.4, row: foot + 1.4 }, [sedan({ col: middle, row: foot + 1.4 }, 'north')]));
    travel(game, NORTH, driving, ({ z: at }) => at < toFirstDeck.high - 6, 15);
    expect(where(game).z).toBeLessThan(toFirstDeck.high - 6);
    expect(where(game).y).toBeGreaterThan(deck);
    expect(where(game).y).toBeLessThan(deck + 2);
  });

  it('a Vehicle drives up the ramp from the deck onto the roof deck', async () => {
    // On the deck at the foot of the ramp along the west side, facing up it (south), the Player beside it.
    const middle = col((toRoof.west + toRoof.east) / 2);
    const foot = row(toRoof.low);
    const game = await inTheSedan(
      startingIn(coralBay, oceanStripDefinition, { col: middle + 0.55, row: foot - 1 }, [sedan({ col: middle, row: foot - 1 }, 'south', 1)], 1),
    );
    travel(game, SOUTH, driving, ({ z: at }) => at > toRoof.high + 6, 15);
    expect(where(game).z).toBeGreaterThan(toRoof.high + 6);
    expect(where(game).y).toBeGreaterThan(roof);
    expect(where(game).y).toBeLessThan(roof + 2);
  });

  it('the Player walks in off the street, up both ramps and out onto the roof deck', async () => {
    const game = await createGame(
      buildCity(startingIn(coralBay, oceanStripDefinition, { col: col((toFirstDeck.west + toFirstDeck.east) / 2), row: row(garage.south) + 0.5 })),
    );
    hold(game, NO_INPUT, 1);
    travel(game, NORTH, walking, ({ z: at }) => at < toFirstDeck.high - 3, 20);
    expect(where(game).y).toBeGreaterThan(deck - 0.1);
    travel(game, WEST, walking, ({ x: at }) => at < (toRoof.west + toRoof.east) / 2, 20);
    travel(game, SOUTH, walking, ({ z: at }) => at > toRoof.high + 3, 20);
    expect(where(game).z).toBeGreaterThan(toRoof.high + 3);
    expect(where(game).y).toBeGreaterThan(roof - 0.1);
  });

  it("the roof deck's parapet holds a Vehicle in: driven at it, it stays up on the roof", async () => {
    const game = await inTheSedan(startingIn(coralBay, oceanStripDefinition, { col: 9, row: 19.4 }, [sedan({ col: 9, row: 19 }, 'east', 2)], 2));
    travel(game, EAST, driving, () => false, 5);
    expect(where(game).x).toBeLessThan(garage.east);
    expect(where(game).y).toBeGreaterThan(roof);
  });

  it('a Landmark on a level the Parking Garage does not have there is refused', () => {
    expect(() =>
      buildCity(startingIn(coralBay, oceanStripDefinition, { col: 20, row: 6.5 }, [sedan({ col: 20.5, row: 6.5 }, 'north', 1)])),
    ).toThrow(/level 1 of a Parking Garage/);
  });
});
