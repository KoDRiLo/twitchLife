import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WorldLayout } from '../../game/district';
import type { Box } from '../../game/geometry';
import { pick, seededRandom } from '../../game/random';
import { canvasTexture, tinted } from './helpers';
import { PALETTE } from './palette';

/** A storey of a house (m), which one repeat of the window texture covers top to bottom. */
const STOREY = 3.5;
/** The roof (m): how high its ridge rises over the walls, and how far its eaves stand out past them. */
const ROOF = { rise: 2.2, eaves: 0.4 };

export interface Houses {
  group: THREE.Group;
  /** Meshes the camera must not look through. */
  obstacles: THREE.Object3D[];
}

/** Palm Grove's low pastel houses: walls with two windows a storey on each side, under a gabled roof. */
export function createHouses(layout: WorldLayout): Houses {
  const random = seededRandom(1957);
  const walls: THREE.BufferGeometry[] = [];
  const roofs: THREE.BufferGeometry[] = [];
  for (const { kind, box } of layout.solids) {
    if (kind !== 'house') continue;
    walls.push(wallGeometry(box, pick(random, PALETTE.houses.walls)));
    roofs.push(roofGeometry(box, pick(random, PALETTE.houses.roofs), random() < 0.5));
  }
  const group = new THREE.Group();
  if (walls.length === 0) return { group, obstacles: [] };

  const textures = windowTextures();
  const wallMesh = new THREE.Mesh(
    mergeGeometries(walls),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: textures.map,
      emissive: '#ffffff',
      emissiveMap: textures.emissiveMap,
      emissiveIntensity: 0.8,
      roughness: 0.85,
    }),
  );
  const roofMesh = new THREE.Mesh(mergeGeometries(roofs), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true }));
  group.add(wallMesh, roofMesh);
  return { group, obstacles: [wallMesh, roofMesh] };
}

/** The house's four walls (no top or bottom), each storey one repeat of the window texture high. */
function wallGeometry({ center, halfExtents: half }: Box, colour: string) {
  const geometry = new THREE.BoxGeometry(half.x * 2, half.y * 2, half.z * 2);
  const storeys = Math.round((half.y * 2) / STOREY);
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  for (let vertex = 0; vertex < uv.count; vertex++) uv.setY(vertex, uv.getY(vertex) * storeys);
  // BoxGeometry's groups, in order: +x, -x, +y, -y, +z, -z; the walls are all but the top and bottom.
  const index = geometry.getIndex()!;
  const sides = [0, 1, 4, 5].flatMap((face) => {
    const { start, count } = geometry.groups[face]!;
    return Array.from({ length: count }, (_, i) => index.getX(start + i));
  });
  geometry.setIndex(sides);
  geometry.clearGroups();
  return tinted(geometry, colour).translate(center.x, center.y, center.z);
}

/** A gabled roof over the house: its ridge runs north to south, or (`turned`) east to west. */
function roofGeometry({ center, halfExtents: half }: Box, colour: string, turned: boolean) {
  const across = (turned ? half.z : half.x) + ROOF.eaves;
  const along = (turned ? half.x : half.z) + ROOF.eaves;
  const gable = new THREE.Shape([new THREE.Vector2(-across, 0), new THREE.Vector2(across, 0), new THREE.Vector2(0, ROOF.rise)]);
  const geometry = new THREE.ExtrudeGeometry(gable, { depth: along * 2, bevelEnabled: false }).translate(0, 0, -along);
  if (turned) geometry.rotateY(Math.PI / 2);
  return tinted(geometry.toNonIndexed(), colour).translate(center.x, center.y + half.y, center.z);
}

/** One storey of one wall: two shuttered windows on white (tinted by the house's colour); a few of them lit. */
function windowTextures() {
  const width = 192;
  const height = 112;
  const windows = [0.2, 0.62].map((left) => [width * left, height * 0.28, width * 0.18, height * 0.42] as const);
  const map = canvasTexture(width, height, (context) => {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    for (const [x, y, w, h] of windows) {
      context.fillStyle = PALETTE.houses.shutter;
      context.fillRect(x - w * 0.3, y, w * 0.25, h);
      context.fillRect(x + w * 1.05, y, w * 0.25, h);
      context.fillStyle = PALETTE.windowGlass;
      context.fillRect(x, y, w, h);
      context.fillStyle = '#ffffff';
      context.fillRect(x + w * 0.45, y, w * 0.1, h);
    }
  });
  const emissiveMap = canvasTexture(width, height, (context) => {
    context.fillStyle = '#000000';
    context.fillRect(0, 0, width, height);
    const [x, y, w, h] = windows[0]!;
    context.fillStyle = PALETTE.houses.light;
    context.fillRect(x, y, w, h);
  });
  return { map, emissiveMap };
}
