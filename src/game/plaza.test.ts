import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { BENCH, buildCity, buildDistrict, FLOWER_BED, FOUNTAIN, PARK_FENCE, SURFACE_TOP, TERRACE, tileAt, type DistrictDefinition } from './district';
import type { Box } from './geometry';
import { coralHeights as coralHeightsDefinition } from './districts/coralHeights';
import { PALM_KINDS } from './fixtures';
import { createGame, NO_INPUT } from './game';
import { hold, NORTH, startingIn, tilePoint, travel, walking, where } from './testing';

const city = buildCity(coralBay);
const coralHeights = city.districts.find(({ name }) => name === 'Coral Heights')!;
const { kinds } = coralHeights.grid;
const kindAt = (point: { x: number; z: number }) => {
  const { row, col } = tileAt(coralHeights, point);
  return kinds[row]?.[col];
};
const inHeights = (box: Box) => kindAt(box.center) !== undefined;
const fountain = (() => {
  const tiles = kinds.flatMap((row, r) => row.flatMap((kind, c) => (kind === 'fountain' ? [tilePoint(coralHeights, c + 0.5, r + 0.5)] : [])));
  return { x: tiles.reduce((sum, { x }) => sum + x, 0) / tiles.length, z: tiles.reduce((sum, { z }) => sum + z, 0) / tiles.length };
})();

