import * as THREE from 'three';
import type { HomeFurniture, Side } from '../../game/home';
import { tinted } from './helpers';
import { PALETTE } from './palette';

const COLOURS = PALETTE.home.furniture;

/** How far round (rad) a piece is turned so its front, +Z as it is built, faces its side. */
const TURN: Record<Side, number> = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 };

/** The Home's furniture as drawn: its solid parts each in its tint, its glass, its lights by colour. */
export interface FurnitureGeometry {
  solid: THREE.BufferGeometry[];
  glass: THREE.BufferGeometry[];
  glows: Map<string, THREE.BufferGeometry[]>;
}

/**
 * Builds a piece in its own frame: across it X (`w` wide), up Y from the floor, Z from its back to its front (`d`
 * deep); then turned to face its side and set on its spot.
 */
function pieceBuilder(piece: HomeFurniture, into: FurnitureGeometry) {
  const { box, facing } = piece;
  const sideways = facing === 'east' || facing === 'west';
  const w = 2 * (sideways ? box.halfExtents.z : box.halfExtents.x);
  const d = 2 * (sideways ? box.halfExtents.x : box.halfExtents.z);
  const h = 2 * box.halfExtents.y;
  const floor = box.center.y - box.halfExtents.y;
  const place = (geometry: THREE.BufferGeometry) => geometry.rotateY(TURN[facing]).translate(box.center.x, floor, box.center.z);
  return {
    w,
    d,
    h,
    /** A block `sw` × `sh` × `sd` with its middle at (x, y, z), in `colour`. */
    block(colour: string, sw: number, sh: number, sd: number, x: number, y: number, z: number) {
      into.solid.push(tinted(place(new THREE.BoxGeometry(sw, sh, sd).translate(x, y, z)), colour));
    },
    /** A cylinder standing up, `radius` round and `sh` tall, its middle at (x, y, z). */
    cylinder(colour: string, radius: number, sh: number, x: number, y: number, z: number, glow = false) {
      const geometry = place(new THREE.CylinderGeometry(radius, radius, sh, 12).translate(x, y, z));
      if (glow) addGlow(into, colour, geometry);
      else into.solid.push(tinted(geometry, colour));
    },
    sphere(colour: string, radius: number, x: number, y: number, z: number) {
      into.solid.push(tinted(place(new THREE.SphereGeometry(radius, 10, 8).translate(x, y, z)), colour));
    },
    /** A flat pane `sw` wide and `sh` high, facing along Z (or along X when `sideways`), its middle at (x, y, z). */
    pane(sw: number, sh: number, x: number, y: number, z: number, sideways = false) {
      const geometry = new THREE.PlaneGeometry(sw, sh);
      if (sideways) geometry.rotateY(Math.PI / 2);
      into.glass.push(place(geometry.translate(x, y, z)));
    },
    glowBlock(colour: string, sw: number, sh: number, sd: number, x: number, y: number, z: number) {
      addGlow(into, colour, place(new THREE.BoxGeometry(sw, sh, sd).translate(x, y, z)));
    },
  };
}

function addGlow(into: FurnitureGeometry, colour: string, geometry: THREE.BufferGeometry) {
  const list = into.glows.get(colour) ?? [];
  list.push(geometry);
  into.glows.set(colour, list);
}

/** Every piece of the Home's furniture, drawn as what it is. */
export function furnitureGeometry(pieces: HomeFurniture[]): FurnitureGeometry {
  const into: FurnitureGeometry = { solid: [], glass: [], glows: new Map() };
  for (const piece of pieces) DRAW[piece.kind](pieceBuilder(piece, into));
  return into;
}

type Builder = ReturnType<typeof pieceBuilder>;

