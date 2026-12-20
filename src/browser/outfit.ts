import * as THREE from 'three';
import { bonePosition, strongestBone } from './bindPose';
import { PALETTE } from './scenery/palette';

/**
 * The Player's clothes, made in code on the character's own body: a loose Hawaiian shirt and loose light-blue
 * trousers. Each is a shell cut from the body mesh, hung loose (no muscles showing through), smoothed, standing off
 * the skin and skinned to the same skeleton; the skin they wholly cover is taken away, but for the arms in the
 * sleeves. Positions are in the character's bind pose: metres, Y up, facing +Z, arms out along X.
 */

type Garment = 'shirt' | 'trousers';
/** What covers each part of the body: a garment, or a shoe (see shoes.ts), whose skin inside is taken away too. */
type Cover = Garment | 'shoe';

/** Where the short sleeves end: this far out from the body's middle along the arm (the arm reaches about 0.93). */
const SLEEVE_END = 0.36;
/** How far into each sleeve, from its end, the arm's skin is kept (m): as far as anyone can see in. */
const ARM_IN_SLEEVE = 0.09;
/** The shirt's hem (m): just over the top of the trousers, above the seat. */
const HEM = 0.98;
/** The trousers end here (m), just over the shoes (see shoes.ts; the skin goes on down into them). */
const ANKLE = 0.1;
/**
 * The toes' skin, and the rest of the foot's below this height (m), is taken away: it is wholly inside a shoe (the
 * toes would poke through as they bend), and the cut stays below the shoe's opening for the ankle (see shoes.ts).
 */
export const INSIDE_SHOE = 0.04;
/** The open collar: a V from this height down the front; around the neck the shirt reaches no higher than COLLAR_TOP. */
const NECKLINE = 1.36;
const COLLAR_OPENING = 0.6;
const COLLAR_TOP = 1.48;
/** How big a stretch of shirt one repeat of its print covers (m). */
const PRINT_SIZE = 0.32;

/** How loose the clothes hang. */
const LOOSE = {
  /** Below this height the shirt hangs straight down, as wide as the body anywhere above it (and a little wider). */
  chestLine: 1.32,
  /** How much wider (radius, m) the shirt hangs per metre below the chest line: a boxy shirt flares a little. */
  shirtFlare: 0.06,
  /** Up to this height the shirt stands over the body's outline at each height, never dipping into it (muscles). */
  yoke: 1.42,
  /** How tall a slice of the body each outline is taken over (m). */
  slice: 0.03,
  /** Where the arms leave the shoulders (out from the body's middle): beyond it, the sleeves. */
  shoulder: 0.2,
  /** The sleeves' radius at the shoulder, and how much wider they get per metre out along the arm. */
  sleeveRadius: 0.07,
  sleeveFlare: 0.06,
  /** Below the crotch the trouser legs hang from the thighs, narrowing by this much radius per metre down. */
  crotch: 0.88,
  legTaper: 0.05,
};
/** How finely the hanging is worked out around the body (directions), and how much the shells are smoothed. */
const DIRECTIONS = 48;
const SMOOTHING_PASSES = 10;

/**
 * How a set of clothes is cut on one body (m, in its bind pose): where the sleeves end, the shirt's hem, where the
 * trousers end, the collar's V and top, and the heights and reach the cloth hangs from (see LOOSE). The Player's are
 * the constants above; another body's are those scaled to its height.
 */
interface Cut {
  sleeveEnd: number;
  hem: number;
  legEnd: number;
  neckline: number;
  collarOpening: number;
  collarWidth: number;
  band: boolean;
  collarTop: number;
  chestLine: number;
  yoke: number;
  crotch: number;
  shoulder: number;
}

/**
 * What one set of clothes is: the shirt's and the trousers' materials, how far out along the arm the sleeves reach
 * and down to what height the trousers do (m, on the Player's body: over the shoes, or at the knee for shorts), and
 * the collar's V: down to what height, how wide it opens (half its width per metre of its depth), and at most how
 * wide (half, m: the V's sides go straight up from there, round the neck); and whether the shirt has a T-shirt's
 * ribbed band round the neck (it then comes up to the band all round the neck).
 */
