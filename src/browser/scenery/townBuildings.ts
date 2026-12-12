import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CityLayout } from '../../game/district';
import type { Box } from '../../game/geometry';
import { SHOP, type ShopKind, type TownBuilding, type TownBuildingDesign } from '../../game/townBuildings';
import { pick, seededRandom } from '../../game/random';
import { boxGeometry, canvasTexture, glowMaterial, type SolidScenery } from './helpers';
import { dimIndoors } from './home';
import { PALETTE } from './palette';

const COLOURS = PALETTE.townBuildings;

/**
 * How the models' parts glow (see glowMaterial): a window lit after dark (its own light, dimmed by day as the City's
 * lights are; as bright as the plain buildings' windows, so that by day it shows no more than theirs), neon, and the
 * lamps by the doors and in the Shops' ceilings; how many windows of a building are lit after dark; how brightly the
 * lamps in a Shop's ceiling light it, all day long (a Shop is open).
 */
const GLOW = { window: 0.9, neon: 2.6, lamp: 1.5 };
const LIT_WINDOWS = 0.35;
const SHOP_LAMPS = 0.6;

/**
 * What the models' materials are, by name (tools/forma/*.forma): the walls and the accents, painted for each building
 * in turn; the windows' glass, some panes of which are lit after dark; neon tubes and lamps, which glow (after dark,
 * but the lamps in a Shop's ceiling, which burn all day).
 */
const PAINTED = new Set(['wall', 'accent']);
const WINDOWS = 'glass';
const LAMP = 'lamp';
const SHOP_LAMP = 'shop-lamp';
const isNeon = (name: string) => name.startsWith('neon');

/**
 * Each Shop's sign: its name, on the board over its windows (tools/forma/pharmacy.forma, gun-shop.forma), whose face is
 * so far in front of the building's middle; the board's middle so high over the floor, how big it is (m); how brightly
 * the sign shines after dark.
 */
const SIGNS: Record<ShopKind, { name: string; front: number }> = {
  pharmacy: { name: 'АПТЕКА', front: 6.1 },
  'gun-shop': { name: 'ЗБРОЯ', front: 6.14 },
};
const BOARD = { at: 3.4, width: 11.2, height: 0.8 };
const SIGN_GLOW = 0.6;

/**
 * Every Town Building: its design's model placed and turned as the building stands, its walls and accents in a paint
 * of its own, a share of its windows lit after dark; all of them merged into one mesh per material. The lamps in its
 * Shop's ceiling light what is in the Shop; the Shop's name is on the board over its windows. The camera keeps out of
 * their solids.
 */
