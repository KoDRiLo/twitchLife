import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, playerStart, tileCentre, tileKindAt, vehicleParkings, type CityDefinition } from './district';
import { coralHeights as coralHeightsDefinition } from './districts/coralHeights';
import { oceanStrip as oceanStripDefinition } from './districts/oceanStrip';
import { palmGrove as palmGroveDefinition } from './districts/palmGrove';
import { createGame, NO_INPUT, type Game, type InputFrame } from './game';
import { groundDistance } from './geometry';
import { hold, startingIn } from './testing';

/**
 * Turns the look to `yaw` (0 north, π south) and holds `input` for up to `seconds`, until the Player (or their
 * Vehicle) is `there`.
 */
function travel(game: Game, yaw: number, input: InputFrame, there: (at: { z: number }) => boolean, seconds: number) {
  game.step({ ...NO_INPUT, look: { yaw: yaw - game.snapshot().look.yaw, pitch: 0 } });
  for (let tick = 0; tick < seconds * 60 && !there(where(game)); tick++) game.step(input);
}
const SOUTH = Math.PI;
const NORTH = 0;
const walking = { ...NO_INPUT, move: { x: 0, z: 1 }, run: true };
const driving = { ...NO_INPUT, move: { x: 0, z: 1 } };

/** A game of `definition`, the Player having got into the Vehicle parked beside them. */
async function inTheVehicle(definition: CityDefinition, vehicle: string) {
  const game = await createGame(buildCity(definition));
  hold(game, NO_INPUT, 1);
  game.step({ ...NO_INPUT, interact: true });
  hold(game, NO_INPUT, 1);
  expect(game.snapshot().player.vehicle).toBe(vehicle);
  return game;
}
const sedan = { name: 'test-sedan', kind: 'vehicle-parking' as const, vehicle: 'sedan' as const };
const where = (game: Game) => {
  const { player, vehicles } = game.snapshot();
  return vehicles.find(({ id }) => id === player.vehicle)?.position ?? player.position;
};

