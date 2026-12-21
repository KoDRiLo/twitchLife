import type * as THREE from 'three';
import { pick, seededRandom } from '../../game/random';
import { canvasTexture } from './helpers';
import { PALETTE } from './palette';

/** How many metres of deck one repeat of the boards covers. */
export const PLANK_METRES = 1.6;
/** Boards per repeat side by side, the gaps between them (px), and how many grain streaks each has. */
const BOARDS = { pixels: 256, across: 5, gap: 3, streaks: 14 };

/**
 * Weathered deck boards side by side, each its own shade, with dark gaps between them, grain along them, a joint
 * where one board ends and the next begins, and a knot here and there.
 */
export function planksTexture(): THREE.Texture {
  const random = seededRandom(1966);
  const { pixels, across, gap, streaks } = BOARDS;
  const width = pixels / across;
  return canvasTexture(pixels, pixels, (context) => {
    context.fillStyle = PALETTE.wood.gap;
    context.fillRect(0, 0, pixels, pixels);
    for (let board = 0; board < across; board++) {
      const x = board * width;
      context.fillStyle = pick(random, PALETTE.wood.boards);
      context.fillRect(x + gap / 2, 0, width - gap, pixels);
      for (let i = 0; i < streaks; i++) {
        context.fillStyle = `rgb(40 25 10 / ${0.06 + random() * 0.12})`;
        context.fillRect(x + gap / 2 + random() * (width - gap), 0, 1, pixels);
      }
      // Where this board meets the next, end to end.
      context.fillStyle = PALETTE.wood.gap;
      context.fillRect(x + gap / 2, Math.floor(random() * pixels), width - gap, gap);
      if (random() < 0.6) {
        context.fillStyle = 'rgb(50 30 15 / 0.5)';
        context.beginPath();
        context.ellipse(x + width / 2, random() * pixels, 3, 6, 0, 0, Math.PI * 2);
        context.fill();
      }
    }
  });
}

/** How many metres of the promenade one repeat of its boards covers: its whole width, so that no board is cut lengthways. */
export const BOARDWALK_METRES = 6;
/** Its boards per repeat, one behind another (half a metre wide each), the gaps (px), grain streaks and nails. */
const BOARDWALK = { pixels: 1024, rows: 12, gap: 5, streaks: 26, nail: 2.2, nailFrom: 14 };

/**
 * The promenade's big boards, laid across it: three metres long, their joints staggered row by row, each its own
 * shade, with dark gaps, waving grain, a knot here and there and two nails at each end. The promenade runs along z
 * with its edges at the middle of a repeat, so that a row starts and ends there with a whole board or a half.
 */