export interface OutfitStyle {
  shirt: THREE.Material;
  trousers: THREE.Material;
  sleeveEnd: number;
  legEnd: number;
  neckline: number;
  collarOpening: number;
  collarWidth: number;
  band: boolean;
}

/** The Player's own: the Hawaiian shirt and loose light-blue trousers. */
export const playerOutfit = (): OutfitStyle => ({
  shirt: shirtMaterial(),
  trousers: new THREE.MeshStandardMaterial({ color: PALETTE.outfit.trousers, roughness: 0.9, side: THREE.DoubleSide }),
  sleeveEnd: SLEEVE_END,
  legEnd: ANKLE,
  neckline: NECKLINE,
  collarOpening: COLLAR_OPENING,
  collarWidth: Infinity,
  band: false,
});

/** The top of the collar around the neck (m, on the Player's body): a T-shirt's neckline at its highest. */
export const COLLAR_TOP_HEIGHT = COLLAR_TOP;

/** The knee's height on the Player's body (m): where shorts end. */
export const KNEE = 0.52;

/** `style` cut for a body `scale` times as tall as the Player's. */
const cutFor = (style: OutfitStyle, scale: number): Cut => ({
  sleeveEnd: style.sleeveEnd * scale,
  hem: HEM * scale,
  legEnd: style.legEnd * scale,
  neckline: style.neckline * scale,
  collarOpening: style.collarOpening,
  collarWidth: style.collarWidth * scale,
  band: style.band,
  collarTop: COLLAR_TOP * scale,
  chestLine: LOOSE.chestLine * scale,
  yoke: LOOSE.yoke * scale,
  crotch: LOOSE.crotch * scale,
  shoulder: LOOSE.shoulder * scale,
});

/** What covers the skin a bone moves (named as in the character's skeleton), if anything. */
function coverAt(bone: string, position: THREE.Vector3, cut: Cut): Cover | undefined {
  const torso = /^(spine_0[123]|clavicle_)/.test(bone);
  const upperArm = bone.startsWith('upperarm_');
  const hips = bone === 'pelvis' || bone.startsWith('thigh_');
  const lowerLeg = /^(calf_|foot_|ball_)/.test(bone);
  if (bone.startsWith('ball_') || (bone.startsWith('foot_') && position.y < INSIDE_SHOE)) return 'shoe';
  if (torso || (upperArm && Math.abs(position.x) < cut.sleeveEnd) || (hips && position.y > cut.hem)) {
    const inCollar =
      position.z > 0 &&
      position.y > cut.neckline &&
      Math.abs(position.x) < Math.min((position.y - cut.neckline) * cut.collarOpening, cut.collarWidth);
    return inCollar ? undefined : 'shirt';
  }
  if (hips || (lowerLeg && position.y >= cut.legEnd)) return 'trousers';
  // Under a band the shirt comes up the neck's foot all round (in front the neck reaches down further than behind).
  if (cut.band && bone.startsWith('neck_') && position.y < cut.collarTop) return 'shirt';
  return undefined;
}

/** A T-shirt's band round the neck: how far out from the neck its cross-section goes (m), at what heights over the collar's top. */
const BAND = {
  profile: [
    [0.004, -0.016],
    [0.011, -0.01],
    [0.013, 0],
    [0.01, 0.008],
    [0.003, 0.011],
  ],
  /** The neck's outline is taken from the skin within this reach (m) of its middle, and this far above and below the band. */
  reach: 0.11,
  slice: 0.015,
} as const;

/**
 * A T-shirt's ribbed band round the neck at the collar's top, around the outline of the neck there; skinned as the
 * skin nearest each of its points, so it moves with the neck and the shoulders as the shirt under it does.
 */
