import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CityLayout } from '../../game/district';
import type { GroveBuilding } from '../../game/groveHouses';
import { seededRandom } from '../../game/random';
import { addTo, bakedParts, bySquare, canvasTexture, glowMaterial, solidGeometry, tinted, type SolidScenery } from './helpers';
import { litWindow, windowPanes } from './litWindows';
import { HEDGE_METRES, hedgeTexture } from './mansion';
import { PALETTE } from './palette';

const COLOURS = PALETTE.groveHouses;
const MODEL = 'palm-grove.glb';

/** How the models' parts glow; how many of the windows are lit after dark. */
const GLOW = { window: 0.9, lamp: 1.8, neon: 1.8 };
const LIT_WINDOWS = 0.4;

/** How big one repeat of a texture is (m): a roof's tiles (across the slope and down it), the boards of a wooden wall. */
const ROOF_TILES = { across: 1.2, down: 1.6 };
const BOARDS = 1;

/** What the models' materials are, by name (tools/forma/palm-grove.forma): these are painted for each house in turn. */
const PAINTED = new Set(['wall', 'siding', 'roof', 'accent']);

type Uv = (position: THREE.Vector3, normal: THREE.Vector3) => [number, number];

/** Those drawn with a texture over their colour, and how it lies on them. */
const TEXTURED: Record<string, { texture: () => THREE.Texture; uv: Uv }> = {
  // The tiles run down the slope, whichever way it falls.
  roof: {
    texture: roofTexture,
    uv: ({ x, y, z }, { x: nx, y: ny, z: nz }) => {
      const flat = Math.hypot(nx, nz);
      if (flat < 0.05) return [x / ROOF_TILES.across, z / ROOF_TILES.down];
      const [dx, dz] = [nx / flat, nz / flat];
      return [(x * dz - z * dx) / ROOF_TILES.across, -((x * dx + z * dz) * Math.abs(ny) - y * flat) / ROOF_TILES.down];
    },
  },
  siding: { texture: boardsTexture, uv: ({ x, y, z }) => [(x + z) / BOARDS, y / BOARDS] },
  hedge: {
    texture: hedgeTexture,
    uv: ({ x, y, z }, { x: nx, y: ny, z: nz }) =>
      Math.abs(ny) >= Math.max(Math.abs(nx), Math.abs(nz)) ? [x / HEDGE_METRES, z / HEDGE_METRES] : [(Math.abs(nx) > Math.abs(nz) ? z : x) / HEDGE_METRES, y / HEDGE_METRES],
  },
};

/**
 * Palm Grove's houses with their gardens, what stands on its greens, and its boats: each the part of the model named
 * after its design, placed, turned and mirrored as it stands, a house in a paint of its own; merged by squares of the
 * City into a few meshes, all that is only coloured in one. A share of the windows are lit after dark, and the lamps by
 * the doors and the neon. The camera keeps out of the houses.
 */
