import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity } from './district';
import { coralHeights as coralHeightsDefinition } from './districts/coralHeights';
import { createGame, NO_INPUT, type Game } from './game';
import { sidewalkGraph } from './pedestrians';
import { driving, EAST, hold, NORTH, SOUTH, startingIn, tilePoint, travel, walking, where } from './testing';

const city = buildCity(coralBay);
const coralHeights = city.districts.find(({ name }) => name === 'Coral Heights')!;
const [station] = city.policeStations;
const { grounds, building, gate, driveway } = station!;
const front = building.center.z - building.halfExtents.z;
/** Coral Heights' tile units of a point. */
const toTiles = ({ x, z }: { x: number; z: number }) => ({
  col: (x - tilePoint(coralHeights, 0, 0).x) / coralHeights.grid.tileSize,
  row: (z - tilePoint(coralHeights, 0, 0).z) / coralHeights.grid.tileSize,
});
async function startingAt(point: { x: number; z: number }) {
  const game = await createGame(buildCity(startingIn(coralBay, coralHeightsDefinition, toTiles(point))));
  hold(game, NO_INPUT, 0.5);
  return game;
}
const inGrounds = ({ x, z }: { x: number; z: number }) => x > grounds.west && x < grounds.east && z > grounds.north && z < grounds.south;

describe('The Police Station', () => {
  it('stands on the whole block in Coral Heights between columns 8–14 and rows 32–38, where the towers were', () => {
    expect(city.policeStations).toHaveLength(1);
    expect(grounds.west).toBeCloseTo(tilePoint(coralHeights, 8, 0).x);
    expect(grounds.east).toBeCloseTo(tilePoint(coralHeights, 14, 0).x);
    expect(grounds.north).toBeCloseTo(tilePoint(coralHeights, 0, 32).z);
    expect(grounds.south).toBeCloseTo(tilePoint(coralHeights, 0, 38).z);
    expect(city.solids.filter(({ kind, box }) => kind === 'building' && inGrounds(box.center))).toEqual([]);
    // Two storeys.
    expect(2 * building.halfExtents.y).toBeGreaterThan(6);
  });

  it('is a place on the Map Screen, «Поліція», with two police cars parked in its yard', () => {
    const place = city.landmarks.find(({ name }) => name === 'police-station')!;
    expect(place).toMatchObject({ kind: 'place', label: 'Поліція' });
    const cars = city.landmarks.filter(({ kind, vehicle, position }) => kind === 'vehicle-parking' && vehicle === 'police' && inGrounds(position));
    expect(cars).toHaveLength(2);
    for (const { position } of cars) expect(position.z).toBeLessThan(front);
  });

  it('its Metal Fence runs right round its grounds, but for the driveway and the gate in its north side', () => {
    const fence = city.solids.filter(
      ({ kind, box: { center: c } }) =>
        kind === 'metal-fence' && c.x > grounds.west - 0.2 && c.x < grounds.east + 0.2 && c.z > grounds.north - 0.2 && c.z < grounds.south + 0.2,
    );
    const length = fence.reduce((sum, { box: { halfExtents: h } }) => sum + 2 * Math.max(h.x, h.z), 0);
    const openings = driveway.to - driveway.from + (gate.to - gate.from);
    expect(length).toBeGreaterThan(4 * 36 - openings - 1);
    expect(length).toBeLessThan(4 * 36 - openings + 1);
  });

  it('the Player outside stops at the fence', async () => {
    const game = await startingAt({ x: grounds.west - 3, z: (grounds.north + grounds.south) / 2 });
    travel(game, EAST, walking, () => false, 2);
    expect(where(game).x).toBeLessThan(grounds.west);
  });

  it('through the gate they walk up the path to the main entrance, and no further: its doors are shut', async () => {
    const game = await startingAt({ x: (gate.from + gate.to) / 2, z: grounds.north - 3 });
    travel(game, SOUTH, walking, () => false, 6);
    const { z } = where(game);
    expect(z).toBeGreaterThan(grounds.north + 10);
    expect(z).toBeLessThan(front);
  });

  it('through the driveway they walk into the yard', async () => {
    const game = await startingAt({ x: (driveway.from + driveway.to) / 2, z: grounds.north - 3 });
    travel(game, SOUTH, walking, ({ z }) => z > grounds.north + 3, 3);
    expect(inGrounds(where(game))).toBe(true);
  });

  it('the Player drives a police car out of the yard through the driveway onto the road', async () => {
    const car = city.landmarks.find(({ name }) => name === 'police-car-1')!;
    const game: Game = await startingAt({ x: car.position.x - 1.8, z: car.position.z });
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 2);
    expect(game.snapshot().player).toMatchObject({ mode: 'in-vehicle', vehicle: 'police-car-1' });
    travel(game, NORTH, driving, ({ z }) => z < grounds.north - 4, 8);
    expect(where(game).z).toBeLessThan(grounds.north - 4);
  });

  it("Pedestrians' ways keep out of its grounds", () => {
    expect(sidewalkGraph(city).filter(({ position }) => inGrounds(position))).toEqual([]);
  });
});
