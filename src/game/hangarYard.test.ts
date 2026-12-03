import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity } from './district';
import { pelicanDocks as pelicanDocksDefinition } from './districts/pelicanDocks';
import { createGame, NO_INPUT } from './game';
import { hold, SOUTH, startingIn, tilePoint, travel, walking, where } from './testing';

const city = buildCity(coralBay);
const pelicanDocks = city.districts.find(({ name }) => name === 'Pelican Docks')!;
const { kinds } = pelicanDocks.grid;
/** The row where the Hangar Yard begins, behind its fence. */
const yardRow = kinds.findIndex((row) => row.includes('concrete'));
const fenceZ = tilePoint(pelicanDocks, 0, yardRow).z;
const land = kinds[yardRow]!.filter((kind) => kind !== 'deep-water').length;

describe('The Hangar Yard', () => {
  it('closes off the south of Pelican Docks: big hangars all along it, a concrete yard before them', () => {
    expect(yardRow).toBeGreaterThan(0);
    const hangarRows = kinds.slice(yardRow).filter((row) => row.filter((kind) => kind === 'building').length >= land * 0.8);
    expect(hangarRows.length).toBeGreaterThanOrEqual(4);
    // The yard is the District's southern edge: nothing open lies beyond the hangars.
    expect(kinds.slice(yardRow).every((row) => row.every((kind) => ['concrete', 'gate', 'building', 'deep-water'].includes(kind)))).toBe(true);
    const hangars = city.solids.filter(({ kind }) => kind === 'hangar');
    for (const { box } of hangars) expect(box.center.y + box.halfExtents.y).toBeGreaterThan(12);
  });

  it('a metal fence runs all along it, with gates where the driveways come to it, shut', () => {
    const along = (kind: string) =>
      city.solids
        .filter((solid) => solid.kind === kind && Math.abs(solid.box.center.z - fenceZ) < 0.5)
        .reduce((sum, { box }) => sum + box.halfExtents.x * 2, 0);
    const gates = city.solids.filter(({ kind }) => kind === 'gate');
    expect(gates.length).toBeGreaterThanOrEqual(2);
    // Fence and gates together close the whole width of the land.
    expect(along('metal-fence') + along('gate')).toBeCloseTo(land * pelicanDocks.grid.tileSize, 0);
    for (const { box } of [...gates, ...city.solids.filter(({ kind }) => kind === 'metal-fence')]) {
      expect(box.center.y + box.halfExtents.y).toBeGreaterThan(2.5);
    }
  });

  it('the Player cannot get in: walking and jumping at a shut gate, they stay outside it', async () => {
    const gateCol = kinds[yardRow]!.indexOf('gate');
    const game = await createGame(buildCity(startingIn(coralBay, pelicanDocksDefinition, { col: gateCol + 1, row: yardRow - 1.5 })));
    hold(game, NO_INPUT, 1);
    let furthest = -Infinity;
    travel(game, SOUTH, { ...walking, jump: true }, () => false, 5, ({ z }) => {
      furthest = Math.max(furthest, z);
    });
    expect(furthest).toBeLessThan(fenceZ);
    expect(where(game).z).toBeGreaterThan(fenceZ - 1);
  });
});
