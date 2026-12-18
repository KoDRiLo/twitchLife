import type { WorldLayout } from '../game/district';
import { FIGHTER, VEHICLE_TYPES, type AirStrikeSnapshot, type GameEvent, type GameSnapshot, type HornTone, type PropKind, type SirenTone, type Vec3 } from '../game/game';
import { distance } from '../game/geometry';
import { distanceToWater } from '../game/water';
import { loadSoundSettings, saveSoundSettings, type SoundSettings } from './soundSettings';
import { loadClips, type ClipName, type Clips } from './clips';
import { createCarRadio, type CarRadio } from './radio';

/**
 * Sound: effects for what happens in the game, running engines (the Player's, Traffic's), Horns, the sea and the Radio (see radio.ts). Shots,
 * and Vehicles' engines, Horns, Sirens and doors, are recordings (see clips.ts), every other sound is synthesised with Web Audio, and sound only reads events and snapshots.
 */

/** One-off sounds fade with distance: at this many metres they are at half loudness. */
const HALF_LOUDNESS_DISTANCE = 12;
/** The Tank's gun and a Blast are heard much further off: at this many metres they are at half loudness. */
const BOOM_HALF_LOUDNESS_DISTANCE = 70;
/** m/s, for hearing a ricochet a moment after the shot. */
const SPEED_OF_SOUND = 340;
/** The waves are heard from this far (m) from the water, loudest at its edge. */
const WAVES_REACH = 45;
const WAVES_LOUDNESS = 0.3;
/** At this speed (m/s) the engine sounds flat out: as bright and loud as it gets. */
const ENGINE_FULL_SPEED = 32;
/**
 * The engine is two recordings, one idling and one driving: it goes over from the one to the other by `changed` (m/s),
 * and each plays faster, and so higher, the faster the Vehicle goes (from its first number at a standstill to its second flat out).
 */
const ENGINE = { changed: 9, idle: [1, 1.8], driving: [0.65, 1.35] } as const;
const ENGINE_IDLE_LOUDNESS = 0.07;
const ENGINE_SPEED_LOUDNESS = 0.08;
/** Traffic's engines sound this much quieter than the Player's, and fall silent this far off (m). */
const TRAFFIC_ENGINE_LOUDNESS = 0.45;
const TRAFFIC_HEARD = 90;
const HORN_LOUDNESS = 0.14;
const SIREN_LOUDNESS = 0.09;
/** A Drowning Player struggles audibly this often (s). */
const STRUGGLE_EVERY = 0.4;
/** How quickly (s) continuous sounds follow changes. */
const SMOOTHING = 0.08;
/**
 * The Fighter's engine: as loud as `loudness` right over the Player, half that `half` m off; while the warning runs,
 * unseen far off, it swells up to `far`; its whine (`whine` Hz) shifts by `doppler` of the true Doppler shift as it
 * comes and goes; it follows changes this slowly (s).
 */
const JET = { loudness: 0.5, half: 120, far: 0.17, whine: 2400, doppler: 0.5, smoothing: 0.25 };

