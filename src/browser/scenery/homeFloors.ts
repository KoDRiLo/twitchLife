import type * as THREE from 'three';
import type { HomeRoomName } from '../../game/home';
import { pick, seededRandom } from '../../game/random';
import { canvasTexture } from './helpers';
import { PALETTE } from './palette';

const COLOURS = PALETTE.home.floors;

/** A wood: its boards' shades, and the colour of the gaps between them. */
interface Wood {
  shades: readonly string[];
  gap: string;
}

/**
 * The herringbone (m): one repeat's side (four blocks long, so that no one block's shade repeats too near), a block's
 * length and width; the pixels on a repeat's side, the gaps between the blocks (px).
 */
const HERRINGBONE = { metres: 1.6, length: 0.4, width: 0.1, pixels: 512, gap: 2 };
/** Boards (m): one repeat's side, and the pixels on it; the gaps between them (px). */
const BOARDS = { metres: 1.6, pixels: 512, gap: 2, streaks: 7 };
/** The bathroom's tiles (m): one repeat's side, so many tiles along it, the pixels on it; the grout between them (px). */
const TILES = { metres: 1, across: 4, pixels: 512, grout: 4 };
/** A carpet (m): one repeat's side, the pixels on it, how much lighter or darker a fleck of its pile is at most. */
const CARPET = { metres: 1, pixels: 256, fleck: 18 };

/** How a room's floor looks: what is drawn on it, how many metres one repeat of that covers, how rough it is. */
export interface FloorLook {
  texture: () => THREE.Texture;
  metres: number;
  roughness: number;
}

/**
 * The floor of each of the Home's rooms: downstairs, oak parquet laid in a herringbone in the hall, a soft beige carpet
 * in the dressing room, small tiles in a checkerboard of white and pale teal in the bathroom; upstairs, wide walnut
 * boards in the hall, a lilac carpet in the first bedroom, narrow maple boards in the second.
 */
export const HOME_FLOORS: Record<HomeRoomName, FloorLook> = {
  'downstairs-hall': { texture: () => herringboneTexture(COLOURS.oak, 1984), metres: HERRINGBONE.metres, roughness: 0.55 },
  'dressing-room': { texture: () => carpetTexture(COLOURS.dressingCarpet, 1985), metres: CARPET.metres, roughness: 1 },
  bathroom: { texture: () => tilesTexture(1986), metres: TILES.metres, roughness: 0.3 },
  'upstairs-hall': { texture: () => boardsTexture(COLOURS.walnut, 8, 1987), metres: BOARDS.metres, roughness: 0.6 },
  'first-bedroom': { texture: () => carpetTexture(COLOURS.bedroomCarpet, 1988), metres: CARPET.metres, roughness: 1 },
  'second-bedroom': { texture: () => boardsTexture(COLOURS.maple, 12, 1989), metres: BOARDS.metres, roughness: 0.6 },
};

/**
 * A board or block of wood from (`x`, `y`), `w` by `h` pixels: its shade, and streaks of grain along it (along x, or
 * along y), each a fraction of the way across it.
 */
function plank(
  context: CanvasRenderingContext2D,
  [x, y, w, h]: [number, number, number, number],
  shade: string,
  along: 'x' | 'y',
  streaks: { at: number; alpha: number; dark: boolean }[],
) {
  context.fillStyle = shade;
  context.fillRect(x, y, w, h);
  for (const { at, alpha, dark } of streaks) {
    context.fillStyle = dark ? `rgb(50 30 15 / ${alpha})` : `rgb(255 235 200 / ${alpha})`;
    if (along === 'x') context.fillRect(x, y + at * h, w, 1);
    else context.fillRect(x + at * w, y, 1, h);
  }
}

/**
 * Wooden blocks laid in a herringbone: by turns along x and across it, each one's end against the next one's side, the
 * zigzags running corner to corner across the room. Each block its own shade with its grain along it, a thin dark gap
 * round it.
 */