function collarBand(body: THREE.SkinnedMesh, geometry: THREE.BufferGeometry, cut: Cut, material: THREE.Material) {
  const position = geometry.getAttribute('position');
  const neck = bonePosition(body, body.skeleton.getBoneByName('neck_01')!);
  const centre = { x: neck.x, z: neck.z };
  const point = new THREE.Vector3();
  const around: number[] = [];
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    if (Math.abs(point.y - cut.collarTop) < BAND.slice && Math.hypot(point.x - centre.x, point.z - centre.z) < BAND.reach) around.push(i);
  }
  const hull = convexHull(around.map((i) => ({ x: position.getX(i), z: position.getZ(i) })));
  const skinIndex = geometry.getAttribute('skinIndex');
  const skinWeight = geometry.getAttribute('skinWeight');

  const placed: number[] = [];
  const indices: number[] = [];
  const weights: number[] = [];
  for (let d = 0; d < DIRECTIONS; d++) {
    const angle = (d / DIRECTIONS) * Math.PI * 2;
    const [dx, dz] = [Math.sin(angle), Math.cos(angle)];
    const out = hullReach(hull, centre, dx, dz);
    for (const [beyond, up] of BAND.profile) {
      const at = new THREE.Vector3(centre.x + dx * (out + beyond), cut.collarTop + up, centre.z + dz * (out + beyond));
      placed.push(at.x, at.y, at.z);
      let nearest = around[0]!;
      let best = Infinity;
      for (const i of around) {
        const distance = at.distanceToSquared(point.fromBufferAttribute(position, i));
        if (distance < best) [best, nearest] = [distance, i];
      }
      for (let k = 0; k < 4; k++) {
        indices.push(skinIndex.getComponent(nearest, k));
        weights.push(skinWeight.getComponent(nearest, k));
      }
    }
  }
  const rows = BAND.profile.length;
  const triangles: number[] = [];
  for (let d = 0; d < DIRECTIONS; d++) {
    const next = (d + 1) % DIRECTIONS;
    for (let p = 0; p < rows - 1; p++) {
      const [a, b, c, e] = [d * rows + p, d * rows + p + 1, next * rows + p, next * rows + p + 1];
      triangles.push(a, c, b, b, c, e);
    }
  }
  const band = new THREE.BufferGeometry();
  band.setAttribute('position', new THREE.Float32BufferAttribute(placed, 3));
  band.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
  band.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  band.setIndex(triangles);
  band.computeVertexNormals();
  const mesh = new THREE.SkinnedMesh(band, material);
  mesh.name = 'collar';
  mesh.frustumCulled = false;
  mesh.bind(body.skeleton, body.bindMatrix);
  body.parent!.add(mesh);
}

/** A Hawaiian print: hibiscus flowers and leaves on coral, drawn to tile seamlessly. */
function hawaiianPrint() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const paint = canvas.getContext('2d')!;
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const { base, leaves, flowers, centre } = PALETTE.outfit.shirt;
  paint.fillStyle = base;
  paint.fillRect(0, 0, size, size);
  /** Draws `shape` at (x, y) and wherever it crosses an edge, on the other side too. */
  const tiled = (x: number, y: number, shape: () => void) => {
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        paint.save();
        paint.translate(x + dx, y + dy);
        shape();
        paint.restore();
      }
    }
  };
  const ellipse = (rx: number, ry: number, offset: number, angle: number, colour: string) => {
    paint.save();
    paint.rotate(angle);
    paint.fillStyle = colour;
    paint.beginPath();
    paint.ellipse(offset, 0, rx, ry, 0, 0, Math.PI * 2);
    paint.fill();
    paint.restore();
  };
  for (let i = 0; i < 14; i++) {
    const angle = random() * Math.PI * 2;
    const colour = leaves[i % leaves.length]!;
    tiled(random() * size, random() * size, () => {
      ellipse(46, 15, 34, angle, colour);
      ellipse(40, 13, 30, angle + 0.9, colour);
    });
  }
  for (let i = 0; i < 9; i++) {
    const turn = random() * Math.PI;
    const petal = flowers[i % flowers.length]!;
    const radius = 22 + random() * 12;
    tiled(random() * size, random() * size, () => {
      for (let p = 0; p < 5; p++) ellipse(radius, radius * 0.55, radius * 0.8, turn + (p * Math.PI * 2) / 5, petal);
      ellipse(radius * 0.28, radius * 0.28, 0, 0, centre);
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/**
 * Lays `map` on `material` from three sides by where each point is on the body (a garment has no UV layout of its own),
 * `size` m to each repeat of it, so it stays put on the body as it moves.
 */
export function printOn(material: THREE.MeshStandardMaterial, map: THREE.Texture, size: number) {
  material.map = map;
  material.onBeforeCompile = (shader, renderer) => {
    // This stands in for what every material is given (see lightEverythingIndoors), so it does that first: without it
    // the cloth would be all but black under the lamps indoors at night.
    THREE.Material.prototype.onBeforeCompile.call(material, shader, renderer);
    shader.uniforms.printScale = { value: 1 / size };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBodyPosition;\nvarying vec3 vBodyNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBodyPosition = position;\nvBodyNormal = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vBodyPosition;\nvarying vec3 vBodyNormal;\nuniform float printScale;',
      )
      .replace(
        '#include <map_fragment>',
        `vec3 side = pow(abs(normalize(vBodyNormal)), vec3(4.0));
        side /= side.x + side.y + side.z;
        vec3 at = vBodyPosition * printScale;
        diffuseColor *= texture2D(map, at.zy) * side.x + texture2D(map, at.xz) * side.y + texture2D(map, at.xy) * side.z;`,
      );
  };
}

/** The shirt's material: its Hawaiian print laid on (see printOn). */
function shirtMaterial() {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide });
  printOn(material, hawaiianPrint(), PRINT_SIZE);
  return material;
}

