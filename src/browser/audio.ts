import type { WorldLayout } from '../game/district';
import { FIGHTER, VEHICLE_TYPES, type AirStrikeSnapshot, type GameEvent, type GameSnapshot, type HornTone, type PropKind, type SirenTone, type Vec3, type VehicleKind } from '../game/game';
import { distance } from '../game/geometry';
import { distanceToWater } from '../game/water';
import { loadSoundSettings, saveSoundSettings, type SoundSettings } from './soundSettings';
import { loadClips, type ClipName, type Clips } from './clips';
import { createRevs } from './engineRevs';
import { gearboxOf, REVVING_ENGINES, type RevvingEngine } from './engineSounds';
import { createLiveRadio } from './liveRadio';
import { createCarRadio, type CarRadio } from './radio';
import type { RadioState } from './radioDisplay';
import { stationOf, turnedDial } from './stations';

/**
 * Sound: effects for what happens in the game, running engines (the Player's, Traffic's), Horns, Sirens, the sea, all recordings
 * (see clips.ts), and the Radio, live from its Stations' streams (see liveRadio.ts)
 * or, the game's own Station, synthesised (see radio.ts). Sound only reads events and snapshots.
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
 * The common engine (of every Vehicle not in REVVING_ENGINES, see engineSounds.ts) is two recordings, one idling and one driving: it goes over from
 * the one to the other by `changed` (m/s), and each plays faster, and so higher, the faster the Vehicle goes (from its
 * first number at a standstill to its second flat out).
 */
const ENGINE = { changed: 9, idle: [1, 1.8], driving: [0.65, 1.35] } as const;
const ENGINE_IDLE_LOUDNESS = 0.07;
const ENGINE_SPEED_LOUDNESS = 0.08;
/**
 * A revving engine (see engineSounds.ts) is one even recording, which follows its revs (see engineRevs.ts) through its
 * gears: from idling to its highest revs it plays faster, and so higher, brighter (`bright`, Hz) and louder (`loud`);
 * off the throttle, duller and quieter by `coasting`.
 */
const REVVING = {
  bright: [260, 5720],
  loud: [0.16, 0.22],
  coasting: { bright: 0.65, loud: 0.7 },
  smoothing: 0.09,
} as const;
/** Traffic's engines sound this much quieter than the Player's, and fall silent this far off (m). */
const TRAFFIC_ENGINE_LOUDNESS = 0.45;
const TRAFFIC_HEARD = 90;
/** How loud a live Station plays, the volumes all the way up; and the Radio's volume at which the game's own plays as it was made. */
const LIVE_RADIO_LOUDNESS = 0.6;
const DEFAULT_RADIO_VOLUME = 0.7;
/** The dial takes at most one notch in this time (ms): a touchpad sends many. */
const DIAL_NOTCH = 120;
const HORN_LOUDNESS = 0.14;
const SIREN_LOUDNESS = 0.09;
/** A Drowning Player struggles audibly this often (s). */
const STRUGGLE_EVERY = 0.4;
/** How quickly (s) continuous sounds follow changes. */
const SMOOTHING = 0.08;
/**
 * The Fighter's engine: as loud as `loudness` right over the Player, half that `half` m off; while the warning runs,
 * unseen far off, it swells up to `far`; its pitch shifts by `doppler` of the true Doppler shift as it comes and goes;
 * it follows changes this slowly (s).
 */
const JET = { loudness: 0.5, half: 120, far: 0.17, doppler: 0.5, smoothing: 0.25 };

