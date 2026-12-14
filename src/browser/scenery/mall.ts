import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CityLayout } from '../../game/district';
import { VEHICLE_TYPES } from '../../game/game';
import { MALL, mallParts, type Mall } from '../../game/mall';
import { childNamed } from '../assets';
import { createVehicleModel } from '../vehicleModel';
import { bakedGeometry, boxGeometry, canvasTexture, glowMaterial, type SolidScenery } from './helpers';
import { dimIndoors } from './home';
import { PALETTE } from './palette';

const COLOURS = PALETTE.mall;

/**
 * How the model's parts glow (see glowMaterial): its neon, its lamps, the screens in its Shops; its windows upstairs,
 * lit from inside after dark (as brightly as the plain buildings' windows); the fountain's water and its jets.
 */
const GLOW = { neon: 2.6, lamp: 1.2, screen: 1.3, window: 0.9, water: { water: 0.25, jet: 0.4 } };
/** How brightly the Mall's lamps light it inside, all day long (it is open). */
const LAMPS = 0.4;
/** The car on the Showcase's turntable, and how fast the turntable turns it round (rad/s). */
const SHOWCASE = { car: 'race-future', turn: 0.3 } as const;
/**
 * The fountain's jets: how many round it; how high the water stands (m over the floor), the jets rising and falling
 * from it, every other one out of step with the rest: how fast (rad/s), by how much of their height.
 */
const JETS = { count: 16, water: 0.35, pace: 2.2, reach: 0.12 };
/**
 * The neon rings hanging over the Showcase (their parts in the model), the light running down from the highest to the
 * lowest and round again: how fast (rad/s); how dim a ring gets (a share of its brightest).
 */
const HALOS = { parts: ['halo_pink', 'halo_cyan', 'halo_yellow'], pace: 2.4, low: 0.35 };
/** The model's parts drawn on their own: the turntable, the jets, the rings, the directory's face. */
const APART = new Set(['turntable', 'jets', 'directory_face', ...HALOS.parts]);

/** The Malls, and what moves in them: the turntable with its car, the fountain's jets, the light in the rings. */
export function createMalls(city: CityLayout, model: GLTF, car: GLTF): SolidScenery & { update(seconds: number): void } {
  const group = new THREE.Group();
  const obstacles: THREE.Object3D[] = [];
  const updates: ((seconds: number) => void)[] = [];
  for (const mall of city.malls) {
    const built = createMall(mall, model, car);
    group.add(built.group);
    obstacles.push(...built.obstacles);
    updates.push(built.update);
  }
  return { group, obstacles, update: (seconds) => updates.forEach((update) => update(seconds)) };
}

/**
 * The Mall «Coral Bay Mall» (tools/forma/mall.forma) where it stands, merged into one mesh per material: its neon and
 * lamps glowing (those out on the street only after dark, as the City's lights do; inside, all day), its windows
 * upstairs lit after dark, the inside lit by its lamps all day long. On the Showcase the turntable turns a car round,
 * the jets rise and fall, the light runs down the rings over it; the directory by the entrance hall shows its plan. The
 * camera keeps out of its walls, floors and roof, its Shops, its escalators and the Showcase.
 */
