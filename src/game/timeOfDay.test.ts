import { describe, expect, it } from 'vitest';
import { createGame, NO_INPUT, STEP_SECONDS, type Game } from './game';
import { flatLayout, hold, NORTH, travel, walking } from './testing';
import { clockText, MINUTES_PER_DAY, TIME_OF_DAY } from './timeOfDay';

const STEPS_PER_MINUTE = Math.round(1 / (TIME_OF_DAY.minutesPerSecond * STEP_SECONDS));
const steps = (game: Game, count: number) => {
  for (let i = 0; i < count; i++) game.step(NO_INPUT);
};
/** The same time of day, give or take a sliver of a minute. */
const sameTime = (a: number, b: number) => Math.min(Math.abs(a - b), MINUTES_PER_DAY - Math.abs(a - b)) < 1e-3;

describe('Time of Day', () => {
  it('a new game starts at 18:00', async () => {
    const game = await createGame(flatLayout({}));
    expect(game.snapshot().timeOfDay).toBe(18 * 60);
    expect(clockText(game.snapshot().timeOfDay)).toBe('18:00');
  });

  it('a minute of the day passes with each second of play, 60 steps', async () => {
    const game = await createGame(flatLayout({}));
    steps(game, STEPS_PER_MINUTE);
    expect(game.snapshot().timeOfDay).toBeCloseTo(18 * 60 + 1, 6);
    expect(STEPS_PER_MINUTE).toBe(60);
  });

  it('a whole day goes round in 24 minutes of play, on past midnight', async () => {
    const game = await createGame(flatLayout({}));
    game.setTimeOfDay(23 * 60 + 59);
    steps(game, 2 * STEPS_PER_MINUTE);
    expect(game.snapshot().timeOfDay).toBeCloseTo(1, 6);

    game.setTimeOfDay(18 * 60);
    steps(game, MINUTES_PER_DAY * STEPS_PER_MINUTE);
    expect(sameTime(game.snapshot().timeOfDay, 18 * 60)).toBe(true);
  });

  it('set and frozen, it stays put whatever passes; let go, it runs on', async () => {
    const game = await createGame(flatLayout({}));
    game.setTimeOfDay(2 * 60);
    game.freezeTimeOfDay(true);
    steps(game, 10 * STEPS_PER_MINUTE);
    expect(game.snapshot().timeOfDay).toBe(2 * 60);

    game.freezeTimeOfDay(false);
    steps(game, STEPS_PER_MINUTE);
    expect(game.snapshot().timeOfDay).toBeCloseTo(2 * 60 + 1, 6);
  });

  it('jumps four hours on when the Player Respawns after Death, round past midnight', async () => {
    // On a block 15 m tall, a long enough drop for Death.
    const game = await createGame(
      flatLayout({ start: { x: 0, y: 15, z: 0 }, solids: [{ center: { x: 0, y: 7.5, z: 0 }, halfExtents: { x: 4, y: 7.5, z: 2 } }] }),
    );
    game.setTimeOfDay(22 * 60);
    hold(game, NO_INPUT, 0.5);
    travel(game, NORTH, walking, ({ z }) => z < -3, 3);
    let before = game.snapshot().timeOfDay;
    for (let i = 0; i < 10 * STEPS_PER_MINUTE; i++) {
      game.step(NO_INPUT);
      if (game.drainEvents().some((event) => event.type === 'respawn' && event.subject === 'player')) break;
      before = game.snapshot().timeOfDay;
    }
    expect(game.snapshot().player.dead).toBe(false);
    const after = game.snapshot().timeOfDay;
    expect(sameTime(after, (before + 4 * 60 + 1 / STEPS_PER_MINUTE) % MINUTES_PER_DAY)).toBe(true);
    expect(after).toBeLessThan(3 * 60);
  });

  it('shows on the clock in 24 hours, hours and minutes, with leading noughts', () => {
    expect(clockText(5 * 60 + 7.9)).toBe('05:07');
    expect(clockText(0)).toBe('00:00');
    expect(clockText(23 * 60 + 59.99)).toBe('23:59');
    expect(clockText(21 * 60 + 40)).toBe('21:40');
  });
});