/** Each sound effect, played into `out` starting at `at`. */
const EFFECTS = {
  /** A Pistol, the Player's or a Police Officer's. */
  shot(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'pistol');
  },
  /** The Shotgun: its blast, then the pump racked back and forth. */
  shotgun(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'shotgun');
    clips.play(out, at + 0.38, 'pump');
  },
  smg(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'smg');
  },
  /** A Soldier's rifle (the Player's Rifle too). */
  rifle(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'rifle');
  },
  /** The Tank's gun. */
  cannon(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'cannon');
  },
  /** The Fighter's missile leaving it. */
  launch(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'launch');
  },
  /** The missile coming in on the Player: a shriek rising until it strikes, as long as its flight. */
  incoming(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'incoming');
  },
  /** A Blast, its debris falling after. */
  blast(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'blast');
  },
  /** A Firearm falling to the ground. */
  clatter(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'clatter');
  },
  ricochet(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'ricochet');
  },
  /** A bullet striking a Vehicle's bodywork. */
  bodywork(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'bodywork');
  },
  catchFire(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'catch-fire');
  },
  /** The magazine out, and another in. */
  reloadStarted(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'reload-start');
  },
  /** The slide racked. */
  reloadFinished(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'reload-finish');
  },
  wantedUp(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'wanted-up');
  },
  wantedDown(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'wanted-down');
  },
  pickup(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'pickup');
  },
  /** A punch at nothing. */
  whoosh(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'whoosh');
  },
  punchHit(clips: Clips, out: AudioNode, at: number, heavy: boolean) {
    clips.play(out, at, heavy ? 'punch-heavy' : 'punch');
  },
  bulletHit(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'bullet-hit');
  },
  /** Somebody falling: heard as they reach the ground. */
  knockedDown(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at + 0.35, 'knocked-down');
  },
  destroyed(clips: Clips, out: AudioNode, at: number, prop: PropKind | undefined) {
    clips.play(out, at, prop ?? 'crate');
  },
  /** A Vehicle's door opening, as the Player gets in or out. */
  door(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'door');
  },
  splash(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'splash');
  },
  /** The Player taking Damage. */
  damage(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'damage');
  },
  /** A Drowning Player's struggle, a moment of it. */
  struggle(clips: Clips, out: AudioNode, at: number) {
    clips.play(out, at, 'struggle');
  },
} as const;

/** A Vehicle's engine, sounding. */
interface Engine {
  /** Running (or not), at `speed` (m/s), `distance` metres from the Player. */
  (running: boolean, speed: number, distance: number): void;
  levels(): { pitch: number; loudness: number };
  stop(): void;
}

/** The engine of a Vehicle of `kind`, quiet until somebody sits in it (or drives it, in Traffic, `loud` times as loud). */
const createEngine = (context: AudioContext, clips: Clips, out: AudioNode, kind: VehicleKind, loud = 1): Engine => {
  const revving = REVVING_ENGINES[kind];
  return revving ? createRevvingEngine(context, clips, out, kind, revving, loud) : createCommonEngine(context, clips, out, loud);
};

/** The engine of a Vehicle of `kind`, revving through its gears. */
function createRevvingEngine(context: AudioContext, clips: Clips, out: AudioNode, kind: VehicleKind, engine: RevvingEngine, loud: number): Engine {
  const { bright, loud: level, coasting, smoothing } = REVVING;
  const loudness = context.createGain();
  loudness.gain.value = 0;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 0.5;
  filter.frequency.value = bright[0];
  filter.connect(loudness).connect(out);
  const loop = clips.loop(filter, engine.clip);
  const revsAt = createRevs(gearboxOf(kind, engine));

  const follow = (running: boolean, speed: number, distance: number) => {
    const now = context.currentTime;
    const { revs, pulling } = revsAt(speed, now);
    const between = ([low, high]: readonly [number, number]) => low + (high - low) * revs;
    loop.speed.setTargetAtTime(between(engine.speed), now, smoothing);
    const brightness = bright[0] * (bright[1] / bright[0]) ** revs * (pulling ? 1 : coasting.bright);
    filter.frequency.setTargetAtTime(brightness, now, smoothing);
    const heard = running ? between(level) * (pulling ? 1 : coasting.loud) * fade(distance) * loud : 0;
    loudness.gain.setTargetAtTime(heard, now, smoothing);
  };
  const stop = () => {
    loop.stop();
    loudness.disconnect();
  };
  return Object.assign(follow, { levels: () => ({ pitch: loop.speed.value, loudness: loudness.gain.value }), stop });
}

