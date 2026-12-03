import type * as THREE from 'three';
import { seededRandom } from '../../game/random';
import { canvasTexture } from './helpers';

/** How many metres of beach one repeat of the sand covers. */
export const SAND_METRES = 4;
/** The sand's grains per repeat, and the wind's ripples across it (whole waves per repeat, so it tiles). */
const SAND = { pixels: 256, grains: 9000, ripples: 7, rippleWobble: 2 };

/**
 * Sand, near white so each beach tints it its own colour: fine grains, lighter and darker, and soft ripples left by
 * the wind.
 */
export function sandTexture(): THREE.Texture {
  const random = seededRandom(1979);
  const { pixels, grains, ripples, rippleWobble } = SAND;
  return canvasTexture(pixels, pixels, (context) => {
    context.fillStyle = '#efefef';
    context.fillRect(0, 0, pixels, pixels);
    // Ripples: faint darker bands, wavering a little, every whole wave across the texture.
    for (let y = 0; y < pixels; y++) {
      for (let x = 0; x < pixels; x += 4) {
        const wave = Math.sin(((y + Math.sin((x / pixels) * Math.PI * 2 * rippleWobble) * 6) / pixels) * Math.PI * 2 * ripples);
        if (wave > 0.55) {
          context.fillStyle = `rgb(0 0 0 / ${((wave - 0.55) * 0.12).toFixed(3)})`;
          context.fillRect(x, y, 4, 1);
        }
      }
    }
    for (let i = 0; i < grains; i++) {
      const light = random() < 0.5;
      context.fillStyle = light ? `rgb(255 255 255 / ${0.3 + random() * 0.5})` : `rgb(60 40 20 / ${0.08 + random() * 0.2})`;
      const size = random() < 0.85 ? 1 : 2;
      context.fillRect(Math.floor(random() * pixels), Math.floor(random() * pixels), size, size);
    }
  });
}
