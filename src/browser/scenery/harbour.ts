import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CONTAINER_HEIGHT, CRANE, CRANE_BOOM, SURFACE_TOP, tileCentre, type CityLayout } from '../../game/district';
import { DOCK_WORK } from '../../game/dockWork';
import type { Box } from '../../game/geometry';
import { pick, seededRandom } from '../../game/random';
import { canvasTexture, glowMaterial, projectUVs, tinted, type SolidScenery } from './helpers';
import { PALETTE } from './palette';

/** One repeat of the corrugated-metal texture covers this many metres. */
export const CORRUGATION_METRES = 2;
/** A container (m): a twenty-footer, and the gaps left along and over it, between it and its neighbours. */
const CONTAINER = { length: 6, width: 2.44, gapAlong: 0.12, gapOver: 0.04 };
/** A warehouse's roof (m): its thickness, how far it overhangs, and the neon strip under its eaves on some. */
const WAREHOUSE_ROOF = { thickness: 0.3, overhang: 0.2 };
const WAREHOUSE_NEON = { tube: 0.15, belowEaves: 0.6, intensity: 2 };
/**
 * A crane's parts (m): the boom (how high it runs, how far it reaches out over the water and back over the stacks
 * behind it, how deep its girders are: the game's CRANE_BOOM; and how thick its girders are and how far apart); the
 * cross-braces between the legs (their heights as shares of the legs'); the machine house on top, the counterweight on
 * the back end of the boom; the driver's cabin, out past the legs beside the boom (clear of the trolley running under
 * it by `gap`), hung from its girder by a hanger so thick; the warning lights.
 */
export const BOOM = { ...CRANE_BOOM, girder: 0.5, apart: 1.6 };
const BRACES = [0.35, 0.7];
const MACHINE_HOUSE = { width: 4, height: 2.4 };
const COUNTERWEIGHT = { width: 3, height: 2.5, fromBack: 1.5 };
const CABIN = { width: 1.8, height: 1.6, out: 4, gap: 0.1, hanger: 0.4 };
const CRANE_LIGHT = { radius: 0.35, intensity: 2.6 };

/** The harbour's warehouses, stacks of containers and cranes, in a few draw calls. */
export function createHarbour(city: CityLayout): SolidScenery {
  const random = seededRandom(2024);
  const corrugated = corrugatedTexture();
  const warehouses: THREE.BufferGeometry[] = [];
  const roofs: THREE.BufferGeometry[] = [];
  const neon: THREE.BufferGeometry[] = [];
  const containers: THREE.BufferGeometry[] = [];

  for (const { kind, box } of city.solids) {
    if (kind === 'warehouse') {
      const { center, halfExtents: half } = box;
      const top = center.y + half.y;
      const walls = new THREE.BoxGeometry(half.x * 2, half.y * 2, half.z * 2);
      warehouses.push(tinted(walls, pick(random, PALETTE.harbour.warehouses)).translate(center.x, center.y, center.z));
      const { thickness, overhang } = WAREHOUSE_ROOF;
      roofs.push(
        new THREE.BoxGeometry(half.x * 2 + overhang * 2, thickness, half.z * 2 + overhang * 2).translate(center.x, top + thickness / 2, center.z),
      );
      if (random() < 0.5) {
        const { tube, belowEaves } = WAREHOUSE_NEON;
        neon.push(new THREE.BoxGeometry(half.x * 2, tube, tube).translate(center.x, top - belowEaves, center.z + half.z + tube / 2));
      }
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
    const roof = new THREE.Mesh(mergeGeometries(roofs), new THREE.MeshStandardMaterial({ color: PALETTE.harbour.warehouseRoof, roughness: 0.8 }));
    group.add(walls, roof);
    obstacles.push(walls, roof);
    if (neon.length > 0) {
      group.add(new THREE.Mesh(mergeGeometries(neon), glowMaterial(PALETTE.harbour.warehouseNeon, WAREHOUSE_NEON.intensity)));
    }
  }
  if (containers.length > 0) {
    const mesh = corrugatedMesh(containers);
    group.add(mesh);
    obstacles.push(mesh);
  }
  const craneParts = cranes(city);
  group.add(craneParts.group);
  obstacles.push(...craneParts.obstacles);
  return { group, obstacles };
}

/** Containers filling a stack's box, as high as it is: rows of them along its length, two side by side. */
function stack({ center, halfExtents: half }: Box, random: () => number): THREE.BufferGeometry[] {
  const along = Math.max(1, Math.round((half.x * 2) / CONTAINER.length));
  const high = Math.max(1, Math.round((half.y * 2) / CONTAINER_HEIGHT));
  const bottom = center.y - half.y;
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < along; i++) {
    for (const side of [-1, 1]) {
      for (let level = 0; level < high; level++) {
        const geometry = new THREE.BoxGeometry(
          CONTAINER.length - CONTAINER.gapAlong,
          CONTAINER_HEIGHT - CONTAINER.gapOver,
          CONTAINER.width,
        );
        parts.push(
          tinted(geometry, pick(random, PALETTE.harbour.containers)).translate(
            center.x - half.x + CONTAINER.length * (i + 0.5),
            bottom + CONTAINER_HEIGHT * (level + 0.5),
            center.z + side * (half.z / 2),
          ),
        );
      }
    }
  }
  return parts;
}

/**
 * Where each crane stands (the middle of its tile) and which way along x its boom reaches out over the water (±1).
 */