export function createTownBuildings(city: CityLayout, models: Record<TownBuildingDesign, GLTF>): SolidScenery {
  const group = new THREE.Group();
  const parts = new Map<string, { material: THREE.Material; geometries: THREE.BufferGeometry[] }>();
  const into = (key: string, material: () => THREE.Material, geometry: THREE.BufferGeometry) => {
    const part = parts.get(key) ?? parts.set(key, { material: material(), geometries: [] }).get(key)!;
    part.geometries.push(geometry);
  };
  const random = seededRandom(2718);

  city.townBuildings.forEach((town, index) => {
    const paint = COLOURS.paints[index % COLOURS.paints.length]!;
    const placed = new THREE.Matrix4().makeRotationY(town.turn).setPosition(town.centre.x, town.centre.y, town.centre.z);
    const root = models[town.design].scene;
    root.updateMatrixWorld(true);
    root.traverse((node) => {
      if (!(node instanceof THREE.Mesh) || Array.isArray(node.material)) return;
      const source = node.material as THREE.MeshStandardMaterial;
      const name = source.name;
      const geometry = baked(node.geometry, placed.clone().multiply(node.matrixWorld));
      if (PAINTED.has(name)) {
        const colour = paint[name as 'wall' | 'accent'];
        into(`${name}:${colour}`, () => painted(source, colour), geometry);
      } else if (name === WINDOWS) {
        const { lit, dark } = windowPanes(geometry, random);
        if (dark) into(name, () => source.clone(), dark);
        for (const [colour, panes] of lit) into(`${name}:lit:${colour}`, () => litWindow(source, colour), panes);
      } else if (isNeon(name)) {
        into(name, () => glowMaterial(`#${source.color.getHexString()}`, GLOW.neon), geometry);
      } else if (name === LAMP) {
        into(name, () => glowMaterial(`#${source.color.getHexString()}`, GLOW.lamp), geometry);
      } else if (name === SHOP_LAMP) {
        into(name, () => glowMaterial(`#${source.color.getHexString()}`, GLOW.lamp, { cityLight: false }), geometry);
      } else {
        into(name, () => source.clone(), geometry);
      }
    });
  });

  const meshes = [...parts.values()].map(({ material, geometries }) => new THREE.Mesh(mergeGeometries(geometries), material));
  group.add(...meshes);
  for (const town of city.townBuildings) if (town.shop) group.add(shopSign(town, town.shop.kind));

  // The Shops are lit indoors by their own lamps, all day (and by the light from outside only a little).
  const rooms = city.townBuildings.flatMap(({ shop }) => (shop ? [roomOf(shop.room)] : []));
  if (rooms.length > 0) {
    for (const { material } of meshes) {
      if (material instanceof THREE.MeshStandardMaterial && !material.transparent) {
        dimIndoors(material, rooms, { lamps: SHOP_LAMPS, lampColour: COLOURS.shopLamps, glow: material.emissive.getHex() !== 0, allDay: true });
      }
    }
  }

  // The camera keeps out of their solids: the buildings whole, a Shop's walls round it.
  const proxies = city.solids.filter(({ kind }) => kind === 'town-building').map(({ box }) => boxGeometry(box));
  const obstacles: THREE.Object3D[] = [];
  if (proxies.length > 0) {
    const solid = new THREE.Mesh(mergeGeometries(proxies), new THREE.MeshBasicMaterial());
    solid.visible = false;
    group.add(solid);
    obstacles.push(solid);
  }
  return { group, obstacles };
}

/** A copy of a model's geometry moved by `matrix`: its positions and normals only, indexed, so that all of them merge. */
function baked(source: THREE.BufferGeometry, matrix: THREE.Matrix4) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', source.getAttribute('position').clone());
  const normal = source.getAttribute('normal');
  if (normal) geometry.setAttribute('normal', normal.clone());
  const count = geometry.getAttribute('position').count;
  geometry.setIndex(source.index ? Array.from(source.index.array) : Array.from({ length: count }, (_, i) => i));
  geometry.applyMatrix4(matrix);
  if (!normal) geometry.computeVertexNormals();
  return geometry;
}

/** A copy of a model's material in `colour`. */
function painted(source: THREE.MeshStandardMaterial, colour: string) {
  const material = source.clone();
  material.color.set(colour);
  return material;
}

/** A window pane lit from inside after dark in `colour`: its light dims by day as the City's lights do. */
function litWindow(source: THREE.MeshStandardMaterial, colour: string) {
  const material = source.clone();
  material.emissive.set(colour);
  material.emissiveIntensity = GLOW.window;
  material.userData.cityLight = { emissiveIntensity: GLOW.window };
  return material;
}

/**
 * A building's glass split into its panes (each a piece of the mesh on its own): LIT_WINDOWS of them, as `random`
 * picks, lit after dark, by the colour of their light; the rest dark.
 */