export function createGroveHouses(city: CityLayout, model: GLTF): SolidScenery {
  const group = new THREE.Group();
  const random = seededRandom(1957);
  const materials = new Map<string, THREE.Material>();
  const paintOf = new Map(city.groveBuildings.map((building, index) => [building, COLOURS.paints[(index * 3) % COLOURS.paints.length]!]));

  for (const square of bySquare(city.groveBuildings, ({ centre }) => centre)) {
    const parts = new Map<string, THREE.BufferGeometry[]>();
    const into = (key: string, material: () => THREE.Material, geometry: THREE.BufferGeometry) => {
      if (!materials.has(key)) materials.set(key, material());
      addTo(parts, key, geometry);
    };
    for (const building of square) {
      const paint = paintOf.get(building)!;
      for (const { source, geometry } of bakedParts(model, MODEL, building.design, placedAt(building))) {
        const { name } = source;
        const colour = `#${source.color.getHexString()}`;
        if (name === 'glass') {
          const { lit, dark } = windowPanes(geometry, random, LIT_WINDOWS, COLOURS.windowLight);
          if (dark) into(name, () => source.clone(), dark);
          for (const [light, panes] of lit) into(`${name}:${light}`, () => litWindow(source, light, GLOW.window), panes);
        } else if (name === 'lamp' || name.startsWith('neon')) {
          into(name, () => glowMaterial(colour, name === 'lamp' ? GLOW.lamp : GLOW.neon), geometry);
        } else if (name === 'water') {
          into(name, () => new THREE.MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: 0.25, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.6, depthWrite: false }), geometry);
        } else {
          const textured = TEXTURED[name];
          if (textured) laid(geometry, textured.uv);
          const own = name === 'hedge' ? '#ffffff' : PAINTED.has(name) ? paint[(name === 'siding' ? 'wall' : name) as 'wall' | 'roof' | 'accent'] : colour;
          into(textured ? name : 'plain', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...(textured && { map: textured.texture() }) }), tinted(geometry, own));
        }
      }
    }
    for (const [key, geometries] of parts) group.add(new THREE.Mesh(mergeGeometries(geometries), materials.get(key)!));
  }

  const obstacles = bySquare(city.solids.filter(({ kind }) => kind === 'house'), ({ box }) => box.center).map((solids) => {
    const solid = new THREE.Mesh(mergeGeometries(solids.map(solidGeometry)), new THREE.MeshBasicMaterial());
    solid.visible = false;
    return solid;
  });
  if (obstacles.length > 0) group.add(...obstacles);
  return { group, obstacles };
}

/** From a design's own frame to where the building stands. */
const placedAt = ({ centre, turn, mirrored }: GroveBuilding) =>
  new THREE.Matrix4()
    .makeRotationY(turn)
    .setPosition(centre.x, centre.y, centre.z)
    .multiply(new THREE.Matrix4().makeScale(mirrored ? -1 : 1, 1, 1));

/** Gives `geometry` its texture coordinates, by where each vertex is and which way its face looks. */
function laid(geometry: THREE.BufferGeometry, uv: Uv) {
  const [positions, normals] = [geometry.getAttribute('position'), geometry.getAttribute('normal')];
  const [position, normal] = [new THREE.Vector3(), new THREE.Vector3()];
  const uvs = Array.from({ length: positions.count }, (_, i) => uv(position.fromBufferAttribute(positions, i), normal.fromBufferAttribute(normals, i)));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs.flat(), 2));
}

/** Barrel tiles, near white to be tinted: four rounded rows side by side down the slope, four overlapping courses of them. */
function roofTexture() {
  const [size, each] = [128, 32];
  return canvasTexture(size, size, (c) => {
    for (let x = 0; x < size; x += each) {
      const round = c.createLinearGradient(x, 0, x + each, 0);
      round.addColorStop(0, '#8f8f8f');
      round.addColorStop(0.45, '#ffffff');
      round.addColorStop(0.8, '#d2d2d2');
      round.addColorStop(1, '#8a8a8a');
      c.fillStyle = round;
      c.fillRect(x, 0, each, size);
    }
    for (let y = 0; y < size; y += each) {
      const under = c.createLinearGradient(0, y, 0, y + 9);
      under.addColorStop(0, 'rgba(40, 20, 20, 0.45)');
      under.addColorStop(1, 'rgba(40, 20, 20, 0)');
      c.fillStyle = under;
      c.fillRect(0, y, size, 9);
    }
  });
}

/** Painted boards one over another, five to the metre, near white to be tinted. */
function boardsTexture() {
  const [size, boards] = [100, 5];
  return canvasTexture(size, size, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += size / boards) {
      c.fillStyle = 'rgba(30, 40, 60, 0.34)';
      c.fillRect(0, y, size, 2.5);
      c.fillStyle = 'rgba(30, 40, 60, 0.1)';
      c.fillRect(0, y + 2.5, size, 4);
    }
  });
}
