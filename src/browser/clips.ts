/**
 * The recordings the game's sounds are made of, generated with Stable Audio 3, the older ones with AudioGen (see
 * public/sounds/README.md).
 */

/**
 * Each clip (public/sounds/<name>.ogg), and how loud it is played. The files are normalised to the same peak; these
 * set them against each other.
 */
export const CLIPS = {
  pistol: 0.68,
  shotgun: 0.92,
  smg: 0.32,
  rifle: 0.54,
  cannon: 1.6,
  door: 1.21,
  'catch-fire': 0.59,
  launch: 0.157,
  incoming: 0.144,
  blast: 1.749,
  clatter: 0.034,
  ricochet: 0.134,
  bodywork: 0.144,
  'reload-start': 0.053,
  'reload-finish': 0.046,
  pump: 0.053,
  'bullet-hit': 0.273,
  whoosh: 0.049,
  punch: 0.645,
  'punch-heavy': 0.949,
  'knocked-down': 0.794,
  damage: 1.073,
  crate: 0.238,
  hydrant: 0.323,
  'lamp-post': 0.343,
  splash: 0.305,
  struggle: 0.091,
  pickup: 0.146,
  'wanted-up': 0.063,
  'wanted-down': 0.104,
  // These go round and round without a seam.
  'engine-idle': 2.8,
  'engine-driving': 3.12,
  'engine-sedan-classic': 2.07,
  'engine-tractor': 2.12,
  'engine-suv': 2.07,
  'engine-big': 2.37,
  'engine-gt': 2.46,
  'engine-racer': 2.68,
  'engine-sports': 3.11,
  'horn-high': 4.73,
  'horn-low': 3.05,
  'siren-wail': 1.58,
  'siren-yelp': 1.7,
  waves: 0.597,
  jet: 1.033,
} as const;

export type ClipName = keyof typeof CLIPS;

export interface Clips {
  /** Plays the clip `name` once into `out` at `at` (AudioContext time); silent if it has not loaded. */
  play(out: AudioNode, at: number, name: ClipName): void;
  /** Plays the clip `name` round and round into `out`, from somewhere in it, once it has loaded, until stopped. */
  loop(out: AudioNode, name: ClipName): ClipLoop;
}

export interface ClipLoop {
  /** How fast it plays, and so how high it sounds: 1 is as recorded. */
  speed: AudioParam;
  stop(): void;
}

/** How much (either way) each playing's speed, and so its pitch, differs, so that one shot after another is not heard as the same. */
const CLIP_VARIATION = 0.05;
/** These are always the same: signals, and the missile, whose shriek lasts just as long as its flight. */
const UNVARIED: ReadonlySet<ClipName> = new Set(['pickup', 'wanted-up', 'wanted-down', 'incoming']);

/** Starts fetching every clip at once; `decode` makes them ready to play once there is an AudioContext (after a click). */
export function loadClips(): { decode(context: AudioContext): Clips } {
  const files = (Object.keys(CLIPS) as ClipName[]).map((name) => {
    const file = fetch(`${import.meta.env.BASE_URL}sounds/${name}.ogg`).then((response) => {
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      return response.arrayBuffer();
    });
    // Handled here too, as it may fail long before `decode` waits for it.
    file.catch((error: unknown) => console.warn(`Sound ${name} did not load:`, error));
    return [name, file] as const;
  });

  return {
    decode(context) {
      const buffers = new Map<ClipName, AudioBuffer>();
      const loading = new Map(
        files.map(([name, file]) => [
          name,
          file
            .then((data) => context.decodeAudioData(data))
            .then((buffer) => void buffers.set(name, buffer))
            .catch((error: unknown) => console.warn(`Sound ${name} cannot be played:`, error)),
        ]),
      );
      const sourceOf = (out: AudioNode, name: ClipName) => {
        const source = context.createBufferSource();
        const gain = context.createGain();
        gain.gain.value = CLIPS[name];
        source.connect(gain).connect(out);
        return source;
      };
      return {
        play(out, at, name) {
          const buffer = buffers.get(name);
          if (!buffer) return;
          const source = sourceOf(out, name);
          source.buffer = buffer;
          if (!UNVARIED.has(name)) source.playbackRate.value = 1 + (Math.random() * 2 - 1) * CLIP_VARIATION;
          source.start(at);
        },
        loop(out, name) {
          const source = sourceOf(out, name);
          source.loop = true;
          let state: 'loading' | 'playing' | 'stopped' = 'loading';
          const begin = () => {
            const buffer = buffers.get(name);
            if (!buffer || state !== 'loading') return;
            state = 'playing';
            source.buffer = buffer;
            // Not all from the same place, or a street's engines would throb as one.
            source.start(0, Math.random() * buffer.duration);
          };
          if (buffers.has(name)) begin();
          else void loading.get(name)?.then(begin);
          return {
            speed: source.playbackRate,
            stop() {
              if (state === 'playing') source.stop();
              state = 'stopped';
            },
          };
        },
      };
    },
  };
}