export function boardwalkTexture(): THREE.Texture {
  const random = seededRandom(1984);
  const { pixels, rows, gap, streaks, nail, nailFrom } = BOARDWALK;
  const depth = pixels / rows;
  const long = pixels / 2;
  const texture = canvasTexture(pixels, pixels, (context) => {
    context.fillStyle = PALETTE.wood.gap;
    context.fillRect(0, 0, pixels, pixels);
    let last = '';
    /** One board from `x`, everything on it inside its edges. */
    const board = (x: number, y: number, shade: string, seed: number) => {
      const own = seededRandom(seed);
      const [left, top, width, height] = [x + gap / 2, y + gap / 2, long - gap, depth - gap];
      context.save();
      context.beginPath();
      context.rect(left, top, width, height);
      context.clip();
      context.fillStyle = shade;
      context.fillRect(left, top, width, height);
      for (let i = 0; i < streaks; i++) {
        const [at, wave, bend] = [top + own() * height, own() * Math.PI * 2, 1 + own() * 2.5];
        context.strokeStyle = own() < 0.7 ? `rgb(50 30 12 / ${0.08 + own() * 0.16})` : `rgb(255 232 195 / ${0.06 + own() * 0.12})`;
        context.lineWidth = 0.8 + own() * 1.8;
        context.beginPath();
        for (let along = 0; along <= width; along += 16) context.lineTo(left + along, at + Math.sin((along / width) * 5 + wave) * bend);
        context.stroke();
      }
      if (own() < 0.45) {
        const [kx, ky] = [left + width * (0.2 + own() * 0.6), top + height * (0.3 + own() * 0.4)];
        for (const [radius, alpha] of [[9, 0.2], [6, 0.35], [3, 0.5]] as const) {
          context.fillStyle = `rgb(55 30 12 / ${alpha})`;
          context.beginPath();
          context.ellipse(kx, ky, radius * 1.8, radius, 0, 0, Math.PI * 2);
          context.fill();
        }
      }
      // Worn edges: a lighter one towards the light, a darker one away from it.
      context.fillStyle = 'rgb(255 235 200 / 0.18)';
      context.fillRect(left, top, width, 2);
      context.fillStyle = 'rgb(40 24 10 / 0.25)';
      context.fillRect(left, top + height - 3, width, 3);
      context.fillStyle = 'rgb(45 38 36 / 0.85)';
      for (const nx of [left + nailFrom, left + width - nailFrom]) {
        for (const ny of [top + height * 0.25, top + height * 0.75]) {
          context.beginPath();
          context.arc(nx, ny, nail, 0, Math.PI * 2);
          context.fill();
        }
      }
      context.restore();
    };
    for (let row = 0; row < rows; row++) {
      for (let i = 0; i < 2; i++) {
        const shade = pick(random, PALETTE.wood.boards.filter((colour) => colour !== last));
        last = shade;
        const x = i * long + (row % 2) * (long / 2);
        const seed = 1 + Math.floor(random() * 1e6);
        board(x, row * depth, shade, seed);
        // A board over the repeat's edge carries on at its other side.
        if (x + long > pixels) board(x - pixels, row * depth, shade, seed);
      }
    }
  });
  texture.anisotropy = 8;
  return texture;
}

/** How many metres of wood one repeat of the grain covers. */
export const WOOD_METRES = 2.4;
/** The grain per repeat: how many streaks run along it, and how many knots there are. */
const GRAIN = { pixels: 256, streaks: 70, knots: 2 };

/**
 * One solid piece of wood, no joints or gaps: a warm board colour with its grain running along x, light and dark
 * streaks that wave a little, and a knot or two with the grain flowing round it.
 */
export function woodTexture(): THREE.Texture {
  const random = seededRandom(1977);
  const { pixels, streaks, knots } = GRAIN;
  return canvasTexture(pixels, pixels, (context) => {
    context.fillStyle = PALETTE.wood.boards[0]!;
    context.fillRect(0, 0, pixels, pixels);
    const knotsAt = Array.from({ length: knots }, () => ({ x: random() * pixels, y: random() * pixels }));
    for (let i = 0; i < streaks; i++) {
      const y0 = random() * pixels;
      const dark = random() < 0.65;
      context.strokeStyle = dark ? `rgb(60 35 15 / ${0.08 + random() * 0.16})` : `rgb(255 230 190 / ${0.06 + random() * 0.1})`;
      context.lineWidth = 0.6 + random() * 1.8;
      const wave = random() * Math.PI * 2;
      // Drawn again a repeat above and below, so a streak waving over the edge carries on round it.
      for (const shift of [-pixels, 0, pixels]) {
        context.beginPath();
        for (let x = 0; x <= pixels; x += 4) {
          // Round a knot the grain bows away from it.
          const bow = knotsAt.reduce((sum, knot) => {
            const dy = y0 + shift - knot.y;
            const reach = Math.exp(-((x - knot.x) ** 2) / 300);
            return sum + Math.sign(dy || 1) * reach * Math.max(0, 14 - Math.abs(dy)) * 0.8;
          }, 0);
          const y = y0 + shift + Math.sin((x / pixels) * Math.PI * 2 + wave) * 2 + bow;
          if (x === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        }
        context.stroke();
      }
    }
    for (const { x, y } of knotsAt) {
      for (const [radius, alpha] of [[7, 0.25], [4, 0.45], [2, 0.6]] as const) {
        context.fillStyle = `rgb(55 30 12 / ${alpha})`;
        context.beginPath();
        context.ellipse(x, y, radius * 1.8, radius, 0, 0, Math.PI * 2);
        context.fill();
      }
    }
  });
}
