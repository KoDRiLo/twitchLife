import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HANGAR_HEIGHT, SURFACE_TOP, type CityLayout, type Solid } from '../../game/district';
import type { Box } from '../../game/geometry';
import { pick, seededRandom } from '../../game/random';
import { CORRUGATION_METRES, corrugatedTexture } from './harbour';
import { canvasTexture, glowMaterial, projectUVs, tinted, type SolidScenery } from './helpers';
import { PALETTE } from './palette';

/**
 * A hangar (m): its walls this high, the rest of its height an arched roof across its width; the great doors in its
 * front (their share of its width, their height, how far they stand proud); the neon strip over them.
 */
const HANGAR = { walls: 11, archSteps: 24, doors: { share: 0.72, height: 9, proud: 0.15 }, neon: { tube: 0.18, over: 0.6 } };
/**
 * The metal fence (m): posts so far apart and so thick, rails along it (top, middle, bottom, as shares of its
 * height), and upright bars between, each so thick and so far apart, poking a spike over the top rail.
 */
const FENCE = { postEvery: 3, post: 0.14, rail: 0.07, rails: [0.06, 0.5, 0.94], bar: 0.035, barEvery: 0.16, spike: 0.12 };
/** A gate's frame and bars (m), heavier than the fence's; a diagonal brace across it; the sign on it. */
const GATE = { frame: 0.16, bar: 0.05, barEvery: 0.22, brace: 0.1, sign: { width: 1.8, height: 0.68, thickness: 0.24, at: 1.5 } };

/** The Hangar Yard: its big arched hangars with their doors to the yard, and the metal fence and shut gates round it. */
export function createHangarYard(city: CityLayout): SolidScenery {
  const group = new THREE.Group();
  const obstacles: THREE.Object3D[] = [];
  const hangars = rectangles(city.solids.filter(({ kind }) => kind === 'hangar').map(({ box }) => box));
  if (hangars.length > 0) {
    const parts = createHangars(hangars);
    group.add(...parts);
    obstacles.push(...parts);
  }
  const fences = city.solids.filter(({ kind }) => kind === 'metal-fence' || kind === 'gate');
  if (fences.length > 0) group.add(...createFences(fences));
  return { group, obstacles };
}

/** The hangars' boxes, one per run of tiles in a row, joined into one per hangar: runs of the same width one behind another. */
function rectangles(boxes: Box[]): Box[] {
  const sorted = [...boxes].sort((a, b) => a.center.x - b.center.x || a.center.z - b.center.z);
  const joined: Box[] = [];
  for (const box of sorted) {
    const last = joined.at(-1);
    const lastSouth = last && last.center.z + last.halfExtents.z;
    if (
      last &&
      Math.abs(last.center.x - box.center.x) < 0.01 &&
      Math.abs(last.halfExtents.x - box.halfExtents.x) < 0.01 &&
      Math.abs(lastSouth! - (box.center.z - box.halfExtents.z)) < 0.01
    ) {
      const north = last.center.z - last.halfExtents.z;
      const south = box.center.z + box.halfExtents.z;
      joined[joined.length - 1] = { center: { ...last.center, z: (north + south) / 2 }, halfExtents: { ...last.halfExtents, z: (south - north) / 2 } };
    } else {
      joined.push(box);
    }
  }
  return joined;
}

/** Each hangar: corrugated walls in its own colour, an arched metal roof across it, and great doors in its north face. */
function createHangars(hangars: Box[]): THREE.Mesh[] {
  const random = seededRandom(1990);
  const corrugated = corrugatedTexture();
  const walls: THREE.BufferGeometry[] = [];
  const roofs: THREE.BufferGeometry[] = [];
  const doors: THREE.BufferGeometry[] = [];
  const neon: THREE.BufferGeometry[] = [];
  const bottom = SURFACE_TOP.concrete;
  for (const { center, halfExtents: half } of hangars) {
    const [width, depth] = [half.x * 2, half.z * 2];
    const north = center.z - half.z;
    walls.push(tinted(new THREE.BoxGeometry(width, HANGAR.walls, depth), pick(random, PALETTE.yard.hangars)).translate(center.x, bottom + HANGAR.walls / 2, center.z));
    // The arch across its width: a circle's segment through the walls' tops and the roof's ridge, run its length.
    const rise = HANGAR_HEIGHT - HANGAR.walls;
    const radius = (width * width) / 4 / (2 * rise) + rise / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-half.x, 0);
    for (let i = 0; i <= HANGAR.archSteps; i++) {
      const x = -half.x + (width * i) / HANGAR.archSteps;
      shape.lineTo(x, Math.sqrt(radius * radius - x * x) - (radius - rise));
    }
    shape.lineTo(-half.x, 0);
    roofs.push(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(center.x, bottom + HANGAR.walls, north));
    const { share, height, proud } = HANGAR.doors;
    doors.push(new THREE.BoxGeometry(width * share, height, proud * 2).translate(center.x, bottom + height / 2, north));
    neon.push(new THREE.BoxGeometry(width * share, HANGAR.neon.tube, HANGAR.neon.tube).translate(center.x, bottom + height + HANGAR.neon.over, north - proud));
  }
  const wallGeometry = mergeGeometries(walls);
  projectUVs(wallGeometry, CORRUGATION_METRES);
  const roofGeometry = mergeGeometries(roofs);
  projectUVs(roofGeometry, CORRUGATION_METRES);
  const doorGeometry = mergeGeometries(doors);
  projectUVs(doorGeometry, CORRUGATION_METRES * 1.5);
  const metal = (options: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ map: corrugated, roughness: 0.6, metalness: 0.35, ...options });
  return [
    new THREE.Mesh(wallGeometry, metal({ vertexColors: true })),
    new THREE.Mesh(roofGeometry, metal({ color: PALETTE.yard.roof })),
    new THREE.Mesh(doorGeometry, metal({ color: PALETTE.yard.doors })),
    new THREE.Mesh(mergeGeometries(neon), glowMaterial(PALETTE.yard.neon, 2)),
  ];
}

