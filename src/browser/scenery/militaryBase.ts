import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CityLayout } from '../../game/district';
import type { Area } from '../../game/designs';
import { BASE_HANGAR, baseFootprint, JET_HEIGHT, type BaseBuilding } from '../../game/militaryBase';
import { seededRandom } from '../../game/random';
import { childNamed } from '../assets';
import { bakedGeometry, boxGeometry, canvasTexture, glowMaterial, type SolidScenery } from './helpers';
import { dimIndoors } from './home';
import { litWindow, windowPanes } from './litWindows';
import { PALETTE } from './palette';

const COLOURS = PALETTE.militaryBase;

/** How the models' parts glow: a window lit after dark, how many are; the lamps outside and the red ones on the masts; how brightly a hangar's lamps light it, all day. */
const GLOW = { window: 0.9, lamp: 1.6, beacon: 2.6 };
const LIT_WINDOWS = 0.4;
const HANGAR_LAMPS = 0.55;

/** The radar's dish: how high over the ground its axis' foot is (m; see military-base.forma), and how fast it turns (rad/s). */
const DISH = { height: 5.5, turn: 0.9 };

/**
 * The runway's paint (m): the lines along its edges (so wide, so far in); the centre line's dashes; at each end the
 * threshold's stripes (how many each side of the middle, how long, how wide, how far apart), its number beyond them
 * (how high, how far in), and the two broad marks to touch down on. The lights along its edges so far apart, as big as
 * this. Painted `lift` over the ground.
 */
const RUNWAY = {
  edge: { width: 0.45, inset: 1.2 },
  dash: { width: 0.45, length: 9, gap: 6 },
  threshold: { each: 5, from: 4, length: 9, width: 1.1, every: 2.1, first: 1.9 },
  number: { at: 19, height: 6, width: 7 },
  touchdown: { from: 44, length: 14, width: 1.8, off: 4.6 },
  light: { every: 18, size: 0.22, out: 0.5 },
  lift: 0.015,
};

/** What is written on the boards: on which design, the board's middle in its own frame, how big it is (m; see military-base.forma). */
const BOARDS = {
  headquarters: { x: 0, y: 5.65, z: 4.63, width: 6.7, height: 1.3 },
  hangar: { x: 0, y: 8.2, z: 10.99, width: 5, height: 1.3 },
  // Over the way in, on the gatehouse's roof, both ways along the road (its own frame: across the road is x).
  gatehouse: { x: -0.4, y: 3.85, z: 0, width: 4.6, height: 0.9 },
};

/** How far in front of a board its sign is (m). */
const OFF = 0.02;

/** A Military Base: its buildings, jets, runway and signs; the radar's dish turns. */
export interface MilitaryBaseScenery extends SolidScenery {
  update(seconds: number): void;
}

/**
 * The Military Bases (their fences are drawn with the City's others: see createCheckpoints): each building the part of
 * the model named after it, all of them one mesh per material; some windows lit after dark, the hangars by their lamps
 * all day; the parked jets the Fighter's own model standing on its undercarriage; the runway's paint and the lights
 * along it. The camera keeps out of their solids.
 */
