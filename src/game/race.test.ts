import { describe, expect, it } from 'vitest';
import { angleBetween } from './angles';
import { coralBay } from './coralBay';
import { buildCity } from './district';
import { flamingoKey } from './districts/flamingoKey';
import { sunsetHills } from './districts/sunsetHills';
import { createGame, NO_INPUT, RACE, RIVALS, type Game, type InputFrame } from './game';
import { racingLine, RIVAL_DRIVING } from './race';
import { alongTrack, besideTrack, onTrack } from './speedway';
import { driving, hold, startingIn } from './testing';
import { steerLock } from './vehicle';

/** The line, and the Player's box on the grid: the last one, in tiles. */
const PLAYERS_BOX = { col: 60 + 51 / 6, row: 19.5 - 3.4 / 6 };
const city = buildCity(
  startingIn(coralBay, flamingoKey, { col: PLAYERS_BOX.col, row: PLAYERS_BOX.row - 0.4 }, [{ name: 'test-car', kind: 'vehicle-parking', vehicle: 'race-gt', facing: 'west', at: PLAYERS_BOX }]),
);
const { track, grid } = city.speedway!;

const race = (game: Game) => game.snapshot().race!;
const car = (game: Game) => game.snapshot().vehicles.find(({ id }) => id === 'test-car')!;

/** The game with the Player at the wheel of a GT racer in their box on the grid. */
async function onTheGrid() {
  const game = await createGame(city);
  game.setTrafficAppearing(false);
  hold(game, NO_INPUT, 0.3);
  game.step({ ...NO_INPUT, interact: true });
  for (let tick = 0; tick < 120 && game.snapshot().player.mode !== 'in-vehicle'; tick++) game.step(NO_INPUT);
  expect(game.snapshot().player.vehicle).toBe('test-car');
  return game;
}

/** Steps `game` until the Race is in `phase`, for `seconds` at most. */
function until(game: Game, phase: string, seconds: number, input: (game: Game) => InputFrame = () => NO_INPUT) {
  for (let tick = 0; tick < seconds * 60 && race(game).phase !== phase; tick++) game.step(input(game));
  expect(race(game).phase).toBe(phase);
}

/** Drives the Player's car round the track, about as quick as the Rivals. */
function racer() {
  const line = racingLine(track, RIVAL_DRIVING);
  return (game: Game): InputFrame => {
    const { position, heading, speed } = car(game);
    const { along } = onTrack(track, position);
    const reach = Math.min(24, Math.max(6, speed * 0.42 + 4));
    const to = besideTrack(track, along + reach, line.left(along + reach));
    const off = angleBetween(heading, Math.atan2(position.x - to.x, position.z - to.z));
    const steer = Math.max(-1, Math.min(1, Math.atan2(5.4 * Math.sin(off), reach) / steerLock(speed)));
    const want = line.speed(along + 2) * 0.97;
    return { ...NO_INPUT, move: { x: -steer, z: want > speed + 0.5 ? 1 : want < speed - 1.5 ? -1 : 0 } };
  };
}

