import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, buildDistrict, CHAIN_LINK_FENCE, tileAt, type DistrictDefinition } from './district';
import { pelicanDocks as pelicanDocksDefinition } from './districts/pelicanDocks';
import { FIXTURE_SHAPES } from './fixtures';
import { createGame, NO_INPUT } from './game';
import { hold, NORTH, SOUTH, startingIn, tilePoint, travel, walking, where } from './testing';

const city = buildCity(coralBay);
const pelicanDocks = city.districts.find(({ name }) => name === 'Pelican Docks')!;
const { kinds } = pelicanDocks.grid;
const [fence] = pelicanDocksDefinition.chainLinkFences!;
const fenceZ = tilePoint(pelicanDocks, 0, fence!.row).z;
const fences = city.solids.filter(({ kind }) => kind === 'chain-link-fence');
const checkpoints = city.checkpoints.filter(({ z }) => Math.abs(z - fenceZ) < 0.01);

describe('The Checkpoints into Pelican Docks', () => {
  it('a chain-link fence runs where the docks begin, from the west down to the water, open only where the roads go in', () => {
    const row = fence!.row;
    const shore = kinds[row - 1]!.findIndex((kind) => kind === 'shallow-water' || kind === 'deep-water');
    expect(fence!.from).toBe(0);
    expect(fence!.to).toBe(shore);
    const fenced = fences.reduce((sum, { box }) => sum + box.halfExtents.x * 2, 0);
    const open = checkpoints.reduce((sum, { west, east }) => sum + east - west, 0);
    expect(fenced + open).toBeCloseTo(shore * pelicanDocks.grid.tileSize, 3);
    for (const { box } of fences) expect(box.center.y + box.halfExtents.y).toBeCloseTo(CHAIN_LINK_FENCE.height);
    // It runs between the road along the Field and the end of the beach to the north, and the docks to the south.
    expect(kinds[row - 1]!.slice(0, shore).every((kind) => ['road', 'promenade', 'beach'].includes(kind))).toBe(true);
    expect(kinds[row]!.slice(0, shore).every((kind) => ['road', 'sidewalk', 'quay'].includes(kind))).toBe(true);
    // Each opening is a road, outside the fence and in.
    expect(checkpoints.length).toBe(3);
    for (const { west, east } of checkpoints) {
      for (const z of [fenceZ - 1, fenceZ + 1]) {
        for (const x of [west + 0.5, east - 0.5]) {
          const { row, col } = tileAt(pelicanDocks, { x, z });
          expect(kinds[row]![col]).toBe('road');
        }
      }
    }
  });

  it('at each opening the barrier stands raised by a guard booth, both off the road, inside the fence, in the docks', () => {
    const posts = city.solids.filter(({ kind }) => kind === 'barrier');
    expect(posts.length).toBe(checkpoints.length);
    for (const { west, east, post, booth } of checkpoints) {
      for (const box of [post, booth]) {
        const [x0, x1] = [box.center.x - box.halfExtents.x, box.center.x + box.halfExtents.x];
        expect(x1 < west || x0 > east).toBe(true);
        expect(box.center.z - box.halfExtents.z).toBeGreaterThan(fenceZ);
      }
      // The booth is big enough to sit in, and the post only waist-high: the arm is up.
      expect(booth.halfExtents.x * 2).toBeGreaterThan(2);
      expect(booth.halfExtents.y * 2).toBeGreaterThan(2.4);
      expect(post.halfExtents.y * 2).toBeLessThan(1.5);
      // Nothing grows or stands in the booth.
      const inBooth = city.fixtures.filter(
        ({ position }) =>
          Math.abs(position.x - booth.center.x) < booth.halfExtents.x + 1 && Math.abs(position.z - booth.center.z) < booth.halfExtents.z + 1,
      );
      expect(inBooth).toEqual([]);
    }
  });

  it('a guard booth is hollow: walls round it but the doorway in its south side, a roof, a desk inside', () => {
    const pieces = city.solids.filter(({ kind }) => kind === 'guard-booth');
    for (const { booth, door } of checkpoints) {
      const within = pieces.filter(({ box }) => Math.abs(box.center.x - booth.center.x) < booth.halfExtents.x && Math.abs(box.center.z - booth.center.z) < booth.halfExtents.z + 0.01);
      expect(within.length).toBeGreaterThanOrEqual(6);
      // Nothing solid in the middle of the booth at standing height but the desk at the wall, and nothing in the doorway.
      const blocks = (x: number, z: number, y: number) =>
        within.some(({ box: { center: c, halfExtents: h } }) => Math.abs(x - c.x) < h.x && Math.abs(z - c.z) < h.z && Math.abs(y - c.y) < h.y);
      const middle = (door.west + door.east) / 2;
      expect(blocks(middle, booth.center.z, 1)).toBe(false);
      expect(blocks(middle, booth.center.z + booth.halfExtents.z - 0.05, 1)).toBe(false);
      expect(blocks(middle, booth.center.z, booth.center.y + booth.halfExtents.y + 0.05)).toBe(true);
      expect(door.east - door.west).toBeGreaterThan(0.9);
    }
  });

  it('the Player walks into a guard booth through its open door, and stands inside', async () => {
    const { booth, door } = checkpoints.at(-1)!;
    const toTiles = ({ x, z }: { x: number; z: number }) => ({
      col: (x - tilePoint(pelicanDocks, 0, 0).x) / pelicanDocks.grid.tileSize,
      row: (z - tilePoint(pelicanDocks, 0, 0).z) / pelicanDocks.grid.tileSize,
    });
    const outside = toTiles({ x: (door.west + door.east) / 2, z: booth.center.z + booth.halfExtents.z + 2.5 });
    const game = await createGame(buildCity(startingIn(coralBay, pelicanDocksDefinition, outside)));
    hold(game, NO_INPUT, 1);
    travel(game, NORTH, { ...walking, run: false }, ({ z }) => z < booth.center.z - 0.2, 4);
    const { x, z } = where(game);
    expect(Math.abs(x - booth.center.x)).toBeLessThan(booth.halfExtents.x);
    expect(Math.abs(z - booth.center.z)).toBeLessThan(booth.halfExtents.z);
  });

  it('the Player walks in through an opening, under the raised barrier', async () => {
    const { west, east } = checkpoints[0]!;
    const col = ((west + east) / 2 - tilePoint(pelicanDocks, 0, 0).x) / pelicanDocks.grid.tileSize;
    const game = await createGame(buildCity(startingIn(coralBay, pelicanDocksDefinition, { col, row: fence!.row - 2 })));
    hold(game, NO_INPUT, 1);
    travel(game, SOUTH, walking, ({ z }) => z > fenceZ + 4, 6);
    expect(where(game).z).toBeGreaterThan(fenceZ + 4);
  });

  it('but cannot get through the fence itself, walking and jumping at it', async () => {
    const game = await createGame(buildCity(startingIn(coralBay, pelicanDocksDefinition, { col: 6.5, row: fence!.row - 1.5 })));
    hold(game, NO_INPUT, 1);
    let furthest = -Infinity;
    travel(game, SOUTH, { ...walking, jump: true }, () => false, 5, ({ z }) => {
      furthest = Math.max(furthest, z);
    });
    expect(furthest).toBeLessThan(fenceZ);
  });

  it('a fence must lie inside its District, and each booth stand on open ground beside the road, east of it if it can', () => {
    const district = (chainLinkFences: DistrictDefinition['chainLinkFences'], rows = ['ff..ff', 'ff..ff', 'ff..ff']): DistrictDefinition => ({
      name: 'Test',
      tileSize: 6,
      rows,
      chainLinkFences,
      landmarks: [
        { name: 'start', kind: 'player-start', at: { col: 0.5, row: 0.5 } },
        { name: 'car', kind: 'vehicle-parking', vehicle: 'sedan-sports', at: { col: 2.5, row: 0.5 } },
        { name: 'shore', kind: 'shore', at: { col: 5.5, row: 2.5 } },
      ],
    });
    const [checkpoint] = buildDistrict(district([{ row: 1, from: 0, to: 6 }])).checkpoints;
    expect(checkpoint!.side).toBe(1);
    expect(buildDistrict(district([{ row: 1, from: 0, to: 6 }], ['ff..ff', 'ff..1f', 'ff..ff'])).checkpoints[0]!.side).toBe(-1);
    expect(() => buildDistrict(district([{ row: 0, from: 0, to: 6 }]))).toThrow(/inside the District/);
    expect(() => buildDistrict(district([{ row: 1, from: 0, to: 7 }]))).toThrow(/inside the District/);
    expect(() => buildDistrict(district([{ row: 1, from: 0, to: 6 }], ['ff..ff', 'f1..1f', 'ff..ff']))).toThrow(/guard booth/);
  });
});

