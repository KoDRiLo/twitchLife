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