export function createMilitaryBases(city: CityLayout, model: GLTF, fighter: GLTF): MilitaryBaseScenery {
  const group = new THREE.Group();
  if (city.militaryBases.length === 0) return { group, obstacles: [], update: () => {} };
  const parts = new Map<string, { material: THREE.Material; geometries: THREE.BufferGeometry[] }>();
  const into = (key: string, material: () => THREE.Material, geometry: THREE.BufferGeometry) => {
    const part = parts.get(key) ?? parts.set(key, { material: material(), geometries: [] }).get(key)!;
    part.geometries.push(geometry);
  };
  const random = seededRandom(1944);
  const glowing = (source: THREE.MeshStandardMaterial, intensity: number, cityLight = true) => glowMaterial(`#${source.color.getHexString()}`, intensity, { cityLight });

  /** `root`'s meshes, their own shape moved by `placed`, each into the mesh of its material. */
  const draw = (root: THREE.Object3D, placed: THREE.Matrix4, prefix = '') => {
    root.updateWorldMatrix(true, true);
    const own = root.matrixWorld.clone().invert();
    root.traverse((node) => {
      if (!(node instanceof THREE.Mesh) || Array.isArray(node.material)) return;
      const source = node.material as THREE.MeshStandardMaterial;
      const { name } = source;
      const geometry = bakedGeometry(node.geometry, placed.clone().multiply(own).multiply(node.matrixWorld));
      if (!prefix && name === 'glass') {
        const { lit, dark } = windowPanes(geometry, random, LIT_WINDOWS, COLOURS.windowLight);
        if (dark) into(name, () => source.clone(), dark);
        for (const [colour, panes] of lit) into(`${name}:lit:${colour}`, () => litWindow(source, colour, GLOW.window), panes);
      } else if (name === 'lamp') into(name, () => glowing(source, GLOW.lamp), geometry);
      else if (name === 'beacon') into(name, () => glowing(source, GLOW.beacon), geometry);
      else if (name === 'hangar-lamp') into(name, () => glowing(source, GLOW.lamp, false), geometry);
      // A parked jet's engines are cold.
      else if (name === 'afterburner') into(`${prefix}${name}`, () => new THREE.MeshStandardMaterial({ color: '#141417', roughness: 0.8 }), geometry);
      else into(`${prefix}${name}`, () => source.clone(), geometry);
    });
  };

  const buildings = city.militaryBases.flatMap((base) => base.buildings);
  const placedAt = ({ centre, turn }: BaseBuilding) => new THREE.Matrix4().makeRotationY(turn).setPosition(centre.x, centre.y, centre.z);
  const dishes: THREE.Object3D[] = [];
  for (const building of buildings) {
    const placed = placedAt(building);
    draw(childNamed(model.scene, building.design, 'military-base.glb'), placed);
    if (building.design === 'jet') draw(fighter.scene, placed.clone().multiply(new THREE.Matrix4().makeTranslation(0, JET_HEIGHT, 0)), 'jet:');
    if (building.design === 'radar') {
      const dish = childNamed(model.scene, 'radar-dish', 'military-base.glb').clone();
      dish.position.set(building.centre.x, building.centre.y + DISH.height, building.centre.z);
      dishes.push(dish);
    }
  }
  const meshes = [...parts.values()].map(({ material, geometries }) => new THREE.Mesh(mergeGeometries(geometries), material));
  group.add(...meshes, ...dishes);

  // The hangars are lit by the lamps along their ceilings, all day long.
  const rooms = buildings.filter(({ design }) => design === 'hangar').map(hangarRoom);
  if (rooms.length > 0) {
    for (const { material } of meshes) {
      if (material instanceof THREE.MeshStandardMaterial && !material.transparent) {
        dimIndoors(material, rooms, { lamps: HANGAR_LAMPS, lampColour: COLOURS.hangarLamps, glow: material.emissive.getHex() !== 0, allDay: true });
      }
    }
  }

  let hangars = 0;
  for (const building of buildings) {
    if (building.design === 'headquarters') group.add(sign(building, BOARDS.headquarters, 'ШТАБ'));
    if (building.design === 'hangar') group.add(sign(building, BOARDS.hangar, `АНГАР ${++hangars}`));
    if (building.design === 'gatehouse') group.add(...gateSign(building));
  }
  for (const { runway } of city.militaryBases) group.add(...createRunway(runway));

  const proxies = city.solids.filter(({ kind }) => kind === 'military-base').map(({ box }) => boxGeometry(box));
  const solid = new THREE.Mesh(mergeGeometries(proxies), new THREE.MeshBasicMaterial());
  solid.visible = false;
  group.add(solid);
  return {
    group,
    obstacles: [solid],
    update(seconds) {
      for (const dish of dishes) dish.rotation.y = seconds * DISH.turn;
    },
  };
}

/** A hangar's room as dimIndoors takes it: between its walls, up to its roof, and half way into them. */
function hangarRoom(building: BaseBuilding) {
  const { west, east, north, south } = baseFootprint(building);
  const into = BASE_HANGAR.wall / 2;
  const floor = building.centre.y;
  return { west: west + into, east: east - into, north: north + into, south: south - into, bottom: floor - 1, top: floor + BASE_HANGAR.top - 0.15 };
}

/** `text` on a board of `building`, lit after dark; looking the way its front does, or, `back`, behind it. */
function sign(building: BaseBuilding, { x, y, z, width, height }: (typeof BOARDS)['hangar'], text: string, back = false) {
  const texture = signTexture(text, width, height);
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({ map: texture, emissive: '#ffffff', emissiveMap: texture, emissiveIntensity: 0.5, roughness: 0.6 }),
  );
  const { centre, turn } = building;
  board.position
    .set(x, y, z + (back ? -OFF : OFF))
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), turn)
    .add(new THREE.Vector3(centre.x, centre.y, centre.z));
  board.rotation.y = turn + (back ? Math.PI : 0);
  return board;
}

/** The base's name on the gatehouse's roof, to be read coming in and going out. */
function gateSign(gatehouse: BaseBuilding) {
  const board = BOARDS.gatehouse;
  const depth = 0.16;
  const behind = new THREE.Mesh(
    new THREE.BoxGeometry(board.width + 0.12, board.height + 0.12, depth),
    new THREE.MeshStandardMaterial({ color: COLOURS.signs.board, roughness: 0.8 }),
  );
  behind.position.set(board.x, board.y, board.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), gatehouse.turn).add(new THREE.Vector3(gatehouse.centre.x, gatehouse.centre.y, gatehouse.centre.z));
  behind.rotation.y = gatehouse.turn;
  return [
    behind,
    sign(gatehouse, { ...board, z: board.z + depth / 2 }, 'ВІЙСЬКОВА БАЗА'),
    sign(gatehouse, { ...board, z: board.z - depth / 2 }, 'ВІЙСЬКОВА БАЗА', true),
  ];
}