let camouflage: THREE.Texture | undefined;

/**
 * Woodland camouflage, for the Soldiers' uniform (see printOn): blotches of green, brown and black on khaki, drawn to
 * tile seamlessly; one for all of them.
 */
export function camouflagePrint() {
  if (camouflage) return camouflage;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const paint = canvas.getContext('2d')!;
  let seed = 11;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const { base, blotches } = PALETTE.camouflage;
  paint.fillStyle = base;
  paint.fillRect(0, 0, size, size);
  /** A blotch at (x, y), and wherever it crosses an edge, on the other side too: a few ellipses run together. */
  const blotch = (x: number, y: number, reach: number, colour: string) => {
    const lobes = Array.from({ length: 4 }, () => ({
      dx: (random() - 0.5) * reach,
      dy: (random() - 0.5) * reach * 0.6,
      rx: reach * (0.35 + random() * 0.3),
      ry: reach * (0.18 + random() * 0.18),
      angle: random() * Math.PI,
    }));
    paint.fillStyle = colour;
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        for (const lobe of lobes) {
          paint.beginPath();
          paint.ellipse(x + dx + lobe.dx, y + dy + lobe.dy, lobe.rx, lobe.ry, lobe.angle, 0, Math.PI * 2);
          paint.fill();
        }
      }
    }
  };
  // The biggest blotches first, the smallest (black) last, over them.
  blotches.forEach(({ colour, count, reach }) => {
    for (let i = 0; i < count; i++) blotch(random() * size, random() * size, reach, colour);
  });
  camouflage = new THREE.CanvasTexture(canvas);
  camouflage.colorSpace = THREE.SRGBColorSpace;
  camouflage.wrapS = camouflage.wrapT = THREE.RepeatWrapping;
  camouflage.anisotropy = 4;
  return camouflage;
}

/** Landmarks of the body the clothes hang from, in the bind pose. */
interface Landmarks {
  /** The middle of the torso (front to back). */
  torso: { x: number; z: number };
  /** The line along the arms (they are held out along X). */
  arm: { y: number; z: number };
  /** Each leg's middle at a height, by side (-1 right, +1 left). */
  leg(side: number, y: number): { x: number; z: number };
}

/**
 * Makes `points` hang down around a vertical line through `centre(y)`: going down, each point is pushed out to at
 * least the widest the cloth was above it in its own direction (less `taper` per metre fallen), starting below `from`.
 */
function hang(points: THREE.Vector3[], centre: (y: number) => { x: number; z: number }, from: number, taper: number) {
  const reachR = new Float32Array(DIRECTIONS);
  const reachY = new Float32Array(DIRECTIONS);
  const reach = (direction: number, y: number) => reachR[direction]! - taper * (reachY[direction]! - y);
  for (const point of [...points].sort((a, b) => b.y - a.y)) {
    const { x, z } = centre(point.y);
    let r = Math.hypot(point.x - x, point.z - z);
    const direction =
      Math.floor(((Math.atan2(point.x - x, point.z - z) + Math.PI) / (2 * Math.PI)) * DIRECTIONS) % DIRECTIONS;
    if (point.y < from && r > 1e-6) {
      const out = reach(direction, point.y);
      if (out > r) {
        point.x = x + ((point.x - x) * out) / r;
        point.z = z + ((point.z - z) * out) / r;
        r = out;
      }
    }
    if (r > reach(direction, point.y)) {
      reachR[direction] = r;
      reachY[direction] = point.y;
    }
  }
}

