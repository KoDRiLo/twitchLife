import { describe, expect, it } from 'vitest';
import { buildDistrict, playerStart, vehicleParkings, type DistrictDefinition } from './district';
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
    { name: 'parking', kind: 'vehicle-parking', vehicle: 'sedan-sports', at: { col: 3.5, row: 3.5 } },
    { name: 'shore', kind: 'shore', at: { col: 5.5, row: 0.5 } },
  ],
};

/** Who is parked where in `layout`. */
const vehiclesIn = (layout: ReturnType<typeof buildDistrict>) =>
  vehicleParkings(layout).map(({ name, vehicle, heading }) => ({ name, vehicle, heading }));

const withRows = (rows: string[]): DistrictDefinition => ({ ...tiny, rows });
const withLandmarks = (landmarks: DistrictDefinition['landmarks']): DistrictDefinition => ({
  ...tiny,
  landmarks,
});

describe('District', () => {
  it('Ocean Strip builds, and the Player starts on its player-start Landmark', async () => {
    const layout = buildDistrict(oceanStrip);
    const start = playerStart(layout);

    const game = await createGame(layout);
    hold(game, NO_INPUT, 0.5);

    const { position, onGround } = game.snapshot().player;
    expect(onGround).toBe(true);
    expect(position.x).toBeCloseTo(start.position.x, 1);
    expect(position.z).toBeCloseTo(start.position.z, 1);
    expect(position.y).toBeCloseTo(start.position.y, 1);
  });

  it('exposes the tile grid, so scenery can be placed by tile', () => {
    const { grid } = buildDistrict(tiny);
    expect(grid.columns).toBe(8);
    expect(grid.rows).toBe(5);
    expect(grid.tileSize).toBe(4);
    expect(grid.kinds[1]![1]).toBe('building');
    expect(grid.kinds[3]![0]).toBe('road');
    expect(grid.kinds[0]![7]).toBe('deep-water');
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

  it('rejects a breakable-prop Landmark that does not say which prop stands there, and a prop on any other', () => {
    const add = (landmark: DistrictDefinition['landmarks'][number]) => withLandmarks([...tiny.landmarks, landmark]);
    const at = tiny.landmarks[0]!.at;
    expect(() => buildDistrict(add({ name: 'box', kind: 'breakable-prop', at }))).toThrow(/Landmark "box"/);
    expect(() => buildDistrict(add({ name: 'pier', kind: 'place', prop: 'crate', at }))).toThrow(/Landmark "pier"/);
    expect(buildDistrict(add({ name: 'box', kind: 'breakable-prop', prop: 'crate', at })).landmarks).toContainEqual(
      expect.objectContaining({ name: 'box', prop: 'crate' }),
    );
  });

  it('parks a named Vehicle on each vehicle-parking Landmark, facing the way it says (north if it does not)', () => {
    const add = (landmark: DistrictDefinition['landmarks'][number]) => withLandmarks([...tiny.landmarks, landmark]);
    const at = { col: 2.5, row: 3.5 };
    const layout = buildDistrict(add({ name: 'van', kind: 'vehicle-parking', vehicle: 'van', facing: 'west', at }));
    expect(vehiclesIn(layout)).toEqual([
      { name: 'parking', vehicle: 'sedan-sports', heading: 0 },
      { name: 'van', vehicle: 'van', heading: Math.PI / 2 },
    ]);
    expect(() => buildDistrict(add({ name: 'nothing', kind: 'vehicle-parking', at }))).toThrow(/Landmark "nothing"/);
    expect(() => buildDistrict(add({ name: 'pier', kind: 'place', vehicle: 'van', at }))).toThrow(/Landmark "pier"/);
    expect(() => buildDistrict(add({ name: 'pier', kind: 'place', facing: 'east', at }))).toThrow(/Landmark "pier"/);
  });

  it('rejects a Landmark outside the District, in the water or inside a building', () => {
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
    // Start on the road right below the building (columns 1-2, rows 1-2) and run north into its south face.
    const layout = buildDistrict(
      withLandmarks(tiny.landmarks.map((l) => (l.kind === 'player-start' ? { ...l, at: { col: 1.5, row: 3.5 } } : l))),
    );
    const game = await createGame(layout);
    hold(game, NO_INPUT, 0.3);
    const startZ = game.snapshot().player.position.z;

    hold(game, { ...NO_INPUT, move: { x: 0, z: 1 }, run: true }, 2);

    const buildingSouthFace = -layout.depth / 2 + 3 * tiny.tileSize;
    const { z } = game.snapshot().player.position;
    expect(z).toBeLessThan(startZ - 1); // it did run north
    expect(z).toBeGreaterThan(buildingSouthFace);
    expect(z).toBeLessThan(buildingSouthFace + 0.6); // stopped right at the wall
  });

  it('the Player can wade into shallow water and walk back out onto the beach', async () => {
    const shore: DistrictDefinition = {
      ...tiny,
      rows: ['---ss~~W', '---ss~~W', '---ss~~W'],
      landmarks: [
        { name: 'start', kind: 'player-start', at: { col: 4.5, row: 1.5 } },
        { name: 'parking', kind: 'vehicle-parking', vehicle: 'sedan-sports', at: { col: 0.5, row: 1.5 } },
        { name: 'shore', kind: 'shore', at: { col: 3.5, row: 1.5 } },
      ],
    };
    const layout = buildDistrict(shore);
    const game = await createGame(layout);
    hold(game, NO_INPUT, 0.3);
    const beachX = game.snapshot().player.position.x;

    // Yaw -90° looks east (+X), towards the sea.
    game.step({ ...NO_INPUT, look: { yaw: -Math.PI / 2, pitch: 0 } });
    hold(game, { ...NO_INPUT, move: { x: 0, z: 1 } }, 1.5);
    const wading = game.snapshot().player.position;
    expect(wading.x).toBeGreaterThan(beachX + 3);
    expect(wading.y).toBeLessThan(0);

    hold(game, { ...NO_INPUT, move: { x: 0, z: -1 } }, 2.5);
    const back = game.snapshot().player.position;
    expect(back.x).toBeLessThan(beachX);
    expect(back.y).toBeCloseTo(0, 1);
  });

  it('rejects a second player-start Landmark', () => {
    expect(() =>
      buildDistrict(withLandmarks([...tiny.landmarks, { name: 'start-2', kind: 'player-start', at: { col: 0.5, row: 4.5 } }])),
    ).toThrow(/has more than one "player-start" Landmark/);
  });

  it('rejects a non-positive tile size and an empty tile grid', () => {
    expect(() => buildDistrict({ ...tiny, tileSize: 0 })).toThrow(/tile size must be positive/);
    expect(() => buildDistrict(withRows([]))).toThrow(/has no tiles/);
    expect(() => buildDistrict(withRows(['']))).toThrow(/has no tiles/);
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
