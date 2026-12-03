import type { DistrictLayout } from '../game/district';
import type { GameEvent, GameSnapshot, LandmarkName, PropKind, Vec3 } from '../game/game';
import { distanceToWater } from '../game/water';

/**
 * Sound: effects for what happens in the game, a running engine and the sea. Every sound is synthesised here with Web
 * Audio (no recordings), and sound only reads events and snapshots.
 */

export interface SoundSettings {
  /** 0..1. */
  volume: number;
  muted: boolean;
}

const DEFAULT_SETTINGS: SoundSettings = { volume: 0.7, muted: false };
const SETTINGS_KEY = 'coral-bay.sound';

/** One-off sounds fade with distance: at this many metres they are at half loudness. */
const HALF_LOUDNESS_DISTANCE = 12;
/** The waves are heard from this far (m) from the water, loudest at its edge. */
const WAVES_REACH = 45;
const WAVES_LOUDNESS = 0.3;
/** The engine's pitch (Hz) at a standstill, and how much it rises per m/s. */
const ENGINE_IDLE_PITCH = 42;
const ENGINE_PITCH_PER_SPEED = 3.4;
const ENGINE_IDLE_LOUDNESS = 0.07;
const ENGINE_SPEED_LOUDNESS = 0.08;
const TOP_SPEED = 32;
/** How quickly (s) continuous sounds follow changes. */
const SMOOTHING = 0.08;

