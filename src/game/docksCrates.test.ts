import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity } from './district';
import { createGame, NO_INPUT, PROP_SHAPES } from './game';
import { groundDistance } from './geometry';
import { hold } from './testing';

const city = buildCity(coralBay);
const docks = city.districts.find(({ name }) => name === 'Pelican Docks')!;
const crates = docks.landmarks.filter(({ kind, prop }) => kind === 'breakable-prop' && prop === 'crate');
const west = docks.centre.x - docks.width / 2;
const north = docks.centre.z - docks.depth / 2;
const kindUnder = ({ x, z }: { x: number; z: number }) =>
  docks.grid.kinds[Math.floor((z - north) / docks.grid.tileSize)]![Math.floor((x - west) / docks.grid.tileSize)];

describe('Crates in Pelican Docks', () => {
  it('lie strewn all over the docks, in heaps of two or three: on the quay, between the containers, by the warehouses, by the hangars, on a pier', () => {
    expect(crates.length).toBeGreaterThan(30);
    const under = new Set(crates.map(({ position }) => kindUnder(position)));
    for (const kind of ['quay', 'sidewalk', 'concrete', 'pier'] as const) expect(under, kind).toContain(kind);
    // From the north end of the docks to the south.
    const rows = crates.map(({ position }) => (position.z - north) / docks.grid.tileSize);
    expect(Math.min(...rows)).toBeLessThan(15);
    expect(Math.max(...rows)).toBeGreaterThan(45);
    // Each with another beside it.
    for (const crate of crates) {
      expect(crates.some((other) => other !== crate && groundDistance(other.position, crate.position) < 1.5), crate.name).toBe(true);
    }
  });

  it('each stands on open ground, off the roads, clear of the containers, the warehouses, the cranes and the parked Vehicles', () => {
    const { halfWidth, height } = PROP_SHAPES.crate as { halfWidth: number; height: number };
    const parkings = docks.landmarks.filter(({ kind }) => kind === 'vehicle-parking');
    for (const crate of crates) {
      const { x, y, z } = crate.position;
      expect(['quay', 'sidewalk', 'concrete', 'pier'], crate.name).toContain(kindUnder(crate.position));
      const inTheWay = city.solids.filter(({ box: { center, halfExtents: h } }) =>
        Math.abs(center.x - x) < h.x + halfWidth &&
        Math.abs(center.z - z) < h.z + halfWidth &&
        center.y + h.y > y + 0.05 &&
        center.y - h.y < y + height,
      );
      expect(inTheWay.map(({ kind }) => kind), crate.name).toEqual([]);
      for (const parking of parkings) expect(groundDistance(parking.position, crate.position), `${crate.name} by ${parking.name}`).toBeGreaterThan(6);
    }
  });

  it('every one of them is a Breakable Prop in the game, whole to begin with', async () => {
    const game = await createGame(city);
    hold(game, NO_INPUT, 0.5);
    const props = game.snapshot().props;
    for (const crate of crates) expect(props.find(({ id }) => id === crate.name)?.state, crate.name).toBe('intact');
  });
});