function createMall(mall: Mall, model: GLTF, carModel: GLTF) {
  const group = new THREE.Group();
  const root = model.scene;
  root.updateMatrixWorld(true);
  const placed = new THREE.Matrix4().makeTranslation(mall.centre.x, mall.floor, mall.centre.z);
  const made = new Map<string, THREE.Material>();
  const materialOf = (source: THREE.Material) => made.get(source.name) ?? made.set(source.name, materialFor(source as THREE.MeshStandardMaterial)).get(source.name)!;
  const part = (name: string) => childNamed(root, name, 'mall.glb');

  // Every part but those drawn on their own, merged by its material.
  const merged = new Map<THREE.Material, THREE.BufferGeometry[]>();
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || Array.isArray(node.material) || isWithin(node, APART)) return;
    const material = materialOf(node.material);
    const geometries = merged.get(material) ?? merged.set(material, []).get(material)!;
    geometries.push(bakedGeometry(node.geometry, placed.clone().multiply(node.matrixWorld)));
  });
  for (const [material, geometries] of merged) group.add(new THREE.Mesh(mergeGeometries(geometries), material));

  // The turntable on the Showcase's podium, turning round the Mall's middle (the car goes on it below).
  const turntable = new THREE.Group();
  turntable.position.set(mall.showcase.centre.x, mall.floor, mall.showcase.centre.z);
  const table = part('turntable').clone();
  part('turntable').matrixWorld.decompose(table.position, table.quaternion, table.scale);
  table.traverse((node) => {
    if (node instanceof THREE.Mesh && !Array.isArray(node.material)) node.material = materialOf(node.material);
  });
  turntable.add(table);
  group.add(turntable);

  // The jets, from the water up, each half of them on its own so that they rise and fall in turn.
  const jet = meshIn(part('jets'));
  const fromWater = new THREE.Matrix4().makeTranslation(0, -JETS.water, 0).multiply(jet.matrixWorld);
  const jets = everyOtherJet(bakedGeometry(jet.geometry, fromWater)).map((geometry, i) => {
    const mesh = new THREE.Mesh(geometry, materialOf(jet.material as THREE.Material));
    mesh.position.set(mall.centre.x, mall.floor + JETS.water, mall.centre.z);
    group.add(mesh);
    return { mesh, phase: i * Math.PI };
  });

  // The rings, each its own neon, to light up in turn.
  const halos = HALOS.parts.map((name, i) => {
    const ring = meshIn(part(name));
    const material = glowMaterial(`#${(ring.material as THREE.MeshStandardMaterial).color.getHexString()}`, GLOW.neon, { cityLight: false });
    group.add(new THREE.Mesh(bakedGeometry(ring.geometry, placed.clone().multiply(ring.matrixWorld)), material));
    return { material, full: material.color.clone(), phase: (i * 2 * Math.PI) / HALOS.parts.length };
  });

  // The directory: the Mall's plan, lit from behind, on its face (which looks west, out of the model's part).
  const face = new THREE.Box3().setFromObject(meshIn(part('directory_face'))).applyMatrix4(placed);
  const directory = new THREE.Mesh(
    new THREE.PlaneGeometry(face.max.z - face.min.z, face.max.y - face.min.y),
    new THREE.MeshBasicMaterial({ map: directoryTexture(mall, { x: face.min.x, z: (face.min.z + face.max.z) / 2 }) }),
  );
  directory.rotation.y = -Math.PI / 2;
  directory.position.set(face.min.x - 0.003, (face.min.y + face.max.y) / 2, (face.min.z + face.max.z) / 2);
  group.add(directory);

  // Indoors, from half way into its walls to just under its roof's top: lit by its lamps all day; the light from
  // outside comes in only a little (the atrium's too, under the vault).
  const { building } = mall;
  const into = MALL.wall / 2;
  const rooms = [
    {
      west: building.center.x - building.halfExtents.x + into,
      east: building.center.x + building.halfExtents.x - into,
      north: building.center.z - building.halfExtents.z + into,
      south: building.center.z + building.halfExtents.z - into,
      bottom: mall.floor - 1,
      top: mall.ceiling + MALL.roof - 0.05,
    },
  ];
  const lit = new Set<THREE.MeshStandardMaterial>();
  group.traverse((node) => {
    if (node instanceof THREE.Mesh && node.material instanceof THREE.MeshStandardMaterial && !node.material.transparent) lit.add(node.material);
  });
  for (const material of lit) {
    dimIndoors(material, rooms, { lamps: LAMPS, lampColour: COLOURS.lamps, glow: material.emissive.getHex() !== 0, allDay: true });
  }

  // The car on the turntable, its lights on (it is lit indoors as every Vehicle is: its materials are every one's).
  const car = createVehicleModel(carModel, VEHICLE_TYPES[SHOWCASE.car]);
  car.setLights(true);
  const carBox = new THREE.Box3().setFromObject(car.object);
  const tableTop = new THREE.Box3().setFromObject(part('turntable_disc')).max.y;
  car.object.position.set(-(carBox.min.x + carBox.max.x) / 2, tableTop - carBox.min.y, -(carBox.min.z + carBox.max.z) / 2);
  turntable.add(car.object);

  // The camera keeps out of the walls, the floors and the roof, the Shops, the escalators and the Showcase.
  const parts = mallParts(mall);
  const solid = new THREE.Mesh(
    mergeGeometries([...parts.shops, ...parts.front, ...parts.floors, ...parts.roof, ...parts.parapet, ...parts.escalators, ...parts.showcase].map(boxGeometry)),
    new THREE.MeshBasicMaterial(),
  );
  solid.visible = false;
  group.add(solid);

  return {
    group,
    obstacles: [solid],
    update(seconds: number) {
      turntable.rotation.y = seconds * SHOWCASE.turn;
      for (const { mesh, phase } of jets) mesh.scale.y = 1 + JETS.reach * Math.sin(seconds * JETS.pace + phase);
      for (const { material, full, phase } of halos) {
        const wave = 0.5 + 0.5 * Math.sin(seconds * HALOS.pace - phase);
        material.color.copy(full).multiplyScalar(HALOS.low + (1 - HALOS.low) * wave);
      }
    },
  };
}