describe('The plaza in Coral Heights', () => {
  it('its lawns keep their palms: none stand on the sidewalks round the plaza', () => {
    const { from, to } = coralHeightsDefinition.terraces![0]!;
    const [top, bottom, left, right] = [from.row - 1, to.row, from.col - 1, to.col];
    const palms = city.fixtures.filter(({ kind }) => (PALM_KINDS as readonly string[]).includes(kind));
    const round = palms.filter(({ position }) => {
      const { row, col } = tileAt(coralHeights, position);
      return row >= top && row <= bottom && col >= left && col <= right;
    });
    expect(round.length).toBeGreaterThan(0);
    for (const { position } of round) expect(kindAt(position)).toBe('park');
  });

  it('its lawns are railed in, low enough to jump, wherever they meet the plaza or a sidewalk', () => {
    const fences = city.solids.filter(({ kind, box }) => kind === 'park-fence' && inHeights(box));
    expect(fences.length).toBeGreaterThan(8);
    for (const { box } of fences) {
      expect(box.halfExtents.y * 2).toBeCloseTo(PARK_FENCE.height);
      // Just inside a lawn, on its edge with the plaza or the sidewalk.
      expect(kindAt(box.center)).toBe('park');
    }
    // Every edge of a lawn tile beside the plaza has its piece of railing.
    const tile = coralHeights.grid.tileSize;
    kinds.forEach((row, r) =>
      row.forEach((kind, c) => {
        if (kind !== 'park' || kinds[r]![c + 1] !== 'plaza') return;
        const edge = tilePoint(coralHeights, c + 1, r + 0.5);
        const railed = fences.some(({ box }) => Math.abs(box.center.x + box.halfExtents.x - edge.x) < 0.01 && Math.abs(box.center.z - edge.z) < tile / 2);
        expect(railed).toBe(true);
      }),
    );
  });

  it('its floor is tiled, and its benches stand in its corners in the nooks of the lawns, each with a bin beside it', () => {
    const benches = city.benches.filter(({ at }) => kindAt(at) !== undefined);
    expect(benches.length).toBe(8);
    for (const { at, heading, bin } of benches) {
      expect(kindAt(at)).toBe('plaza');
      expect(kindAt(bin)).toBe('plaza');
      // Its back to a lawn, a metre or so behind it.
      const back = { x: Math.sin(heading), z: Math.cos(heading) };
      expect(kindAt({ x: at.x + back.x * 1.5, z: at.z + back.z * 1.5 })).toBe('park');
      // The bin is just off the end of the seat.
      expect(Math.hypot(bin.x - at.x, bin.z - at.z)).toBeLessThan(BENCH.length);
    }
    // Two to each of the four lawns.
    const corners = new Set(benches.map(({ at }) => `${Math.sign(at.x - fountain.x)},${Math.sign(at.z - fountain.z)}`));
    expect(corners.size).toBe(4);
    const solids = city.solids.filter(({ kind, box }) => (kind === 'bench' || kind === 'bin') && inHeights(box));
    expect(solids.filter(({ kind }) => kind === 'bin').length).toBe(8);
  });

  it('flower beds in light granite kerbs stand round the fountain, one on each side, with a way to it between them', () => {
    const beds = city.flowerBeds.filter((bed) => inHeights(bed));
    expect(beds.length).toBe(4);
    const sides = new Set(
      beds.map(({ center }) => {
        const [dx, dz] = [center.x - fountain.x, center.z - fountain.z];
        return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'east' : 'west') : dz > 0 ? 'south' : 'north';
      }),
    );
    expect(sides.size).toBe(4);
    for (const bed of beds) {
      expect(kindAt(bed.center)).toBe('plaza');
      // The kerb is low enough to jump.
      expect(bed.halfExtents.y * 2).toBeCloseTo(FLOWER_BED.height);
      // Nearer the fountain than the lawns are.
      expect(Math.hypot(bed.center.x - fountain.x, bed.center.z - fountain.z)).toBeLessThan(2 * coralHeights.grid.tileSize);
    }
    const kerbs = city.solids.filter(({ kind, box }) => kind === 'flower-bed' && inHeights(box));
    expect(kerbs.length).toBe(4 * beds.length);
    // The way to the fountain, at each of its corners, is open: nothing stands on the plaza there.
    const floor = beds[0]!.center.y - beds[0]!.halfExtents.y;
    const blocked = (x: number, z: number) =>
      city.solids.some(
        ({ box: { center: c, halfExtents: h } }) =>
          Math.abs(x - c.x) < h.x && Math.abs(z - c.z) < h.z && c.y + h.y > floor + 0.01 && c.y - h.y < floor + 0.5,
      );
    const reach = coralHeights.grid.tileSize + 0.3;
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const) {
      expect(blocked(fountain.x + sx * reach, fountain.z + sz * reach)).toBe(false);
    }
  });

  it('a bench is solid: walking at it the Player stops, and can jump up onto its seat', async () => {
    const bench = city.benches.find(({ at }) => kindAt(at) !== undefined)!;
    // From in front of it, walking at it.
    const ahead = { x: -Math.sin(bench.heading), z: -Math.cos(bench.heading) };
    const from = { x: bench.at.x + ahead.x * 3, z: bench.at.z + ahead.z * 3 };
    const origin = tilePoint(coralHeights, 0, 0);
    const at = { col: (from.x - origin.x) / coralHeights.grid.tileSize, row: (from.z - origin.z) / coralHeights.grid.tileSize };
    const game = await createGame(buildCity(startingIn(coralBay, coralHeightsDefinition, at)));
    hold(game, NO_INPUT, 1);
    const yaw = Math.atan2(-(bench.at.x - from.x), -(bench.at.z - from.z));
    let closest = Infinity;
    travel(game, yaw, { ...walking, run: false }, () => false, 2, (p) => {
      closest = Math.min(closest, Math.hypot(p.x - bench.at.x, p.z - bench.at.z));
    });
    expect(closest).toBeGreaterThan(BENCH.depth / 2);
    travel(game, yaw, { ...walking, run: false, jump: true }, ({ y }) => y > bench.at.y + BENCH.seat - 0.05, 2);
    expect(where(game).y).toBeGreaterThan(bench.at.y + BENCH.seat - 0.05);
  });

  it('stands four steps up, with steps all round it on the sidewalk', () => {
    const [terrace] = coralHeightsDefinition.terraces!;
    const lift = terrace!.steps * TERRACE.rise;
    expect(terrace!.steps).toBe(4);
    const plaza = city.solids.find(
      ({ kind, box }) => kind === 'plaza' && Math.abs(box.center.x - fountain.x) < 1 && Math.abs(box.center.z - fountain.z) < 2 * coralHeights.grid.tileSize,
    )!;
    expect(plaza.box.center.y + plaza.box.halfExtents.y).toBeCloseTo(SURFACE_TOP.plaza + lift);
    // Everything on it stands on the raised ground: the benches, the lawns' palms.
    for (const { at } of city.benches.filter(({ at }) => kindAt(at) !== undefined)) expect(at.y).toBeCloseTo(SURFACE_TOP.plaza + lift);
    const onTerrace = (point: { x: number; z: number }) => {
      const { row, col } = tileAt(coralHeights, point);
      return row >= terrace!.from.row && row < terrace!.to.row && col >= terrace!.from.col && col < terrace!.to.col;
    };
    const palms = city.fixtures.filter(({ kind, position }) => (PALM_KINDS as readonly string[]).includes(kind) && onTerrace(position));
    expect(palms.length).toBeGreaterThan(0);
    for (const { position } of palms) expect(position.y).toBeCloseTo(SURFACE_TOP.park + lift);
    // The steps: three bands round it on each side, each a rise higher than the one outside it.
    const steps = city.solids.filter(({ kind, box }) => kind === 'terrace-steps' && inHeights(box));
    expect(steps.length).toBe(4 * (terrace!.steps - 1));
    const tops = [...new Set(steps.map(({ box }) => +(box.center.y + box.halfExtents.y).toFixed(3)))].sort();
    expect(tops).toEqual([1, 2, 3].map((step) => +(SURFACE_TOP.sidewalk + step * TERRACE.rise).toFixed(3)));
    for (const { box } of steps) expect(kindAt(box.center)).toBe('sidewalk');
  });

  it('the Player walks up the steps from the sidewalk onto it', async () => {
    const [terrace] = coralHeightsDefinition.terraces!;
    const game = await createGame(buildCity(startingIn(coralBay, coralHeightsDefinition, { col: terrace!.from.col + 2.5, row: terrace!.to.row + 0.75 })));
    hold(game, NO_INPUT, 1);
    const edge = tilePoint(coralHeights, 0, terrace!.to.row).z;
    travel(game, NORTH, { ...walking, run: false }, ({ z }) => z < edge - 2, 5);
    expect(where(game).z).toBeLessThan(edge - 2);
    expect(where(game).y).toBeCloseTo(SURFACE_TOP.plaza + terrace!.steps * TERRACE.rise, 1);
  });

  it('a terrace must run along whole tiles, its steps on open ground off the road', () => {
    const district = (terraces: DistrictDefinition['terraces'], rows = ['------', '-oooo-', '-oooo-', '------']): DistrictDefinition => ({
      name: 'Test',
      tileSize: 6,
      rows,
      terraces,
      landmarks: [
        { name: 'start', kind: 'player-start', at: { col: 0.5, row: 0.5 } },
        { name: 'car', kind: 'vehicle-parking', vehicle: 'sedan-sports', at: { col: 0.5, row: 3.5 } },
        { name: 'shore', kind: 'shore', at: { col: 5.5, row: 3.5 } },
      ],
    });
    expect(buildDistrict(district([{ from: { col: 1, row: 1 }, to: { col: 5, row: 3 }, steps: 4 }])).grid.lifts![1]![1]).toBeCloseTo(4 * TERRACE.rise);
    expect(() => buildDistrict(district([{ from: { col: 1.5, row: 1 }, to: { col: 5, row: 3 }, steps: 4 }]))).toThrow(/whole tiles/);
    expect(() => buildDistrict(district([{ from: { col: 0, row: 1 }, to: { col: 5, row: 3 }, steps: 4 }]))).toThrow(/whole tiles/);
    expect(() => buildDistrict(district([{ from: { col: 1, row: 1 }, to: { col: 5, row: 3 }, steps: 40 }]))).toThrow(/steps/);
    expect(() =>
      buildDistrict(district([{ from: { col: 1, row: 1 }, to: { col: 5, row: 3 }, steps: 4 }], ['--..--', '-oooo-', '-oooo-', '------'])),
    ).toThrow(/off the road/);
  });

  it('its fountain is a pool in a granite kerb like the flower beds\', its floor under the plaza, a stone sculpture in the middle', () => {
    const [basin] = city.fountains.filter((box) => inHeights(box));
    const plazaTop = SURFACE_TOP.plaza + coralHeightsDefinition.terraces![0]!.steps * TERRACE.rise;
    expect(basin!.center.y - basin!.halfExtents.y).toBeCloseTo(plazaTop - FOUNTAIN.depth);
    expect(basin!.center.y + basin!.halfExtents.y).toBeCloseTo(plazaTop + FLOWER_BED.height);
    const kerb = city.solids.filter(({ kind, box }) => kind === 'fountain' && inHeights(box));
    expect(kerb.length).toBe(4);
    for (const { box } of kerb) expect(Math.min(box.halfExtents.x, box.halfExtents.z) * 2).toBeCloseTo(FLOWER_BED.kerb);
    const sculpture = city.solids.filter(({ kind, box }) => kind === 'fountain-sculpture' && inHeights(box));
    expect(Math.max(...sculpture.map(({ box }) => box.center.y + box.halfExtents.y)) - plazaTop).toBeGreaterThan(4);
  });

  it('the Player jumps over the fountain\'s kerb and runs about on its floor, round its sculpture', async () => {
    const [basin] = city.fountains.filter((box) => inHeights(box));
    const floor = basin!.center.y - basin!.halfExtents.y;
    const origin = tilePoint(coralHeights, 0, 0);
    const size = coralHeights.grid.tileSize;
    // South of the kerb, a little west of the sculpture, heading north into the pool.
    const x = basin!.center.x - 2.5;
    const south = basin!.center.z + basin!.halfExtents.z;
    const game = await createGame(buildCity(startingIn(coralBay, coralHeightsDefinition, { col: (x - origin.x) / size, row: (south + 1.5 - origin.z) / size })));
    hold(game, NO_INPUT, 1);
    travel(game, NORTH, { ...walking, run: false, jump: true }, ({ z }) => z < south - 1, 3);
    hold(game, NO_INPUT, 1.5);
    expect(where(game).y).toBeCloseTo(floor, 1);
    // Running on through the water, past the sculpture, to the far kerb.
    travel(game, NORTH, walking, () => false, 3);
    const { y, z } = where(game);
    expect(y).toBeCloseTo(floor, 1);
    expect(z).toBeLessThan(basin!.center.z - basin!.halfExtents.z + 1);
  });
});
