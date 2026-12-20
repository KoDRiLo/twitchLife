import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLiveRadio } from './liveRadio';
import { RADIO_OFF, STATIONS, turnedDial } from './stations';

describe('the dial', () => {
  it('goes round every Station and off, and back the same way', () => {
    const on: string[] = [RADIO_OFF];
    for (let i = 0; i <= STATIONS.length; i++) on.push(turnedDial(on.at(-1)!, 1));
    expect(on).toEqual([RADIO_OFF, ...STATIONS.map(({ id }) => id), RADIO_OFF]);
    for (let i = 1; i < on.length; i++) expect(turnedDial(on[i]!, -1)).toBe(on[i - 1]);
  });
});

describe('the live Radio', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  class FakePlayer extends EventTarget {
    src = '';
    volume = 1;
    pause = vi.fn();
    load = vi.fn();
    play = () => Promise.resolve();
    removeAttribute() {
      this.src = '';
    }
  }
  const start = () => {
    const players: FakePlayer[] = [];
    const radio = createLiveRadio(() => {
      players.push(new FakePlayer());
      return players.at(-1) as unknown as HTMLAudioElement;
    });
    return { players, radio };
  };

  it('connects only to the Station the dial comes to rest at', () => {
    const { players, radio } = start();
    radio.tune('one', 0.5);
    vi.advanceTimersByTime(100);
    radio.tune('two', 0.5);
    vi.advanceTimersByTime(1000);
    expect(players.map(({ src }) => src)).toEqual(['two']);
    expect(radio.signal()).toBe('tuning');
    players[0]!.dispatchEvent(new Event('playing'));
    expect(radio.signal()).toBe('playing');
  });

  it('follows the volume, and lets go of the stream once switched off', () => {
    const { players, radio } = start();
    radio.tune('one', 0.5);
    vi.advanceTimersByTime(1000);
    radio.tune('one', 0.2);
    expect(players[0]!.volume).toBe(0.2);
    radio.tune(undefined, 0);
    expect(players[0]!.src).toBe('');
    expect(radio.signal()).toBe('off');
    vi.advanceTimersByTime(60_000);
    expect(players).toHaveLength(1);
  });

  it('tells that a stream is lost, or never comes, and tries again', () => {
    const { players, radio } = start();
    radio.tune('one', 0.5);
    vi.advanceTimersByTime(1000);
    players[0]!.dispatchEvent(new Event('error'));
    expect(radio.signal()).toBe('lost');
    vi.advanceTimersByTime(4000);
    expect(players).toHaveLength(2);
    vi.advanceTimersByTime(12_000);
    expect(players[1]!.src).toBe('');
    vi.advanceTimersByTime(4000);
    players[2]!.dispatchEvent(new Event('playing'));
    expect(radio.signal()).toBe('playing');
  });
});