/** The convex hull of `points` on the ground plane (x, z), its corners counter-clockwise (Andrew's monotone chain). */
function convexHull(points: { x: number; z: number }[]) {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.z - b.z);
  if (sorted.length < 3) return sorted;
  const cross = (o: { x: number; z: number }, a: { x: number; z: number }, b: { x: number; z: number }) =>
    (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
  const half = (from: typeof sorted) => {
    const chain: typeof sorted = [];
    for (const point of from) {
      while (chain.length >= 2 && cross(chain[chain.length - 2]!, chain[chain.length - 1]!, point) <= 0) chain.pop();
      chain.push(point);
    }
    chain.pop();
    return chain;
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

/** How far from `centre` along (dx, dz) (a unit direction) the edge of `hull` is; 0 if it is not round `centre`. */
function hullReach(hull: { x: number; z: number }[], centre: { x: number; z: number }, dx: number, dz: number) {
  let reach = 0;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i]!;
    const b = hull[(i + 1) % hull.length]!;
    // centre + t·d = a + u·(b − a), for t ≥ 0 and u in [0, 1].
    const [ex, ez] = [b.x - a.x, b.z - a.z];
    const denominator = dx * ez - dz * ex;
    if (Math.abs(denominator) < 1e-12) continue;
    const [ax, az] = [a.x - centre.x, a.z - centre.z];
    const t = (ax * ez - az * ex) / denominator;
    const u = (ax * dz - az * dx) / denominator;
    if (t >= 0 && u >= -1e-9 && u <= 1 + 1e-9) reach = Math.max(reach, t);
  }
  return reach;
}

/**
 * Hangs the shirt's body loose, as cloth does over muscle: slice by slice, every point is pushed out to the outline
 * (convex hull) of the body there, so it bridges every hollow (between the pecs, down the spine, under the shoulder
 * blades) instead of dipping into it; up to the yoke only, so the collar keeps to the neck. Below the chest line each
 * slice's outline takes in every slice above it too, so the shirt falls straight from the widest of the chest, over
 * the belly and the seat alike, flaring a little: its hem a smooth round, not the body's shape.
 */
function envelop(points: THREE.Vector3[], centre: { x: number; z: number }, { chestLine, yoke }: Cut) {
  const { shirtFlare, slice } = LOOSE;
  const sliceOf = (y: number) => Math.floor(y / slice);
  // Where each point is on the body, before any is moved: the outlines are the body's, not the cloth's.
  const body = new Map(points.map((point) => [point, { x: point.x, z: point.z }] as const));
  const slices = new Map<number, THREE.Vector3[]>();
  for (const point of points) {
    if (point.y > yoke) continue;
    const at = sliceOf(point.y);
    (slices.get(at) ?? slices.set(at, []).get(at)!).push(point);
  }
  const chest = points.filter(({ y }) => y >= chestLine && y < chestLine + slice).map((point) => body.get(point)!);
  const above: { x: number; z: number }[] = [...chest];
  for (const at of [...slices.keys()].sort((a, b) => b - a)) {
    const here = slices.get(at)!;
    const bottom = at * slice;
    if (bottom < chestLine) above.push(...here.map((point) => body.get(point)!));
    const hull = convexHull(bottom < chestLine ? above : here.map((point) => body.get(point)!));
    for (const point of here) {
      const [dx, dz] = [point.x - centre.x, point.z - centre.z];
      const r = Math.hypot(dx, dz);
      if (r < 1e-6) continue;
      const out = hullReach(hull, centre, dx / r, dz / r) + (point.y < chestLine ? shirtFlare * (chestLine - point.y) : 0);
      if (out > r) {
        point.x = centre.x + (dx * out) / r;
        point.z = centre.z + (dz * out) / r;
      }
    }
  }
}

