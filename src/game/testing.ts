import { STEP_SECONDS, type Game, type InputFrame } from './game';

/** Steps `game` with the same input for (about) `seconds` of simulated time. */
export function hold(game: Game, input: InputFrame, seconds: number) {
  const ticks = Math.round(seconds / STEP_SECONDS);
  for (let i = 0; i < ticks; i++) game.step(input);
}
