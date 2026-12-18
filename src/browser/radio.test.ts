import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCarRadio } from './radio';

/** Just enough of an AudioContext, with a clock moved by hand, to see when notes are scheduled and whether they are heard. */
function fakeContext() {
  const sources: { type?: string; at: number; output: FakeNode }[] = [];
  class FakeParam {
    value = 1;
    setValueAtTime() {}
    linearRampToValueAtTime() {}
    exponentialRampToValueAtTime() {}
    setTargetAtTime(value: number) {
      this.value = value;
    }
  }
  class FakeNode {
    gain = new FakeParam();
    frequency = new FakeParam();
    detune = new FakeParam();
    Q = new FakeParam();
    type?: string;
    output?: FakeNode;
    connect(to: FakeNode) {
      this.output = to;
    }
    disconnect() {}
    start(at: number) {
      sources.push({ type: this.type, at, output: this });
    }
    stop() {}
  }
  const node = () => new FakeNode();
  const context = {
    currentTime: 0,
    sampleRate: 100,
    createGain: node,
    createOscillator: node,
    createBufferSource: node,
    createBiquadFilter: node,
    createBuffer: (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
  };
  const heard = (from: FakeNode) => {
    for (let at: FakeNode | undefined = from; at; at = at.output) if (at.gain.value === 0) return false;
    return true;
  };
  return {
    context,
    out: node(),
    /** When each of the arpeggio's notes (one every other step) sounds. */
    arp: () => sources.filter(({ type }) => type === 'triangle').map(({ at }) => at),
    /** When each chord's notes begin, of those still heard. */
    chords: () => [...new Set(sources.filter((s) => s.type === 'sawtooth' && chordVoices(s.at) >= 6 && heard(s.output)).map(({ at }) => at))],
  };
  function chordVoices(at: number) {
    return sources.filter((s) => s.type === 'sawtooth' && s.at === at).length;
  }
}

const NOTE_SECONDS = 60 / 108 / 2;

describe('the Radio', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const start = () => {
    const fake = fakeContext();
    const radio = createCarRadio(fake.context as unknown as AudioContext, fake.out as unknown as AudioNode);
    /** Lets `seconds` go by, the context's clock with them unless it is suspended. */
    const pass = (seconds: number, suspended = false) => {
      for (let i = 0; i < Math.round(seconds / 0.05); i++) {
        if (!suspended) fake.context.currentTime += 0.05;
        vi.advanceTimersByTime(50);
      }
    };
    return { ...fake, radio, pass };
  };

  it('keeps its beat over a pause', () => {
    const { radio, pass, arp, chords } = start();
    radio.setPlaying(true);
    pass(1);
    radio.setPlaying(false);
    pass(3, true);
    radio.setPlaying(true);
    pass(3);
    const times = arp();
    expect(times.length).toBeGreaterThan(10);
    for (let i = 1; i < times.length; i++) expect(times[i]! - times[i - 1]!).toBeCloseTo(NOTE_SECONDS, 5);
    expect(chords()[0]).toBeCloseTo(0.05, 5);
  });

  it('begins with the chord when the Player gets back in, the old one silenced', () => {
    const { context, radio, pass, chords } = start();
    radio.setPlaying(true);
    pass(1);
    radio.setPlaying(false);
    pass(1);
    const back = context.currentTime;
    radio.setPlaying(true);
    expect(chords()).toHaveLength(1);
    expect(chords()[0]).toBeCloseTo(back + 0.05, 5);
  });
});
