import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, buildDistrict, SURFACE_TOP, type DistrictDefinition } from './district';
import { pelicanDocks as pelicanDocksDefinition } from './districts/pelicanDocks';
import { createGame, NO_INPUT } from './game';
import { EAST, hold, startingIn, tilePoint, travel, walking, where } from './testing';

const city = buildCity(coralBay);
const pelicanDocks = city.districts.find(({ name }) => name === 'Pelican Docks')!;
const [ship] = city.ships;
/** The edge of the quay over the water. */
const quayEdge = tilePoint(pelicanDocks, 30, 0).x;

describe('The container ship', () => {
  it('a big container ship lies moored alongside the quay in Pelican Docks, under its cranes, in deep water', () => {
    expect(ship).toBeDefined();
    const { centre, length, beam } = ship!;
    expect(length).toBeGreaterThan(100);
    // Alongside: its side a fender's width off the quay, too narrow a gap to fall into.
    const side = centre.x - beam / 2;
    expect(side).toBeGreaterThan(quayEdge);
    expect(side).toBeLessThan(quayEdge + 0.5);
    // Cranes stand along the quay beside it, to unload it.
    const cranes = pelicanDocks.grid.kinds.flatMap((row, r) => (row.includes('crane') ? [tilePoint(pelicanDocks, 0, r).z] : []));
    const beside = cranes.filter((z) => Math.abs(z + 3 - centre.z) < length / 2);
    expect(beside.length).toBeGreaterThanOrEqual(3);
  });

  it('its deck is stacked with containers, more in some bays than others, as it is being unloaded', () => {
    const cargo = city.solids.filter(({ kind }) => kind === 'ship-cargo');
    expect(cargo.length).toBeGreaterThan(20);
    const tops = cargo.map(({ box }) => box.center.y + box.halfExtents.y);
    for (const top of tops) expect(top).toBeGreaterThan(ship!.deck);
    expect(new Set(tops.map((top) => top.toFixed(1))).size).toBeGreaterThan(2);
  });

  it('it is solid: walking off the quay at it, the Player stops against its side and stays on the quay', async () => {
    const game = await createGame(buildCity(startingIn(coralBay, pelicanDocksDefinition, { col: 28.5, row: 30.5 })));
    hold(game, NO_INPUT, 1);
    let drowned = false;
    travel(game, EAST, walking, () => false, 4, () => {
      drowned ||= game.snapshot().player.movement === 'drowning';
    });
    expect(drowned).toBe(false);
    expect(where(game).x).toBeLessThan(ship!.centre.x - ship!.beam / 2);
    expect(where(game).y).toBeCloseTo(SURFACE_TOP.quay, 1);
  });

  it('a ship must lie in deep water', () => {
    const harbour: DistrictDefinition = {
      name: 'Harbour',
      tileSize: 6,
      rows: Array.from({ length: 8 }, () => 'qq~WWWWW'),
      landmarks: [
        { name: 'start', kind: 'player-start', at: { col: 0.5, row: 0.5 } },
        { name: 'shore', kind: 'shore', at: { col: 1.5, row: 0.5 } },
        { name: 'parked', kind: 'vehicle-parking', vehicle: 'van', at: { col: 0.5, row: 4.5 } },
      ],
    };
    const ship = { name: 'tramp', at: { col: 5, row: 4 }, length: 30, beam: 10, bow: 'north' as const };
    expect(() => buildDistrict({ ...harbour, ships: [ship] })).not.toThrow();
    expect(() => buildDistrict({ ...harbour, ships: [{ ...ship, at: { col: 3.5, row: 4 } }] })).toThrow(
      /the ship "tramp" must lie in deep water/,
    );
  });
});
