import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, playerStart, tileCentre, tileKindAt, vehicleParkings } from './district';
import { oceanStrip as oceanStripDefinition } from './districts/oceanStrip';
import { createGame, NO_INPUT, type Game, type InputFrame } from './game';
import { groundDistance } from './geometry';
import { hold, startingIn } from './testing';

/** Turns the look to `yaw` (0 north, 180° south) and holds `input` until the Player (or their Vehicle) is past `z`. */
function southPast(game: Game, input: InputFrame, z: number, seconds: number) {
  game.step({ ...NO_INPUT, look: { yaw: Math.PI - game.snapshot().look.yaw, pitch: 0 } });
  for (let tick = 0; tick < seconds * 60 && where(game).z < z; tick++) game.step(input);
}
const where = (game: Game) => {
  const { player, vehicles } = game.snapshot();
  return vehicles.find(({ id }) => id === player.vehicle)?.position ?? player.position;
};

describe('Coral Bay', () => {
  const city = buildCity(coralBay);
  const [oceanStrip, coralHeights, pelicanDocks] = city.districts;

  it('is Ocean Strip, Coral Heights north of it and Pelican Docks south of it, the Player starting in Ocean Strip', () => {
    expect(city.districts.map(({ name }) => name)).toEqual(['Ocean Strip', 'Coral Heights', 'Pelican Docks']);
    expect(oceanStrip!.landmarks).toContainEqual(playerStart(city));
    expect(coralHeights!.centre.z + coralHeights!.depth / 2).toBeCloseTo(oceanStrip!.centre.z - oceanStrip!.depth / 2);
    expect(pelicanDocks!.centre.z - pelicanDocks!.depth / 2).toBeCloseTo(oceanStrip!.centre.z + oceanStrip!.depth / 2);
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
    const sedan = { name: 'test-sedan', kind: 'vehicle-parking' as const, vehicle: 'sedan' as const, facing: 'south' as const };
    const definition = startingIn(coralBay, oceanStripDefinition, { col: 39.05, row: 22.5 }, [
      { ...sedan, at: { col: 38.5, row: 22.5 } },
    ]);
    const docksNorth = pelicanDocks!.centre.z - pelicanDocks!.depth / 2;
    const pastField = docksNorth + 9 * pelicanDocks!.grid.tileSize;

    let game = await createGame(buildCity(definition));
    hold(game, NO_INPUT, 1);
    southPast(game, { ...NO_INPUT, move: { x: 0, z: 1 }, run: true }, pastField, 20);
    expect(where(game).z).toBeGreaterThan(pastField);

    game = await createGame(buildCity(definition));
    hold(game, NO_INPUT, 1);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.vehicle).toBe('test-sedan');
    southPast(game, { ...NO_INPUT, move: { x: 0, z: 1 } }, pastField, 20);
    expect(where(game).z).toBeGreaterThan(pastField);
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
