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