describe('Pelican Docks, from the north', () => {
  it('its cranes stand only beside the Container Ship, unloading it: none further north along the quay', () => {
    const [ship] = city.ships;
    const cranes = kinds.flatMap((row, r) => (row.includes('crane') ? [tilePoint(pelicanDocks, 0, r).z + pelicanDocks.grid.tileSize / 2] : []));
    expect(cranes.length).toBeGreaterThanOrEqual(4);
    const north = ship!.centre.z - ship!.length / 2;
    const besideOrSouth = cranes.filter((z) => z > north);
    expect(besideOrSouth).toEqual(cranes);
  });

  it('rocks are piled where the beach and its shallows end against the corner of the quay, where the fence ends, one of them big', () => {
    const quayRow = kinds.findIndex((row) => row.includes('quay'));
    const quayEnd = kinds[quayRow]!.lastIndexOf('quay') + 1;
    const corner = { x: tilePoint(pelicanDocks, quayEnd, 0).x, z: tilePoint(pelicanDocks, 0, quayRow).z };
    const piled = city.fixtures.filter(
      ({ kind, position }) => kind === 'boulder' && Math.hypot(position.x - corner.x, position.z - corner.z) < 2 * pelicanDocks.grid.tileSize,
    );
    expect(piled.length).toBeGreaterThanOrEqual(5);
    const biggest = Math.max(...piled.map(({ scale }) => scale));
    // It stands well out of the water, taller than the Player.
    expect(FIXTURE_SHAPES.boulder.height * biggest - 0.3 * biggest).toBeGreaterThan(3);
  });
});
