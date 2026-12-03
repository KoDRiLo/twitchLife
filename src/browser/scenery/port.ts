import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CRANE, tileCentre, type CityLayout } from '../../game/district';
import type { Box } from '../../game/geometry';
import { pick, seededRandom } from '../../game/random';
import { canvasTexture, glowMaterial, projectUVs } from './helpers';
import { PALETTE } from './palette';

/** One repeat of the corrugated-metal texture covers this many metres. */
const CORRUGATION_METRES = 2;
/** A container (m): a twenty-footer, and the gap left between two side by side. */
const CONTAINER = { length: 6, width: 2.44, height: 2.6 };
/** The cranes (m): the boom's height, how far it reaches out over the water and back, and its depth. */
const BOOM = { height: 24, out: 28, back: 9, depth: 1.4 };
const CRANE_LIGHT_INTENSITY = 2.6;
const WAREHOUSE_NEON_INTENSITY = 2;

export interface Port {
  group: THREE.Group;
  /** Meshes the camera must not look through. */
  obstacles: THREE.Object3D[];
}

/** The harbour's warehouses, stacks of containers and cranes, in a few draw calls. */
export function createPort(city: CityLayout): Port {
  const random = seededRandom(2024);
  const corrugated = corrugatedTexture();
  const warehouses: THREE.BufferGeometry[] = [];
  const roofs: THREE.BufferGeometry[] = [];
  const neon: THREE.BufferGeometry[] = [];
  const containers: THREE.BufferGeometry[] = [];

  for (const { kind, box } of city.solids) {
    if (kind === 'warehouse') {
      const { center, halfExtents: half } = box;
      warehouses.push(tinted(new THREE.BoxGeometry(half.x * 2, half.y * 2, half.z * 2), pick(random, PALETTE.port.warehouses)).translate(center.x, center.y, center.z));
      roofs.push(new THREE.BoxGeometry(half.x * 2 + 0.4, 0.3, half.z * 2 + 0.4).translate(center.x, center.y + half.y + 0.15, center.z));
      if (random() < 0.5) neon.push(new THREE.BoxGeometry(half.x * 2, 0.15, 0.15).translate(center.x, center.y + half.y - 0.6, center.z + half.z + 0.08));
    } else if (kind === 'containers') {
      containers.push(...stack(box, random));
    }
  }

  const group = new THREE.Group();
  const obstacles: THREE.Object3D[] = [];
  const corrugatedMesh = (parts: THREE.BufferGeometry[]) => {
    const geometry = mergeGeometries(parts);
    projectUVs(geometry, CORRUGATION_METRES);
    return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, map: corrugated, roughness: 0.6, metalness: 0.3 }));
  };
  if (warehouses.length > 0) {
    const walls = corrugatedMesh(warehouses);
    const roof = new THREE.Mesh(mergeGeometries(roofs), new THREE.MeshStandardMaterial({ color: PALETTE.port.warehouseRoof, roughness: 0.8 }));
    group.add(walls, roof);
    obstacles.push(walls, roof);
    if (neon.length > 0) group.add(new THREE.Mesh(mergeGeometries(neon), glowMaterial(PALETTE.port.warehouseNeon, WAREHOUSE_NEON_INTENSITY)));
  }
  if (containers.length > 0) {
    const mesh = corrugatedMesh(containers);
    group.add(mesh);
    obstacles.push(mesh);
  }
  group.add(cranes(city));
  return { group, obstacles };
}

/** `geometry` with every vertex coloured `colour`, for a merged mesh of many tints. */
function tinted(geometry: THREE.BufferGeometry, colour: string) {
  const { r, g, b } = new THREE.Color(colour);
  const count = geometry.getAttribute('position').count;
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3));
  return geometry;
}

/** Containers filling a stack's box: rows of them along its length, two side by side, piled to its height. */
function stack({ center, halfExtents: half }: Box, random: () => number): THREE.BufferGeometry[] {
  const along = Math.max(1, Math.round((half.x * 2) / CONTAINER.length));
  const high = Math.max(1, Math.round((half.y * 2) / CONTAINER.height));
  const bottom = center.y - half.y;
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < along; i++) {
    for (const side of [-1, 1]) {
      // Some piles are a container lower than the stack, for a ragged skyline.
      const height = random() < 0.25 ? Math.max(1, high - 1) : high;
      for (let level = 0; level < height; level++) {
        const geometry = new THREE.BoxGeometry(CONTAINER.length - 0.12, CONTAINER.height - 0.04, CONTAINER.width);
        parts.push(
          tinted(geometry, pick(random, PALETTE.port.containers)).translate(
            center.x - half.x + CONTAINER.length * (i + 0.5),
            bottom + CONTAINER.height * (level + 0.5),
            center.z + side * (half.z / 2),
          ),
        );
      }
    }
  }
  return parts;
}

