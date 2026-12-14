import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, type LandmarkDefinition } from './district';
import { oceanStrip as oceanStripDefinition } from './districts/oceanStrip';
import { createGame, NO_INPUT, type Game } from './game';
import { MALL } from './mall';
import { sidewalkGraph } from './pedestrians';
import { driving, EAST, hold, NORTH, SOUTH, startingIn, tilePoint, travel, walking, WEST, where } from './testing';

const city = buildCity(coralBay);
const oceanStrip = city.districts.find(({ name }) => name === 'Ocean Strip')!;
const [mall] = city.malls;
const { building, centre, atrium, shops, showcase, escalators } = mall!;
const [west, east] = [building.center.x - building.halfExtents.x, building.center.x + building.halfExtents.x];
const [north, south] = [building.center.z - building.halfExtents.z, building.center.z + building.halfExtents.z];
const within = ({ x, z }: { x: number; z: number }) => x > west && x < east && z > north && z < south;
/** Ocean Strip's tile units of a point. */
const toTiles = ({ x, z }: { x: number; z: number }) => ({
  col: (x - tilePoint(oceanStrip, 0, 0).x) / oceanStrip.grid.tileSize,
  row: (z - tilePoint(oceanStrip, 0, 0).z) / oceanStrip.grid.tileSize,
});
const startingAt = (point: { x: number; z: number }, extra: LandmarkDefinition[] = []) =>
  createGame(buildCity(startingIn(coralBay, oceanStripDefinition, toTiles(point), extra)));
/** Outside on the sidewalk, before the middle of the door, the bollards between. */
const doorstep = { x: centre.x, z: south + MALL.bollards.out + 3 };
const fromShowcase = ({ x, z }: { x: number; z: number }) => Math.hypot(x - showcase.centre.x, z - showcase.centre.z);
const jump = (game: Game, yaw: number) => travel(game, yaw, { ...walking, jump: true }, () => false, 0.1);

describe('The Mall', () => {
  it("fills Ocean Strip's west block but for the sidewalk round it, where its solid block stood, and nothing of the street's stands in it", () => {
    expect(city.malls).toHaveLength(1);
    expect(west).toBeCloseTo(tilePoint(oceanStrip, 3, 0).x);
    expect(east).toBeCloseTo(tilePoint(oceanStrip, 13, 0).x);
    expect(north).toBeCloseTo(tilePoint(oceanStrip, 0, 3).z);
    expect(south).toBeCloseTo(tilePoint(oceanStrip, 0, 10).z);
    expect(city.solids.filter(({ kind, box }) => kind === 'building' && within(box.center))).toEqual([]);
    expect(city.fixtures.filter(({ position }) => within(position))).toEqual([]);
    const place = city.landmarks.find(({ name }) => name === 'mall')!;
    expect(place.kind).toBe('place');
    expect(place.position.z).toBeGreaterThan(south);
  });

  it('the Player walks in between the bollards, through the door and the entrance hall into the atrium, to the fountain', async () => {
    const game = await startingAt(doorstep);
    hold(game, NO_INPUT, 0.5);
    travel(game, NORTH, walking, ({ z }) => z < atrium.south - 1, 8);
    const inAtrium = where(game);
    expect(inAtrium.x).toBeGreaterThan(atrium.west);
    expect(inAtrium.x).toBeLessThan(atrium.east);
    expect(inAtrium.z).toBeLessThan(atrium.south);
    expect(inAtrium.y).toBeCloseTo(mall!.floor, 1);
    // On: the fountain's kerb stops them.
    travel(game, NORTH, walking, () => false, 2);
    expect(fromShowcase(where(game))).toBeGreaterThan(showcase.radius);
    expect(where(game).y).toBeCloseTo(mall!.floor, 1);
  });

  it('over the kerb with a jump the Player wades in the fountain, but never gets onto the podium the car turns on', async () => {
    const game = await startingAt({ x: centre.x, z: showcase.centre.z + showcase.radius + 1 });
    hold(game, NO_INPUT, 0.5);
    jump(game, NORTH);
    travel(game, NORTH, walking, () => false, 1);
    expect(fromShowcase(where(game))).toBeLessThan(showcase.radius - MALL.fountain.kerb);
    expect(where(game).y).toBeCloseTo(mall!.floor, 1);
    // At the podium, jumping again and again: they stay in the water.
    for (let tries = 0; tries < 4; tries++) {
      jump(game, NORTH);
      travel(game, NORTH, walking, () => false, 0.6);
    }
    expect(fromShowcase(where(game))).toBeGreaterThan(showcase.podium);
    expect(where(game).y).toBeLessThan(showcase.top);
  });

  it.each([
    { index: 0, along: SOUTH, into: EAST },
    { index: 1, along: NORTH, into: WEST },
  ])('the Player climbs escalator $index to the gallery upstairs, and the railing round the atrium holds them there', async ({ index, along, into }) => {
    const escalator = escalators[index]!;
    const game = await startingAt(escalator.bottom);
    hold(game, NO_INPUT, 0.5);
    travel(game, escalator.heading, walking, (at) => Math.hypot(at.x - escalator.top.x, at.z - escalator.top.z) < 0.4, 8);
    expect(where(game).y).toBeCloseTo(mall!.upstairs, 1);
    // Along the gallery to the middle of the atrium's side, then towards the atrium: the railing.
    travel(game, along, walking, ({ z }) => Math.abs(z - centre.z) < 0.5, 6);
    travel(game, into, walking, () => false, 2);
    const { x, y } = where(game);
    expect(y).toBeCloseTo(mall!.upstairs, 1);
    expect(x < atrium.west || x > atrium.east).toBe(true);
  });

  it("the Shops' glass fronts stop the Player, downstairs and up", async () => {
    const downstairs = await startingAt({ x: centre.x + 8, z: atrium.north + 1 });
    hold(downstairs, NO_INPUT, 0.5);
    travel(downstairs, NORTH, walking, () => false, 3);
    expect(where(downstairs).z).toBeGreaterThan(shops.north);
    expect(where(downstairs).y).toBeCloseTo(mall!.floor, 1);

    const escalator = escalators[0]!;
    const upstairs = await startingAt(escalator.bottom);
    hold(upstairs, NO_INPUT, 0.5);
    travel(upstairs, escalator.heading, walking, (at) => Math.hypot(at.x - escalator.top.x, at.z - escalator.top.z) < 0.4, 8);
    travel(upstairs, NORTH, walking, () => false, 3);
    expect(where(upstairs).z).toBeGreaterThan(shops.north);
    expect(where(upstairs).y).toBeCloseTo(mall!.upstairs, 1);
  });

  it('no Vehicle gets in: the bollards before the door stop a car driven at it', async () => {
    const at = toTiles({ x: centre.x, z: south + 15 });
    const sedan: LandmarkDefinition = { name: 'test-sedan', kind: 'vehicle-parking', vehicle: 'sedan', facing: 'north', at };
    const game = await startingAt({ x: centre.x + 2.5, z: south + 15 }, [sedan]);
    hold(game, NO_INPUT, 1);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.vehicle).toBe('test-sedan');
    travel(game, NORTH, driving, () => false, 6);
    expect(where(game).z).toBeGreaterThan(south + MALL.bollards.out);
  });

  it("Pedestrians' ways keep out of it", () => {
    expect(sidewalkGraph(city).filter(({ position }) => within(position))).toEqual([]);
  });
});
