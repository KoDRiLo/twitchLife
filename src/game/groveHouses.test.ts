import { describe, expect, it } from 'vitest';
import { inArea } from './designs';
import { coralBay } from './coralBay';
import { buildCity, tileKindAt } from './district';
import { palmGrove as definition } from './districts/palmGrove';
import { PALM_KINDS } from './fixtures';
import { createGame, NO_INPUT } from './game';
import { groundDistance } from './geometry';
import { groveFootprint, isBoat, isHouseLot, waysOut } from './groveHouses';
import { buildRoadGraph } from './roads';
import { hold, NORTH, startingIn, tilePoint, travel, walking, where } from './testing';

const city = buildCity(coralBay);
const grove = city.districts.find(({ name }) => name === 'Palm Grove')!;
const lots = grove.groveBuildings.filter(isHouseLot);
const cars = grove.landmarks.filter(({ kind }) => kind === 'vehicle-parking');

describe("Palm Grove's houses", () => {
  it('each stands on a House Lot of its own, its front to a sidewalk with a street beyond it; none on another', () => {
    expect(lots.length).toBeGreaterThan(24);
    expect(new Set(lots.map(({ design }) => design)).size).toBe(5);
    for (const lot of lots) {
      const [drive] = waysOut(lot, 0);
      expect(tileKindAt(city, drive!.center), `${lot.design} at ${lot.centre.x}, ${lot.centre.z}`).toBe('sidewalk');
      const out = { x: Math.round(Math.sin(lot.turn)), z: Math.round(Math.cos(lot.turn)) };
      expect(tileKindAt(city, { x: drive!.center.x + out.x * 6, z: drive!.center.z + out.z * 6 })).toBe('road');
      const own = groveFootprint(lot);
      for (const other of lots) if (other !== lot) expect(inArea(own, other.centre)).toBe(false);
    }
  });

  it('no two of a design stand side by side', () => {
    for (const lot of lots) {
      for (const other of lots) if (other !== lot && groundDistance(lot.centre, other.centre) < 19 && lot.facing === other.facing) expect(other.design).not.toBe(lot.design);
    }
  });

  it('nothing stands in the way out of a drive: no palm, no street lamp, no hydrant', () => {
    const standing = [...city.fixtures.map(({ position }) => position), ...city.landmarks.filter(({ prop }) => prop).map(({ position }) => position)];
    for (const lot of lots) {
      const { center: c, halfExtents: h } = waysOut(lot, 0)[0]!;
      const inTheWay = standing.filter(({ x, z }) => Math.abs(x - c.x) < h.x && Math.abs(z - c.z) < h.z);
      expect(inTheWay, `${lot.design} at ${lot.centre.x}, ${lot.centre.z}`).toEqual([]);
    }
  });

  it('palms grow in the gardens, none of them through a house or a fence', () => {
    const palms = grove.fixtures.filter(({ kind, position }) => (PALM_KINDS as readonly string[]).includes(kind) && lots.some((lot) => inArea(groveFootprint(lot), position)));
    expect(palms.length).toBeGreaterThanOrEqual(lots.length * 2);
    const solids = grove.solids.filter(({ kind }) => kind === 'house' || kind === 'garden');
    for (const { position: { x, z } } of palms) {
      expect(solids.filter(({ box: { center, halfExtents: h } }) => Math.abs(center.x - x) < h.x + 0.2 && Math.abs(center.z - z) < h.z + 0.2)).toEqual([]);
    }
  });

  it('cars stand on some of the drives, facing the street, and stay where they are left', async () => {
    expect(cars.length).toBeGreaterThan(8);
    const game = await createGame(city);
    hold(game, NO_INPUT, 1.5);
    const vehicles = game.snapshot().vehicles;
    for (const car of cars) {
      const nearest = Math.min(...vehicles.map(({ position }) => groundDistance(position, car.position)));
      expect(nearest, car.name).toBeLessThan(0.3);
    }
  });

  it('a pool is sunk in the ground behind each villa and modern house, and boats lie by the docks', () => {
    const pools = grove.grid.kinds.flat().filter((kind) => kind === 'pool').length;
    expect(pools).toBe(lots.filter(({ design }) => design === 'villa' || design === 'modern-house').length);
    const boats = grove.groveBuildings.filter(isBoat);
    expect(boats.length).toBeGreaterThan(8);
    const piers = city.solids.filter(({ kind }) => kind === 'pier');
    for (const { centre } of boats) {
      expect(tileKindAt(city, centre)).toBe('deep-water');
      expect(piers.some(({ box: { center, halfExtents: h } }) => Math.abs(center.x - centre.x) < h.x + 3 && Math.abs(center.z - centre.z) < h.z + 3)).toBe(true);
    }
  });

  it('a pool holds the Player to the chest, no deeper, and its steps lead them out', async () => {
    const lot = lots.find(({ design, facing, mirrored }) => design === 'villa' && facing === 'north' && !mirrored)!;
    // In the water at the foot of the steps, the house north of it.
    const foot = { x: lot.centre.x + 2.1, z: lot.centre.z + 9.6 };
    const corner = tilePoint(grove, 0, 0);
    const game = await createGame(buildCity(startingIn(coralBay, definition, { col: (foot.x - corner.x) / 6, row: (foot.z - corner.z) / 6 })));
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.position.y).toBeLessThan(-1);
    expect(game.snapshot().player.movement).not.toBe('drowning');
    travel(game, NORTH, walking, ({ z }) => z < lot.centre.z + 5.2, 5);
    expect(where(game).z).toBeLessThan(lot.centre.z + 5.3);
    expect(game.snapshot().player.position.y).toBeGreaterThan(0.1);
  });

  it('only the road along the promenade goes straight through from north to south', () => {
    const { lanes } = buildRoadGraph({ ...city, districts: [grove] } as typeof city);
    expect(lanes.length).toBeGreaterThan(20);
    const { kinds } = grove.grid;
    const [first, last] = [18, 52];
    const through = kinds[0]!.map((_, col) => kinds.slice(first, last + 1).every((row) => row[col] === 'road' || row[col] === 'bridge-road'));
    expect(through.flatMap((all, col) => (all ? [col] : []))).toEqual([24, 25]);
  });

  it('a House Lot stands on lawn, whole tiles of it, its pool on a pool tile; a boat in deep water', () => {
    const moved = (index: number, at: { col: number; row: number }) => () =>
      buildCity({ ...coralBay, districts: coralBay.districts.map((entry) => (entry.district === definition ? { ...entry, district: { ...definition, groveBuildings: definition.groveBuildings!.map((building, i) => (i === index ? { ...building, at } : building)) } } : entry)) });
    const villa = definition.groveBuildings!.findIndex(({ design }) => design === 'villa');
    const boat = definition.groveBuildings!.findIndex(({ design }) => design === 'motorboat');
    const { at } = definition.groveBuildings![villa]!;
    expect(moved(villa, { col: at.col + 0.5, row: at.row })).toThrow(/must stand on whole tiles/);
    expect(moved(villa, { col: at.col + 1, row: at.row })).toThrow(/must have (pool|lawn)/);
    expect(moved(boat, { col: 13, row: 15 })).toThrow(/must have deep-water/);
  });
});
