import type * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VEHICLE_KINDS, type VehicleKind } from '../game/game';
import { TOWN_BUILDING_DESIGNS, type TownBuildingDesign } from '../game/townBuildings';

/** The models the game draws, loaded before it starts (see CREDITS.md for where they come from), by where they are. */
const MODELS = {
  /** The Player: a rigged character (body, hair and beard on one skeleton)… */
  player: 'models/player/character.glb',
  /** …and the moves it plays, made for the same skeleton. */
  playerMoves: 'models/player/animations.glb',
  /** The Pedestrians: a man and a woman, each with every hairstyle they may wear; they play the Player's moves. */
  pedestrianMale: 'models/pedestrians/male.glb',
  pedestrianFemale: 'models/pedestrians/female.glb',
  /** Each kind of Vehicle's body and wheels, named after it. */
  ...Object.fromEntries(VEHICLE_KINDS.map((kind) => [kind, `models/car/${kind}.glb`])),
  /** The Sea Rocks round Lighthouse Island, one rock for each kind. */
  seaRocks: 'models/rocks/sea-rocks.glb',
  /** The anchors at a container ship's bow. */
  anchor: 'models/ship/anchor.glb',
  /** The Club's furnishings, each its own part, named after its kind; and its disco ball. */
  clubProps: 'models/club/club-props.glb',
  /** The Pickups' models (but the Firearms', which are the ones the Player holds), each named after its kind. */
  pickups: 'models/pickups/pickups.glb',
  /** The Mansion's furnishings and its terraces' tables, chairs and loungers, each named after its kind. */
  mansionProps: 'models/mansion/mansion-props.glb',
  /** The Police Station: the whole building, inside and out; and its furnishings, each its own part, named after its kind. */
  policeStation: 'models/police/police-station.glb',
  policeStationProps: 'models/police/police-station-props.glb',
  /** The Police Officers' peaked cap. */
  policeCap: 'models/police/police-cap.glb',
  /** The SWAT's helmet and vest. */
  swatGear: 'models/police/swat-gear.glb',
  /** The Soldiers' helmet and rifle (the Player's Rifle too), and the Tank's shell. */
  armyGear: 'models/army/army-gear.glb',
  /** The Player's Shotgun and SMG. */
  weapons: 'models/weapons/weapons.glb',
  /** The Fighter that comes at six stars, and its missile. */
  fighter: 'models/army/fighter.glb',
  /** What stands on a Military Base, each its own part, named after its design; the radar's dish one more. */
  militaryBase: 'models/army/military-base.glb',
  /** A pylon of the Great Bridge (and of the Sunset Bridge), with its cables and its length of the deck's girders. */
  greatBridge: 'models/bridge/great-bridge.glb',
  /** What stands at the Speedway, each its own part, named after its design; a length of its Barriers and fences, a spectator. */
  speedway: 'models/speedway/speedway.glb',
  /** What stands in Palm Grove, each its own part, named after its design: the House Lots, the greens' furniture, the boats. */
  palmGrove: 'models/buildings/palm-grove.glb',
  /** Each design of Town Building, named after it: the whole building, its Shop's furnishings with it. */
  ...Object.fromEntries(TOWN_BUILDING_DESIGNS.map((design) => [design, `models/buildings/${design}.glb`])),
  /** The Mall: the whole building, its Shops' furnishings, the escalators and the Showcase with it. */
  mall: 'models/buildings/mall.glb',
  /** The Hospital: the whole building, inside and out; and its furnishings, each its own part, named after its kind. */
  hospital: 'models/buildings/hospital.glb',
  hospitalProps: 'models/buildings/hospital-props.glb',
} as Record<
  | 'player'
  | 'playerMoves'
  | 'pedestrianMale'
  | 'pedestrianFemale'
  | 'seaRocks'
  | 'anchor'
  | 'clubProps'
  | 'mansionProps'
  | 'pickups'
  | 'policeStation'
  | 'policeStationProps'
  | 'policeCap'
  | 'swatGear'
  | 'armyGear'
  | 'weapons'
  | 'fighter'
  | 'militaryBase'
  | 'greatBridge'
  | 'speedway'
  | 'palmGrove'
  | 'mall'
  | 'hospital'
  | 'hospitalProps'
  | VehicleKind
  | TownBuildingDesign,
  string
>;

export type Assets = Record<keyof typeof MODELS, GLTF>;

/**
 * Loads every model; `onProgress` gets 0..1, the average of how far each file has come (a file whose size the server
 * does not tell counts as not started until it is done), so the bar never goes back.
 */
export async function loadAssets(onProgress: (fraction: number) => void): Promise<Assets> {
  const loader = new GLTFLoader();
  const base = import.meta.env.BASE_URL;
  const done: Record<string, number> = {};
  const count = Object.keys(MODELS).length;
  const report = (name: string, fraction: number) => {
    done[name] = Math.max(done[name] ?? 0, Math.min(1, fraction));
    onProgress(Object.values(done).reduce((a, b) => a + b, 0) / count);
  };
  const entries = await Promise.all(
    Object.entries(MODELS).map(async ([name, path]) => {
      const gltf = await loader.loadAsync(base + path, (event: ProgressEvent) => {
        if (event.lengthComputable && event.total > 0) report(name, event.loaded / event.total);
      });
      report(name, 1);
      return [name, gltf] as const;
    }),
  );
  onProgress(1);
  return Object.fromEntries(entries) as Assets;
}

/** The part of a loaded model called `name`; `model` names the model in the error when it has none. */
export function childNamed(root: THREE.Object3D, name: string, model: string): THREE.Object3D {
  const found = root.getObjectByName(name);
  if (!found) throw new Error(`${model} has no "${name}"`);
  return found;
}