/** A sign's face: stencilled letters on olive, a thin border round them. */
function signTexture(text: string, metresWide: number, metresHigh: number) {
  const [width, height] = [Math.round(metresWide * 110), Math.round(metresHigh * 110)];
  const texture = canvasTexture(width, height, (c) => {
    c.fillStyle = COLOURS.signs.board;
    c.fillRect(0, 0, width, height);
    c.strokeStyle = COLOURS.signs.border;
    c.lineWidth = 5;
    c.strokeRect(8, 8, width - 16, height - 16);
    c.fillStyle = COLOURS.signs.letters;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    let size = height * 0.6;
    const font = () => `800 ${size}px system-ui, sans-serif`;
    c.font = font();
    const most = width - 60;
    const wide = c.measureText(text).width;
    if (wide > most) {
      size *= most / wide;
      c.font = font();
    }
    c.fillText(text, width / 2, height / 2 + size * 0.05);
  });
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

/**
 * A runway from west to east: its paint, and the lights along its edges, green across the end it is landed on from
 * (either) and red beyond it.
 */
function createRunway({ west, east, north, south }: Area): THREE.Object3D[] {
  const paint: THREE.BufferGeometry[] = [];
  const middle = (north + south) / 2;
  const { edge, dash, threshold, number, touchdown, light, lift } = RUNWAY;
  const stripe = (x0: number, x1: number, z0: number, z1: number) =>
    paint.push(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, lift, (z0 + z1) / 2));
  for (const z of [north + edge.inset, south - edge.inset - edge.width]) stripe(west + 1.5, east - 1.5, z, z + edge.width);
  // From each end: `at` metres in from it, whichever way that is.
  const numbers: THREE.Mesh[] = [];
  for (const [end, inwards, name] of [[west, 1, '09'], [east, -1, '27']] as const) {
    const from = (at: number, length: number, z0: number, z1: number) => {
      const [a, b] = [end + inwards * at, end + inwards * (at + length)];
      stripe(Math.min(a, b), Math.max(a, b), z0, z1);
    };
    for (const side of [-1, 1]) {
      for (let i = 0; i < threshold.each; i++) {
        const z = middle + side * (threshold.first + i * threshold.every);
        from(threshold.from, threshold.length, z - threshold.width / 2, z + threshold.width / 2);
      }
      const z = middle + side * touchdown.off;
      from(touchdown.from, touchdown.length, z - touchdown.width / 2, z + touchdown.width / 2);
    }
    const texture = canvasTexture(256, 220, (c) => {
      c.clearRect(0, 0, 256, 220);
      c.fillStyle = '#ffffff';
      c.font = '800 230px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(name, 128, 122);
    });
    const numeral = new THREE.Mesh(
      // To be read coming in over that end: its top further in.
      new THREE.PlaneGeometry(number.width, number.height).rotateX(-Math.PI / 2).rotateY(inwards > 0 ? -Math.PI / 2 : Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: texture, color: COLOURS.runwayPaint, alphaTest: 0.5, roughness: 0.7 }),
    );
    numeral.position.set(end + inwards * number.at, lift, middle);
    numbers.push(numeral);
  }
  const clear = number.at + number.height / 2 + 3;
  for (let x = west + clear; x + dash.length < east - clear; x += dash.length + dash.gap) stripe(x, x + dash.length, middle - dash.width / 2, middle + dash.width / 2);

  const lamps = { edge: [] as THREE.BufferGeometry[], start: [] as THREE.BufferGeometry[], end: [] as THREE.BufferGeometry[] };
  const lamp = (x: number, z: number) => new THREE.BoxGeometry(light.size, light.size, light.size).translate(x, light.size / 2 + 0.05, z);
  const along = Math.round((east - west) / light.every);
  for (let i = 1; i < along; i++) {
    const x = west + ((east - west) * i) / along;
    lamps.edge.push(lamp(x, north - light.out), lamp(x, south + light.out));
  }
  for (let z = north + 1; z < south; z += 2) {
    lamps.start.push(lamp(west - light.out, z));
    lamps.end.push(lamp(east + light.out, z));
  }
  return [
    new THREE.Mesh(mergeGeometries(paint), new THREE.MeshStandardMaterial({ color: COLOURS.runwayPaint, roughness: 0.7 })),
    ...numbers,
    new THREE.Mesh(mergeGeometries(lamps.edge), glowMaterial(COLOURS.runwayEdge, 2.2)),
    new THREE.Mesh(mergeGeometries(lamps.start), glowMaterial(COLOURS.runwayStart, 2.2)),
    new THREE.Mesh(mergeGeometries(lamps.end), glowMaterial(COLOURS.runwayEnd, 2.2)),
  ];
}
