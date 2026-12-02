import { NO_INPUT, STEP_SECONDS, type Game, type GameEvent, type GameSnapshot, type InputFrame } from '../game/game';

/** Longest real-time gap simulated in one frame; longer stalls (tab switch, breakpoint) are dropped. */
const MAX_FRAME_SECONDS = 0.25;

export interface FrameView {
  previous: GameSnapshot;
  current: GameSnapshot;
  /** 0..1: how far real time has moved from `previous` towards `current`. */
  alpha: number;
}

export interface LoopOptions {
  readInput(): InputFrame;
  render(view: FrameView): void;
  onEvents(events: GameEvent[]): void;
}

export interface Loop {
  readonly paused: boolean;
  pause(): void;
  resume(): void;
  /** Advances exactly one simulation step. Only allowed while paused, so it never races the frame loop. */
  stepOnce(input?: InputFrame): void;
}

export function startLoop(game: Game, options: LoopOptions): Loop {
  let previous = game.snapshot();
  let current = previous;
  let accumulator = 0;
  let paused = false;
  let lastTime: number | undefined;

  const advance = (input: InputFrame) => {
    previous = current;
    game.step(input);
    current = game.snapshot();
    const events = game.drainEvents();
    if (events.length > 0) options.onEvents(events);
  };

  const frame = (now: number) => {
    const elapsed = lastTime === undefined ? 0 : (now - lastTime) / 1000;
    lastTime = now;

    if (!paused) {
      accumulator += Math.min(elapsed, MAX_FRAME_SECONDS);
      while (accumulator >= STEP_SECONDS) {
        advance(options.readInput());
        accumulator -= STEP_SECONDS;
      }
    }

    options.render({ previous, current, alpha: paused ? 1 : accumulator / STEP_SECONDS });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  return {
    get paused() {
      return paused;
    },
    pause() {
      paused = true;
      accumulator = 0;
    },
    resume() {
      paused = false;
    },
    stepOnce(input = NO_INPUT) {
      if (!paused) throw new Error('Pause the loop before stepping it manually');
      advance(input);
    },
  };
}
