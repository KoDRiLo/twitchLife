import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** The models the game draws, loaded before it starts (see CREDITS.md for where they come from). */
export interface Assets {
  /** The Player: a rigged character with all its animations. */
  player: GLTF;
  /** The Vehicle's body and wheels. */
  car: GLTF;
}

const MODELS = {
  player: 'models/player.glb',
  car: 'models/car/sedan-sports.glb',
} as const;

/** Loads every model; `onProgress` gets 0..1 as bytes arrive. */
export async function loadAssets(onProgress: (fraction: number) => void): Promise<Assets> {
  const loader = new GLTFLoader();
  const base = import.meta.env.BASE_URL;
  const received: Record<string, number> = {};
  const total: Record<string, number> = {};
  const report = () => {
    const sum = (values: Record<string, number>) => Object.values(values).reduce((a, b) => a + b, 0);
    const expected = sum(total);
    onProgress(expected > 0 ? Math.min(1, sum(received) / expected) : 0);
  };
  const load = (name: string, path: string) =>
    loader.loadAsync(base + path, (event: ProgressEvent) => {
      received[name] = event.loaded;
      if (event.lengthComputable) total[name] = event.total;
      report();
    });
  const [player, car] = await Promise.all([load('player', MODELS.player), load('car', MODELS.car)]);
  onProgress(1);
  return { player, car };
}