describe('Coral Bay', () => {
  const city = buildCity(coralBay);
  const [oceanStrip, coralHeights, pelicanDocks, palmGrove] = city.districts;
  const northEdge = (district: typeof oceanStrip) => district!.centre.z - district!.depth / 2;
  const southEdge = (district: typeof oceanStrip) => district!.centre.z + district!.depth / 2;

  it('is Ocean Strip; Coral Heights and Palm Grove north of it; Pelican Docks south of it; the Player in Ocean Strip', () => {
    expect(city.districts.map(({ name }) => name)).toEqual(['Ocean Strip', 'Coral Heights', 'Pelican Docks', 'Palm Grove']);
    expect(oceanStrip!.landmarks).toContainEqual(playerStart(city));
    expect(coralHeights!.centre.z + coralHeights!.depth / 2).toBeCloseTo(oceanStrip!.centre.z - oceanStrip!.depth / 2);
    expect(northEdge(pelicanDocks)).toBeCloseTo(southEdge(oceanStrip));
    expect(southEdge(palmGrove)).toBeCloseTo(northEdge(coralHeights));
    expect(city.bounds.north).toBeCloseTo(northEdge(palmGrove));
    expect(city.bounds.south).toBeCloseTo(southEdge(pelicanDocks));
  });

  it('has one player-start in all, a shore in every District, and every Landmark name once', () => {
    expect(city.landmarks.filter(({ kind }) => kind === 'player-start')).toHaveLength(1);
    for (const district of city.districts) {
      expect(district.landmarks.some(({ kind }) => kind === 'shore'), district.name).toBe(true);
    }
    const names = city.landmarks.map(({ name }) => name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("where Pelican Docks' Field roads reach Ocean Strip, Ocean Strip's road goes on", () => {
    const docks = pelicanDocks!;
    const roads = docks.grid.kinds[0]!.flatMap((kind, col) => (kind === 'road' ? [tileCentre(docks, 0, col)] : []));
    expect(roads.length).toBeGreaterThan(0);
    for (const { x, z } of roads) expect(tileKindAt(city, { x, z: z - docks.grid.tileSize })).toBe('road');
  });

  it('every Vehicle in Pelican Docks is a truck, van or tractor, and stands on its Landmark, upright', async () => {
    const game = await createGame(city);
    hold(game, NO_INPUT, 1.5);
    const parkings = vehicleParkings(pelicanDocks!);
    expect(parkings.length).toBeGreaterThan(3);
    for (const parking of parkings) {
      expect(parking.vehicle, parking.name).toMatch(/truck|van|delivery|tractor/);
      const vehicle = game.snapshot().vehicles.find(({ id }) => id === parking.name)!;
      expect(groundDistance(vehicle.position, parking.position), parking.name).toBeLessThan(0.3);
      expect(vehicle.flipped, parking.name).toBe(false);
    }
  });

  it('the Player walks, and a Vehicle drives, over the Field from Ocean Strip into Pelican Docks', async () => {
    // On Ocean Strip's road along the promenade, near its southern edge, with a sedan parked beside them facing south.
    const definition = startingIn(coralBay, oceanStripDefinition, { col: 39.05, row: 22.5 }, [
      { ...sedan, facing: 'south', at: { col: 38.5, row: 22.5 } },
    ]);
    const pastField = northEdge(pelicanDocks) + 9 * pelicanDocks!.grid.tileSize;
    const there = ({ z }: { z: number }) => z > pastField;

    let game = await createGame(buildCity(definition));
    hold(game, NO_INPUT, 1);
    travel(game, SOUTH, walking, there, 20);
    expect(where(game).z).toBeGreaterThan(pastField);

    game = await inTheVehicle(definition, 'test-sedan');
    travel(game, SOUTH, driving, there, 20);
    expect(where(game).z).toBeGreaterThan(pastField);
  });

  it("Palm Grove's canal Bridge carries on Coral Heights' road along the promenade", () => {
    const grove = palmGrove!;
    const south = grove.grid.kinds.length - 1;
    const ramps = grove.grid.kinds[south]!.flatMap((kind, col) => (kind === 'bridge-road' ? [tileCentre(grove, south, col)] : []));
    expect(ramps).toHaveLength(2);
    for (const { x, z } of ramps) expect(tileKindAt(city, { x, z: z + grove.grid.tileSize })).toBe('road');
  });

  it('the Player walks, and a Vehicle drives, over the canal Bridge from Coral Heights into Palm Grove', async () => {
    // On Coral Heights' road along the promenade, near its northern edge, with a sedan parked beside them facing north.
    const definition = startingIn(coralBay, coralHeightsDefinition, { col: 25.05, row: 2.5 }, [
      { ...sedan, facing: 'north', at: { col: 24.5, row: 2.5 } },
    ]);
    // Past the ramp down from the Bridge on Palm Grove's side of the canal.
    const overCanal = southEdge(palmGrove) - 12 * palmGrove!.grid.tileSize;
    const there = ({ z }: { z: number }) => z < overCanal;

    let game = await createGame(buildCity(definition));
    hold(game, NO_INPUT, 1);
    travel(game, NORTH, walking, there, 20);
    expect(where(game).z).toBeLessThan(overCanal);

    game = await inTheVehicle(definition, 'test-sedan');
    travel(game, NORTH, driving, there, 20);
    expect(where(game).z).toBeLessThan(overCanal);
    expect(game.snapshot().vehicles.find(({ id }) => id === 'test-sedan')!.flipped).toBe(false);
  });

  it('the Player who walks into the canal drowns, and Respawns on the nearest shore', async () => {
    // In a yard on the canal's southern bank, nearer its south bank's shore than any other.
    const game = await createGame(buildCity(startingIn(coralBay, palmGroveDefinition, { col: 15.5, row: 49.5 })));
    hold(game, NO_INPUT, 1);
    travel(game, NORTH, walking, () => game.snapshot().player.movement === 'drowning', 10);
    expect(game.snapshot().player.movement).toBe('drowning');

    game.drainEvents();
    hold(game, NO_INPUT, 4);
    const respawn = game.drainEvents().find(({ type }) => type === 'respawn');
    expect(respawn).toMatchObject({ subject: 'player', landmark: 'canal-south-bank' });
  });

  it("where Coral Heights' roads reach Ocean Strip, Ocean Strip's road goes on", () => {
    const heights = coralHeights!;
    const southRow = heights.grid.rows - 1;
    const roads = heights.grid.kinds[southRow]!.flatMap((kind, col) =>
      kind === 'road' || kind === 'bridge-road' ? [tileCentre(heights, southRow, col)] : [],
    );
    expect(roads.length).toBeGreaterThan(0);
    for (const { x, z } of roads) {
      expect(tileKindAt(city, { x, z: z + heights.grid.tileSize })).toBe('road');
    }
  });

  it('Coral Heights has its own shores, named places and parked sedans and taxis', () => {
    const kinds = (kind: string) => coralHeights!.landmarks.filter((landmark) => landmark.kind === kind);
    expect(kinds('shore').length).toBeGreaterThan(0);
    expect(kinds('place').map(({ label }) => label)).toContain('Центральна площа');
    expect(new Set(kinds('vehicle-parking').map(({ vehicle }) => vehicle))).toEqual(new Set(['sedan', 'taxi']));
  });
});