/** Pushes `points` out to at least `radius(point)` from the line along the arms. */
function widenSleeves(points: THREE.Vector3[], arm: Landmarks['arm'], radius: (point: THREE.Vector3) => number) {
  for (const point of points) {
    const r = Math.hypot(point.y - arm.y, point.z - arm.z);
    const out = radius(point);
    if (r > 1e-6 && out > r) {
      point.y = arm.y + ((point.y - arm.y) * out) / r;
      point.z = arm.z + ((point.z - arm.z) * out) / r;
    }
  }
}

/**
 * Each garment: how far its cloth stands off where it hangs (m), what it is made of, its `hem` (pulls a corner of an
 * edge triangle that lies beyond the garment back to the garment's edge, so it ends in a level line instead of wherever
 * the mesh's triangles happen to end) and how it `drape`s loose around the body.
 */
const GARMENTS: Record<
  Garment,
  {
    thickness: number;
    material: (style: OutfitStyle) => THREE.Material;
    hem: (point: THREE.Vector3, cut: Cut) => void;
    drape: (points: THREE.Vector3[], body: Landmarks, cut: Cut) => void;
  }
> = {
  shirt: {
    thickness: 0.012,
    material: (style) => style.shirt,
    hem(point, { sleeveEnd, hem, neckline, collarOpening, collarWidth, collarTop }) {
      if (Math.abs(point.x) > sleeveEnd) point.x = Math.sign(point.x) * sleeveEnd;
      else if (point.y < hem) point.y = hem;
      else if (
        point.z > 0 &&
        point.y > neckline &&
        Math.abs(point.x) < Math.min((point.y - neckline) * collarOpening, collarWidth)
      ) {
        // Into the open collar: onto the nearer side of its V (or straight out to its width, above where it is widest).
        const side = point.x < 0 ? -1 : 1;
        const k = collarOpening;
        const along = (side * point.x * k + (point.y - neckline)) / (k * k + 1);
        if (along * k < collarWidth) {
          point.x = side * k * along;
          point.y = Math.min(neckline + along, collarTop);
        } else {
          point.x = side * collarWidth;
          point.y = Math.min(point.y, collarTop);
        }
      } else point.y = Math.min(point.y, collarTop);
    },
    drape(points, body, cut) {
      envelop(
        points.filter((point) => Math.abs(point.x) <= cut.shoulder),
        body.torso,
        cut,
      );
      widenSleeves(
        points.filter((point) => Math.abs(point.x) > cut.shoulder),
        body.arm,
        (point) => LOOSE.sleeveRadius + LOOSE.sleeveFlare * (Math.abs(point.x) - cut.shoulder),
      );
    },
  },
  trousers: {
    thickness: 0.01,
    material: (style) => style.trousers,
    hem(point, cut) {
      point.y = Math.max(point.y, cut.legEnd);
    },
    drape(points, body, cut) {
      for (const side of [-1, 1]) {
        const leg = points.filter((point) => Math.sign(point.x) === side && point.y < cut.crotch);
        hang(leg, (y) => body.leg(side, y), cut.crotch, LOOSE.legTaper);
      }
    },
  },
};

/** Gives every copy of a vertex (the mesh splits vertices at UV seams) one shared number, so shells stay closed. */
function weld(position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  const ids = new Int32Array(position.count);
  const firsts: number[] = [];
  const byPlace = new Map<string, number>();
  for (let i = 0; i < position.count; i++) {
    const place = `${position.getX(i).toFixed(4)},${position.getY(i).toFixed(4)},${position.getZ(i).toFixed(4)}`;
    let id = byPlace.get(place);
    if (id === undefined) {
      id = firsts.length;
      byPlace.set(place, id);
      firsts.push(i);
    }
    ids[i] = id;
  }
  return { ids, firsts };
}

/**
 * Evens out bumps (muscles) in the cloth without shrinking it (Taubin smoothing over the welded triangles). A point on
 * the garment's edge is smoothed only along the edge, so hems and cuffs stay where they are instead of curling in.
 */
