import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Facing } from '../../game/district';
import { canvasTexture } from './helpers';

/**
 * What the buildings with signs inside them share (the Hospital's, the Police Station's): the signs painted on one
 * canvas, each where it hangs, and the ways of drawing on them, in centimetres.
 */

/** Paints a sign `w` by `h` centimetres, its top left corner at the origin. */
export type Paint = (c: CanvasRenderingContext2D, w: number, h: number) => void;

/** A sign on one of a building's boards (a part of its model): on which side of it, what is on it. */
export type Board = [part: string, facing: Facing, paint: Paint];

/** A sign where it hangs: the middle of its face (a world point), which way that looks, how big it is (m); what paints it, how finely (pixels to the centimetre). */
export interface Sign {
  at: THREE.Vector3;
  facing: Facing;
  width: number;
  height: number;
  paint: Paint;
  fine: number;
}

/** The canvas they are all painted on, packed in rows: how wide it is, the gap kept between them (pixels). */
const CANVAS = { width: 2048, gap: 8 };
/** How bright the signs lit from inside are: less than full, so that their white does not bloom. */
const SIGN_LIGHT = 0.82;
/** How far off its board each sign is (m). */
const OFF = 0.004;

export const TURN: Record<Facing, number> = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 };
export const OUT: Record<Facing, { x: number; z: number }> = { south: { x: 0, z: 1 }, north: { x: 0, z: -1 }, east: { x: 1, z: 0 }, west: { x: -1, z: 0 } };
export const OPPOSITE: Record<Facing, Facing> = { south: 'north', north: 'south', east: 'west', west: 'east' };

/** A sign on a board's face: all of the side of the part that `partBox` gives (a world box) it looks out of. */
export const onBoard =
  (partBox: (part: string) => THREE.Box3, fine: number) =>
  ([part, facing, paint]: Board): Sign => {
    const box = partBox(part);
    const size = box.getSize(new THREE.Vector3());
    const along = facing === 'north' || facing === 'south';
    const { x, z } = OUT[facing];
    const at = box.getCenter(new THREE.Vector3()).add(new THREE.Vector3((x * size.x) / 2, 0, (z * size.z) / 2));
    return { at, facing, width: along ? size.x : size.z, height: size.y, paint, fine };
  };

/**
 * All the signs on one canvas (its ground `background` where none is), in two meshes: `lit` the signs lit from
 * inside, `paper` those that are not, its material lit as the walls are.
 */
export function signMeshes(lit: Sign[], paper: Sign[], background: string) {
  const { texture, uvs } = paintAll([...lit, ...paper], background);
  const merged = (signs: Sign[]) => mergeGeometries(signs.map((sign) => signGeometry(sign, uvs.get(sign.paint)!)));
  return {
    lit: new THREE.Mesh(merged(lit), new THREE.MeshBasicMaterial({ map: texture, color: new THREE.Color().setScalar(SIGN_LIGHT) })),
    paper: new THREE.Mesh(merged(paper), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.7 })),
  };
}

/** Where a sign is on the canvas, as texture coordinates. */
interface Patch {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

/** Paints `signs` on one canvas, the tallest first, in rows one under another; each way of painting once, however many signs it is on. */
function paintAll(signs: Sign[], background: string): { texture: THREE.Texture; uvs: Map<Paint, Patch> } {
  const { width, gap } = CANVAS;
  const patches = [...new Map(signs.map((sign) => [sign.paint, sign] as const)).values()]
    .map(({ paint, width: w, height: h, fine }) => ({ paint, fine, cm: [w * 100, h * 100] as const, w: Math.round(w * 100 * fine), h: Math.round(h * 100 * fine), x: 0, y: 0 }))
    .sort((a, b) => b.h - a.h);
  let [x, y, row] = [gap, gap, 0];
  for (const patch of patches) {
    if (x + patch.w + gap > width) [x, y, row] = [gap, y + row + gap, 0];
    [patch.x, patch.y] = [x, y];
    x += patch.w + gap;
    row = Math.max(row, patch.h);
  }
  const height = y + row + gap;
  const texture = canvasTexture(width, height, (c) => {
    c.fillStyle = background;
    c.fillRect(0, 0, width, height);
    for (const { paint, fine, cm, x: left, y: top, w, h } of patches) {
      c.save();
      c.beginPath();
      c.rect(left, top, w, h);
      c.clip();
      c.translate(left, top);
      c.scale(fine, fine);
      paint(c, ...cm);
      c.restore();
    }
  });
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  return {
    texture,
    uvs: new Map(patches.map(({ paint, x: left, y: top, w, h }) => [paint, { left: left / width, right: (left + w) / width, top: 1 - top / height, bottom: 1 - (top + h) / height }])),
  };
}

/** A sign's face where it hangs, showing its patch of the canvas. */
function signGeometry({ at, facing, width, height }: Sign, { left, right, bottom, top }: Patch) {
  const geometry = new THREE.PlaneGeometry(width, height);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, left + uv.getX(i) * (right - left), bottom + uv.getY(i) * (top - bottom));
  return geometry.rotateY(TURN[facing]).translate(at.x + OUT[facing].x * OFF, at.y, at.z + OUT[facing].z * OFF);
}

