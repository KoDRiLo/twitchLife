import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WorldLayout } from '../../game/district';
import type { Box } from '../../game/geometry';
import { PALETTE } from './palette';
import { pick, seededRandom } from '../../game/random';
import { addTo, glowMaterial, type SolidScenery } from './helpers';

/** Size of one window cell on a facade, in metres (one storey high). */
const WINDOW_CELL = 4;
/** The window texture holds this many cells per side, with a different lit pattern in each. */
const TEXTURE_CELLS = 8;
/** Metres of facade covered by one repeat of the window texture. */
const TEXTURE_METRES = WINDOW_CELL * TEXTURE_CELLS;
const NEON_INTENSITY = 2.6;

/** Facade textures: `map` draws walls and dark glass; `emissiveMap` lights some of the windows. */
function windowTextures() {
  const size = 512;
  const cell = size / TEXTURE_CELLS;
  const random = seededRandom(7);
  const draw = (paint: (context: CanvasRenderingContext2D) => void) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    paint(canvas.getContext('2d')!);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  };
  const lit = Array.from({ length: TEXTURE_CELLS * TEXTURE_CELLS }, () => random() < 0.35);
  const windowRect = (x: number, y: number) =>
    [x * cell + cell * 0.18, y * cell + cell * 0.22, cell * 0.64, cell * 0.5] as const;
  const eachCell = (paint: (x: number, y: number) => void) => {
    for (let y = 0; y < TEXTURE_CELLS; y++) for (let x = 0; x < TEXTURE_CELLS; x++) paint(x, y);
  };

  const map = draw((context) => {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, size, size);
    context.fillStyle = PALETTE.windowGlass;
    eachCell((x, y) => context.fillRect(...windowRect(x, y)));
  });
  const emissiveMap = draw((context) => {
    context.fillStyle = '#000000';
    context.fillRect(0, 0, size, size);
    eachCell((x, y) => {
      if (!lit[y * TEXTURE_CELLS + x]) return;
      context.fillStyle = pick(random, PALETTE.windowLight);
      context.fillRect(...windowRect(x, y));
    });
  });
  return { map, emissiveMap };
}

/** The City's buildings with lit windows, neon signs and neon roof trims, merged into a handful of draw calls. */
export function createBuildings(layout: WorldLayout): SolidScenery {
  const random = seededRandom(1983);
  const textures = windowTextures();
  const facades: THREE.BufferGeometry[] = [];
  const roofs: THREE.BufferGeometry[] = [];
  const neonByColor = new Map<string, THREE.BufferGeometry[]>();

  for (const { kind, box } of layout.solids) {
    if (kind !== 'building') continue;
    const { facade, roof } = buildingGeometry(box, random);
    facades.push(facade);
    roofs.push(roof);
    if (box.halfExtents.y * 2 >= 8 && random() < 0.5) addTo(neonByColor, pick(random, PALETTE.neon), neonSign(box, random));
    if (random() < 0.3) addTo(neonByColor, pick(random, PALETTE.neon), roofTrim(box));
  }
  // The City has no plain buildings left (Town Buildings stand on its blocks), though a District can still have them.
  if (facades.length === 0) return { group: new THREE.Group(), obstacles: [] };

  const facadeMesh = new THREE.Mesh(
    mergeGeometries(facades),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: textures.map,
      emissive: '#ffffff',
      emissiveMap: textures.emissiveMap,
      emissiveIntensity: 0.9,
      roughness: 0.75,
      metalness: 0.05,
    }),
  );
  const roofMesh = new THREE.Mesh(mergeGeometries(roofs), new THREE.MeshStandardMaterial({ color: PALETTE.roof, roughness: 0.9 }));

  const group = new THREE.Group();
  group.add(facadeMesh, roofMesh);
  for (const [color, parts] of neonByColor) {
    group.add(new THREE.Mesh(mergeGeometries(parts), glowMaterial(color, NEON_INTENSITY)));
  }
  return { group, obstacles: [facadeMesh, roofMesh] };
}

/** One building as facade faces (window UVs in metres, tinted per building) and roof faces. */
function buildingGeometry({ center, halfExtents: half }: Box, random: () => number) {
  const size = { x: half.x * 2, y: half.y * 2, z: half.z * 2 };
  const geometry = new THREE.BoxGeometry(size.x, size.y, size.z);

  // Facade UVs in metres of window texture, starting at a random window column per building.
  const offset = Math.floor(random() * TEXTURE_CELLS) / TEXTURE_CELLS;
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  // BoxGeometry faces, 4 vertices each, in this order: +x, -x, +y, -y, +z, -z.
  const faceWidths = [size.z, size.z, size.x, size.x, size.x, size.x];
  faceWidths.forEach((faceWidth, face) => {
    for (let vertex = face * 4; vertex < face * 4 + 4; vertex++) {
      uv.setXY(vertex, uv.getX(vertex) * (faceWidth / TEXTURE_METRES) + offset, uv.getY(vertex) * (size.y / TEXTURE_METRES));
    }
  });

  const tint = new THREE.Color(pick(random, PALETTE.buildings));
  const colors = new Float32Array(geometry.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.translate(center.x, center.y, center.z);

  const index = geometry.getIndex()!;
  const onlyFaces = (faces: number[]) => {
    const part = geometry.clone();
    const indexes: number[] = [];
    for (const face of faces) {
      const { start, count } = geometry.groups[face]!;
      for (let i = start; i < start + count; i++) indexes.push(index.getX(i));
    }
    part.setIndex(indexes);
    part.clearGroups();
    return part;
  };
  return { facade: onlyFaces([0, 1, 4, 5]), roof: onlyFaces([2]) };
}

/** A tall glowing sign on one side of a building. */
function neonSign({ center, halfExtents: half }: Box, random: () => number) {
  const signHeight = Math.min(8, half.y * 2 * 0.55);
  const signCentreY = center.y + half.y - signHeight / 2 - 1;
  const gapFromWall = 0.25;
  const side = Math.floor(random() * 4);
  const along = random() - 0.5;
  if (side < 2) {
    return new THREE.BoxGeometry(0.35, signHeight, 1.4).translate(
      center.x + (side === 0 ? 1 : -1) * (half.x + gapFromWall),
      signCentreY,
      center.z + along * half.z,
    );
  }
  return new THREE.BoxGeometry(1.4, signHeight, 0.35).translate(
    center.x + along * half.x,
    signCentreY,
    center.z + (side === 2 ? 1 : -1) * (half.z + gapFromWall),
  );
}

/** Glowing tubes along a building's roof edges. */
function roofTrim({ center, halfExtents: half }: Box) {
  const y = center.y + half.y + 0.1;
  const tube = 0.18;
  return mergeGeometries([
    new THREE.BoxGeometry(half.x * 2, tube, tube).translate(center.x, y, center.z + half.z),
    new THREE.BoxGeometry(half.x * 2, tube, tube).translate(center.x, y, center.z - half.z),
    new THREE.BoxGeometry(tube, tube, half.z * 2).translate(center.x + half.x, y, center.z),
    new THREE.BoxGeometry(tube, tube, half.z * 2).translate(center.x - half.x, y, center.z),
  ]);
}