/**
 * The model's material `source` as the Mall draws it, by its name: neon and lamps glow (those whose names start
 * «street-» out on the street, going out by day as the City's lights do; the rest inside, all day); the screens glow;
 * the windows are lit after dark; glass and water are clear (and hide nothing behind them).
 */
function materialFor(source: THREE.MeshStandardMaterial): THREE.Material {
  const { name } = source;
  const colour = `#${source.color.getHexString()}`;
  if (name === 'street-lamp') return glowMaterial(colour, GLOW.lamp);
  if (name.startsWith('street-neon')) return glowMaterial(colour, GLOW.neon);
  if (name.startsWith('neon')) return glowMaterial(colour, GLOW.neon, { cityLight: false });
  if (name === 'lamp') return glowMaterial(colour, GLOW.lamp, { cityLight: false });
  if (name === 'screen') return glowMaterial(colour, GLOW.screen, { cityLight: false });
  const material = source.clone();
  if (name === 'window') {
    material.emissive.set(COLOURS.windowLight);
    material.emissiveIntensity = GLOW.window;
    material.userData.cityLight = { emissiveIntensity: GLOW.window };
  }
  if (name === 'water' || name === 'jet') {
    // Nothing clear is lit indoors (see lightEverythingIndoors): the fountain's water shines a little of itself, as
    // if lit by the lamps round it, so that it does not go dark at night.
    material.emissive.copy(material.color);
    material.emissiveIntensity = GLOW.water[name];
  }
  if (material.transparent) material.depthWrite = false;
  return material;
}

/** Whether `node` is one of the model's parts called one of `names`, or in one of them. */
function isWithin(node: THREE.Object3D, names: Set<string>) {
  for (let at: THREE.Object3D | null = node; at; at = at.parent) if (names.has(at.name)) return true;
  return false;
}

/** The mesh that `node` is, or the first in it. */
function meshIn(node: THREE.Object3D): THREE.Mesh {
  let found: THREE.Mesh | undefined;
  node.traverse((object) => {
    if (!found && object instanceof THREE.Mesh) found = object;
  });
  if (!found) throw new Error(`mall.glb has no mesh in "${node.name}"`);
  return found;
}

/** The jets' `geometry` (round the y axis, JETS.count of them evenly round it, the first along +x) in two: every other jet. */
function everyOtherJet(geometry: THREE.BufferGeometry) {
  const position = geometry.getAttribute('position');
  const index = geometry.index!.array;
  const halves: number[][] = [[], []];
  for (let t = 0; t < index.length; t += 3) {
    let [x, z] = [0, 0];
    for (let k = 0; k < 3; k++) {
      x += position.getX(index[t + k]!);
      z += position.getZ(index[t + k]!);
    }
    const jet = Math.round(Math.atan2(z, x) / ((2 * Math.PI) / JETS.count));
    halves[((jet % 2) + 2) % 2]!.push(index[t]!, index[t + 1]!, index[t + 2]!);
  }
  return halves.map((indices) => {
    const half = geometry.clone();
    half.setIndex(indices);
    return half;
  });
}

/**
 * The directory's face: the Mall's plan as one sees it facing the directory, east (looking up) at the top and south to
 * the right: each Shop in a colour, the atrium with the Showcase in it and the escalators, the entrance hall; a pink
 * dot where the directory stands (`here`, a world point).
 */