function smooth(points: Map<number, THREE.Vector3>, triangles: number[][]) {
  const edgeUses = new Map<string, number>();
  const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
  for (const [a, b, c] of triangles)
    for (const [p, q] of [
      [a!, b!],
      [b!, c!],
      [c!, a!],
    ] as const)
      edgeUses.set(key(p, q), (edgeUses.get(key(p, q)) ?? 0) + 1);
  const along = new Map<number, Set<number>>();
  const around = new Map<number, Set<number>>();
  const link = (links: Map<number, Set<number>>, a: number, b: number) =>
    (links.get(a) ?? links.set(a, new Set()).get(a)!).add(b);
  for (const [edge, uses] of edgeUses) {
    const [a, b] = edge.split(',').map(Number) as [number, number];
    const links = uses === 1 ? along : around;
    link(links, a, b);
    link(links, b, a);
  }
  const neighbours = new Map<number, Set<number>>();
  for (const id of points.keys()) {
    const onEdge = along.get(id);
    const all = onEdge ?? around.get(id);
    if (all) neighbours.set(id, all);
  }
  const average = new THREE.Vector3();
  for (let pass = 0; pass < SMOOTHING_PASSES; pass++) {
    for (const factor of [0.5, -0.53]) {
      const moved = new Map<number, THREE.Vector3>();
      for (const [id, point] of points) {
        const around = neighbours.get(id);
        if (!around) continue;
        average.set(0, 0, 0);
        for (const other of around) average.add(points.get(other)!);
        average.divideScalar(around.size);
        moved.set(id, point.clone().lerp(average, factor));
      }
      for (const [id, point] of moved) points.get(id)!.copy(point);
    }
  }
}

/** The outward normal at each welded point, from the triangles around it. */
function normalsOf(points: Map<number, THREE.Vector3>, triangles: number[][]) {
  const normals = new Map<number, THREE.Vector3>();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  for (const [a, b, c] of triangles) {
    ab.subVectors(points.get(b!)!, points.get(a!)!);
    ac.subVectors(points.get(c!)!, points.get(a!)!);
    const face = new THREE.Vector3().crossVectors(ab, ac);
    for (const id of [a!, b!, c!]) (normals.get(id) ?? normals.set(id, new THREE.Vector3()).get(id)!).add(face);
  }
  for (const normal of normals.values()) normal.normalize();
  return normals;
}

/**
 * The body's skinning, but with the legs' pull given to the pelvis: the shirt hangs from the hips over the seat, and
 * swings with the pelvis, not with each thigh (which would show the seat through it as the legs move).
 */
function offTheLegs(body: THREE.SkinnedMesh, geometry: THREE.BufferGeometry) {
  const index = geometry.getAttribute('skinIndex');
  const weight = geometry.getAttribute('skinWeight');
  const bones = body.skeleton.bones;
  const pelvis = bones.findIndex(({ name }) => name === 'pelvis');
  const indices = new Uint16Array(index.count * 4);
  const weights = new Float32Array(index.count * 4);
  for (let i = 0; i < index.count; i++) {
    const pull = new Map<number, number>();
    for (let k = 0; k < 4; k++) {
      const [bone, amount] = [index.getComponent(i, k), weight.getComponent(i, k)];
      if (amount <= 0) continue;
      const to = /^(thigh_|calf_|foot_|ball_)/.test(bones[bone]?.name ?? '') ? pelvis : bone;
      pull.set(to, (pull.get(to) ?? 0) + amount);
    }
    [...pull].slice(0, 4).forEach(([bone, amount], k) => {
      indices[i * 4 + k] = bone;
      weights[i * 4 + k] = amount;
    });
  }
  return { index: new THREE.BufferAttribute(indices, 4), weight: new THREE.BufferAttribute(weights, 4) };
}

/**
 * Dresses `body`: adds the shirt and trousers as skinned meshes beside it, and takes away the skin they or the shoes
 * wholly cover (so it cannot poke through), but for the arms, which go on into the open sleeves.
 */