/** The pieces sounds are made of, played into `out` at `at` (AudioContext time). */
function synth(context: AudioContext, noise: AudioBuffer, clips: Clips) {
  const envelope = (out: AudioNode, at: number, peak: number, attack: number, decay: number) => {
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    gain.connect(out);
    return gain;
  };

  return {
    /** A recording. */
    clip: clips.play,

    /** Filtered noise: hisses, cracks, thumps, whooshes. `sweepTo` moves the filter over the sound. */
    noise(
      out: AudioNode,
      at: number,
      options: { filter: BiquadFilterType; frequency: number; sweepTo?: number; sweepFor?: number; q?: number; peak: number; attack?: number; decay: number },
    ) {
      const source = context.createBufferSource();
      source.buffer = noise;
      source.playbackRate.value = 0.8 + Math.random() * 0.4;
      const filter = context.createBiquadFilter();
      filter.type = options.filter;
      filter.frequency.setValueAtTime(options.frequency, at);
      // Over its decay, or over `sweepFor`.
      if (options.sweepTo) filter.frequency.exponentialRampToValueAtTime(options.sweepTo, at + (options.sweepFor ?? options.decay));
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
  /** A Pistol, the Player's or a Police Officer's. */
  shot(voice: Synth, out: AudioNode, at: number) {
    voice.clip(out, at, 'pistol');
  },
  /** The Shotgun: its blast, then the pump racked back and forth. */
  shotgun(voice: Synth, out: AudioNode, at: number) {
    voice.clip(out, at, 'shotgun');
    voice.noise(out, at + 0.38, { filter: 'bandpass', frequency: 1300, sweepTo: 1900, q: 2, peak: 0.3, decay: 0.07 });
    EFFECTS.click(voice, out, at + 0.5);
  },
  smg(voice: Synth, out: AudioNode, at: number) {
    voice.clip(out, at, 'smg');
  },
  /** A Soldier's rifle (the Player's Rifle too). */
  rifle(voice: Synth, out: AudioNode, at: number) {
    voice.clip(out, at, 'rifle');
  },
  /** The Tank's gun. */
  cannon(voice: Synth, out: AudioNode, at: number) {
    voice.clip(out, at, 'cannon');
  },
  /** The Fighter's missile leaving it: a rushing whoosh. */
  launch(voice: Synth, out: AudioNode, at: number) {
    voice.noise(out, at, { filter: 'bandpass', frequency: 500, sweepTo: 1800, q: 1.2, peak: 0.8, attack: 0.03, decay: 0.7 });
  },
  /** The missile coming in on the Player: a shriek rising until it strikes. */
  incoming(voice: Synth, out: AudioNode, at: number) {
    voice.noise(out, at, { filter: 'bandpass', frequency: 700, sweepTo: 3600, sweepFor: FIGHTER.flight, q: 4, peak: 0.6, attack: FIGHTER.flight * 0.9, decay: 0.1 });
  },
  /** A Blast: a heavy boom, a long rumble, and its debris clattering down after. */
  blast(voice: Synth, out: AudioNode, at: number) {
    voice.noise(out, at, { filter: 'lowpass', frequency: 2400, sweepTo: 90, peak: 1, attack: 0.008, decay: 1.8 });
    voice.tone(out, at, { wave: 'sine', from: 75, to: 22, peak: 1, attack: 0.008, decay: 1.4 });
    voice.tone(out, at, { wave: 'triangle', from: 140, to: 40, peak: 0.45, decay: 0.5 });
    for (let i = 0; i < 7; i++) {
      voice.noise(out, at + 0.35 + Math.random() * 0.9, { filter: 'bandpass', frequency: 700 + Math.random() * 1800, q: 3, peak: 0.12 + Math.random() * 0.1, decay: 0.05 });
    }
  },
  /** A Firearm falling to the ground: metal knocking on it, a bounce or two. */
  clatter(voice: Synth, out: AudioNode, at: number) {
    for (const [offset, peak] of [[0.05, 0.3], [0.17, 0.18], [0.24, 0.1]] as const) {
      voice.noise(out, at + offset, { filter: 'bandpass', frequency: 2600 + Math.random() * 1200, q: 5, peak, decay: 0.05 });
      voice.tone(out, at + offset, { wave: 'triangle', from: 1450 + Math.random() * 300, to: 1300, peak: peak * 0.25, decay: 0.06 });
    }
  },
  ricochet(voice: Synth, out: AudioNode, at: number) {
    voice.tone(out, at, { wave: 'sine', from: 2600 + Math.random() * 800, to: 1700, peak: 0.08, decay: 0.16 });
    voice.noise(out, at, { filter: 'highpass', frequency: 2500, peak: 0.15, decay: 0.04 });
  },
  /** A bullet striking a Vehicle's bodywork: a hard metal clank, ringing a moment. */
  bodywork(voice: Synth, out: AudioNode, at: number) {
    voice.noise(out, at, { filter: 'bandpass', frequency: 2200 + Math.random() * 900, q: 3, peak: 0.4, decay: 0.05 });
    voice.tone(out, at, { wave: 'triangle', from: 900 + Math.random() * 250, to: 760, peak: 0.16, decay: 0.22 });
    voice.tone(out, at, { wave: 'square', from: 260, to: 180, peak: 0.05, decay: 0.07 });
  },
  catchFire(voice: Synth, out: AudioNode, at: number) {
    voice.clip(out, at, 'catch-fire');
  },
  click(voice: Synth, out: AudioNode, at: number) {
    voice.noise(out, at, { filter: 'bandpass', frequency: 2400, q: 4, peak: 0.5, decay: 0.03 });
    voice.tone(out, at, { wave: 'square', from: 900, to: 700, peak: 0.05, decay: 0.02 });
  },
  reloadStarted(voice: Synth, out: AudioNode, at: number) {
    EFFECTS.click(voice, out, at); // magazine out
    voice.noise(out, at + 0.55, { filter: 'bandpass', frequency: 1200, sweepTo: 1800, q: 2, peak: 0.25, decay: 0.09 });
    EFFECTS.click(voice, out, at + 0.7); // magazine in
  },
  reloadFinished(voice: Synth, out: AudioNode, at: number) {
    voice.noise(out, at, { filter: 'bandpass', frequency: 1500, sweepTo: 900, q: 2, peak: 0.35, decay: 0.1 }); // slide
    EFFECTS.click(voice, out, at + 0.1);
  },
  /** The Wanted Level rising: a quick high-low police warble, twice. */
  wantedUp(voice: Synth, out: AudioNode, at: number) {
    for (const [offset, from, to] of [[0, 1320, 1250], [0.11, 880, 840], [0.22, 1320, 1250], [0.33, 880, 840]] as const) {
      voice.tone(out, at + offset, { wave: 'square', from, to, peak: 0.07, decay: 0.1 });
    }
  },
  /** The Wanted Level falling: one soft note gliding down. */
  wantedDown(voice: Synth, out: AudioNode, at: number) {
    voice.tone(out, at, { wave: 'triangle', from: 880, to: 520, peak: 0.18, decay: 0.35 });
  },
  /** Taking a Pickup: two quick rising notes. */
  pickup(voice: Synth, out: AudioNode, at: number) {
    voice.tone(out, at, { wave: 'triangle', from: 660, to: 700, peak: 0.25, decay: 0.09 });
    voice.tone(out, at + 0.08, { wave: 'triangle', from: 990, to: 1050, peak: 0.25, decay: 0.16 });
  },
  whoosh(voice: Synth, out: AudioNode, at: number) {
    voice.noise(out, at, { filter: 'bandpass', frequency: 350, sweepTo: 1400, q: 1.5, peak: 0.3, attack: 0.05, decay: 0.18 });
  },
  punchHit(voice: Synth, out: AudioNode, at: number, heavy: boolean) {
    voice.tone(out, at, { wave: 'sine', from: heavy ? 130 : 160, to: 45, peak: heavy ? 0.9 : 0.7, decay: heavy ? 0.22 : 0.15 });
    voice.noise(out, at, { filter: 'lowpass', frequency: 900, peak: 0.5, decay: 0.08 });
  },
  bulletHit(voice: Synth, out: AudioNode, at: number) {
    voice.noise(out, at, { filter: 'bandpass', frequency: 1800, q: 1.5, peak: 0.45, decay: 0.06 });
    voice.tone(out, at, { wave: 'triangle', from: 320, to: 110, peak: 0.35, decay: 0.09 });
  },
  knockedDown(voice: Synth, out: AudioNode, at: number) {
    voice.tone(out, at + 0.35, { wave: 'sine', from: 95, to: 38, peak: 0.8, decay: 0.3 });
    voice.noise(out, at + 0.35, { filter: 'lowpass', frequency: 500, peak: 0.4, decay: 0.25 });
  },
  destroyed(voice: Synth, out: AudioNode, at: number, prop: PropKind | undefined) {
    voice.noise(out, at, { filter: 'lowpass', frequency: 2200, sweepTo: 400, peak: 0.8, decay: 0.4 });
    for (let i = 0; i < 4; i++) {
      voice.noise(out, at + 0.04 + Math.random() * 0.25, { filter: 'bandpass', frequency: 900 + Math.random() * 1500, q: 3, peak: 0.25, decay: 0.05 });
    }
    if (prop === 'lamp-post') voice.noise(out, at + 0.05, { filter: 'highpass', frequency: 4500, peak: 0.4, decay: 0.5 }); // glass
    if (prop === 'hydrant') voice.tone(out, at, { wave: 'triangle', from: 600, to: 420, peak: 0.25, decay: 0.6 }); // metal
  },
  door(voice: Synth, out: AudioNode, at: number) {
    voice.clip(out, at, 'door');
  },
  splash(voice: Synth, out: AudioNode, at: number) {
    voice.noise(out, at, { filter: 'lowpass', frequency: 1800, sweepTo: 300, peak: 0.7, attack: 0.02, decay: 0.7 });
  },
  /** The Player taking Damage: a heavy blow, a thud and a crack. */
  damage(voice: Synth, out: AudioNode, at: number) {
    voice.tone(out, at, { wave: 'sine', from: 120, to: 40, peak: 1, decay: 0.28 });
    voice.noise(out, at, { filter: 'lowpass', frequency: 1200, sweepTo: 300, peak: 0.6, decay: 0.16 });
    voice.tone(out, at + 0.02, { wave: 'triangle', from: 260, to: 150, peak: 0.25, decay: 0.12 });
  },
  /** A Drowning Player's struggle, a moment of it: arms slapping the water, and air bubbling up. */
  struggle(voice: Synth, out: AudioNode, at: number) {
    voice.noise(out, at, { filter: 'bandpass', frequency: 900 + Math.random() * 600, sweepTo: 350, q: 1.2, peak: 0.45, attack: 0.01, decay: 0.22 });
    for (let i = 0; i < 3; i++) {
      const from = 300 + Math.random() * 250;
      voice.tone(out, at + 0.05 + Math.random() * 0.3, { wave: 'sine', from, to: from * 2.2, peak: 0.12, decay: 0.05 });
    }
  },
} as const;

/** Two seconds of white noise, the raw stuff of hisses, cracks and the sea. */
function whiteNoise(context: AudioContext) {
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/**
 * The engine, idling or driving, quiet until somebody sits in the Vehicle (or drives it, in Traffic, `loud` times as
 * loud).
 */
function createEngine(context: AudioContext, clips: Clips, out: AudioNode, loud = 1) {
  const loudness = context.createGain();
  loudness.gain.value = 0;
  loudness.connect(out);
  const part = (name: 'engine-idle' | 'engine-driving') => {
    const share = context.createGain();
    share.connect(loudness);
    return { share: share.gain, loop: clips.loop(share, name) };
  };
  const idle = part('engine-idle');
  const driving = part('engine-driving');
  idle.share.value = 1;
  driving.share.value = 0;

  const follow = (running: boolean, speed: number, distance: number) => {
    const now = context.currentTime;
    const pace = Math.min(1, Math.abs(speed) / ENGINE_FULL_SPEED);
    const speedOf = ([still, flatOut]: readonly [number, number]) => still + (flatOut - still) * pace;
    idle.loop.speed.setTargetAtTime(speedOf(ENGINE.idle), now, SMOOTHING);
    driving.loop.speed.setTargetAtTime(speedOf(ENGINE.driving), now, SMOOTHING);
    // As loud together all the way over.
    const over = (Math.min(1, Math.abs(speed) / ENGINE.changed) * Math.PI) / 2;
    idle.share.setTargetAtTime(Math.cos(over), now, SMOOTHING);
    driving.share.setTargetAtTime(Math.sin(over), now, SMOOTHING);
    const level = running ? (ENGINE_IDLE_LOUDNESS + ENGINE_SPEED_LOUDNESS * pace) * fade(distance) * loud : 0;
    loudness.gain.setTargetAtTime(level, now, SMOOTHING);
  };
  const stop = () => {
    idle.loop.stop();
    driving.loop.stop();
    loudness.disconnect();
  };
  return Object.assign(follow, { levels: () => ({ pitch: driving.loop.speed.value, loudness: loudness.gain.value }), stop });
}

/** A recording going round and round, heard only while it sounds, as loud as `loud`, coming and going over `smoothing` (s). */
function createSounding(context: AudioContext, clips: Clips, out: AudioNode, name: ClipName, loud: number, smoothing: number) {
  const loudness = context.createGain();
  loudness.gain.value = 0;
  loudness.connect(out);
  const loop = clips.loop(loudness, name);
  /** Sounding (or not), `distance` metres from the Player. */
  const follow = (sounding: boolean, distance: number) => {
    loudness.gain.setTargetAtTime(sounding ? loud * fade(distance) : 0, context.currentTime, smoothing);
  };
  const stop = () => {
    loop.stop();
    loudness.disconnect();
  };
  return Object.assign(follow, { loudness: () => loudness.gain.value, stop });
}

/** A Horn, high for a car, low for a big Vehicle; silent until it sounds. */
const createHorn = (context: AudioContext, clips: Clips, out: AudioNode, tone: HornTone) =>
  createSounding(context, clips, out, `horn-${tone}`, HORN_LOUDNESS, 0.01);

/** A Siren, wailing slowly (an ambulance's) or yelping quickly (a police car's); silent until it sounds. */
const createSiren = (context: AudioContext, clips: Clips, out: AudioNode, tone: SirenTone) =>
  createSounding(context, clips, out, `siren-${tone}`, SIREN_LOUDNESS, 0.03);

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
const fade = (distance: number, half = HALF_LOUDNESS_DISTANCE) => 1 / (1 + distance / half);

/**
 * The Fighter's engine: a deep roar (noise, its filter opening as it comes) under a turbine's whine (noise through a
 * narrow filter, its pitch shifting as it comes and goes); silent until it comes.
 */
function createJet(context: AudioContext, noise: AudioBuffer, out: AudioNode) {
  const loudness = context.createGain();
  loudness.gain.value = 0;
  loudness.connect(out);
  const looping = (rate: number) => {
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.playbackRate.value = rate;
    source.start();
    return source;
  };
  const roar = context.createBiquadFilter();
  roar.type = 'lowpass';
  roar.frequency.value = 300;
  looping(0.7).connect(roar).connect(loudness);
  const whine = context.createBiquadFilter();
  whine.type = 'bandpass';
  whine.frequency.value = JET.whine;
  whine.Q.value = 8;
  const whineLoudness = context.createGain();
  whineLoudness.gain.value = 0.6;
  looping(1).connect(whine).connect(whineLoudness).connect(loudness);
  /** As loud as `level`, as bright as `brightness` (0..1), its whine at `pitch` times its own. */
  const follow = (level: number, brightness: number, pitch: number) => {
    const now = context.currentTime;
    loudness.gain.setTargetAtTime(level, now, JET.smoothing);
    roar.frequency.setTargetAtTime(250 + Math.min(1, brightness) * 2800, now, JET.smoothing);
    whine.frequency.setTargetAtTime(JET.whine * pitch, now, JET.smoothing);
  };
  return Object.assign(follow, { loudness: () => loudness.gain.value });
}

/**
 * The Fighter as heard from `from`, `[loudness, brightness, pitch]`: swelling far off through the warning, then roaring
 * the louder and brighter the nearer it is, loudest as it passes over; its whine higher as it comes, lower as it goes.
 */
function jetHeard(strike: AirStrikeSnapshot | undefined, from: Vec3): [number, number, number] {
  if (!strike) return [0, 0, 1];
  const coming = 1 - strike.warning / FIGHTER.warning;
  const swelling = strike.warning > 0 ? JET.far * coming * coming : 0;
  const dull = 0.2 + 0.3 * coming;
  if (!strike.fighter) return [swelling, dull, 1];
  const { position, direction } = strike.fighter;
  const away = distance(position, from);
  const near = fade(away, JET.half);
  const towards = ((from.x - position.x) * direction.x + (from.y - position.y) * direction.y + (from.z - position.z) * direction.z) / Math.max(1, away);
  const pitch = SPEED_OF_SOUND / (SPEED_OF_SOUND - towards * FIGHTER.speed * JET.doppler);
  return [Math.max(swelling, JET.loudness * near), Math.max(dull, near * 2), pitch];
}

export interface GameAudio {
  handle(events: GameEvent[]): void;
  /** Follows the game: where the Player hears from, the engine, the sea. */
  update(snapshot: GameSnapshot): void;
  settings(): SoundSettings;
  changeSettings(settings: Partial<SoundSettings>): void;
  /** Silences everything while the game is paused, and back. */
  pause(): void;
  resume(): void;
  /** What is sounding now, for checking by hand (the dev-only window.__audio). */
  levels():
    | {
        state: AudioContextState | 'not started';
        master: number;
        engine: { pitch: number; loudness: number };
        waves: number;
        /**
         * The engines of Traffic and the police cars sounding, by `traffic:` or `police:` and the car's id; and the Horns,
         * by `vehicle:` or `traffic:` and its id.
         */
        traffic: Record<string, number>;
        horns: Record<string, number>;
        /** The Sirens, by the Vehicle's id, or by `police:` and the police car's id. */
        sirens: Record<string, number>;
        /** The Fighter's engine. */
        jet: number;
        /** The Radio. */
        radio: number;
      }
    | undefined;
}

/**
 * Starts with the first click or key press (browsers only allow sound after one).
 */
export function createAudio(layout: WorldLayout): GameAudio {
  const files = loadClips();
  let settings = loadSoundSettings();
  let paused = true;
  let latest: GameSnapshot | undefined;
  /** When (AudioContext time) a Drowning Player next splashes. */
  let nextStruggle = 0;

  let started:
    | {
        context: AudioContext;
        clips: Clips;
        master: GainNode;
        effects: GainNode;
        voice: Synth;
        engine: ReturnType<typeof createEngine>;
        waves: ReturnType<typeof createWaves>;
        jet: ReturnType<typeof createJet>;
        radio: CarRadio;
        /** The engines of Traffic and of the police cars near enough to hear, by `traffic:` or `police:` and the car's id. */
        trafficEngines: Map<string, ReturnType<typeof createEngine>>;
        /** The Horns that have sounded, by `vehicle:` or `traffic:` and the Vehicle's id. */
        horns: Map<string, ReturnType<typeof createHorn>>;
        /** The Sirens that have sounded, by the Vehicle's id, or by `police:` and the police car's id. */
        sirens: Map<string, ReturnType<typeof createSiren>>;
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
    const clips = files.decode(context);
    started = {
      context,
      clips,
      master,
      effects,
      voice: synth(context, noise, clips),
      engine: createEngine(context, clips, master),
      waves: createWaves(context, noise, master),
      jet: createJet(context, noise, master),
      radio: createCarRadio(context, master),
      trafficEngines: new Map(),
      horns: new Map(),
      sirens: new Map(),
    };
    applySettings();
  };
  window.addEventListener('pointerdown', start, { once: true });
  window.addEventListener('keydown', start, { once: true });

  /** Where the Player hears from. */
  const listener = (): Vec3 | undefined => latest?.player.position;

  /** An output for a sound made at `where`: quieter the further it is from the Player. */
  const outputNear = (where: Vec3 | undefined, half = HALF_LOUDNESS_DISTANCE): AudioNode | undefined => {
    if (!started) return undefined;
    const from = listener();
    const gain = started.context.createGain();
    gain.gain.value = where && from ? fade(distance(where, from), half) : 1;
    gain.connect(started.effects);
    return gain;
  };

  /**
   * Traffic's engines, near enough to hear, and every Horn sounding (the Player's or a Driver's): each made as it is
   * first heard, and done with once its Vehicle is gone (or, an engine, out of hearing).
   */
  const followTraffic = (snapshot: GameSnapshot) => {
    if (!started) return;
    const { context, clips, master, trafficEngines, horns } = started;
    const from = snapshot.player.position;
    const heard = new Set<string>();
    const sounding = new Set<string>();
    // The engines of the Vehicles in Traffic and of the police cars.
    const driven = [
      ...snapshot.traffic.map((car) => [`traffic:${car.id}`, car] as const),
      ...snapshot.police.map((car) => [`police:${car.id}`, car] as const),
    ];
    for (const [key, car] of driven) {
      const away = distance(car.position, from);
      if (away >= TRAFFIC_HEARD) continue;
      heard.add(key);
      let engine = trafficEngines.get(key);
      if (!engine) trafficEngines.set(key, (engine = createEngine(context, clips, master, TRAFFIC_ENGINE_LOUDNESS)));
      // Fading to nothing at the edge of hearing.
      engine(true, car.speed, away / Math.max(0.05, 1 - away / TRAFFIC_HEARD));
    }
    for (const car of snapshot.traffic) if (car.horn || horns.has(`traffic:${car.id}`)) sounding.add(`traffic:${car.id}`);
    for (const [id, engine] of trafficEngines) {
      if (heard.has(id)) continue;
      engine.stop();
      trafficEngines.delete(id);
    }
    for (const vehicle of snapshot.vehicles) if (vehicle.horn || horns.has(`vehicle:${vehicle.id}`)) sounding.add(`vehicle:${vehicle.id}`);
    const byKey = new Map<string, { kind: keyof typeof VEHICLE_TYPES; position: Vec3; horn: boolean }>([
      ...snapshot.traffic.map((car) => [`traffic:${car.id}`, car] as const),
      ...snapshot.vehicles.map((vehicle) => [`vehicle:${vehicle.id}`, vehicle] as const),
    ]);
    for (const key of sounding) {
      const vehicle = byKey.get(key)!;
      let horn = horns.get(key);
      if (!horn) horns.set(key, (horn = createHorn(context, clips, master, VEHICLE_TYPES[vehicle.kind].horn)));
      horn(vehicle.horn, distance(vehicle.position, from));
    }
    for (const [key, horn] of horns) {
      if (byKey.has(key)) continue;
      horn.stop();
      horns.delete(key);
    }
    // A Vehicle's Siren wails while its Beacons are on: made the first time they are. A police car hunting the Player
    // has its Beacons on; its Siren goes when it does.
    const { sirens } = started;
    const withSirens = [
      ...snapshot.vehicles.map((vehicle) => [vehicle.id, vehicle] as const),
      ...snapshot.police.map((car) => [`police:${car.id}`, car] as const),
    ];
    for (const [key, vehicle] of withSirens) {
      let siren = sirens.get(key);
      if (!siren && !vehicle.beacons) continue;
      if (!siren) sirens.set(key, (siren = createSiren(context, clips, master, VEHICLE_TYPES[vehicle.kind].siren)));
      siren(vehicle.beacons, distance(vehicle.position, from));
    }
    for (const [key, siren] of sirens) {
      if (!key.startsWith('police:') || snapshot.police.some((car) => `police:${car.id}` === key)) continue;
      siren.stop();
      sirens.delete(key);
    }
  };

  return {
    handle(events) {
      if (!started || paused) return;
      const voice = started.voice;
      const now = started.context.currentTime;
      /** Plays `effect` at `where` (quieter the further it is from the Player), `delay` seconds from now. */
      const play = (where: Vec3 | undefined, effect: (out: AudioNode, at: number) => void, delay = 0) => {
        const out = outputNear(where);
        if (out) effect(out, now + delay);
      };
      /** Plays a boom (`effect`) at `where`, heard far off, once its sound has come that far. */
      const boom = (where: Vec3, effect: (out: AudioNode, at: number) => void) => {
        const out = outputNear(where, BOOM_HALF_LOUDNESS_DISTANCE);
        const from = listener();
        if (out) effect(out, now + (from ? distance(where, from) / SPEED_OF_SOUND : 0));
      };
      const player = latest?.player.position;
      for (const event of events) {
        switch (event.type) {
          case 'shot': {
            // A Shotgun's pellets are one blast: heard once, its first ricocheting.
            if (event.pellet) break;
            const sound = { pistol: EFFECTS.shot, shotgun: EFFECTS.shotgun, smg: EFFECTS.smg, rifle: EFFECTS.rifle }[event.weapon];
            play(event.from, (out, at) => sound(voice, out, at));
            const { impact } = event;
            // Off a wall or the ground, or a Vehicle's bodywork (a Target answers with its own hit), heard once the sound gets back.
            if (impact && !event.target && event.pedestrian === undefined && event.officer === undefined) {
              const echo = distance(event.from, impact.point) / SPEED_OF_SOUND;
              play(impact.point, (out, at) => (event.vehicle ? EFFECTS.bodywork(voice, out, at) : EFFECTS.ricochet(voice, out, at)), echo);
            }
            break;
          }
          case 'officer-shot': {
            // A Soldier's rifle cracks; a Police Officer's (or the SWAT's) Pistol bangs.
            const soldier = latest?.officers.some(({ id, force }) => id === event.officer && force === 'army');
            play(event.from, (out, at) => (soldier ? EFFECTS.rifle(voice, out, at) : EFFECTS.shot(voice, out, at)));
            const { impact } = event;
            // Striking the Player, the bullet is heard there (their Damage is heard on its own); missing, off what is behind them.
            if (impact) {
              const delay = distance(event.from, impact.point) / SPEED_OF_SOUND;
              const missed = event.vehicle ? EFFECTS.bodywork : EFFECTS.ricochet;
              play(impact.point, (out, at) => (event.hit ? EFFECTS.bulletHit(voice, out, at) : missed(voice, out, at)), event.hit ? 0 : delay);
            }
            break;
          }
          case 'tank-fired':
            boom(event.from, (out, at) => EFFECTS.cannon(voice, out, at));
            break;
          case 'blast':
            boom(event.at, (out, at) => EFFECTS.blast(voice, out, at));
            break;
          case 'vehicle-caught-fire':
            play(event.at, (out, at) => EFFECTS.catchFire(voice, out, at));
            break;
          case 'missile-launched':
            boom(event.from, (out, at) => EFFECTS.launch(voice, out, at));
            // Its shriek, rising as it comes in on the Player.
            play(player, (out, at) => EFFECTS.incoming(voice, out, at));
            break;
          case 'reload-started':
            play(player, (out, at) => EFFECTS.reloadStarted(voice, out, at));
            break;
          case 'reload-finished':
            play(player, (out, at) => EFFECTS.reloadFinished(voice, out, at));
            break;
          case 'pickup-taken':
            play(player, (out, at) => EFFECTS.pickup(voice, out, at));
            break;
          case 'weapon-dropped':
            play(event.at, (out, at) => EFFECTS.clatter(voice, out, at));
            break;
          case 'punch':
            if (!event.hit) play(event.point, (out, at) => EFFECTS.whoosh(voice, out, at));
            break;
          case 'target-hit':
          case 'pedestrian-hit':
          case 'officer-hit':
            play(event.point, (out, at) =>
              event.weapon === 'fists'
                ? EFFECTS.punchHit(voice, out, at, event.knockback)
                : EFFECTS.bulletHit(voice, out, at),
            );
            break;
          case 'pedestrian-knocked-down': {
            const pedestrian = latest?.pedestrians.find((candidate) => candidate.id === event.pedestrian);
            play(pedestrian?.position, (out, at) => EFFECTS.knockedDown(voice, out, at));
            break;
          }
          case 'officer-knocked-down': {
            const officer = latest?.officers.find((candidate) => candidate.id === event.officer);
            play(officer?.position, (out, at) => EFFECTS.knockedDown(voice, out, at));
            break;
          }
          case 'dummy-knocked-down': {
            const dummy = latest?.dummies.find((candidate) => candidate.id === event.dummy);
            play(dummy?.position, (out, at) => EFFECTS.knockedDown(voice, out, at));
            break;
          }
          case 'prop-destroyed': {
            const prop = latest?.props.find((candidate) => candidate.id === event.prop);
            play(prop?.position, (out, at) => EFFECTS.destroyed(voice, out, at, prop?.prop));
            break;
          }
          case 'street-lamp-knocked-down':
            play(event.position, (out, at) => EFFECTS.destroyed(voice, out, at, 'lamp-post'));
            break;
          case 'vehicle-entered':
          case 'vehicle-exited': {
            const vehicle = latest?.vehicles.find((candidate) => candidate.id === event.vehicle);
            play(vehicle?.position, (out, at) => EFFECTS.door(voice, out, at));
            break;
          }
          case 'player-drowning':
            play(player, (out, at) => EFFECTS.splash(voice, out, at));
            break;
          case 'wanted-level-changed':
            // Death and Busted clear it in silence: the fade says enough.
            if (event.to > event.from) play(player, (out, at) => EFFECTS.wantedUp(voice, out, at));
            else if (event.cause !== 'death' && event.cause !== 'busted') play(player, (out, at) => EFFECTS.wantedDown(voice, out, at));
            break;
          case 'player-damaged':
            // Drowning is heard as the struggle, not blow by blow.
            if (event.cause !== 'drowning') play(player, (out, at) => EFFECTS.damage(voice, out, at));
            break;
          default:
            break;
        }
      }
    },

    update(snapshot) {
      latest = snapshot;
      if (!started) return;
      // Only the Vehicle the Player is in runs its engine.
      const { player } = snapshot;
      const vehicle = snapshot.vehicles.find((candidate) => candidate.id === player.vehicle);
      started.engine(vehicle !== undefined, vehicle?.speed ?? 0, vehicle ? distance(vehicle.position, player.position) : 0);
      started.radio.setPlaying(vehicle !== undefined && !player.dead && !paused && !settings.radioMuted);
      started.waves(distanceToWater(layout, player.position));
      started.jet(...jetHeard(snapshot.strike, player.position));
      followTraffic(snapshot);
      // Drowning, they splash and gurgle until Death.
      const now = started.context.currentTime;
      if (player.movement === 'drowning' && !player.dead && !paused && now >= nextStruggle) {
        nextStruggle = now + STRUGGLE_EVERY * (0.8 + Math.random() * 0.4);
        const out = outputNear(undefined);
        if (out) EFFECTS.struggle(started.voice, out, now);
      }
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
      // Stops the clock too, so sounds already on their way (a Reload's last click) wait instead of playing unheard.
      void started?.context.suspend();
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
        traffic: Object.fromEntries([...started.trafficEngines].map(([id, engine]) => [id, engine.levels().loudness])),
        horns: Object.fromEntries([...started.horns].map(([key, horn]) => [key, horn.loudness()])),
        sirens: Object.fromEntries([...started.sirens].map(([id, siren]) => [id, siren.loudness()])),
        jet: started.jet.loudness(),
        radio: started.radio.loudness(),
      };
    },
  };
}

/** The sounds the soundboard can play one by one: each effect (with its variants), the engine, the sea and the Horns. */
export type SoundboardEffect =
  | Exclude<keyof typeof EFFECTS, 'punchHit' | 'destroyed'>
  | 'punchHit'
  | 'punchHitHeavy'
  | `destroyed:${PropKind}`;

/**
 * Every sound on its own, made exactly as in the game, for listening to them one by one (the dev-only sound page).
 * Starts its audio on the first call, which must come from a click.
 */
export function createSoundboard() {
  const files = loadClips();
  let started:
    | {
        context: AudioContext;
        out: GainNode;
        voice: Synth;
        engine: ReturnType<typeof createEngine>;
        waves: ReturnType<typeof createWaves>;
        horns: Record<HornTone, ReturnType<typeof createHorn>>;
        sirens: Record<SirenTone, ReturnType<typeof createSiren>>;
      }
    | undefined;
  const start = () => {
    if (!started) {
      const context = new AudioContext();
      const out = context.createGain();
      out.connect(context.destination);
      const noise = whiteNoise(context);
      const clips = files.decode(context);
      started = {
        context,
        out,
        voice: synth(context, noise, clips),
        engine: createEngine(context, clips, out),
        waves: createWaves(context, noise, out),
        horns: { high: createHorn(context, clips, out, 'high'), low: createHorn(context, clips, out, 'low') },
        sirens: { wail: createSiren(context, clips, out, 'wail'), yelp: createSiren(context, clips, out, 'yelp') },
      };
    }
    return started;
  };
  return {
    play(effect: SoundboardEffect) {
      const { context, out, voice } = start();
      const at = context.currentTime + 0.02;
      if (effect === 'punchHit' || effect === 'punchHitHeavy') return EFFECTS.punchHit(voice, out, at, effect === 'punchHitHeavy');
      if (effect.startsWith('destroyed:')) return EFFECTS.destroyed(voice, out, at, effect.slice('destroyed:'.length) as PropKind);
      EFFECTS[effect as Exclude<SoundboardEffect, 'punchHit' | 'punchHitHeavy' | `destroyed:${PropKind}`>](voice, out, at);
    },
    /** The engine running at `speed` (m/s), or off (null). */
    engine(speed: number | null) {
      start().engine(speed !== null, speed ?? 0, 0);
    },
    /** The sea as heard from its edge, or silent. */
    waves(on: boolean) {
      start().waves(on ? 0 : WAVES_REACH);
    },
    /** A Horn sounding, high or low, or silent (null). */
    horn(tone: HornTone | null) {
      const board = start();
      for (const [key, horn] of Object.entries(board.horns)) horn(key === tone, 0);
    },
    /** A Siren sounding, wailing or yelping, or silent (null). */
    siren(tone: SirenTone | null) {
      const board = start();
      for (const [key, siren] of Object.entries(board.sirens)) siren(key === tone, 0);
    },
  };
}