describe('The Race', () => {
  it('waits for the Player: far off there are no Rivals; near the Speedway they stand on the grid, every place but the last', async () => {
    const far = await createGame(buildCity(coralBay));
    hold(far, NO_INPUT, 0.2);
    expect(far.snapshot().race?.rivals ?? []).toHaveLength(0);

    const game = await onTheGrid();
    const { rivals, phase, standings } = race(game);
    expect(phase === 'grid' || phase === 'lights').toBe(true);
    expect(standings).toHaveLength(0);
    expect(rivals).toHaveLength(RIVALS.length);
    rivals.forEach(({ position, condition }, i) => {
      expect(Math.hypot(position.x - grid[i]!.x, position.z - grid[i]!.z)).toBeLessThan(0.5);
      expect(condition).toBe('whole');
    });
  });

  it('standing in the box brings on the lights, one by one; moving off before they go out is a false start, and the Rivals stay', async () => {
    const game = await onTheGrid();
    until(game, 'lights', 4);
    const seen = new Set<number>();
    for (let tick = 0; tick < 60 * 3.5; tick++) {
      game.step(NO_INPUT);
      seen.add(race(game).lamps);
    }
    expect([...seen]).toEqual([0, 1, 2, 3]);
    until(game, 'grid', 3, () => driving);
    expect(race(game).called).toBe('false-start');
    for (const [i, { position }] of race(game).rivals.entries()) expect(Math.hypot(position.x - grid[i]!.x, position.z - grid[i]!.z)).toBeLessThan(0.5);
  });

  it('getting out of the Vehicle, the Player gives up after a while; the Rivals race on', async () => {
    const game = await onTheGrid();
    until(game, 'racing', 12);
    expect(race(game).taking).toBe(true);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, RACE.quit + 2.5);
    expect(race(game).taking).toBe(false);
    expect(race(game).called).toBe('given-up');
    expect(race(game).rivals.some(({ speed }) => speed > 10)).toBe(true);
  });

  it('is three laps: everyone keeps to the track, the finishers come in one by one with their times, and the Rivals go back to the grid', async () => {
    const game = await onTheGrid();
    until(game, 'racing', 12);
    const drive = racer();
    let furthest = 0;
    for (let tick = 0; tick < 60 * 190 && !race(game).showing; tick++) {
      game.step(drive(game));
      for (const { position } of race(game).rivals) furthest = Math.max(furthest, Math.abs(onTrack(track, position).left));
    }
    const { showing, standings, best, rivals } = race(game);
    expect(showing).toBe(true);
    expect(furthest).toBeLessThan(12);
    for (const { condition } of rivals) expect(condition).toBe('whole');
    expect(standings).toHaveLength(RIVALS.length + 1);
    const player = standings.find(({ rival }) => rival === undefined)!;
    expect(player.laps).toBe(RACE.laps);
    expect(player.time).toBeGreaterThan(100);
    expect(best).toBeLessThan(player.time! / RACE.laps + 1);
    const times = standings.flatMap(({ time }) => (time === undefined ? [] : [time]));
    expect(times).toEqual([...times].sort((a, b) => a - b));
    // The Player drives on a little and stands aside; the Rivals line up again.
    hold(game, { ...NO_INPUT, handbrake: true }, 3);
    until(game, 'grid', RACE.back + 5, () => ({ ...NO_INPUT, handbrake: true }));
    expect(race(game).rivals).toHaveLength(RIVALS.length);
    for (const { position } of race(game).rivals) expect(Math.abs(alongTrack(track, 0, onTrack(track, position).along))).toBeLessThan(60);
  }, 120_000);
});

describe('The Sunset Bridge', () => {
  it('carries the street before the Mansion on to Flamingo Key, 8 m up in the middle, under two pylons', async () => {
    const bay = buildCity(startingIn(coralBay, sunsetHills, { col: 2, row: 18.9 }, [{ name: 'test-car', kind: 'vehicle-parking', vehicle: 'sedan', facing: 'west', at: { col: 2, row: 18.5 } }]));
    const game = await createGame(bay);
    game.setTrafficAppearing(false);
    hold(game, NO_INPUT, 0.5);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.vehicle).toBe('test-car');
    let highest = 0;
    for (let tick = 0; tick < 60 * 35 && car(game).position.x > -455; tick++) {
      const { heading, position } = car(game);
      highest = Math.max(highest, position.y);
      // Straight on west, along the middle of its lane.
      const off = heading - Math.PI / 2 - (position.z + 663) * 0.03;
      game.step({ ...driving, move: { x: Math.max(-1, Math.min(1, off * 4)), z: 1 } });
    }
    expect(car(game).position.x).toBeLessThan(-454);
    expect(highest).toBeGreaterThan(8.3);
    expect(bay.pylons.filter(({ z }) => z < 0)).toHaveLength(2);
  });
});