/** Every other Vehicle's engine, going over from idling to driving. */
function createCommonEngine(context: AudioContext, clips: Clips, out: AudioNode, loud: number): Engine {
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

/** The sea: waves washing in, swelling and ebbing slowly over it, so that it is not heard to go round. */
function createWaves(context: AudioContext, clips: Clips, out: AudioNode) {
  const swell = context.createGain();
  swell.gain.value = 0.7;
  const lfo = context.createOscillator();
  lfo.frequency.value = 0.11;
  const lfoDepth = context.createGain();
  lfoDepth.gain.value = 0.3;
  lfo.connect(lfoDepth).connect(swell.gain);
  const loudness = context.createGain();
  loudness.gain.value = 0;
  swell.connect(loudness).connect(out);
  clips.loop(swell, 'waves');
  lfo.start();

  const follow = (distanceToSea: number) => {
    const near = Math.max(0, 1 - distanceToSea / WAVES_REACH);
    loudness.gain.setTargetAtTime(WAVES_LOUDNESS * near * near, context.currentTime, SMOOTHING * 4);
  };
  return Object.assign(follow, { loudness: () => loudness.gain.value });
}

/** How loud a sound `distance` metres away is, 0..1. */
const fade = (distance: number, half = HALF_LOUDNESS_DISTANCE) => 1 / (1 + distance / half);

/** The Fighter's engine: a roar, dull far off and brighter as it comes, higher as it comes and lower as it goes; silent until it comes. */
function createJet(context: AudioContext, clips: Clips, out: AudioNode) {
  const loudness = context.createGain();
  loudness.gain.value = 0;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 400;
  filter.connect(loudness).connect(out);
  const roar = clips.loop(filter, 'jet');
  /** As loud as `level`, as bright as `brightness` (0..1), `pitch` times as high as recorded. */
  const follow = (level: number, brightness: number, pitch: number) => {
    const now = context.currentTime;
    loudness.gain.setTargetAtTime(level, now, JET.smoothing);
    filter.frequency.setTargetAtTime(400 + Math.min(1, brightness) * 7000, now, JET.smoothing);
    roar.speed.setTargetAtTime(pitch, now, JET.smoothing);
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
  /** The Radio of the Vehicle the Player is in; undefined in none, or while the game stands still. */
  radio(): RadioState | undefined;
  /** Turns the Radio's dial a notch, on or back: to the next Station, or off. */
  turnDial(way: 1 | -1): void;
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
        /** The engine of the Vehicle the Player is in, or was in last. */
        engine?: { vehicle: string; follow: Engine };
        waves: ReturnType<typeof createWaves>;
        jet: ReturnType<typeof createJet>;
        radio: CarRadio;
        /** The Radio's own volume, for the synthesised Station. */
        radioVolume: GainNode;
        /** The engines of Traffic and of the police cars near enough to hear, by `traffic:` or `police:` and the car's id. */
        trafficEngines: Map<string, Engine>;
        /** The Horns that have sounded, by `vehicle:` or `traffic:` and the Vehicle's id. */
        horns: Map<string, ReturnType<typeof createHorn>>;
        /** The Sirens that have sounded, by the Vehicle's id, or by `police:` and the police car's id. */
        sirens: Map<string, ReturnType<typeof createSiren>>;
      }
    | undefined;

  const liveRadio = createLiveRadio();
  let radio: RadioState | undefined;
  let dialTurned = -Infinity;

  const applySettings = () => {
    if (!started) return;
    const level = settings.muted || paused ? 0 : settings.volume;
    started.radioVolume.gain.setTargetAtTime(settings.radioVolume / DEFAULT_RADIO_VOLUME, started.context.currentTime, 0.03);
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
    const radioVolume = context.createGain();
    radioVolume.connect(master);
    const clips = files.decode(context);
    started = {
      context,
      clips,
      master,
      effects,
      waves: createWaves(context, clips, master),
      jet: createJet(context, clips, master),
      radio: createCarRadio(context, radioVolume),
      radioVolume,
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
      if (!engine) trafficEngines.set(key, (engine = createEngine(context, clips, master, car.kind, TRAFFIC_ENGINE_LOUDNESS)));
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
      const { clips } = started;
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
            play(event.from, (out, at) => sound(clips, out, at));
            const { impact } = event;
            // Off a wall or the ground, or a Vehicle's bodywork (a Target answers with its own hit), heard once the sound gets back.
            if (impact && !event.target && event.pedestrian === undefined && event.officer === undefined) {
              const echo = distance(event.from, impact.point) / SPEED_OF_SOUND;
              play(impact.point, (out, at) => (event.vehicle ? EFFECTS.bodywork(clips, out, at) : EFFECTS.ricochet(clips, out, at)), echo);
            }
            break;
          }
          case 'officer-shot': {
            // A Soldier's rifle cracks; a Police Officer's (or the SWAT's) Pistol bangs.
            const soldier = latest?.officers.some(({ id, force }) => id === event.officer && force === 'army');
            play(event.from, (out, at) => (soldier ? EFFECTS.rifle(clips, out, at) : EFFECTS.shot(clips, out, at)));
            const { impact } = event;
            // Striking the Player, the bullet is heard there (their Damage is heard on its own); missing, off what is behind them.
            if (impact) {
              const delay = distance(event.from, impact.point) / SPEED_OF_SOUND;
              const missed = event.vehicle ? EFFECTS.bodywork : EFFECTS.ricochet;
              play(impact.point, (out, at) => (event.hit ? EFFECTS.bulletHit(clips, out, at) : missed(clips, out, at)), event.hit ? 0 : delay);
            }
            break;
          }
          case 'tank-fired':
            boom(event.from, (out, at) => EFFECTS.cannon(clips, out, at));
            break;
          case 'blast':
            boom(event.at, (out, at) => EFFECTS.blast(clips, out, at));
            break;
          case 'vehicle-caught-fire':
            play(event.at, (out, at) => EFFECTS.catchFire(clips, out, at));
            break;
          case 'missile-launched':
            boom(event.from, (out, at) => EFFECTS.launch(clips, out, at));
            // Its shriek, rising as it comes in on the Player.
            play(player, (out, at) => EFFECTS.incoming(clips, out, at));
            break;
          case 'reload-started':
            play(player, (out, at) => EFFECTS.reloadStarted(clips, out, at));
            break;
          case 'reload-finished':
            play(player, (out, at) => EFFECTS.reloadFinished(clips, out, at));
            break;
          case 'pickup-taken':
            play(player, (out, at) => EFFECTS.pickup(clips, out, at));
            break;
          case 'weapon-dropped':
            play(event.at, (out, at) => EFFECTS.clatter(clips, out, at));
            break;
          case 'punch':
            if (!event.hit) play(event.point, (out, at) => EFFECTS.whoosh(clips, out, at));
            break;
          case 'target-hit':
          case 'pedestrian-hit':
          case 'officer-hit':
            play(event.point, (out, at) =>
              event.weapon === 'fists'
                ? EFFECTS.punchHit(clips, out, at, event.knockback)
                : EFFECTS.bulletHit(clips, out, at),
            );
            break;
          case 'pedestrian-knocked-down': {
            const pedestrian = latest?.pedestrians.find((candidate) => candidate.id === event.pedestrian);
            play(pedestrian?.position, (out, at) => EFFECTS.knockedDown(clips, out, at));
            break;
          }
          case 'officer-knocked-down': {
            const officer = latest?.officers.find((candidate) => candidate.id === event.officer);
            play(officer?.position, (out, at) => EFFECTS.knockedDown(clips, out, at));
            break;
          }
          case 'dummy-knocked-down': {
            const dummy = latest?.dummies.find((candidate) => candidate.id === event.dummy);
            play(dummy?.position, (out, at) => EFFECTS.knockedDown(clips, out, at));
            break;
          }
          case 'prop-destroyed': {
            const prop = latest?.props.find((candidate) => candidate.id === event.prop);
            play(prop?.position, (out, at) => EFFECTS.destroyed(clips, out, at, prop?.prop));
            break;
          }
          case 'street-lamp-knocked-down':
            play(event.position, (out, at) => EFFECTS.destroyed(clips, out, at, 'lamp-post'));
            break;
          case 'vehicle-exited': {
            const vehicle = latest?.vehicles.find((candidate) => candidate.id === event.vehicle);
            play(vehicle?.position, (out, at) => EFFECTS.door(clips, out, at));
            break;
          }
          case 'player-drowning':
            play(player, (out, at) => EFFECTS.splash(clips, out, at));
            break;
          case 'wanted-level-changed':
            // Death and Busted clear it in silence: the fade says enough.
            if (event.to > event.from) play(player, (out, at) => EFFECTS.wantedUp(clips, out, at));
            else if (event.cause !== 'death' && event.cause !== 'busted') play(player, (out, at) => EFFECTS.wantedDown(clips, out, at));
            break;
          case 'player-damaged':
            // Drowning is heard as the struggle, not blow by blow.
            if (event.cause !== 'drowning') play(player, (out, at) => EFFECTS.damage(clips, out, at));
            break;
          default:
            break;
        }
      }
    },

    update(snapshot) {
      const before = latest?.player.mode;
      latest = snapshot;
      if (!started) return;
      // Getting in, the door opens at once, as the Player reaches for it; getting out, as they step out (see handle).
      if (snapshot.player.mode === 'entering' && before !== 'entering') {
        const out = outputNear(undefined);
        if (out) EFFECTS.door(started.clips, out, started.context.currentTime);
      }
      // Only the Vehicle the Player is in runs its engine.
      const { player } = snapshot;
      const vehicle = snapshot.vehicles.find((candidate) => candidate.id === player.vehicle);
      if (vehicle && started.engine?.vehicle !== vehicle.id) {
        started.engine?.follow.stop();
        started.engine = { vehicle: vehicle.id, follow: createEngine(started.context, started.clips, started.master, vehicle.kind) };
      }
      started.engine?.follow(vehicle !== undefined, vehicle?.speed ?? 0, vehicle ? distance(vehicle.position, player.position) : 0);
      const radioOn = vehicle !== undefined && !player.dead && !paused;
      const station = radioOn ? stationOf(settings.station) : undefined;
      started.radio.setPlaying(station !== undefined && !station.stream);
      liveRadio.tune(station?.stream, settings.muted ? 0 : settings.volume * settings.radioVolume * LIVE_RADIO_LOUDNESS);
      radio = radioOn ? { station: settings.station, signal: station?.stream ? liveRadio.signal() : station ? 'playing' : 'off' } : undefined;
      started.waves(distanceToWater(layout, player.position));
      started.jet(...jetHeard(snapshot.strike, player.position));
      followTraffic(snapshot);
      // Drowning, they splash and gurgle until Death.
      const now = started.context.currentTime;
      if (player.movement === 'drowning' && !player.dead && !paused && now >= nextStruggle) {
        nextStruggle = now + STRUGGLE_EVERY * (0.8 + Math.random() * 0.4);
        const out = outputNear(undefined);
        if (out) EFFECTS.struggle(started.clips, out, now);
      }
    },

    settings: () => ({ ...settings }),

    radio: () => radio,

    turnDial(way) {
      const now = performance.now();
      if (now - dialTurned < DIAL_NOTCH) return;
      dialTurned = now;
      this.changeSettings({ station: turnedDial(settings.station, way) });
    },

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
        engine: started.engine?.follow.levels() ?? { pitch: 1, loudness: 0 },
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

