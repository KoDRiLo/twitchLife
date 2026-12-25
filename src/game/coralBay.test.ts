import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, playerStart, tileCentre, tileKindAt, vehicleParkings, type CityDefinition } from './district';
import { coralHeights as coralHeightsDefinition } from './districts/coralHeights';
import { oceanStrip as oceanStripDefinition } from './districts/oceanStrip';
import { palmGrove as palmGroveDefinition } from './districts/palmGrove';
import { createGame, NO_INPUT } from './game';
import { driving, hold, NORTH, SOUTH, startingIn, travel, walking, where } from './testing';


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

describe('Coral Bay', () => {
  const city = buildCity(coralBay);
  const [oceanStrip, coralHeights, pelicanDocks, palmGrove] = city.districts;
  const northEdge = (district: typeof oceanStrip) => district!.centre.z - district!.depth / 2;
  const southEdge = (district: typeof oceanStrip) => district!.centre.z + district!.depth / 2;

  it('is Ocean Strip; Coral Heights and Palm Grove north of it, Sunset Hills west of Palm Grove; Pelican Docks south of it, Fort Heron west of the docks, Flamingo Key west of Sunset Hills; the Player in Ocean Strip', () => {
    expect(city.districts.map(({ name }) => name)).toEqual(['Ocean Strip', 'Coral Heights', 'Pelican Docks', 'Palm Grove', 'Sunset Hills', 'Fort Heron', 'Flamingo Key']);
    expect(oceanStrip!.landmarks).toContainEqual(playerStart(city));
    expect(coralHeights!.centre.z + coralHeights!.depth / 2).toBeCloseTo(oceanStrip!.centre.z - oceanStrip!.depth / 2);
    expect(northEdge(pelicanDocks)).toBeCloseTo(southEdge(oceanStrip));
    expect(southEdge(palmGrove)).toBeCloseTo(northEdge(coralHeights));
    // Sunset Hills: against Palm Grove's west side, along its north end, north of the canal.
    const sunsetHills = city.districts[4]!;
    expect(sunsetHills.centre.x + sunsetHills.width / 2).toBeCloseTo(palmGrove!.centre.x - palmGrove!.width / 2);
    expect(northEdge(sunsetHills)).toBeCloseTo(northEdge(palmGrove));
    expect(southEdge(sunsetHills)).toBeLessThan(northEdge(palmGrove) + 30 * 6 + 0.01);
    expect(city.bounds.south).toBeCloseTo(southEdge(pelicanDocks));
    // Fort Heron: over the sea against the docks' west side.
    const fortHeron = city.districts[5]!;
    expect(fortHeron.centre.x + fortHeron.width / 2).toBeCloseTo(pelicanDocks!.centre.x - pelicanDocks!.width / 2);
    expect(northEdge(fortHeron)).toBeGreaterThan(northEdge(pelicanDocks));
    expect(southEdge(fortHeron)).toBeLessThan(southEdge(pelicanDocks));
    // Flamingo Key: over the sea against Sunset Hills' west side; the City's north and west ends.
    const flamingoKey = city.districts[6]!;
    expect(flamingoKey.centre.x + flamingoKey.width / 2).toBeCloseTo(sunsetHills.centre.x - sunsetHills.width / 2);
    expect(southEdge(flamingoKey)).toBeLessThan(northEdge(fortHeron));
    expect(city.bounds.north).toBeCloseTo(northEdge(flamingoKey));
    expect(city.bounds.west).toBeCloseTo(flamingoKey.centre.x - flamingoKey.width / 2);
  });

  it('has one player-start in all, and every Landmark name once', () => {
    expect(city.landmarks.filter(({ kind }) => kind === 'player-start')).toHaveLength(1);
    const names = city.landmarks.map(({ name }) => name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("where Pelican Docks' Field roads reach Ocean Strip, Ocean Strip's road goes on", () => {
    const docks = pelicanDocks!;
    const roads = docks.grid.kinds[0]!.flatMap((kind, col) => (kind === 'road' ? [tileCentre(docks, 0, col)] : []));
    expect(roads.length).toBeGreaterThan(0);
    for (const { x, z } of roads) expect(tileKindAt(city, { x, z: z - docks.grid.tileSize })).toBe('road');
  });

  it('no Vehicle stands parked in Pelican Docks: its roads are Traffic’s', () => {
    expect(vehicleParkings(pelicanDocks!)).toEqual([]);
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
    const definition = startingIn(coralBay, coralHeightsDefinition, { col: 39.05, row: 2.5 }, [
      { ...sedan, facing: 'north', at: { col: 38.5, row: 2.5 } },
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

  it('the Player who walks into the canal Drowns, and Respawns at the Hospital', async () => {
    // In a yard on the canal's southern bank, nearer its south bank's shore than any other.
    const game = await createGame(buildCity(startingIn(coralBay, palmGroveDefinition, { col: 15.5, row: 61.5 })));
    hold(game, NO_INPUT, 1);
    travel(game, NORTH, walking, () => game.snapshot().player.movement === 'drowning', 10);
    expect(game.snapshot().player.movement).toBe('drowning');

    game.drainEvents();
    hold(game, NO_INPUT, 10);
    const respawn = game.drainEvents().find(({ type }) => type === 'respawn');
    expect(respawn).toMatchObject({ subject: 'player', landmark: 'heights-hospital-entrance' });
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

  it('Coral Heights has its own named places and parked sedans, an ambulance and police cars (none on its roads)', () => {
    const kinds = (kind: string) => coralHeights!.landmarks.filter((landmark) => landmark.kind === kind);
    expect(kinds('place').map(({ label }) => label)).toContain('Центральна площа');
    expect(new Set(kinds('vehicle-parking').map(({ vehicle }) => vehicle))).toEqual(new Set(['sedan', 'ambulance', 'police']));
  });
});
