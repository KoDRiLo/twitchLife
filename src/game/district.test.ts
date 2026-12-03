import { describe, expect, it } from 'vitest';
import { buildDistrict, type DistrictDefinition } from './district';
import { oceanStrip } from './districts/oceanStrip';
import { createGame, NO_INPUT } from './game';
import { hold } from './testing';

/** A small valid District: road with sidewalks, one building, beach and sea on the east. */
const tiny: DistrictDefinition = {
  name: 'Tiny',
  tileSize: 4,
  rows: [
    '-----ssW', //
    '-55--ssW',
    '-55--ssW',
    '.......W',
    '-----ssW',
  ],
  landmarks: [
    { name: 'start', kind: 'player-start', at: { col: 0.5, row: 3.5 } },
    { name: 'parking', kind: 'vehicle-parking', at: { col: 3.5, row: 3.5 } },
    { name: 'shore', kind: 'shore', at: { col: 5.5, row: 0.5 } },
  ],
};

const withRows = (rows: string[]): DistrictDefinition => ({ ...tiny, rows });
const withLandmarks = (landmarks: DistrictDefinition['landmarks']): DistrictDefinition => ({
  ...tiny,
  landmarks,
});

describe('District', () => {
  it('Ocean Strip builds, and the Player starts on its player-start Landmark', async () => {
    const layout = buildDistrict(oceanStrip);
    const start = layout.landmarks.find((landmark) => landmark.kind === 'player-start');
    expect(start).toBeDefined();

    const game = await createGame(layout);
    hold(game, NO_INPUT, 0.5);

    const { position, onGround } = game.snapshot().player;
    expect(onGround).toBe(true);
    expect(position.x).toBeCloseTo(start!.position.x, 1);
    expect(position.z).toBeCloseTo(start!.position.z, 1);
    expect(position.y).toBeCloseTo(start!.position.y, 1);
  });

  it('Ocean Strip names its places: pier, beach hotel and park', () => {
    const names = buildDistrict(oceanStrip).landmarks.map((landmark) => landmark.name);
    expect(names).toEqual(expect.arrayContaining(['pier', 'beach-hotel', 'park']));
  });

  it('rejects an unknown tile and says where it is', () => {
    expect(() => buildDistrict(withRows(['-----ssW', '-55--sXW', '-55--ssW', '.......W', '-----ssW']))).toThrow(
      /unknown tile "X" at row 1, column 6/,
    );
  });

  it('rejects rows of different lengths', () => {
    expect(() => buildDistrict(withRows(['-----ssW', '-55--ss', '-55--ssW', '.......W', '-----ssW']))).toThrow(
      /row 1 has 7 tiles, expected 8/,
    );
  });

  it('rejects a District without a required Landmark', () => {
    expect(() => buildDistrict(withLandmarks(tiny.landmarks.filter((l) => l.kind !== 'shore')))).toThrow(
      /needs a "shore" Landmark/,
    );
  });

  it('rejects a Landmark outside the map, in the water or inside a building', () => {
    const at = (col: number, row: number) =>
      withLandmarks([...tiny.landmarks, { name: 'odd', kind: 'place', at: { col, row } }]);

    expect(() => buildDistrict(at(20, 1))).toThrow(/Landmark "odd" is outside the District/);
    expect(() => buildDistrict(at(7.5, 2))).toThrow(/Landmark "odd" is in the water/);
    expect(() => buildDistrict(at(1.5, 1.5))).toThrow(/Landmark "odd" is inside a building/);
  });

  it('rejects two Landmarks with the same name', () => {
    expect(() =>
      buildDistrict(withLandmarks([...tiny.landmarks, { ...tiny.landmarks[1]!, kind: 'place' }])),
    ).toThrow(/Landmark name "parking" is used twice/);
  });

  it('the Player cannot walk through a building', async () => {
    const game = await createGame(buildDistrict(tiny));
    hold(game, NO_INPUT, 0.3);

    // From the start (col 0.5, row 3.5) look north (towards -Z) at the building's column and walk.
    game.step({ ...NO_INPUT, look: { yaw: 0, pitch: 0 } });
    hold(game, { ...NO_INPUT, move: { x: 0.3, z: 1 }, run: true }, 3);

    const buildings = buildDistrict(tiny).solids.filter((solid) => solid.kind === 'building');
    const { position } = game.snapshot().player;
    const inside = buildings.some(
      ({ box }) =>
        Math.abs(position.x - box.center.x) < box.halfExtents.x &&
        Math.abs(position.z - box.center.z) < box.halfExtents.z,
    );
    expect(buildings.length).toBeGreaterThan(0);
    expect(position.z).toBeLessThan(buildDistrict(tiny).landmarks[0]!.position.z - 2); // it did walk north
    expect(inside).toBe(false);
  });

  it('the Player cannot leave the District over its edge', async () => {
    const layout = buildDistrict(tiny);
    const game = await createGame(layout);
    hold(game, NO_INPUT, 0.3);

    // Start is on the west edge; turn to face west (+90° yaw looks towards -X) and run.
    game.step({ ...NO_INPUT, look: { yaw: Math.PI / 2, pitch: 0 } });
    hold(game, { ...NO_INPUT, move: { x: 0, z: 1 }, run: true }, 3);

    expect(game.snapshot().player.position.x).toBeGreaterThan(-layout.width / 2);
  });
});