// --- Drawing, in centimetres ---

export const rect = (c: CanvasRenderingContext2D, colour: string, x: number, y: number, w: number, h: number) => {
  c.fillStyle = colour;
  c.fillRect(x, y, w, h);
};

export const rounded = (c: CanvasRenderingContext2D, colour: string, x: number, y: number, w: number, h: number, r: number) => {
  c.fillStyle = colour;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
};

export const disc = (c: CanvasRenderingContext2D, colour: string, x: number, y: number, r: number) => {
  c.fillStyle = colour;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
};

/** A line through `points`, `width` thick. */
export const stroke = (c: CanvasRenderingContext2D, colour: string, width: number, points: [number, number][]) => {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
  c.stroke();
};

/** From `top` to `bottom` colour all over it. */
export const ground = (c: CanvasRenderingContext2D, w: number, h: number, [top, bottom]: [string, string]) => {
  const fill = c.createLinearGradient(0, 0, 0, h);
  fill.addColorStop(0, top);
  fill.addColorStop(1, bottom);
  c.fillStyle = fill;
  c.fillRect(0, 0, w, h);
};

/** One line of `text`, its letters `size` high: its middle at (x, y), or its left end there; squeezed if wider than `room`. */
export function write(
  c: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  colour: string,
  { align = 'center', weight = 700, room }: { align?: 'center' | 'left' | 'right'; weight?: number; room?: number } = {},
) {
  c.font = `${weight} ${size}px system-ui, sans-serif`;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillStyle = colour;
  c.fillText(text, x, y + size * 0.06, room);
}

/** An arrow, `r` from its middle to its point. */
export function arrow(c: CanvasRenderingContext2D, colour: string, x: number, y: number, r: number, to: 'up' | 'down' | 'left' | 'right') {
  c.save();
  c.translate(x, y);
  c.rotate({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[to]);
  stroke(c, colour, r * 0.34, [[0, r * 0.85], [0, -r * 0.8]]);
  stroke(c, colour, r * 0.34, [[-r * 0.66, -r * 0.16], [0, -r * 0.83], [r * 0.66, -r * 0.16]]);
  c.restore();
}

/** The green sign of a way out, on `green` in `white`: somebody running, `text`, an arrow. */
export function exitSign(text: string, to: 'up' | 'down', green: string, white: string): Paint {
  return (c, w, h) => {
    rect(c, green, 0, 0, w, h);
    // The runner: head, trunk, arms, legs.
    const u = h / 35;
    const x = 22 * u;
    disc(c, white, x + 4.5 * u, 7 * u, 3.1 * u);
    stroke(c, white, 4.6 * u, [[x + 2 * u, 12.5 * u], [x - 0.5 * u, 19 * u]]);
    stroke(c, white, 2.4 * u, [[x + 2 * u, 12.5 * u], [x + 8 * u, 15.5 * u], [x + 11.5 * u, 12.5 * u]]);
    stroke(c, white, 2.4 * u, [[x + 1 * u, 12.5 * u], [x - 6 * u, 12 * u], [x - 8.5 * u, 17 * u]]);
    stroke(c, white, 2.8 * u, [[x - 0.5 * u, 19.5 * u], [x + 5.5 * u, 23 * u], [x + 4 * u, 30 * u]]);
    stroke(c, white, 2.8 * u, [[x - 1 * u, 19.5 * u], [x - 4 * u, 25.5 * u], [x - 11 * u, 26 * u]]);
    write(c, text, w / 2 + 6 * u, h / 2, h * 0.5, white, { weight: 800, room: w - 78 * u });
    arrow(c, white, w - 16 * u, h / 2, h * 0.28, to);
  };
}