/** The fence's posts, rails and spiked bars along each of its pieces; each gate a heavier frame of bars, braced, signed. */
function createFences(pieces: Solid[]): THREE.Object3D[] {
  const steel: THREE.BufferGeometry[] = [];
  const gates: THREE.BufferGeometry[] = [];
  const signs: THREE.BufferGeometry[] = [];
  for (const { kind, box } of pieces) {
    const { center, halfExtents: half } = box;
    const alongX = half.x > half.z;
    const length = (alongX ? half.x : half.z) * 2;
    const bottom = center.y - half.y;
    const height = half.y * 2;
    /** A bar `a` metres along the piece from its start, from `y0` to `y1`, `thick` square; or lying along it. */
    const at = (a: number) => (alongX ? { x: center.x - half.x + a, z: center.z } : { x: center.x, z: center.z - half.z + a });
    const upright = (into: THREE.BufferGeometry[], a: number, y0: number, y1: number, thick: number) => {
      const { x, z } = at(a);
      into.push(new THREE.BoxGeometry(thick, y1 - y0, thick).translate(x, (y0 + y1) / 2, z));
    };
    const lying = (into: THREE.BufferGeometry[], y: number, thick: number) =>
      into.push(new THREE.BoxGeometry(alongX ? length : thick, thick, alongX ? thick : length).translate(center.x, y, center.z));

    if (kind === 'metal-fence') {
      for (let a = 0; a <= length + 1e-6; a += FENCE.postEvery) upright(steel, a, bottom, bottom + height + FENCE.spike, FENCE.post);
      for (const share of FENCE.rails) lying(steel, bottom + height * share, FENCE.rail);
      for (let a = FENCE.barEvery; a < length; a += FENCE.barEvery) upright(steel, a, bottom, bottom + height + FENCE.spike, FENCE.bar);
    } else {
      for (const a of [GATE.frame / 2, length - GATE.frame / 2]) upright(gates, a, bottom, bottom + height + FENCE.spike * 2, GATE.frame);
      for (const share of [0.04, 0.5, 0.96]) lying(gates, bottom + height * share, GATE.frame);
      for (let a = GATE.barEvery; a < length - GATE.frame; a += GATE.barEvery) upright(gates, a, bottom, bottom + height + FENCE.spike, GATE.bar);
      // The brace, corner to corner of the lower half.
      const run = Math.hypot(length, height / 2);
      const brace = new THREE.BoxGeometry(run, GATE.brace, GATE.brace).rotateZ(Math.atan2(height / 2, length));
      if (!alongX) brace.rotateY(Math.PI / 2);
      gates.push(brace.translate(center.x, bottom + height * 0.27, center.z));
      // The sign in its middle, standing proud of the bars on both faces.
      const { width, height: signHeight, thickness, at: up } = GATE.sign;
      signs.push(new THREE.BoxGeometry(alongX ? width : thickness, signHeight, alongX ? thickness : width).translate(center.x, bottom + up, center.z));
    }
  }
  const parts: THREE.Object3D[] = [];
  if (steel.length > 0) parts.push(new THREE.Mesh(mergeGeometries(steel), new THREE.MeshStandardMaterial({ color: PALETTE.yard.fence, roughness: 0.45, metalness: 0.6 })));
  if (gates.length > 0) {
    parts.push(new THREE.Mesh(mergeGeometries(gates), new THREE.MeshStandardMaterial({ color: PALETTE.yard.gate, roughness: 0.45, metalness: 0.6 })));
    // Lit a little from within, so it reads at dusk.
    const sign = signTexture();
    parts.push(
      new THREE.Mesh(mergeGeometries(signs), new THREE.MeshStandardMaterial({ map: sign, emissiveMap: sign, emissive: '#ffffff', emissiveIntensity: 0.45, roughness: 0.6 })),
    );
  }
  return parts;
}

/** "ЗАЧИНЕНО" in white on red, with a white border: the sign on each gate. */
function signTexture(): THREE.Texture {
  return canvasTexture(256, 96, (context) => {
    context.fillStyle = PALETTE.yard.sign;
    context.fillRect(0, 0, 256, 96);
    context.strokeStyle = '#ffffff';
    context.lineWidth = 6;
    context.strokeRect(6, 6, 244, 84);
    context.fillStyle = '#ffffff';
    context.font = '800 40px system-ui, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    // Within the border, with a little room either side.
    context.fillText('ЗАЧИНЕНО', 128, 50, 216);
  });
}
