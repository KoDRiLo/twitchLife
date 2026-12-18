/**
 * The sounds that are recordings: generated with AudioGen (see public/sounds/README.md), not synthesised as those in
 * audio.ts are.
 */

/**
 * Each clip (public/sounds/<name>.ogg), and how loud it is played. The files are normalised to the same peak; these
 * set them against each other and against the synthesised sounds.
 */
export const CLIPS = {
  pistol: 0.68,
  shotgun: 0.92,
  smg: 0.32,
  rifle: 0.54,
  cannon: 1.6,
} as const;

export type ClipName = keyof typeof CLIPS;

/** Plays the clip `name` into `out` at `at` (AudioContext time); silent if it has not loaded. */
export type PlayClip = (out: AudioNode, at: number, name: ClipName) => void;

/** How much (either way) each playing's speed, and so its pitch, differs, so that one shot after another is not heard as the same. */
const CLIP_VARIATION = 0.05;

/** Starts fetching every clip at once; `decode` makes them ready to play once there is an AudioContext (after a click). */
export function loadClips(): { decode(context: AudioContext): PlayClip } {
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
      for (const [name, file] of files) {
        file
          .then((data) => context.decodeAudioData(data))
          .then((buffer) => buffers.set(name, buffer))
          .catch((error: unknown) => console.warn(`Sound ${name} cannot be played:`, error));
      }
      return (out, at, name) => {
        const buffer = buffers.get(name);
        if (!buffer) return;
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = 1 + (Math.random() * 2 - 1) * CLIP_VARIATION;
        const gain = context.createGain();
        gain.gain.value = CLIPS[name];
        source.connect(gain).connect(out);
        source.start(at);
      };
    },
  };
}