function windowPanes(geometry: THREE.BufferGeometry, random: () => number) {
  const position = geometry.getAttribute('position');
  const index = geometry.index!.array;
  // Vertices at one spot are one, though the mesh splits them by face: then each pane's triangles join up.
  const spots = new Map<string, number>();
  const spotOf = Array.from({ length: position.count }, (_, i) => {
    const key = `${Math.round(position.getX(i) * 200)},${Math.round(position.getY(i) * 200)},${Math.round(position.getZ(i) * 200)}`;
    return spots.get(key) ?? spots.set(key, spots.size).get(key)!;
  });
  const parent = Array.from({ length: spots.size }, (_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [root(spotOf[index[t]!]!), root(spotOf[index[t + 1]!]!), root(spotOf[index[t + 2]!]!)];
    parent[b] = a;
    parent[root(c)] = a;
  }
  const lightOf = new Map<number, string | null>();
  const dark: number[] = [];
  const litIndices = new Map<string, number[]>();
  for (let t = 0; t < index.length; t += 3) {
    const pane = root(spotOf[index[t]!]!);
    if (!lightOf.has(pane)) lightOf.set(pane, random() < LIT_WINDOWS ? pick(random, COLOURS.windowLight) : null);
    const colour = lightOf.get(pane)!;
    const into = colour === null ? dark : (litIndices.get(colour) ?? litIndices.set(colour, []).get(colour)!);
    into.push(index[t]!, index[t + 1]!, index[t + 2]!);
  }
  const withIndices = (indices: number[]) => {
    const part = geometry.clone();
    part.setIndex(indices);
    return part;
  };
  return {
    dark: dark.length > 0 ? withIndices(dark) : undefined,
    lit: new Map([...litIndices].map(([colour, indices]) => [colour, withIndices(indices)])),
  };
}

/**
 * A Shop's room as dimIndoors takes it: from under its floor to just under its ceiling, and half way into its walls (so
 * that their inner faces are indoors, their outer faces out of doors).
 */
function roomOf({ center: c, halfExtents: h }: Box) {
  const into = SHOP.wall / 2;
  return {
    west: c.x - h.x - into,
    east: c.x + h.x + into,
    bottom: c.y - h.y - 1,
    top: c.y + h.y - 0.01,
    north: c.z - h.z - into,
    south: c.z + h.z + into,
  };
}

/** The sign of the Shop of `kind` in `town`: just proud of the board over its windows, lit after dark. */
function shopSign({ centre, turn }: TownBuilding, kind: ShopKind) {
  const { name, front } = SIGNS[kind];
  const texture = signTexture(name, kind);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(BOARD.width, BOARD.height),
    new THREE.MeshStandardMaterial({ map: texture, emissive: '#ffffff', emissiveMap: texture, emissiveIntensity: SIGN_GLOW, roughness: 0.5 }),
  );
  // In the building's own frame its front looks towards +Z, as the plane does.
  sign.position
    .set(0, BOARD.at, front + 0.02)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), turn)
    .add(new THREE.Vector3(centre.x, centre.y, centre.z));
  sign.rotation.y = turn;
  return sign;
}

/** A Shop's sign: its name over the whole board, a mark either side of it (the Pharmacy's crosses, the Gun Shop's sights). */
function signTexture(name: string, kind: ShopKind) {
  const { board, letters, mark } = COLOURS.signs[kind];
  // As many pixels to the metre either way.
  const [width, height] = [BOARD.width * 120, BOARD.height * 120];
  const texture = canvasTexture(width, height, (c) => {
    c.fillStyle = board;
    c.fillRect(0, 0, width, height);
    c.fillStyle = letters;
    c.font = '800 70px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(name, width / 2, height / 2 + 4);
    const reach = c.measureText(name).width / 2 + 90;
    for (const x of [width / 2 - reach, width / 2 + reach]) MARKS[kind](c, x, height / 2, 30, mark);
  });
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

/** The marks either side of a Shop's name, `r` pixels from (x, y) to their ends, in `colour`. */
const MARKS: Record<ShopKind, (c: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string) => void> = {
  pharmacy(c, x, y, r, colour) {
    // A cross.
    c.fillStyle = colour;
    c.fillRect(x - r * 0.33, y - r, r * 0.66, r * 2);
    c.fillRect(x - r, y - r * 0.33, r * 2, r * 0.66);
  },
  'gun-shop'(c, x, y, r, colour) {
    // A gun's sight: a ring, a cross over it, a dot in its middle.
    c.strokeStyle = c.fillStyle = colour;
    c.lineWidth = r * 0.16;
    c.beginPath();
    c.arc(x, y, r * 0.65, 0, Math.PI * 2);
    c.stroke();
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
      c.beginPath();
      c.moveTo(x + dx * r * 0.3, y + dy * r * 0.3);
      c.lineTo(x + dx * r, y + dy * r);
      c.stroke();
    }
    c.beginPath();
    c.arc(x, y, r * 0.12, 0, Math.PI * 2);
    c.fill();
  },
};