function directoryTexture(mall: Mall, here: { x: number; z: number }) {
  const C = COLOURS.directory;
  const [width, height] = [300, 860];
  const { width: long, depth: wide, shops, atrium, hall } = MALL;
  /** Pixels to the metre, and where the plan's top left corner (its north east corner) is on the canvas. */
  const scale = (width - 36) / wide;
  const [left, top] = [18, 172];
  const { x: cx, z: cz } = mall.centre;
  const at = (x: number, z: number): [number, number] => [left + (z - cz + wide / 2) * scale, top + (cx + long / 2 - x) * scale];
  /** The canvas's rectangle over the Mall's own (west, east, north, south; in its own frame), as fillRect takes it. */
  const area = (w: number, e: number, n: number, s: number): [number, number, number, number] => {
    const [x, y] = at(cx + e, cz + n);
    return [x, y, (s - n) * scale, (e - w) * scale];
  };
  const texture = canvasTexture(width, height, (c) => {
    c.fillStyle = C.ground;
    c.fillRect(0, 0, width, height);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = C.title;
    c.font = '800 38px system-ui, sans-serif';
    c.fillText('CORAL BAY', width / 2, 48);
    c.fillStyle = C.here;
    c.font = '800 46px system-ui, sans-serif';
    c.fillText('MALL', width / 2, 96);
    c.fillStyle = C.text;
    c.font = '600 20px system-ui, sans-serif';
    c.fillText('D I R E C T O R Y', width / 2, 140);

    // The building, its floor, the Shops round it in their rows (each 6 deep), the entrance hall.
    c.fillStyle = C.floor;
    c.fillRect(...area(-long / 2, long / 2, -wide / 2, wide / 2));
    const deep = 6;
    const row = (count: number, from: number, to: number, place: (a: number, b: number) => [number, number, number, number]) =>
      Array.from({ length: count }, (_, i) => place(from + ((to - from) * i) / count, from + ((to - from) * (i + 1)) / count));
    const cells = [
      ...row(5, shops.west, shops.east, (a, b) => [a, b, shops.north - deep, shops.north]),
      ...row(2, shops.west, -hall / 2, (a, b) => [a, b, shops.south, shops.south + deep]),
      ...row(2, hall / 2, shops.east, (a, b) => [a, b, shops.south, shops.south + deep]),
      ...row(3, shops.north, shops.south, (a, b) => [shops.west - deep, shops.west, a, b]),
      ...row(3, shops.north, shops.south, (a, b) => [shops.east, shops.east + deep, a, b]),
    ];
    cells.forEach(([w, e, n, s], i) => {
      c.fillStyle = C.shops[i % C.shops.length]!;
      const [x, y, dx, dy] = area(w, e, n, s);
      c.fillRect(x + 2, y + 2, dx - 4, dy - 4);
    });
    c.fillStyle = C.hall;
    c.fillRect(...area(-hall / 2, hall / 2, shops.south, wide / 2));
    c.strokeStyle = C.outline;
    c.lineWidth = 3;
    c.strokeRect(...area(-long / 2, long / 2, -wide / 2, wide / 2));

    // The atrium, the escalators along its edges, the fountain with the podium in its middle.
    c.fillStyle = C.atrium;
    c.fillRect(...area(atrium.west, atrium.east, atrium.north, atrium.south));
    c.fillStyle = C.escalator;
    for (const { steps } of mall.escalators) {
      const xs = steps.flatMap(({ center, halfExtents }) => [center.x - halfExtents.x, center.x + halfExtents.x]);
      const zs = steps.flatMap(({ center, halfExtents }) => [center.z - halfExtents.z, center.z + halfExtents.z]);
      c.fillRect(...area(Math.min(...xs) - cx, Math.max(...xs) - cx, Math.min(...zs) - cz, Math.max(...zs) - cz));
    }
    const [fx, fy] = at(mall.showcase.centre.x, mall.showcase.centre.z);
    c.fillStyle = C.water;
    c.beginPath();
    c.arc(fx, fy, mall.showcase.radius * scale, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = C.podium;
    c.beginPath();
    c.arc(fx, fy, mall.showcase.podium * scale, 0, Math.PI * 2);
    c.fill();

    // Here.
    const [hx, hy] = at(here.x, here.z);
    c.fillStyle = C.here;
    c.strokeStyle = '#ffffff';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(hx, hy, 9, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // What is what.
    const legend = top + long * scale + 46;
    c.textAlign = 'left';
    c.font = '700 21px system-ui, sans-serif';
    const key = (y: number, colour: string, label: string, round: boolean) => {
      c.fillStyle = colour;
      c.beginPath();
      if (round) c.arc(34, y, 10, 0, Math.PI * 2);
      else c.rect(24, y - 8, 20, 16);
      c.fill();
      c.fillStyle = C.text;
      c.fillText(label, 60, y + 1);
    };
    key(legend, C.here, 'YOU ARE HERE', true);
    key(legend + 40, C.escalator, 'ESCALATORS', false);
    key(legend + 80, C.water, 'SHOWCASE', true);
    c.textAlign = 'center';
    c.fillStyle = C.title;
    c.font = '700 19px system-ui, sans-serif';
    c.fillText('OPEN EVERY DAY', width / 2, height - 30);
  });
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}