/**
 * Each crane over its tile: four legs (as solid as the game's), braced, carrying a boom that reaches out over the water
 * beside it, with a cabin and warning lights.
 */
function cranes(city: CityLayout): THREE.Group {
  const steel: THREE.BufferGeometry[] = [];
  const dark: THREE.BufferGeometry[] = [];
  const lights: THREE.BufferGeometry[] = [];
  const { height, leg, inset } = CRANE;
  for (const district of city.districts) {
    const { grid } = district;
    grid.kinds.forEach((row, r) =>
      row.forEach((kind, c) => {
        if (kind !== 'crane') return;
        const { x, z } = tileCentre(district, r, c);
        const bottom = 0.15;
        const span = grid.tileSize / 2 - inset - leg / 2;
        // The boom reaches out over whichever side the water is on.
        const out = row[c + 1] === 'deep-water' ? 1 : row[c - 1] === 'deep-water' ? -1 : 1;
        for (const dx of [-span, span]) {
          for (const dz of [-span, span]) steel.push(new THREE.BoxGeometry(leg, height, leg).translate(x + dx, bottom + height / 2, z + dz));
          // Cross-braces between the legs on either side, and along the boom's direction.
          for (const y of [height * 0.35, height * 0.7]) steel.push(new THREE.BoxGeometry(leg * 0.6, leg * 0.6, span * 2).translate(x + dx, bottom + y, z));
        }
        for (const dz of [-span, span]) steel.push(new THREE.BoxGeometry(span * 2, leg * 0.7, leg * 0.7).translate(x, bottom + height * 0.7, z + dz));
        const boomLength = BOOM.out + BOOM.back;
        const boomMiddle = x + out * (BOOM.out - BOOM.back) / 2;
        for (const dz of [-0.8, 0.8]) {
          steel.push(new THREE.BoxGeometry(boomLength, BOOM.depth, 0.5).translate(boomMiddle, bottom + BOOM.height, z + dz));
        }
        // Machine house on top, counterweight at the back, the driver's cabin under the boom.
        dark.push(new THREE.BoxGeometry(4, 2.4, 4).translate(x, bottom + height + 1.2, z));
        dark.push(new THREE.BoxGeometry(3, 2.5, 3).translate(x - out * (BOOM.back - 1.5), bottom + BOOM.height - 1.6, z));
        dark.push(new THREE.BoxGeometry(1.8, 1.6, 1.8).translate(x + out * 4, bottom + BOOM.height - 1.6, z));
        lights.push(new THREE.SphereGeometry(0.35, 8, 6).translate(x, bottom + height + 2.8, z));
        lights.push(new THREE.SphereGeometry(0.3, 8, 6).translate(x + out * BOOM.out, bottom + BOOM.height + 0.9, z));
      }),
    );
  }
  const group = new THREE.Group();
  if (steel.length > 0) {
    group.add(
      new THREE.Mesh(mergeGeometries(steel), new THREE.MeshStandardMaterial({ color: PALETTE.port.crane, roughness: 0.5, metalness: 0.4 })),
      new THREE.Mesh(mergeGeometries(dark), new THREE.MeshStandardMaterial({ color: PALETTE.port.craneDark, roughness: 0.6 })),
      new THREE.Mesh(mergeGeometries(lights), glowMaterial(PALETTE.port.craneLight, CRANE_LIGHT_INTENSITY)),
    );
  }
  return group;
}

/** Corrugated metal: light and dark vertical ribs, tinted by each wall's or container's own colour. */
function corrugatedTexture(): THREE.Texture {
  const pixels = 128;
  const ribs = 8;
  return canvasTexture(pixels, pixels, (context) => {
    const gradient = context.createLinearGradient(0, 0, pixels / ribs, 0);
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(0.5, '#c8c8c8');
    gradient.addColorStop(1, '#ffffff');
    for (let rib = 0; rib < ribs; rib++) {
      context.save();
      context.translate((rib * pixels) / ribs, 0);
      context.fillStyle = gradient;
      context.fillRect(0, 0, pixels / ribs, pixels);
      context.restore();
    }
    // A darker band along the bottom, where dirt gathers.
    context.fillStyle = 'rgb(0 0 0 / 0.12)';
    context.fillRect(0, pixels * 0.9, pixels, pixels * 0.1);
  });
}
