/**
 * Plays a Station live from its stream, through an <audio> element of its own: most Stations do not let a page work on
 * their sound (no CORS), so it cannot go through the mixer, and its volume is set here.
 */

/** How a Station comes in: being tuned in to (or waiting for more of it), heard, or not to be had for now. */
export type Signal = 'off' | 'tuning' | 'playing' | 'lost';

/** It connects once the dial has stood still this long (ms), not to every Station it is turned past. */
const SETTLE = 300;
/** It gives up on a stream silent for this long (ms), and tries again this long after losing one. */
const PATIENCE = 12_000;
const RETRY = 4_000;

export function createLiveRadio(createPlayer: () => HTMLAudioElement = () => new Audio()) {
  let stream: string | undefined;
  let volume = 0;
  let signal: Signal = 'off';
  let player: HTMLAudioElement | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const after = (ms: number, then: () => void) => {
    clearTimeout(timer);
    timer = setTimeout(then, ms);
  };
  /** Lets go of the stream, so that it no longer loads. */
  const hangUp = () => {
    clearTimeout(timer);
    const old = player;
    player = undefined;
    if (!old) return;
    old.pause();
    old.removeAttribute('src');
    old.load();
  };
  const connect = () => {
    if (!stream) return;
    const mine = createPlayer();
    player = mine;
    const lose = () => {
      if (player !== mine) return;
      hangUp();
      signal = 'lost';
      after(RETRY, connect);
    };
    mine.addEventListener('playing', () => {
      if (player !== mine) return;
      clearTimeout(timer);
      signal = 'playing';
    });
    mine.addEventListener('waiting', () => {
      if (player !== mine || signal !== 'playing') return;
      signal = 'tuning';
      after(PATIENCE, lose);
    });
    mine.addEventListener('error', lose);
    mine.addEventListener('ended', lose);
    mine.volume = volume;
    mine.src = stream;
    after(PATIENCE, lose);
    mine.play().catch(lose);
  };

  return {
    /** Plays `next` (nothing, if undefined) at `loudness` (0..1); called at every frame. */
    tune(next: string | undefined, loudness: number) {
      volume = Math.min(1, Math.max(0, loudness));
      if (player && player.volume !== volume) player.volume = volume;
      if (next === stream) return;
      stream = next;
      hangUp();
      signal = next ? 'tuning' : 'off';
      if (next) after(SETTLE, connect);
    },
    signal: () => signal,
  };
}