export function dress(body: THREE.SkinnedMesh, style: OutfitStyle = playerOutfit(), scale = 1) {
  const cut = cutFor(style, scale);
  const geometry = body.geometry.clone();
  const index = geometry.getIndex()!;
  const position = geometry.getAttribute('position');
  const bone = (name: string) => bonePosition(body, body.skeleton.getBoneByName(name)!);
  const spine = bone('spine_02');
  const upperArm = bone('upperarm_r');
  const legs = new Map(
    ([-1, 1] as const).map((side) => {
      const suffix = side < 0 ? 'r' : 'l';
      return [side, [bone(`thigh_${suffix}`), bone(`calf_${suffix}`), bone(`foot_${suffix}`)] as const];
    }),
  );
  const landmarks: Landmarks = {
    torso: { x: 0, z: spine.z },
    arm: { y: upperArm.y, z: upperArm.z },
    leg(side, y) {
      const [hip, knee, ankle] = legs.get(side < 0 ? -1 : 1)!;
      const [from, to] = y >= knee.y ? [hip, knee] : [knee, ankle];
      const along = THREE.MathUtils.clamp((y - from.y) / (to.y - from.y), 0, 1);
      return {
        x: THREE.MathUtils.lerp(from.x, to.x, along),
        z: THREE.MathUtils.lerp(from.z, to.z, along),
      };
    },
  };

  const point = new THREE.Vector3();
  const bones = Array.from({ length: position.count }, (_, i) => strongestBone(body, i).name);
  const covers = bones.map((bone, i) => coverAt(bone, point.fromBufferAttribute(position, i), cut));
  // The arms go on into the sleeves as far as anyone can see into them: a sleeve is open. Further in, by the shoulder
  // (which bends unlike the sleeve over it), the skin is taken away as under the rest of the shirt.
  const hidden = covers.map(
    (cover, i) =>
      cover !== undefined &&
      !(bones[i]!.startsWith('upperarm_') && Math.abs(point.fromBufferAttribute(position, i).x) > cut.sleeveEnd - ARM_IN_SLEEVE),
  );

  // A garment takes every triangle that touches it; the skin keeps every triangle not wholly hidden.
  const triangles: Record<Garment | 'skin', number[]> = {
    shirt: [],
    trousers: [],
    skin: [],
  };
  for (let t = 0; t < index.count; t += 3) {
    const corners = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
    const covered = corners.map((i) => covers[i]);
    for (const cover of new Set(covered)) if (cover && cover !== 'shoe') triangles[cover].push(...corners);
    if (corners.some((i) => !hidden[i])) triangles.skin.push(...corners);
  }

  const { ids, firsts } = weld(position);
  for (const garment of Object.keys(GARMENTS) as Garment[]) {
    const { thickness, material, hem, drape } = GARMENTS[garment];
    const welded: number[][] = [];
    for (let t = 0; t < triangles[garment].length; t += 3)
      welded.push(triangles[garment].slice(t, t + 3).map((i) => ids[i]!));
    const points = new Map<number, THREE.Vector3>();
    for (const id of new Set(welded.flat())) {
      const first = firsts[id]!;
      const at = new THREE.Vector3().fromBufferAttribute(position, first);
      if (covers[first] !== garment) hem(at, cut);
      points.set(id, at);
    }
    drape([...points.values()], landmarks, cut);
    smooth(points, welded);
    const normals = normalsOf(points, welded);
    for (const [id, at] of points) at.addScaledVector(normals.get(id)!, thickness);

    const shell = new THREE.BufferGeometry();
    const placed = new Float32Array(position.count * 3);
    const facing = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      points.get(ids[i]!)?.toArray(placed, i * 3);
      normals.get(ids[i]!)?.toArray(facing, i * 3);
    }
    shell.setAttribute('position', new THREE.BufferAttribute(placed, 3));
    shell.setAttribute('normal', new THREE.BufferAttribute(facing, 3));
    const skin = garment === 'shirt' ? offTheLegs(body, geometry) : { index: geometry.getAttribute('skinIndex'), weight: geometry.getAttribute('skinWeight') };
    shell.setAttribute('skinIndex', skin.index);
    shell.setAttribute('skinWeight', skin.weight);
    shell.setIndex(triangles[garment]);
    const mesh = new THREE.SkinnedMesh(shell, material(style));
    mesh.name = garment;
    mesh.frustumCulled = false;
    mesh.bind(body.skeleton, body.bindMatrix);
    body.parent!.add(mesh);
  }

  if (cut.band) collarBand(body, geometry, cut, style.shirt);
  geometry.setIndex(triangles.skin);
  body.geometry = geometry;
}
