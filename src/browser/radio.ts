/**
 * The Radio: a synthwave track, synthesised with Web Audio (no recordings), playing while the Player is in a Vehicle.
 */

const RADIO_LOUDNESS = 0.28;
const BPM = 108;
const STEP_SECONDS = 60 / BPM / 4; // 16th note
const STEPS_PER_BAR = 16;
const LOOKAHEAD_SECONDS = 0.25;
const SCHEDULE_MS = 50;

/** Hz from MIDI note number. */
const midiToHz = (note: number) => 440 * Math.pow(2, (note - 69) / 12);

/** Four-bar outrun progression: Am – F – C – G. */
const BARS = [
  { bass: 33, chord: [57, 60, 64], arp: [69, 72, 76, 72, 69, 72, 76, 81] }, // Am
  { bass: 29, chord: [53, 57, 60], arp: [65, 69, 72, 69, 65, 69, 72, 77] }, // F
  { bass: 36, chord: [55, 60, 64], arp: [67, 72, 76, 72, 67, 72, 76, 79] }, // C
  { bass: 31, chord: [55, 59, 62], arp: [67, 71, 74, 71, 67, 71, 74, 79] }, // G
] as const;

export interface CarRadio {
  setPlaying(playing: boolean): void;
  loudness(): number;
  stop(): void;
}

function createRadioNoise(context: AudioContext) {
  const length = Math.floor(context.sampleRate * 0.5);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export function createCarRadio(context: AudioContext, out: AudioNode): CarRadio {
  const gain = context.createGain();
  gain.gain.value = 0;
  gain.connect(out);

  const noise = createRadioNoise(context);

  /** Takes the notes since the music last began afresh, so those still to sound can be silenced when it does again. */
  let notes = context.createGain();
  notes.connect(gain);

  let playing = false;
  let step = 0;
  let nextNoteTime = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  const scheduleKick = (at: number) => {
    const osc = context.createOscillator();
    const env = context.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, at);
    osc.frequency.exponentialRampToValueAtTime(42, at + 0.14);
    env.gain.setValueAtTime(0.55, at);
    env.gain.exponentialRampToValueAtTime(0.001, at + 0.22);
    osc.connect(env);
    env.connect(notes);
    osc.start(at);
    osc.stop(at + 0.24);
  };

  const scheduleSnare = (at: number) => {
    const src = context.createBufferSource();
    src.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 0.8;
    const env = context.createGain();
    env.gain.setValueAtTime(0.28, at);
    env.gain.exponentialRampToValueAtTime(0.001, at + 0.18);
    src.connect(filter);
    filter.connect(env);
    env.connect(notes);
    src.start(at);
    src.stop(at + 0.2);
  };

  const scheduleHat = (at: number, accent: boolean) => {
    const src = context.createBufferSource();
    src.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6500;
    const env = context.createGain();
    env.gain.setValueAtTime(accent ? 0.08 : 0.045, at);
    env.gain.exponentialRampToValueAtTime(0.001, at + 0.055);
    src.connect(filter);
    filter.connect(env);
    env.connect(notes);
    src.start(at);
    src.stop(at + 0.06);
  };

  const scheduleBass = (at: number, midi: number) => {
    const osc = context.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(midiToHz(midi), at);
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 3;
    filter.frequency.setValueAtTime(750, at);
    filter.frequency.exponentialRampToValueAtTime(160, at + STEP_SECONDS * 1.8);
    const env = context.createGain();
    env.gain.setValueAtTime(0.28, at);
    env.gain.exponentialRampToValueAtTime(0.001, at + STEP_SECONDS * 1.9);
    osc.connect(filter);
    filter.connect(env);
    env.connect(notes);
    osc.start(at);
    osc.stop(at + STEP_SECONDS * 2);
  };

  const schedulePad = (at: number, chord: readonly number[]) => {
    const duration = STEP_SECONDS * STEPS_PER_BAR;
    for (const midi of chord) {
      for (const detune of [-7, 7]) {
        const osc = context.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(midiToHz(midi), at);
        osc.detune.value = detune;
        const filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 950;
        const env = context.createGain();
        env.gain.setValueAtTime(0.001, at);
        env.gain.linearRampToValueAtTime(0.045, at + 0.18);
        env.gain.setValueAtTime(0.045, at + duration - 0.25);
        env.gain.linearRampToValueAtTime(0.001, at + duration);
        osc.connect(filter);
        filter.connect(env);
        env.connect(notes);
        osc.start(at);
        osc.stop(at + duration + 0.05);
      }
    }
  };

  const scheduleArp = (at: number, midi: number) => {
    const osc = context.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(midiToHz(midi), at);
    const env = context.createGain();
    env.gain.setValueAtTime(0.11, at);
    env.gain.exponentialRampToValueAtTime(0.001, at + STEP_SECONDS * 1.7);
    osc.connect(env);
    env.connect(notes);
    osc.start(at);
    osc.stop(at + STEP_SECONDS * 1.8);
  };

  const scheduleStep = (stepIndex: number, at: number) => {
    const barIndex = Math.floor(stepIndex / STEPS_PER_BAR) % BARS.length;
    const inBar = stepIndex % STEPS_PER_BAR;
    const bar = BARS[barIndex]!;

    // Drums: kick on 1, 2, 3, 4; snare on 2 & 4; steady 8th-note hats
    if (inBar % 4 === 0) scheduleKick(at);
    if (inBar === 4 || inBar === 12) scheduleSnare(at);
    if (inBar % 2 === 0) scheduleHat(at, inBar % 4 === 2);

    // Driving 8th-note synthwave bass
    if (inBar % 2 === 0) scheduleBass(at, bar.bass);

    // Lush pad chord at the start of each bar
    if (inBar === 0) schedulePad(at, bar.chord);

    // Melodic 8th-note arpeggio
    if (inBar % 2 === 0) {
      const arpNote = bar.arp[inBar / 2];
      if (arpNote !== undefined) scheduleArp(at, arpNote);
    }
  };

  const tick = () => {
    if (!playing) return;
    const now = context.currentTime;
    if (nextNoteTime < now) nextNoteTime = now + 0.05;
    while (nextNoteTime < now + LOOKAHEAD_SECONDS) {
      scheduleStep(step, nextNoteTime);
      step = (step + 1) % (BARS.length * STEPS_PER_BAR);
      nextNoteTime += STEP_SECONDS;
    }
  };

  /** Begins the bar the music stopped in from its start, chord and all, silencing what is left of the notes before. */
  const beginBar = (now: number) => {
    notes.gain.setTargetAtTime(0, now, 0.01);
    notes = context.createGain();
    notes.connect(gain);
    step -= step % STEPS_PER_BAR;
    nextNoteTime = now + 0.05;
  };

  return {
    setPlaying(next) {
      if (next === playing) return;
      playing = next;
      const now = context.currentTime;
      gain.gain.setTargetAtTime(playing ? RADIO_LOUDNESS : 0, now, playing ? 0.35 : 0.25);
      if (playing) {
        // After a pause (which stops the context's clock) the notes already scheduled are still to sound: go on from them.
        if (nextNoteTime <= now) beginBar(now);
        timer = setInterval(tick, SCHEDULE_MS);
        tick();
      } else if (timer !== undefined) {
        clearInterval(timer);
        timer = undefined;
      }
    },
    loudness: () => gain.gain.value,
    stop() {
      playing = false;
      if (timer !== undefined) {
        clearInterval(timer);
        timer = undefined;
      }
      gain.disconnect();
    },
  };
}
