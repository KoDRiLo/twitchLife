import * as THREE from 'three';
import { pick, seededRandom } from '../../game/random';
import { canvasTexture } from './helpers';
import { PALETTE } from './palette';

/** How many metres of plaza one repeat of its tiling covers: four tiles by four, each 0.6 m square. */
export const PLAZA_TILE_METRES = 2.4;
const TILES = { across: 4, pixels: 256, grout: 3 };

/**
 * The plaza's floor: square tiles laid in a checkerboard of two light tones, each tile a shade off its neighbours and
 * faintly veined, with pale grout between.
 */
export function plazaTilesTexture(): THREE.Texture {
  const random = seededRandom(1987);
  const { across, pixels, grout } = TILES;
  const size = pixels / across;
  return canvasTexture(pixels, pixels, (context) => {
    context.fillStyle = PALETTE.plazaTiles.grout;
    context.fillRect(0, 0, pixels, pixels);
    for (let row = 0; row < across; row++) {
      for (let col = 0; col < across; col++) {
        const [x, y] = [col * size + grout / 2, row * size + grout / 2];
        const side = size - grout;
        context.fillStyle = PALETTE.plazaTiles.tiles[(row + col) % 2]!;
        context.fillRect(x, y, side, side);
        // Each tile a little lighter or darker than the next.
        const shade = (random() - 0.5) * 0.12;
        context.fillStyle = shade > 0 ? `rgb(255 255 255 / ${shade})` : `rgb(0 0 0 / ${-shade})`;
        context.fillRect(x, y, side, side);
        // A faint vein across it, as in stone.
        context.strokeStyle = 'rgb(255 255 255 / 0.16)';
        context.lineWidth = 1.2;
        context.beginPath();
        context.moveTo(x + random() * side, y);
        context.bezierCurveTo(x + random() * side, y + side * 0.3, x + random() * side, y + side * 0.7, x + random() * side, y + side);
        context.stroke();
        // A lighter top-left edge, as if glazed.
        context.fillStyle = 'rgb(255 255 255 / 0.2)';
        context.fillRect(x, y, side, 1.5);
        context.fillRect(x, y, 1.5, side);
      }
    }
  });
}

/** Granite's grain: so many metres to a repeat, so many specks of each kind in it, how big. */
export const GRANITE_METRES = 0.8;
const GRANITE = { pixels: 128, specks: 900, size: [0.6, 1.8] };

/** Light granite: near white, peppered with grey and black specks and a few pale pink ones. */
export function graniteTexture(): THREE.Texture {
  const random = seededRandom(1995);
  const { pixels, specks, size } = GRANITE;
  return canvasTexture(pixels, pixels, (context) => {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, pixels, pixels);
    for (let i = 0; i < specks; i++) {
      context.fillStyle = pick(random, PALETTE.flowerBed.specks);
      const r = size[0]! + random() * (size[1]! - size[0]!);
      context.fillRect(random() * pixels, random() * pixels, r, r);
    }
  });
}
