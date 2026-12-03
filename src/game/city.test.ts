import { describe, expect, it } from 'vitest';
import { buildCity, type CityDefinition, type DistrictDefinition } from './district';
import { createGame, NO_INPUT, type Game } from './game';
import { hold } from './testing';

/** Looks towards `yaw` (0 north, +90° west) and runs that way for `seconds`. */
function run(game: Game, yaw: number, seconds: number) {
  game.step({ ...NO_INPUT, look: { yaw: yaw - game.snapshot().look.yaw, pitch: 0 } });
  hold(game, { ...NO_INPUT, move: { x: 0, z: 1 }, run: true }, seconds);
}

/** Two small Districts, one north of the other: the south one has the start, the parked car and a shore. */
const south: DistrictDefinition = {
  name: 'South',
  tileSize: 4,
  rows: ['........', '-----ssW', '.......W', '-----ssW', '........'],
  landmarks: [
    { name: 'start', kind: 'player-start', at: { col: 0.5, row: 2.5 } },
    { name: 'parking', kind: 'vehicle-parking', vehicle: 'sedan-sports', at: { col: 3.5, row: 2.5 } },
    { name: 'south-shore', kind: 'shore', at: { col: 5.5, row: 1.5 } },
  ],
};
const north: DistrictDefinition = {
  name: 'North',
  tileSize: 4,
  rows: ['........', '-----ssW', '.......W', '-----ssW', '........'],
  landmarks: [{ name: 'north-shore', kind: 'shore', at: { col: 5.5, row: 1.5 } }],
};
/** North sits right on top of South: their shared edge is at z = -10. */
const twoDistricts = (northern = north): CityDefinition => ({
  name: 'Test City',
  districts: [
    { district: south, centre: { x: 0, z: 0 } },
    { district: northern, centre: { x: 0, z: -20 } },
  ],
});
const northWith = (landmarks: DistrictDefinition['landmarks']) => twoDistricts({ ...north, landmarks });

describe('City', () => {
  it('builds its Districts together, each moved to its place', () => {
    const city = buildCity(twoDistricts());
    expect(city.districts.map(({ name }) => name)).toEqual(['South', 'North']);
    const shore = city.landmarks.find(({ name }) => name === 'north-shore')!;
    expect(shore.position.z).toBeCloseTo(-20 - 10 + 1.5 * 4);
    expect(city.bounds).toEqual({ west: -16, east: 16, north: -30, south: 10 });
  });

  it('has one player-start in all the City, and Landmark names unique across it', () => {
    const second = { name: 'start-2', kind: 'player-start' as const, at: { col: 0.5, row: 2.5 } };
    expect(() => buildCity(northWith([...north.landmarks, second]))).toThrow(
      /District "North": Landmark "start-2": the City may have only one "player-start"/,
    );
    const twin = { name: 'south-shore', kind: 'shore' as const, at: { col: 5.5, row: 3.5 } };
    expect(() => buildCity(northWith([...north.landmarks, twin]))).toThrow(
      /District "North": Landmark name "south-shore" is already used in District "South"/,
    );
  });

  it('needs a shore in every District, but a parked Vehicle only somewhere in the City', () => {
    expect(() => buildCity(northWith([]))).toThrow(/District "North": needs a "shore" Landmark/);
    expect(() => buildCity(twoDistricts())).not.toThrow();
  });

  it('the Player walks from one District into the next, with no wall between them', async () => {
    const game = await createGame(buildCity(twoDistricts()));
    hold(game, NO_INPUT, 0.3);
    run(game, 0, 3);
    expect(game.snapshot().player.position.z).toBeLessThan(-12); // past the shared edge at z = -10
  });

  it('the Player cannot leave the City over its outer edge, from any District', async () => {
    const game = await createGame(buildCity(twoDistricts()));
    hold(game, NO_INPUT, 0.3);
    run(game, 0, 6); // north, through South and North, to the City's northern edge
    expect(game.snapshot().player.position.z).toBeGreaterThan(-30);
    run(game, Math.PI / 2, 4); // west, in North
    expect(game.snapshot().player.position.x).toBeGreaterThan(-16);
  });

  it('rejects Districts that overlap', () => {
    const city = twoDistricts();
    city.districts[1]!.centre = { x: 0, z: -15 };
    expect(() => buildCity(city)).toThrow(/Districts "South" and "North" overlap/);
  });
});
