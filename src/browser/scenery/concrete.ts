import type * as THREE from 'three';
import { seededRandom } from '../../game/random';
import { canvasTexture } from './helpers';

/** How many metres of yard one repeat of the concrete covers: one slab, the size of a tile. */
export const CONCRETE_METRES = 6;
/** A slab of concrete per repeat: the joint round it (px), the fine speckle, stains, and cracks across it. */
const CONCRETE = { pixels: 256, joint: 3, speckles: 5000, stains: 14, cracks: 3, crackSteps: 16 };

/**
 * Poured concrete, near white so the yard tints it its own grey: one slab with a dark joint round its edge, a fine
 * speckle of grit, oil and water stains, and a few hairline cracks.
 */
export function concreteTexture(): THREE.Texture {
  const random = seededRandom(1985);
  const { pixels, joint, speckles, stains, cracks, crackSteps } = CONCRETE;
  return canvasTexture(pixels, pixels, (context) => {
    context.fillStyle = '#ececec';
    context.fillRect(0, 0, pixels, pixels);
    for (let i = 0; i < stains; i++) {
      const [x, y, r] = [random() * pixels, random() * pixels, 12 + random() * 40];
      const gradient = context.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, `rgb(40 40 45 / ${0.05 + random() * 0.12})`);
      gradient.addColorStop(1, 'rgb(40 40 45 / 0)');
      context.fillStyle = gradient;
      context.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < speckles; i++) {
      const light = random() < 0.5;
      context.fillStyle = light ? `rgb(255 255 255 / ${0.2 + random() * 0.4})` : `rgb(30 30 35 / ${0.08 + random() * 0.18})`;
      context.fillRect(Math.floor(random() * pixels), Math.floor(random() * pixels), 1, 1);
    }
    context.strokeStyle = 'rgb(20 20 25 / 0.4)';
    context.lineWidth = 1;
    for (let i = 0; i < cracks; i++) {
      let [x, y] = [joint + random() * (pixels - 2 * joint), joint + random() * (pixels - 2 * joint)];
      let heading = random() * Math.PI * 2;
      context.beginPath();
      context.moveTo(x, y);
      for (let step = 0; step < crackSteps; step++) {
        heading += (random() - 0.5) * 1.1;
        x = Math.min(pixels - joint, Math.max(joint, x + Math.cos(heading) * 5));
        y = Math.min(pixels - joint, Math.max(joint, y + Math.sin(heading) * 5));
        context.lineTo(x, y);
      }
      context.stroke();
    }
    // The joint between slabs: half of it along each edge, so neighbours meet in one.
    context.fillStyle = 'rgb(25 25 30 / 0.5)';
    context.fillRect(0, 0, pixels, joint / 2);
    context.fillRect(0, pixels - joint / 2, pixels, joint / 2);
    context.fillRect(0, 0, joint / 2, pixels);
    context.fillRect(pixels - joint / 2, 0, joint / 2, pixels);
  });
}
