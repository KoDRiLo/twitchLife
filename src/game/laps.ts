import type { GroundPoint } from './district';
import { alongTrack, onTrack, type Track } from './speedway';

/**
 * How laps are counted: a lap leads through so many gates across the track, each to be passed in its turn (the first is
 * the line), no further than `beside` metres off the track; one passed by counts as missed from `missed` metres past it.
 */
export const LAPS = { gates: 12, beside: 9, missed: 25 };

/** One lap round. */
export interface Lap {
  /** How long it took (s). */
  time: number;
}

/** Counts someone's laps of `track`: where they are is told it step by step. */
export function createLapCounter(track: Track) {
  const apart = track.length / LAPS.gates;
  /** How many gates they have passed, the line where they started among them; 0 before it. */
  let passed = 0;
  let along = 0;
  let left = 0;
  /** How far past the next gate they were the step before (negative: before it). */
  let before: number | undefined;
  let missed = false;
  let lapStarted = 0;

  const next = () => (passed % LAPS.gates) * apart;

  return {
    /** Moves them to `point` at `now` (s); gives the lap they have just completed, if they have. */
    step(point: GroundPoint, now: number): Lap | undefined {
      ({ along, left } = onTrack(track, point));
      const past = alongTrack(track, next(), along);
      const crossing = before !== undefined && before < 0 && past >= 0 && past - before < apart / 2;
      before = past;
      if (!crossing || Math.abs(left) > track.width / 2 + LAPS.beside) {
        if (passed > 0 && past > LAPS.missed) missed = true;
        return undefined;
      }
      const lap = passed > 0 && passed % LAPS.gates === 0 ? { time: now - lapStarted } : undefined;
      if (passed % LAPS.gates === 0) lapStarted = now;
      passed++;
      missed = false;
      before = alongTrack(track, next(), along);
      return lap;
    },
    /** From the start again: no gate passed yet. */
    reset() {
      passed = 0;
      before = undefined;
      missed = false;
    },
    /** The laps done. */
    laps: () => Math.max(0, Math.floor((passed - 1) / LAPS.gates)),
    /** How far they have come from the line (m), all their laps together; negative before the start, behind it. */
    progress: () => (passed === 0 ? alongTrack(track, 0, along) : (passed - 1) * apart + Math.min(apart, Math.max(0, alongTrack(track, ((passed - 1) % LAPS.gates) * apart, along)))),
    /** They have gone by a gate without passing it: nothing counts until they go back to it. */
    missed: () => missed,
    /** Since when the lap they are on runs (s), if they are on one. */
    lapStarted: () => (passed > 0 ? lapStarted : undefined),
    along: () => along,
    left: () => left,
  };
}