/** The sounds the soundboard can play one by one: each effect (with its variants), the engines, the sea and the Horns. */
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
        clips: Clips;
        out: GainNode;
        engines: Map<VehicleKind, Engine>;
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
      const clips = files.decode(context);
      started = {
        context,
        clips,
        out,
        engines: new Map(),
        waves: createWaves(context, clips, out),
        horns: { high: createHorn(context, clips, out, 'high'), low: createHorn(context, clips, out, 'low') },
        sirens: { wail: createSiren(context, clips, out, 'wail'), yelp: createSiren(context, clips, out, 'yelp') },
      };
    }
    return started;
  };
  return {
    play(effect: SoundboardEffect) {
      const { context, clips, out } = start();
      const at = context.currentTime + 0.02;
      if (effect === 'punchHit' || effect === 'punchHitHeavy') return EFFECTS.punchHit(clips, out, at, effect === 'punchHitHeavy');
      if (effect.startsWith('destroyed:')) return EFFECTS.destroyed(clips, out, at, effect.slice('destroyed:'.length) as PropKind);
      EFFECTS[effect as Exclude<SoundboardEffect, 'punchHit' | 'punchHitHeavy' | `destroyed:${PropKind}`>](clips, out, at);
    },
    /** The engine of a Vehicle of `kind` running at `speed` (m/s), and no other; or none (null). */
    engine(kind: VehicleKind | null, speed = 0) {
      const { context, clips, out, engines } = start();
      if (kind && !engines.has(kind)) engines.set(kind, createEngine(context, clips, out, kind));
      for (const [key, engine] of engines) engine(key === kind, key === kind ? speed : 0, 0);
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