function herringboneTexture(wood: Wood, seed: number): THREE.Texture {
  const { metres, length, width, pixels, gap } = HERRINGBONE;
  const [long, short] = [(length / metres) * pixels, (width / metres) * pixels];
  const wrap = (value: number) => ((value % pixels) + pixels) % pixels;
  return canvasTexture(pixels, pixels, (context) => {
    context.fillStyle = wood.gap;
    context.fillRect(0, 0, pixels, pixels);
    // A block along x at every point m·(short, short) + n·(long, −long), and one across x at its end, reaching up
    // from its far side; a block cut by the repeat's edge is the same block (shade and grain) as on the other side.
    // Every point within two blocks' length of the repeat: m = (x + y) / 2·short, n = (x − y) / 2·long.
    const [mFrom, mTo] = [Math.floor((-2 * long) / short), Math.ceil((pixels + 2 * long) / short)];
    const [nFrom, nTo] = [Math.floor((-pixels - 4 * long) / (2 * long)), Math.ceil((pixels + 4 * long) / (2 * long))];
    for (let m = mFrom; m <= mTo; m++) {
      for (let n = nFrom; n <= nTo; n++) {
        const [x, y] = [m * short + n * long, m * short - n * long];
        const blocks: [number, number, number, number, 'x' | 'y'][] = [
          [x, y, long, short, 'x'],
          [x + long, y + short - long, short, long, 'y'],
        ];
        for (const [bx, by, w, h, along] of blocks) {
          if (bx > pixels || by > pixels || bx + w < 0 || by + h < 0) continue;
          const random = seededRandom(seed + wrap(bx) * 7919 + wrap(by) * 104729 + (along === 'y' ? 15485863 : 0));
          const streaks = Array.from({ length: 5 }, () => ({ at: random(), alpha: 0.05 + random() * 0.1, dark: random() < 0.7 }));
          plank(context, [bx + gap / 2, by + gap / 2, w - gap, h - gap], pick(random, wood.shades), along, streaks);
        }
      }
    }
  });
}

/**
 * Boards laid side by side along x, `across` to a repeat, their ends meeting here and there along each row, nowhere
 * the same in the next: each board its own shade with its grain along it, thin dark gaps between them.
 */
function boardsTexture(wood: Wood, across: number, seed: number): THREE.Texture {
  const random = seededRandom(seed);
  const { pixels, gap, streaks } = BOARDS;
  const height = pixels / across;
  return canvasTexture(pixels, pixels, (context) => {
    context.fillStyle = wood.gap;
    context.fillRect(0, 0, pixels, pixels);
    for (let row = 0; row < across; row++) {
      // Where boards meet end to end along the row: once or twice; the board past the last joint runs on round the
      // repeat's edge to the first.
      const joints = Array.from({ length: random() < 0.5 ? 1 : 2 }, () => random() * pixels).sort((a, b) => a - b);
      joints.forEach((from, i) => {
        const to = joints[i + 1] ?? joints[0]! + pixels;
        const shade = pick(random, wood.shades);
        const grain = Array.from({ length: streaks }, () => ({ at: random(), alpha: 0.04 + random() * 0.1, dark: random() < 0.7 }));
        for (const shift of [0, -pixels]) plank(context, [from + shift + gap / 2, row * height + gap / 2, to - from - gap, height - gap], shade, 'x', grain);
      });
    }
  });
}

/**
 * Small square tiles in a checkerboard of white and pale teal, each a shade off its neighbours, glazed (a lighter top
 * and left edge), with pale grout between them.
 */
function tilesTexture(seed: number): THREE.Texture {
  const random = seededRandom(seed);
  const { across, pixels, grout } = TILES;
  const size = pixels / across;
  return canvasTexture(pixels, pixels, (context) => {
    context.fillStyle = COLOURS.tiles.grout;
    context.fillRect(0, 0, pixels, pixels);
    for (let row = 0; row < across; row++) {
      for (let col = 0; col < across; col++) {
        const [x, y, side] = [col * size + grout / 2, row * size + grout / 2, size - grout];
        context.fillStyle = (row + col) % 2 === 0 ? COLOURS.tiles.light : COLOURS.tiles.dark;
        context.fillRect(x, y, side, side);
        const shade = (random() - 0.5) * 0.08;
        context.fillStyle = shade > 0 ? `rgb(255 255 255 / ${shade})` : `rgb(0 0 0 / ${-shade})`;
        context.fillRect(x, y, side, side);
        context.fillStyle = 'rgb(255 255 255 / 0.25)';
        context.fillRect(x, y, side, 2);
        context.fillRect(x, y, 2, side);
      }
    }
  });
}

/** A soft carpet of `colour`: every fleck of its pile a little lighter or darker than the next. */
function carpetTexture(colour: string, seed: number): THREE.Texture {
  const random = seededRandom(seed);
  const { pixels, fleck } = CARPET;
  return canvasTexture(pixels, pixels, (context) => {
    context.fillStyle = colour;
    context.fillRect(0, 0, pixels, pixels);
    const image = context.getImageData(0, 0, pixels, pixels);
    const { data } = image;
    for (let i = 0; i < data.length; i += 4) {
      const shade = (random() - 0.5) * 2 * fleck;
      for (let channel = 0; channel < 3; channel++) data[i + channel] = (data[i + channel] ?? 0) + shade;
    }
    context.putImageData(image, 0, 0);
  });
}