export function craneBooms(city: CityLayout): { x: number; z: number; out: 1 | -1 }[] {
  return city.districts.flatMap((district) =>
    district.grid.kinds.flatMap((row, r) =>
      row.flatMap((kind, c) => {
        if (kind !== 'crane') return [];
        const out = row[c - 1] === 'deep-water' && row[c + 1] !== 'deep-water' ? -1 : 1;
        return [{ ...tileCentre(district, r, c), out } as const];
      }),
    ),
  );
}

/**
 * Each crane over its tile: its four legs (the game's solids), braced, carrying a boom that reaches out over the water
 * beside it, with a machine house, a counterweight, a cabin and warning lights.
 */
function cranes(city: CityLayout): SolidScenery {
  const legs = city.solids.filter(({ kind }) => kind === 'crane').map(({ box }) => box);
  const steel: THREE.BufferGeometry[] = legs.map(({ center, halfExtents: half }) =>
    new THREE.BoxGeometry(half.x * 2, half.y * 2, half.z * 2).translate(center.x, center.y, center.z),
  );
  const dark: THREE.BufferGeometry[] = [];
  const lights: THREE.BufferGeometry[] = [];
  const bottom = SURFACE_TOP.quay;
  const { height, leg } = CRANE;
  for (const { x, z, out } of craneBooms(city)) {
    // How far the legs stand from the tile's middle: the nearest leg's offset.
    const span = Math.min(...legs.map(({ center }) => Math.max(Math.abs(center.x - x), Math.abs(center.z - z))));
    for (const dx of [-span, span]) {
      for (const share of BRACES) {
        steel.push(new THREE.BoxGeometry(leg * 0.6, leg * 0.6, span * 2).translate(x + dx, bottom + height * share, z));
      }
    }
    for (const dz of [-span, span]) {
      steel.push(new THREE.BoxGeometry(span * 2, leg * 0.7, leg * 0.7).translate(x, bottom + height * BRACES[1]!, z + dz));
    }
    const boomMiddle = x + (out * (BOOM.out - BOOM.back)) / 2;
    for (const dz of [-BOOM.apart / 2, BOOM.apart / 2]) {
      steel.push(new THREE.BoxGeometry(BOOM.out + BOOM.back, BOOM.depth, BOOM.girder).translate(boomMiddle, bottom + BOOM.height, z + dz));
    }
    const boomUnderside = bottom + BOOM.height - BOOM.depth / 2;
    dark.push(
      new THREE.BoxGeometry(MACHINE_HOUSE.width, MACHINE_HOUSE.height, MACHINE_HOUSE.width).translate(x, bottom + height + MACHINE_HOUSE.height / 2, z),
      // On top of the boom, clear of the trolley running under it.
      new THREE.BoxGeometry(COUNTERWEIGHT.width, COUNTERWEIGHT.height, COUNTERWEIGHT.width).translate(
        x - out * (BOOM.back - COUNTERWEIGHT.fromBack),
        bottom + BOOM.height + BOOM.depth / 2 + COUNTERWEIGHT.height / 2,
        z,
      ),
    );
    // Beside the boom, its near side clear of the trolley; the hanger over it reaching in to the girder's outer face.
    const cabinNear = DOCK_WORK.trolley.size / 2 + CABIN.gap;
    const girderOuter = BOOM.apart / 2 + BOOM.girder / 2;
    dark.push(
      new THREE.BoxGeometry(CABIN.width, CABIN.height, CABIN.width).translate(
        x + out * CABIN.out,
        boomUnderside - CABIN.height / 2,
        z - cabinNear - CABIN.width / 2,
      ),
      new THREE.BoxGeometry(CABIN.width, CABIN.hanger, cabinNear + CABIN.width - girderOuter).translate(
        x + out * CABIN.out,
        boomUnderside + CABIN.hanger / 2,
        z - (cabinNear + CABIN.width + girderOuter) / 2,
      ),
    );
    lights.push(
      new THREE.SphereGeometry(CRANE_LIGHT.radius, 8, 6).translate(x, bottom + height + MACHINE_HOUSE.height + CRANE_LIGHT.radius, z),
      new THREE.SphereGeometry(CRANE_LIGHT.radius, 8, 6).translate(x + out * BOOM.out, bottom + BOOM.height + BOOM.depth / 2 + CRANE_LIGHT.radius, z),
      new THREE.SphereGeometry(CRANE_LIGHT.radius, 8, 6).translate(
        x - out * (BOOM.back - COUNTERWEIGHT.fromBack),
        bottom + BOOM.height + BOOM.depth / 2 + COUNTERWEIGHT.height + CRANE_LIGHT.radius,
        z,
      ),
    );
  }
  const group = new THREE.Group();
  if (legs.length === 0) return { group, obstacles: [] };
  const steelMesh = new THREE.Mesh(
    mergeGeometries(steel),
    new THREE.MeshStandardMaterial({ color: PALETTE.harbour.crane, roughness: 0.5, metalness: 0.4 }),
  );
  const darkMesh = new THREE.Mesh(mergeGeometries(dark), new THREE.MeshStandardMaterial({ color: PALETTE.harbour.craneDark, roughness: 0.6 }));
  group.add(steelMesh, darkMesh, new THREE.Mesh(mergeGeometries(lights), glowMaterial(PALETTE.harbour.craneLight, CRANE_LIGHT.intensity)));
  return { group, obstacles: [steelMesh, darkMesh] };
}

/** Corrugated metal: light and dark vertical ribs, tinted by each wall's or container's own colour. */
export function corrugatedTexture(): THREE.Texture {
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
