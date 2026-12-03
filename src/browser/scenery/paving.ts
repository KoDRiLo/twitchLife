import * as THREE from 'three';
import { seededRandom, pick } from '../../game/random';
import { canvasTexture } from './helpers';
import { PALETTE } from './palette';

/** How many metres of sidewalk one repeat of the paving covers. */
export const PAVING_METRES = 1.8;
/** Stones per repeat: rows of rectangular pavers in a running bond. */
const PAVING = { rows: 6, perRow: 3, pixels: 256, joint: 4 };

/** Rectangular paving stones in a running bond, each a slightly different tint, with darker joints. */
export function pavingTexture(): THREE.Texture {
  const random = seededRandom(1986);
  const { rows, perRow, pixels, joint } = PAVING;
  return canvasTexture(pixels, pixels, (context) => {
    context.fillStyle = PALETTE.paving.joint;
    context.fillRect(0, 0, pixels, pixels);
    const height = pixels / rows;
    const width = pixels / perRow;
    for (let row = 0; row < rows; row++) {
      // Every other row shifts by half a stone; stones crossing the edge wrap round, so the texture tiles.
      const shift = row % 2 === 0 ? 0 : width / 2;
      for (let stone = -1; stone < perRow; stone++) {
        const x = stone * width + shift;
        const y = row * height;
        context.fillStyle = pick(random, PALETTE.paving.stones);
        context.fillRect(x + joint / 2, y + joint / 2, width - joint, height - joint);
        // A lighter top edge, as if each stone were very slightly domed.
        context.fillStyle = 'rgb(255 255 255 / 0.18)';
        context.fillRect(x + joint / 2, y + joint / 2, width - joint, 2);
      }
    }
  });
}