export function loadSoundSettings(): SoundSettings {
  try {
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null') as Partial<SoundSettings> | null;
    return { ...DEFAULT_SETTINGS, ...stored };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSoundSettings(settings: SoundSettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

/** The pieces sounds are made of, played into `out` at `at` (AudioContext time). */
function synth(context: AudioContext, noise: AudioBuffer) {
  const envelope = (out: AudioNode, at: number, peak: number, attack: number, decay: number) => {
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    gain.connect(out);
    return gain;
  };

  return {
    /** Filtered noise: hisses, cracks, thumps, whooshes. `sweepTo` moves the filter over the sound. */
    noise(
      out: AudioNode,
      at: number,
      options: { filter: BiquadFilterType; frequency: number; sweepTo?: number; q?: number; peak: number; attack?: number; decay: number },
    ) {
      const source = context.createBufferSource();
      source.buffer = noise;
      source.playbackRate.value = 0.8 + Math.random() * 0.4;
      const filter = context.createBiquadFilter();
      filter.type = options.filter;
      filter.frequency.setValueAtTime(options.frequency, at);
      if (options.sweepTo) filter.frequency.exponentialRampToValueAtTime(options.sweepTo, at + options.decay);
      filter.Q.value = options.q ?? 1;
      const attack = options.attack ?? 0.004;
      source.connect(filter).connect(envelope(out, at, options.peak, attack, options.decay));
      source.start(at, Math.random() * (noise.duration - 1));
      source.stop(at + attack + options.decay + 0.05);
    },

    /** A pitched tone gliding from one frequency to another: thuds, pings, knocks. */
    tone(
      out: AudioNode,
      at: number,
      options: { wave: OscillatorType; from: number; to: number; peak: number; attack?: number; decay: number },
    ) {
      const oscillator = context.createOscillator();
      oscillator.type = options.wave;
      oscillator.frequency.setValueAtTime(options.from, at);
      oscillator.frequency.exponentialRampToValueAtTime(options.to, at + options.decay);
      const attack = options.attack ?? 0.003;
      oscillator.connect(envelope(out, at, options.peak, attack, options.decay));
      oscillator.start(at);
      oscillator.stop(at + attack + options.decay + 0.05);
    },
  };
}

type Synth = ReturnType<typeof synth>;

/** Each sound effect, played into `out` starting at `at`. */
const EFFECTS = {
  shot(s: Synth, out: AudioNode, at: number) {
    s.noise(out, at, { filter: 'lowpass', frequency: 4000, sweepTo: 600, peak: 0.9, decay: 0.2 });
    s.tone(out, at, { wave: 'sine', from: 170, to: 55, peak: 0.7, decay: 0.14 });
  },
  ricochet(s: Synth, out: AudioNode, at: number) {
    s.tone(out, at, { wave: 'sine', from: 2600 + Math.random() * 800, to: 1700, peak: 0.08, decay: 0.16 });
    s.noise(out, at, { filter: 'highpass', frequency: 2500, peak: 0.15, decay: 0.04 });
  },
  click(s: Synth, out: AudioNode, at: number) {
    s.noise(out, at, { filter: 'bandpass', frequency: 2400, q: 4, peak: 0.5, decay: 0.03 });
    s.tone(out, at, { wave: 'square', from: 900, to: 700, peak: 0.05, decay: 0.02 });
  },
  reloadStarted(s: Synth, out: AudioNode, at: number) {
    EFFECTS.click(s, out, at); // magazine out
    s.noise(out, at + 0.55, { filter: 'bandpass', frequency: 1200, sweepTo: 1800, q: 2, peak: 0.25, decay: 0.09 });
    EFFECTS.click(s, out, at + 0.7); // magazine in
  },
  reloadFinished(s: Synth, out: AudioNode, at: number) {
    s.noise(out, at, { filter: 'bandpass', frequency: 1500, sweepTo: 900, q: 2, peak: 0.35, decay: 0.1 }); // slide
    EFFECTS.click(s, out, at + 0.1);
  },
  whoosh(s: Synth, out: AudioNode, at: number) {
    s.noise(out, at, { filter: 'bandpass', frequency: 350, sweepTo: 1400, q: 1.5, peak: 0.3, attack: 0.05, decay: 0.18 });
  },
  punchHit(s: Synth, out: AudioNode, at: number, heavy: boolean) {
    s.tone(out, at, { wave: 'sine', from: heavy ? 130 : 160, to: 45, peak: heavy ? 0.9 : 0.7, decay: heavy ? 0.22 : 0.15 });
    s.noise(out, at, { filter: 'lowpass', frequency: 900, peak: 0.5, decay: 0.08 });
  },
  bulletHit(s: Synth, out: AudioNode, at: number) {
    s.noise(out, at, { filter: 'bandpass', frequency: 1800, q: 1.5, peak: 0.45, decay: 0.06 });
    s.tone(out, at, { wave: 'triangle', from: 320, to: 110, peak: 0.35, decay: 0.09 });
  },
  knockedDown(s: Synth, out: AudioNode, at: number) {
    s.tone(out, at + 0.35, { wave: 'sine', from: 95, to: 38, peak: 0.8, decay: 0.3 });
    s.noise(out, at + 0.35, { filter: 'lowpass', frequency: 500, peak: 0.4, decay: 0.25 });
  },
  broken(s: Synth, out: AudioNode, at: number, prop: PropKind | undefined) {
    s.noise(out, at, { filter: 'lowpass', frequency: 2200, sweepTo: 400, peak: 0.8, decay: 0.4 });
    for (let i = 0; i < 4; i++) {
      s.noise(out, at + 0.04 + Math.random() * 0.25, { filter: 'bandpass', frequency: 900 + Math.random() * 1500, q: 3, peak: 0.25, decay: 0.05 });
    }
    if (prop === 'lamp-post') s.noise(out, at + 0.05, { filter: 'highpass', frequency: 4500, peak: 0.4, decay: 0.5 }); // glass
    if (prop === 'hydrant') s.tone(out, at, { wave: 'triangle', from: 600, to: 420, peak: 0.25, decay: 0.6 }); // metal
  },
  door(s: Synth, out: AudioNode, at: number) {
    EFFECTS.click(s, out, at); // handle
    s.tone(out, at + 0.12, { wave: 'sine', from: 110, to: 55, peak: 0.8, decay: 0.16 }); // thump
    s.noise(out, at + 0.12, { filter: 'lowpass', frequency: 700, peak: 0.35, decay: 0.1 });
  },
  splash(s: Synth, out: AudioNode, at: number) {
    s.noise(out, at, { filter: 'lowpass', frequency: 1800, sweepTo: 300, peak: 0.7, attack: 0.02, decay: 0.7 });
  },
} as const;

/** Two seconds of white noise, the raw stuff of hisses, cracks and the sea. */
function whiteNoise(context: AudioContext) {
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** The engine: a buzzing pair of oscillators through a filter, quiet until somebody sits in the Vehicle. */
function createEngine(context: AudioContext, out: AudioNode) {
  const loudness = context.createGain();
  loudness.gain.value = 0;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 500;
  filter.connect(loudness).connect(out);
  const main = context.createOscillator();
  main.type = 'sawtooth';
  const sub = context.createOscillator();
  sub.type = 'square';
  const subLoudness = context.createGain();
  subLoudness.gain.value = 0.5;
  main.connect(filter);
  sub.connect(subLoudness).connect(filter);
  main.start();
  sub.start();

  const follow = (running: boolean, speed: number, distance: number) => {
    const now = context.currentTime;
    const pace = Math.min(1, Math.abs(speed) / TOP_SPEED);
    const pitch = ENGINE_IDLE_PITCH + Math.abs(speed) * ENGINE_PITCH_PER_SPEED;
    main.frequency.setTargetAtTime(pitch, now, SMOOTHING);
    sub.frequency.setTargetAtTime(pitch / 2, now, SMOOTHING);
    filter.frequency.setTargetAtTime(400 + pace * 1600, now, SMOOTHING);
    const level = running ? (ENGINE_IDLE_LOUDNESS + ENGINE_SPEED_LOUDNESS * pace) * fade(distance) : 0;
    loudness.gain.setTargetAtTime(level, now, SMOOTHING);
  };
  return Object.assign(follow, { levels: () => ({ pitch: main.frequency.value, loudness: loudness.gain.value }) });
}

/** The sea: low rumbling noise that swells and ebbs slowly. */
function createWaves(context: AudioContext, noise: AudioBuffer, out: AudioNode) {
  const source = context.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  source.playbackRate.value = 0.5;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 450;
  const swell = context.createGain();
  swell.gain.value = 0.6;
  const lfo = context.createOscillator();
  lfo.frequency.value = 0.11;
  const lfoDepth = context.createGain();
  lfoDepth.gain.value = 0.4;
  lfo.connect(lfoDepth).connect(swell.gain);
  const loudness = context.createGain();
  loudness.gain.value = 0;
  source.connect(filter).connect(swell).connect(loudness).connect(out);
  source.start();
  lfo.start();

  const follow = (distanceToSea: number) => {
    const near = Math.max(0, 1 - distanceToSea / WAVES_REACH);
    loudness.gain.setTargetAtTime(WAVES_LOUDNESS * near * near, context.currentTime, SMOOTHING * 4);
  };
  return Object.assign(follow, { loudness: () => loudness.gain.value });
}

/** How loud a sound `distance` metres away is, 0..1. */
const fade = (distance: number) => 1 / (1 + distance / HALF_LOUDNESS_DISTANCE);

const distanceBetween = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export interface GameAudio {
  handle(events: GameEvent[]): void;
  /** Follows the game: where the Player hears from, the engine, the sea. */
  update(snapshot: GameSnapshot): void;
  settings(): SoundSettings;
  changeSettings(settings: Partial<SoundSettings>): void;
  /** Silences everything while the game is paused, and back. */
  pause(): void;
  resume(): void;
  /** What is sounding now, for checking by hand (dev tools). */
  levels(): { state: AudioContextState | 'not started'; master: number; engine: { pitch: number; loudness: number }; waves: number } | undefined;
}

/**
 * Starts with the first click or key press (browsers only allow sound after one).
 */
export function createAudio(district: DistrictLayout): GameAudio {
  let settings = loadSoundSettings();
  let paused = true;
  let latest: GameSnapshot | undefined;
  let props = new Map<LandmarkName, PropKind>();

  let started:
    | {
        context: AudioContext;
        master: GainNode;
        effects: GainNode;
        s: Synth;
        engine: ReturnType<typeof createEngine>;
        waves: ReturnType<typeof createWaves>;
      }
    | undefined;

  const applySettings = () => {
    if (!started) return;
    const level = settings.muted || paused ? 0 : settings.volume;
    started.master.gain.setTargetAtTime(level, started.context.currentTime, 0.03);
  };

  const start = () => {
    if (started) return;
    const context = new AudioContext();
    const master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    const effects = context.createGain();
    effects.connect(master);
    const noise = whiteNoise(context);
    started = {
      context,
      master,
      effects,
      s: synth(context, noise),
      engine: createEngine(context, master),
      waves: createWaves(context, noise, master),
    };
    applySettings();
  };
  window.addEventListener('pointerdown', start, { once: true });
  window.addEventListener('keydown', start, { once: true });

  /** Where the Player hears from. */
  const listener = (): Vec3 | undefined => latest?.player.position;

  /** An output for a sound made at `where`: quieter the further it is from the Player. */
  const at = (where: Vec3 | undefined): AudioNode | undefined => {
    if (!started) return undefined;
    const from = listener();
    const gain = started.context.createGain();
    gain.gain.value = where && from ? fade(distanceBetween(where, from)) : 1;
    gain.connect(started.effects);
    return gain;
  };

  return {
    handle(events) {
      if (!started || paused) return;
      const { s, context } = started;
      const now = context.currentTime;
      const player = latest?.player.position;
      const vehicle = latest?.vehicle.position;
      for (const event of events) {
        switch (event.type) {
          case 'shot': {
            const out = at(event.from);
            if (out) EFFECTS.shot(s, out, now);
            const impact = event.impact && !event.target ? at(event.impact.point) : undefined;
            if (impact && event.impact) EFFECTS.ricochet(s, impact, now + distanceBetween(event.from, event.impact.point) / 340);
            break;
          }
          case 'reload-started': {
            const out = at(player);
            if (out) EFFECTS.reloadStarted(s, out, now);
            break;
          }
          case 'reload-finished': {
            const out = at(player);
            if (out) EFFECTS.reloadFinished(s, out, now);
            break;
          }
          case 'punch': {
            const out = at(event.point);
            if (out && !event.hit) EFFECTS.whoosh(s, out, now);
            break;
          }
          case 'target-hit': {
            const out = at(event.point);
            if (!out) break;
            if (event.weapon === 'fists') EFFECTS.punchHit(s, out, now, event.knockback);
            else EFFECTS.bulletHit(s, out, now);
            break;
          }
          case 'dummy-knocked-down': {
            const dummy = latest?.dummies.find((candidate) => candidate.id === event.dummy);
            const out = at(dummy?.position);
            if (out) EFFECTS.knockedDown(s, out, now);
            break;
          }
          case 'prop-destroyed': {
            const prop = latest?.props.find((candidate) => candidate.id === event.prop);
            const out = at(prop?.position);
            if (out) EFFECTS.broken(s, out, now, props.get(event.prop));
            break;
          }
          case 'vehicle-entered':
          case 'vehicle-exited': {
            const out = at(vehicle);
            if (out) EFFECTS.door(s, out, now);
            break;
          }
          case 'player-drowning': {
            const out = at(player);
            if (out) EFFECTS.splash(s, out, now);
            break;
          }
          default:
            break;
        }
      }
    },

    update(snapshot) {
      latest = snapshot;
      if (props.size !== snapshot.props.length) props = new Map(snapshot.props.map(({ id, prop }) => [id, prop]));
      if (!started) return;
      const { player, vehicle } = snapshot;
      started.engine(vehicle.occupied, vehicle.speed, distanceBetween(vehicle.position, player.position));
      started.waves(distanceToWater(district, player.position));
    },

    settings: () => ({ ...settings }),

    changeSettings(changes) {
      settings = { ...settings, ...changes };
      saveSoundSettings(settings);
      applySettings();
    },

    pause() {
      paused = true;
      applySettings();
    },

    resume() {
      paused = false;
      start();
      void started?.context.resume();
      applySettings();
    },

    levels() {
      if (!started) return undefined;
      return {
        state: started.context.state,
        master: started.master.gain.value,
        engine: started.engine.levels(),
        waves: started.waves.loudness(),
      };
    },
  };
}
