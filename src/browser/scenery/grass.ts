import type * as THREE from 'three';
import { seededRandom } from '../../game/random';
import { canvasTexture } from './helpers';

/** How many metres of lawn one repeat of the grass covers. */
export const GRASS_METRES = 3;
/** The grass per repeat: soft patches lighter and darker, then many short blades, each a stroke leaning its own way. */
const GRASS = { pixels: 256, patches: 90, blades: 5200, bladeLength: [3, 9] as const };

/**
 * Grass, near white so each lawn tints it its own green: soft patches lighter and darker, and short blades leaning
 * every way, lighter tips over darker ones.
 */
export function grassTexture(): THREE.Texture {
  const random = seededRandom(1983);
  const { pixels, patches, blades, bladeLength } = GRASS;
  /** Draws at every offset by a whole repeat, so whatever crosses an edge carries on round it and the texture tiles. */
  const everywhere = (draw: (dx: number, dy: number) => void) => {
    for (const dx of [-pixels, 0, pixels]) for (const dy of [-pixels, 0, pixels]) draw(dx, dy);
  };
  return canvasTexture(pixels, pixels, (context) => {
    context.fillStyle = '#e4e4e4';
    context.fillRect(0, 0, pixels, pixels);
    for (let i = 0; i < patches; i++) {
      const [x, y, r] = [random() * pixels, random() * pixels, 10 + random() * 30];
      const light = random() < 0.5;
      context.fillStyle = light ? `rgb(255 255 230 / ${0.05 + random() * 0.08})` : `rgb(20 40 10 / ${0.04 + random() * 0.07})`;
      context.beginPath();
      everywhere((dx, dy) => {
        context.moveTo(x + dx + r, y + dy);
        context.arc(x + dx, y + dy, r, 0, Math.PI * 2);
      });
      context.fill();
    }
    context.lineCap = 'round';
    for (let i = 0; i < blades; i++) {
      const [x, y] = [random() * pixels, random() * pixels];
      const length = bladeLength[0] + random() * (bladeLength[1] - bladeLength[0]);
      const lean = random() * Math.PI * 2;
      const shade = random();
      context.strokeStyle =
        shade < 0.45
          ? `rgb(30 60 15 / ${0.18 + random() * 0.22})`
          : shade < 0.85
            ? `rgb(255 255 235 / ${0.25 + random() * 0.35})`
            : `rgb(235 230 140 / ${0.2 + random() * 0.25})`;
      context.lineWidth = 0.8 + random() * 0.9;
      context.beginPath();
      everywhere((dx, dy) => {
        context.moveTo(x + dx, y + dy);
        context.lineTo(x + dx + Math.cos(lean) * length, y + dy + Math.sin(lean) * length);
      });
      context.stroke();
    }
  });
}
