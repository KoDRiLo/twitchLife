import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DistrictLayout, Solid } from '../../game/district';
import { PALETTE } from './palette';
import { pick, seededRandom } from './random';

/** Size of one window cell on a facade, in metres (one storey high). */
const WINDOW_CELL = 4;
/** The window texture holds this many cells per side, with a different lit pattern in each. */
const TEXTURE_CELLS = 8;

/** Facade textures: `map` draws walls and dark glass; `emissiveMap` lights some of the windows. */
function windowTextures() {
  const size = 512;
  const cell = size / TEXTURE_CELLS;
  const random = seededRandom(7);
  const draw = (paint: (context: CanvasRenderingContext2D) => void) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d')!;
    paint(context);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  };
  const lit: boolean[] = Array.from({ length: TEXTURE_CELLS * TEXTURE_CELLS }, () => random() < 0.35);

  const windowRect = (x: number, y: number) =>
    [x * cell + cell * 0.18, y * cell + cell * 0.22, cell * 0.64, cell * 0.5] as const;

  const map = draw((context) => {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, size, size);
    context.fillStyle = '#3b3550';
    for (let y = 0; y < TEXTURE_CELLS; y++) {
      for (let x = 0; x < TEXTURE_CELLS; x++) context.fillRect(...windowRect(x, y));
    }
  });
  const emissiveMap = draw((context) => {
    context.fillStyle = '#000000';
    context.fillRect(0, 0, size, size);
    for (let y = 0; y < TEXTURE_CELLS; y++) {
      for (let x = 0; x < TEXTURE_CELLS; x++) {
        if (!lit[y * TEXTURE_CELLS + x]) continue;
        context.fillStyle = random() < 0.5 ? '#ffd08a' : '#ffb3d9';
        context.fillRect(...windowRect(x, y));
      }
    }
  });
  return { map, emissiveMap };
}

/** Buildings with lit windows, neon signs and neon roof trims, merged into a handful of draw calls. */
export function createCity(district: DistrictLayout): THREE.Group {
  const city = new THREE.Group();
  const random = seededRandom(1983);
  const textures = windowTextures();
  const textureMetres = WINDOW_CELL * TEXTURE_CELLS;

  const facades: THREE.BufferGeometry[] = [];
  const roofs: THREE.BufferGeometry[] = [];
  const neonByColor = new Map<string, THREE.BufferGeometry[]>();
  const addNeon = (color: string, geometry: THREE.BufferGeometry) => {
    const list = neonByColor.get(color) ?? [];
    list.push(geometry);
    neonByColor.set(color, list);
  };

  const buildings = district.solids.filter((solid): solid is Solid => solid.kind === 'building');
  for (const { box } of buildings) {
    const { center, halfExtents: half } = box;
    const size = { x: half.x * 2, y: half.y * 2, z: half.z * 2 };
    const box3 = new THREE.BoxGeometry(size.x, size.y, size.z);

    // Facade UVs in metres of window texture, starting at a random window column per building.
    const offset = Math.floor(random() * TEXTURE_CELLS) / TEXTURE_CELLS;
    const uv = box3.getAttribute('uv') as THREE.BufferAttribute;
    // BoxGeometry face order: +x, -x, +y, -y, +z, -z; 4 vertices each.
    const faceWidth = [size.z, size.z, size.x, size.x, size.x, size.x];
    for (let face = 0; face < 6; face++) {
      for (let v = face * 4; v < face * 4 + 4; v++) {
        uv.setXY(v, uv.getX(v) * (faceWidth[face]! / textureMetres) + offset, uv.getY(v) * (size.y / textureMetres));
      }
    }
    const tint = new THREE.Color(pick(random, PALETTE.buildings));
    const colors = new Float32Array(box3.getAttribute('position').count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    box3.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    box3.translate(center.x, center.y, center.z);

    const index = box3.getIndex()!;
    const facesOf = (groupIndexes: number[]) => {
      const part = box3.clone();
      const indexes: number[] = [];
      for (const g of groupIndexes) {
        const { start, count } = box3.groups[g]!;
        for (let i = start; i < start + count; i++) indexes.push(index.getX(i));
      }
      part.setIndex(indexes);
      part.clearGroups();
      return part;
    };
    facades.push(facesOf([0, 1, 4, 5]));
    roofs.push(facesOf([2]));

    if (size.y >= 8 && random() < 0.5) addNeon(pick(random, PALETTE.neon), neonSign(box, random));
    if (random() < 0.3) addNeon(pick(random, PALETTE.neon), roofTrim(box));
  }

  city.add(
    new THREE.Mesh(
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
    ),
    new THREE.Mesh(mergeGeometries(roofs), new THREE.MeshStandardMaterial({ color: '#6b5a7e', roughness: 0.9 })),
  );
  for (const [color, parts] of neonByColor) {
    city.add(
      new THREE.Mesh(
        mergeGeometries(parts),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.6), toneMapped: false }),
      ),
    );
  }
  return city;
}

/** A tall glowing sign on one side of a building. */
function neonSign(box: Solid['box'], random: () => number) {
  const { center, halfExtents: half } = box;
  const signHeight = Math.min(8, half.y * 2 * 0.55);
  const top = center.y + half.y - signHeight / 2 - 1;
  const out = 0.25;
  const side = Math.floor(random() * 4);
  const along = random() - 0.5;
  if (side < 2) {
    return new THREE.BoxGeometry(0.35, signHeight, 1.4).translate(
      center.x + (side === 0 ? 1 : -1) * (half.x + out),
      top,
      center.z + along * half.z,
    );
  }
  return new THREE.BoxGeometry(1.4, signHeight, 0.35).translate(
    center.x + along * half.x,
    top,
    center.z + (side === 2 ? 1 : -1) * (half.z + out),
  );
}

/** Glowing tubes along a building's roof edges. */
function roofTrim(box: Solid['box']) {
  const { center, halfExtents: half } = box;
  const y = center.y + half.y + 0.1;
  const t = 0.18;
  return mergeGeometries([
    new THREE.BoxGeometry(half.x * 2, t, t).translate(center.x, y, center.z + half.z),
    new THREE.BoxGeometry(half.x * 2, t, t).translate(center.x, y, center.z - half.z),
    new THREE.BoxGeometry(t, t, half.z * 2).translate(center.x + half.x, y, center.z),
    new THREE.BoxGeometry(t, t, half.z * 2).translate(center.x - half.x, y, center.z),
  ]);
}
