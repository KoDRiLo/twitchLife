import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, WOODEN_FENCE } from './district';
import { FIXTURE_SHAPES } from './fixtures';
import { palmGrove as palmGroveDefinition } from './districts/palmGrove';
import { createGame, NO_INPUT } from './game';
import { EAST, hold, NORTH, startingIn, travel, walking, where } from './testing';

const city = buildCity(coralBay);
const palmGrove = city.districts.find(({ name }) => name === 'Palm Grove')!;
const { kinds, tileSize } = palmGrove.grid;
const west = palmGrove.centre.x - palmGrove.width / 2;
const north = palmGrove.centre.z - palmGrove.depth / 2;
const panels = palmGrove.solids.filter(({ kind }) => kind === 'wooden-fence');
const fences = palmGroveDefinition.woodenFences!;

describe('Cornfields', () => {
  it("fills the City's north end, beyond Palm Grove's streets, from its west edge to the promenade", () => {
    const cornfield = kinds.flatMap((row, r) => row.flatMap((kind, c) => (kind === 'cornfield' ? [{ r, c }] : [])));
    expect(cornfield.length).toBeGreaterThan(20 * 10);
    // Nothing of the City lies north of it, but Flamingo Key, out in the sea to the west.
    expect(north).toBeLessThanOrEqual(Math.min(...city.districts.filter(({ name }) => name !== 'Flamingo Key').map(({ centre, depth }) => centre.z - depth / 2)));
    expect(kinds[0]![0]).toBe('cornfield');
    // Every tile of it inside one of the fences.
    for (const { r, c } of cornfield) {
      expect(fences.some(({ from, to }) => c >= from.col && c < to.col && r >= from.row && r < to.row)).toBe(true);
    }
  });

  it('each is closed in all round by a Wooden Fence too high to jump, with no way through it', () => {
    for (const { from, to } of fences) {
      const [x0, x1, z0, z1] = [west + from.col * tileSize, west + to.col * tileSize, north + from.row * tileSize, north + to.row * tileSize];
      const round = panels.filter(({ box: { center } }) => center.x >= x0 - 0.01 && center.x <= x1 + 0.01 && center.z >= z0 - 0.01 && center.z <= z1 + 0.01);
      const length = round.reduce((sum, { box: { halfExtents: h } }) => sum + 2 * Math.max(h.x, h.z), 0);
      // The whole way round, but for the corners each side shares.
      expect(length).toBeCloseTo(2 * (x1 - x0) + 2 * (z1 - z0) - 4 * WOODEN_FENCE.thickness, 3);
      for (const { box } of round) expect(box.halfExtents.y * 2).toBe(WOODEN_FENCE.height);
    }
  });

  it('no road runs along it: the streets of Palm Grove end in a strip of grass short of the fence', () => {
    const firstStreet = fences[0]!.to.row;
    for (const row of [kinds[firstStreet]!, kinds[firstStreet + 1]!]) expect(row).not.toContain('road');
  });

  it('the Player cannot get in, walking and jumping at the fence', async () => {
    const fence = fences[0]!;
    // On the green between the House Lots, heading north over it to the fence.
    const game = await createGame(buildCity(startingIn(coralBay, palmGroveDefinition, { col: 11, row: fence.to.row + 4 })));
    hold(game, NO_INPUT, 1);
    let furthest = -Infinity;
    travel(game, NORTH, { ...walking, jump: true }, () => false, 5, ({ z }) => {
      furthest = Math.max(furthest, -z);
    });
    const fenceZ = north + fence.to.row * tileSize;
    expect(-furthest).toBeGreaterThan(fenceZ - 0.1);
    // Right up against it.
    expect(-furthest).toBeLessThan(fenceZ + 1);
    expect(where(game).z).toBeGreaterThan(fenceZ - 0.1);
  });

  it('its fence goes on across the promenade and the beach to the water, where a wall of rocks too big to climb runs out into the sea', () => {
    const line = palmGroveDefinition.woodenFenceLines![0]!;
    expect(line.row).toBe(fences[0]!.to.row);
    expect(line.from).toBe(fences[0]!.to.col);
    expect(kinds[line.row - 1]![line.to]).toBe('shallow-water');
    const lineZ = north + line.row * tileSize;
    const rocks = palmGrove.fixtures.filter(({ kind, position }) => kind === 'boulder' && Math.abs(position.z - lineZ) < 2 * tileSize);
    const biggest = Math.max(...rocks.map(({ scale }) => scale));
    expect(FIXTURE_SHAPES.boulder.height * biggest - 0.3 * biggest).toBeGreaterThan(3);
    // Out past the shallows, into deep water.
    expect(Math.max(...rocks.map(({ position }) => position.x))).toBeGreaterThan(west + kinds[0]!.indexOf('deep-water') * tileSize);
  });

  it.each([
    ['along the promenade', 26.5, undefined],
    ['along the beach', 28, undefined],
    ['wading through the shallows', 29.5, 31],
  ])('nobody gets round it to the north %s, walking and jumping', async (_, col, wadeTo) => {
    const row = fences[0]!.to.row + 3;
    const game = await createGame(buildCity(startingIn(coralBay, palmGroveDefinition, { col, row })));
    hold(game, NO_INPUT, 1);
    // Out into the shallows first, if wading.
    if (wadeTo) {
      travel(game, EAST, walking, ({ x }) => x > west + wadeTo * tileSize, 4);
      expect(kinds[Math.floor((where(game).z - north) / tileSize)]![Math.floor((where(game).x - west) / tileSize)]).toBe('shallow-water');
    }
    travel(game, NORTH, { ...walking, jump: true }, () => false, 5);
    const lineZ = north + fences[0]!.to.row * tileSize;
    expect(where(game).z).toBeGreaterThan(lineZ - 0.1);
    expect(game.snapshot().player.movement).not.toBe('drowning');
  });
});
