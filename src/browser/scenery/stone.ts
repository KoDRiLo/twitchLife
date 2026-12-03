import type * as THREE from 'three';
import { seededRandom } from '../../game/random';
import { canvasTexture } from './helpers';

/** How many metres of rock one repeat of the stone covers. */
export const STONE_METRES = 5;
/** Weathered stone per repeat: soft blotches lighter and darker, and cracks wandering across it. */
const STONE = { pixels: 256, blotches: 260, cracks: 14, crackSteps: 18 };

/** Bare rock, near white so each tints it its own colour: blotchy, weathered, with dark cracks. */
export function stoneTexture(): THREE.Texture {
  const random = seededRandom(1971);
  const { pixels, blotches, cracks, crackSteps } = STONE;
  return canvasTexture(pixels, pixels, (context) => {
    context.fillStyle = '#e6e6e6';
    context.fillRect(0, 0, pixels, pixels);
    for (let i = 0; i < blotches; i++) {
      const light = random() < 0.5;
      context.fillStyle = light ? `rgb(255 255 255 / ${0.1 + random() * 0.2})` : `rgb(40 30 30 / ${0.05 + random() * 0.12})`;
      context.beginPath();
      // Drawn at every offset by a whole repeat, so blotches over an edge carry on round it and the texture tiles.
      const [x, y, r] = [random() * pixels, random() * pixels, 4 + random() * 22];
      for (const dx of [-pixels, 0, pixels]) for (const dy of [-pixels, 0, pixels]) context.moveTo(x + dx + r, y + dy), context.arc(x + dx, y + dy, r, 0, Math.PI * 2);
      context.fill();
    }
    context.strokeStyle = 'rgb(30 20 20 / 0.45)';
    context.lineWidth = 1.5;
    for (let i = 0; i < cracks; i++) {
      let [x, y] = [random() * pixels, random() * pixels];
      let heading = random() * Math.PI * 2;
      context.beginPath();
      context.moveTo(x, y);
      for (let step = 0; step < crackSteps; step++) {
        heading += (random() - 0.5) * 1.2;
        x += Math.cos(heading) * 6;
        y += Math.sin(heading) * 6;
        context.lineTo(x, y);
      }
      context.stroke();
    }
  });
}