const DRAW: Record<HomeFurniture['kind'], (b: Builder) => void> = {
  /** A plump sofa: its base, its back and arms, two seat cushions and two pink cushions against its back. */
  sofa({ w, d, h, block }) {
    const seat = 0.42;
    block(COLOURS.sofa, w, seat - 0.08, d, 0, (seat - 0.08) / 2 + 0.08, 0);
    block(COLOURS.darkWood, w - 0.1, 0.08, d - 0.1, 0, 0.04, 0);
    block(COLOURS.sofa, w, h, 0.22, 0, h / 2, -d / 2 + 0.11);
    for (const side of [-1, 1]) block(COLOURS.sofa, 0.18, 0.62, d, side * (w / 2 - 0.09), 0.31, 0);
    const cushion = (w - 0.4) / 2;
    for (const side of [-1, 1]) {
      block(COLOURS.sofa, cushion - 0.02, 0.12, d - 0.28, side * (cushion / 2 + 0.01), seat + 0.06, 0.04);
      block(COLOURS.cushion, 0.42, 0.38, 0.14, side * cushion * 0.55, seat + 0.3, -d / 2 + 0.3);
    }
  },
  /** A low table of dark wood on chrome legs, on a big rug. */
  'coffee-table'({ w, d, h, block }) {
    block(COLOURS.darkWood, w, 0.05, d, 0, h - 0.025, 0);
    block(COLOURS.darkWood, w - 0.16, 0.03, d - 0.16, 0, 0.12, 0);
    for (const x of [-1, 1]) for (const z of [-1, 1]) block(COLOURS.chrome, 0.04, h - 0.05, 0.04, x * (w / 2 - 0.07), (h - 0.05) / 2, z * (d / 2 - 0.07));
    block(COLOURS.rug, w + 1.6, 0.01, d + 2.2, 0, 0.015, 0);
  },
  /** A tall closet: doors a little under a metre wide each, with chrome handles. */
  wardrobe({ w, d, h, block }) {
    block(COLOURS.closet, w, h, d, 0, h / 2, 0);
    block(COLOURS.lightWood, w + 0.04, 0.06, d + 0.02, 0, h + 0.03, 0);
    const doors = Math.max(1, Math.round(w / 0.9));
    for (let i = 0; i < doors; i++) {
      const left = -w / 2 + (w * i) / doors;
      if (i > 0) block(COLOURS.darkWood, 0.012, h - 0.1, 0.01, left, h / 2, d / 2 + 0.005);
      block(COLOURS.chrome, 0.025, 0.35, 0.04, left + (w / doors) * (i % 2 === 0 ? 0.85 : 0.15), h * 0.5, d / 2 + 0.02);
    }
  },
  /** A shower: its tray, glass on its two open sides, a chrome frame along their top, the head on the wall. */
  shower({ w, d, h, block, pane, cylinder }) {
    block(COLOURS.ceramic, w, 0.08, d, 0, 0.04, 0);
    pane(w, h - 0.1, 0, 0.08 + (h - 0.1) / 2, d / 2 - 0.02);
    pane(d, h - 0.1, w / 2 - 0.02, 0.08 + (h - 0.1) / 2, 0, true);
    block(COLOURS.chrome, w, 0.03, 0.03, 0, h, d / 2 - 0.02);
    block(COLOURS.chrome, 0.03, 0.03, d, w / 2 - 0.02, h, 0);
    block(COLOURS.chrome, 0.03, h - 0.08, 0.03, w / 2 - 0.02, 0.08 + (h - 0.08) / 2, d / 2 - 0.02);
    cylinder(COLOURS.chrome, 0.1, 0.03, 0, h - 0.2, -d / 2 + 0.2);
    block(COLOURS.chrome, 0.03, 0.03, 0.2, 0, h - 0.18, -d / 2 + 0.1);
  },
  /** A toilet: its tank against the wall, its bowl and seat. */
  toilet({ w, d, block }) {
    block(COLOURS.ceramic, w * 0.9, 0.4, 0.18, 0, 0.6, -d / 2 + 0.09);
    block(COLOURS.ceramic, w * 0.75, 0.4, d - 0.2, 0, 0.2, 0.1);
    block(COLOURS.pillow, w * 0.8, 0.04, d - 0.22, 0, 0.42, 0.1);
    block(COLOURS.chrome, 0.06, 0.03, 0.03, w * 0.25, 0.75, -d / 2 + 0.19);
  },
  /** A washbasin on a wooden cabinet, its tap, a mirror on the wall over it. */
  sink({ w, d, h, block }) {
    block(COLOURS.lightWood, w, h - 0.05, d, 0, (h - 0.05) / 2, 0);
    block(COLOURS.ceramic, w + 0.02, 0.05, d + 0.02, 0, h - 0.025, 0);
    block(COLOURS.ceramic, w * 0.5, 0.12, d * 0.55, 0, h + 0.06, 0.03);
    block(COLOURS.chrome, 0.04, 0.2, 0.04, 0, h + 0.1, -d / 2 + 0.08);
    block(COLOURS.chrome, 0.04, 0.03, 0.14, 0, h + 0.2, -d / 2 + 0.14);
    block(COLOURS.mirror, w * 0.85, 0.8, 0.02, 0, h + 0.75, -d / 2 + 0.01);
  },
  /** A billiard table: thick legs, a dark wooden body, green felt inside its rails, balls set out on it. */
  billiards({ w, d, h, block, sphere }) {
    for (const x of [-1, 1]) for (const z of [-1, 1]) block(COLOURS.darkWood, 0.14, h - 0.2, 0.14, x * (w / 2 - 0.22), (h - 0.2) / 2, z * (d / 2 - 0.22));
    block(COLOURS.darkWood, w, 0.2, d, 0, h - 0.1, 0);
    block(COLOURS.felt, w - 0.24, 0.02, d - 0.24, 0, h + 0.01, 0);
    const rail = 0.12;
    block(COLOURS.darkWood, w, 0.06, rail, 0, h + 0.03, -d / 2 + rail / 2);
    block(COLOURS.darkWood, w, 0.06, rail, 0, h + 0.03, d / 2 - rail / 2);
    block(COLOURS.darkWood, rail, 0.06, d - 2 * rail, -w / 2 + rail / 2, h + 0.03, 0);
    block(COLOURS.darkWood, rail, 0.06, d - 2 * rail, w / 2 - rail / 2, h + 0.03, 0);
    const r = 0.03;
    // The cue ball, and the rest racked in a triangle at the far end.
    sphere(COLOURS.balls[0]!, r, -w / 4, h + 0.02 + r, 0);
    let ball = 1;
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i <= row && ball < COLOURS.balls.length; i++, ball++) {
        sphere(COLOURS.balls[ball]!, r, w / 5 + row * r * 1.75, h + 0.02 + r, (i - row / 2) * r * 2.02);
      }
    }
  },
  /** The bar: a dark counter under a pale top, a pink neon line along its foot. */
  bar({ w, d, h, block, glowBlock }) {
    block(COLOURS.barBody, w, h - 0.05, d, 0, (h - 0.05) / 2, 0);
    block(COLOURS.barTop, w + 0.08, 0.05, d + 0.2, 0, h - 0.025, 0.06);
    glowBlock(PALETTE.home.neon, w, 0.03, 0.02, 0, 0.12, d / 2 + 0.01);
  },
  /** The shelf behind the bar, bottles glowing on it. */
  'bar-shelf'({ w, d, h, block, cylinder }) {
    block(COLOURS.barBody, w, h, d, 0, h / 2, 0);
    const count = 9;
    for (let i = 0; i < count; i++) {
      const colour = COLOURS.bottles[i % COLOURS.bottles.length]!;
      cylinder(colour, 0.04, 0.26, -w / 2 + 0.2 + ((w - 0.4) * i) / (count - 1), h + 0.13, 0, true);
    }
  },
  /** A bar stool: a pink round seat on a chrome post and foot. */
  'bar-stool'({ h, cylinder }) {
    cylinder(COLOURS.stool, 0.2, 0.07, 0, h - 0.035, 0);
    cylinder(COLOURS.chrome, 0.03, h - 0.07, 0, (h - 0.07) / 2, 0);
    cylinder(COLOURS.chrome, 0.18, 0.03, 0, 0.015, 0);
    cylinder(COLOURS.chrome, 0.14, 0.02, 0, 0.32, 0);
  },
  'double-bed'(b) {
    bed(b, COLOURS.doubleBlanket, 2);
  },
  'single-bed'(b) {
    bed(b, COLOURS.singleBlanket, 1);
  },
  /** A nightstand with a drawer, a lamp glowing on it. */
  nightstand({ w, d, h, block, cylinder }) {
    block(COLOURS.lightWood, w, h, d, 0, h / 2, 0);
    block(COLOURS.darkWood, w - 0.08, 0.01, 0.01, 0, h - 0.15, d / 2 + 0.005);
    block(COLOURS.chrome, 0.08, 0.02, 0.02, 0, h - 0.08, d / 2 + 0.01);
    cylinder(COLOURS.chrome, 0.05, 0.03, 0, h + 0.015, -0.05);
    cylinder(COLOURS.chrome, 0.012, 0.22, 0, h + 0.13, -0.05);
    cylinder(COLOURS.lamp, 0.1, 0.16, 0, h + 0.3, -0.05, true);
  },
};

/** A bed, its head against the wall: frame and headboard, mattress, the blanket over its foot, `pillows` pillows. */
function bed({ w, d, h, block }: Builder, blanket: string, pillows: number) {
  block(COLOURS.darkWood, w, 0.3, d, 0, 0.15, 0);
  block(COLOURS.darkWood, w + 0.06, h, 0.08, 0, h / 2, -d / 2 + 0.04);
  block(COLOURS.sheet, w - 0.08, 0.22, d - 0.12, 0, 0.41, 0.02);
  block(blanket, w - 0.04, 0.06, d * 0.62, 0, 0.53, d / 2 - d * 0.31 - 0.02);
  block(blanket, w - 0.04, 0.3, 0.04, 0, 0.4, d / 2 - 0.02);
  const pillow = (w - 0.2) / pillows - 0.06;
  for (let i = 0; i < pillows; i++) {
    block(COLOURS.pillow, pillow, 0.12, 0.38, -w / 2 + 0.1 + (pillow + 0.06) * (i + 0.5) + 0.03, 0.58, -d / 2 + 0.32);
  }
}
