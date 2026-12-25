import { namedPlaces, type Landmark, type WorldLayout } from '../game/district';
import type { LandmarkName } from '../game/game';
import { PALETTE } from './scenery/palette';

/** The kinds of named place, each with its own icon on the Map Screen and the Minimap. */
export type PlaceIcon =
  | 'plaza'
  | 'water'
  | 'bridge'
  | 'beach'
  | 'lighthouse'
  | 'hospital'
  | 'pharmacy'
  | 'police'
  | 'gun-shop'
  | 'houses'
  | 'home'
  | 'mansion'
  | 'pier'
  | 'hotel'
  | 'club'
  | 'park'
  | 'mall'
  | 'parking'
  | 'ship'
  | 'warehouse'
  | 'containers'
  | 'crane'
  | 'field'
  | 'military-base'
  | 'airfield'
  | 'speedway';

/** Which icon each named place in Coral Bay has. */
const ICONS: Record<LandmarkName, PlaceIcon> = {
  'heights-plaza': 'plaza',
  'heights-riverside': 'water',
  'heights-bridge': 'bridge',
  'heights-beach-place': 'beach',
  lighthouse: 'lighthouse',
  'heights-hospital': 'hospital',
  'police-station': 'police',
  'grove-canal': 'water',
  'grove-little-bridge': 'bridge',
  'grove-lagoon': 'pier',
  'grove-green': 'park',
  'grove-beach-place': 'beach',
  'grove-houses': 'houses',
  home: 'home',
  mansion: 'mansion',
  pier: 'pier',
  'beach-hotel': 'hotel',
  club: 'club',
  pharmacy: 'pharmacy',
  'gun-shop': 'gun-shop',
  park: 'park',
  mall: 'mall',
  'mall-parking': 'parking',
  'docks-pier': 'pier',
  'docks-ship': 'ship',
  'docks-warehouses': 'warehouse',
  'docks-terminal': 'containers',
  'docks-cranes': 'crane',
  'docks-field': 'field',
  'great-bridge': 'bridge',
  'fort-gate': 'military-base',
  'fort-airfield': 'airfield',
  'sunset-bridge': 'bridge',
  speedway: 'speedway',
};

/** The icon of the named place `name`, if it has one. */
export const placeIcon = (name: LandmarkName): PlaceIcon | undefined => ICONS[name];

/** A named place, with its icon. */
export type IconedPlace = Landmark & { label: string; icon: PlaceIcon };

/** The named places in `world` that have an icon, each with it. */
export const iconedPlaces = (world: WorldLayout): IconedPlace[] =>
  namedPlaces(world).flatMap((place) => {
    const icon = placeIcon(place.name);
    return icon ? [{ ...place, icon }] : [];
  });

/** How an icon shows: as one of the named places, picked out under the pointer, or as the Destination. */
export type IconState = 'plain' | 'hovered' | 'destination';

/**
 * Draws `icon` centred on (x, y), `radius` pixels: a dark round badge in a neon ring, the glyph on it; brighter and
 * ringed in white under the pointer, and pink for the Destination.
 */
export function drawPlaceIcon(
  context: CanvasRenderingContext2D,
  icon: PlaceIcon,
  x: number,
  y: number,
  radius: number,
  state: IconState = 'plain',
) {
  const { badge, ring, glyph, hovered, destination } = PALETTE.plan.icons;
  context.save();
  context.translate(x, y);
  context.scale(radius, radius);
  context.beginPath();
  context.arc(0, 0, 1, 0, Math.PI * 2);
  context.fillStyle = state === 'destination' ? destination : badge;
  context.shadowColor = state === 'destination' ? destination : ring;
  context.shadowBlur = radius * (state === 'plain' ? 0.6 : 1.2);
  context.fill();
  context.shadowBlur = 0;
  context.lineWidth = state === 'plain' ? 0.14 : 0.2;
  context.strokeStyle = state === 'hovered' ? hovered : state === 'destination' ? glyph : ring;
  context.stroke();

  context.strokeStyle = context.fillStyle = glyph;
  context.lineWidth = 0.13;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.scale(0.62, 0.62);
  GLYPHS[icon](context, state === 'destination' ? destination : badge);
  context.restore();
}

/** Each glyph in a square from -1 to 1, drawn in lines and fills of the glyph's colour (and the badge's, `under`). */
const GLYPHS: Record<PlaceIcon, (c: CanvasRenderingContext2D, under: string) => void> = {
  'military-base'(c) {
    // A sergeant's chevrons.
    for (const y of [-0.55, 0, 0.55]) path(c, [[-0.7, y + 0.35], [0, y - 0.15], [0.7, y + 0.35]]);
  },
  speedway(c, under) {
    // A chequered flag on its pole.
    path(c, [[-0.75, -0.85], [-0.75, 0.95]]);
    const [columns, rows, size] = [4, 3, 0.38];
    c.fillRect(-0.65, -0.85, columns * size, rows * size);
    c.fillStyle = under;
    for (let row = 0; row < rows; row++) {
      for (let column = (row + 1) % 2; column < columns; column += 2) c.fillRect(-0.65 + column * size, -0.85 + row * size, size, size);
    }
  },
  airfield(c) {
    // An aeroplane from above, its nose up.
    c.beginPath();
    for (const [x, y] of [[0, -0.95], [0.14, -0.7], [0.14, -0.25], [0.95, 0.2], [0.95, 0.4], [0.14, 0.2], [0.1, 0.65], [0.4, 0.85], [0.4, 1], [0, 0.9]] as const) c.lineTo(x, y);
    for (const [x, y] of [[-0.4, 1], [-0.4, 0.85], [-0.1, 0.65], [-0.14, 0.2], [-0.95, 0.4], [-0.95, 0.2], [-0.14, -0.25], [-0.14, -0.7]] as const) c.lineTo(x, y);
    c.closePath();
    c.fill();
  },
  club(c) {
    // A cocktail glass, a cherry on its rim.
    c.beginPath();
    c.moveTo(-0.75, -0.6);
    c.lineTo(0.75, -0.6);
    c.lineTo(0, 0.2);
    c.closePath();
    c.fill();
    path(c, [[0, 0.2], [0, 0.8]]);
    path(c, [[-0.45, 0.85], [0.45, 0.85]]);
    c.beginPath();
    c.arc(0.55, -0.78, 0.2, 0, Math.PI * 2);
    c.fill();
  },
  plaza(c) {
    // A fountain: its bowl and the jet over it.
    path(c, [[-0.9, 0.3], [0.9, 0.3]]);
    c.beginPath();
    c.moveTo(-0.7, 0.3);
    c.quadraticCurveTo(0, 1.05, 0.7, 0.3);
    c.stroke();
    path(c, [[0, 0.3], [0, -0.6]]);
    c.beginPath();
    c.moveTo(-0.6, -0.1);
    c.quadraticCurveTo(-0.45, -0.85, 0, -0.6);
    c.quadraticCurveTo(0.45, -0.85, 0.6, -0.1);
    c.stroke();
  },
  water(c) {
    for (const y of [-0.35, 0.35]) {
      c.beginPath();
      c.moveTo(-0.9, y);
      c.bezierCurveTo(-0.6, y - 0.35, -0.3, y - 0.35, 0, y);
      c.bezierCurveTo(0.3, y + 0.35, 0.6, y + 0.35, 0.9, y);
      c.stroke();
    }
  },
  bridge(c) {
    path(c, [[-1, -0.2], [1, -0.2]]);
    c.beginPath();
    c.moveTo(-0.8, 0.7);
    c.quadraticCurveTo(0, -0.5, 0.8, 0.7);
    c.stroke();
    for (const x of [-0.45, 0, 0.45]) path(c, [[x, -0.2], [x, x === 0 ? 0.1 : 0.25]]);
  },
  beach(c) {
    // A sunshade on the sand.
    c.beginPath();
    c.moveTo(-0.85, -0.15);
    c.quadraticCurveTo(-0.1, -1.05, 0.75, -0.35);
    c.closePath();
    c.fill();
    path(c, [[-0.05, -0.3], [0.25, 0.75]]);
    path(c, [[-0.9, 0.75], [0.9, 0.75]]);
  },
  lighthouse(c) {
    c.beginPath();
    c.moveTo(-0.35, 0.9);
    c.lineTo(-0.2, -0.45);
    c.lineTo(0.2, -0.45);
    c.lineTo(0.35, 0.9);
    c.closePath();
    c.fill();
    c.fillRect(-0.28, -0.8, 0.56, 0.28);
    path(c, [[-0.45, -0.66], [-0.95, -0.9]]);
    path(c, [[0.45, -0.66], [0.95, -0.9]]);
  },
  hospital(c) {
    c.fillRect(-0.25, -0.85, 0.5, 1.7);
    c.fillRect(-0.85, -0.25, 1.7, 0.5);
  },
  pharmacy(c) {
    // A capsule aslant, one half of it filled, the other drawn round.
    const [end, r] = [0.95 - 0.4, 0.4];
    c.rotate(-Math.PI / 4);
    c.beginPath();
    c.moveTo(0, -r);
    c.lineTo(-end, -r);
    c.arc(-end, 0, r, -Math.PI / 2, Math.PI / 2, true);
    c.lineTo(0, r);
    c.closePath();
    c.fill();
    c.beginPath();
    c.moveTo(0, -r);
    c.lineTo(end, -r);
    c.arc(end, 0, r, -Math.PI / 2, Math.PI / 2);
    c.lineTo(0, r);
    c.closePath();
    c.stroke();
  },
  'gun-shop'(c) {
    // A gun's sight: a ring, a cross over it, a dot in its middle.
    c.beginPath();
    c.arc(0, 0, 0.6, 0, Math.PI * 2);
    c.stroke();
    path(c, [[0, -0.95], [0, -0.3]]);
    path(c, [[0, 0.3], [0, 0.95]]);
    path(c, [[-0.95, 0], [-0.3, 0]]);
    path(c, [[0.3, 0], [0.95, 0]]);
    c.beginPath();
    c.arc(0, 0, 0.12, 0, Math.PI * 2);
    c.fill();
  },
  police(c, under) {
    // A police badge: a shield, a star on it.
    c.beginPath();
    c.moveTo(0, -0.9);
    c.lineTo(0.75, -0.6);
    c.quadraticCurveTo(0.75, 0.45, 0, 0.92);
    c.quadraticCurveTo(-0.75, 0.45, -0.75, -0.6);
    c.closePath();
    c.fill();
    c.fillStyle = under;
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const [r, a] = [i % 2 ? 0.17 : 0.42, -Math.PI / 2 + (i * Math.PI) / 5];
      c.lineTo(Math.cos(a) * r, 0.02 + Math.sin(a) * r);
    }
    c.closePath();
    c.fill();
  },
  houses(c) {
    house(c, -0.42, 0.15, 0.5);
    house(c, 0.42, 0.25, 0.42);
  },
  home(c, under) {
    house(c, 0, 0.1, 0.85, under);
  },
  mansion(c, under) {
    // A wide flat-roofed house, a storey over its middle and a stair house on top, its door; the pool's wave under it.
    c.fillRect(-0.95, -0.15, 1.9, 0.75);
    c.fillRect(-0.6, -0.65, 1.2, 0.5);
    c.fillRect(-0.45, -0.9, 0.35, 0.25);
    c.fillStyle = under;
    c.fillRect(-0.12, 0.2, 0.24, 0.4);
    c.beginPath();
    c.moveTo(-0.95, 0.85);
    c.bezierCurveTo(-0.5, 0.65, -0.2, 1.05, 0.2, 0.85);
    c.bezierCurveTo(0.5, 0.7, 0.75, 0.95, 0.95, 0.85);
    c.stroke();
  },
  pier(c) {
    path(c, [[-0.95, -0.15], [0.95, -0.15]]);
    for (const x of [-0.6, 0, 0.6]) path(c, [[x, -0.15], [x, 0.6]]);
    c.beginPath();
    c.moveTo(-0.95, 0.85);
    c.bezierCurveTo(-0.5, 0.65, -0.2, 1.05, 0.2, 0.85);
    c.bezierCurveTo(0.5, 0.7, 0.75, 0.95, 0.95, 0.85);
    c.stroke();
  },
  hotel(c) {
    path(c, [[-0.55, -0.8], [-0.55, 0.8]]);
    path(c, [[0.55, -0.8], [0.55, 0.8]]);
    path(c, [[-0.55, 0], [0.55, 0]]);
  },
  park(c) {
    c.beginPath();
    c.arc(0, -0.25, 0.62, 0, Math.PI * 2);
    c.fill();
    path(c, [[0, 0.2], [0, 0.9]]);
  },
  mall(c) {
    // A shopping bag.
    c.beginPath();
    c.moveTo(-0.7, -0.3);
    c.lineTo(0.7, -0.3);
    c.lineTo(0.8, 0.9);
    c.lineTo(-0.8, 0.9);
    c.closePath();
    c.fill();
    c.beginPath();
    c.arc(0, -0.3, 0.35, Math.PI, 0);
    c.stroke();
  },
  parking(c) {
    path(c, [[-0.35, 0.85], [-0.35, -0.8], [0.15, -0.8]]);
    c.beginPath();
    c.arc(0.15, -0.4, 0.4, -Math.PI / 2, Math.PI / 2);
    c.stroke();
    path(c, [[0.15, 0], [-0.35, 0]]);
  },
  ship(c) {
    c.beginPath();
    c.moveTo(-0.95, 0.1);
    c.lineTo(0.95, 0.1);
    c.lineTo(0.65, 0.7);
    c.lineTo(-0.75, 0.7);
    c.closePath();
    c.fill();
    c.fillRect(0.3, -0.45, 0.4, 0.55);
    c.fillRect(-0.7, -0.2, 0.85, 0.3);
  },
  warehouse(c) {
    c.beginPath();
    c.moveTo(-0.9, 0.8);
    c.lineTo(-0.9, -0.15);
    c.lineTo(0, -0.75);
    c.lineTo(0.9, -0.15);
    c.lineTo(0.9, 0.8);
    c.stroke();
    c.strokeRect(-0.35, 0.2, 0.7, 0.6);
  },
  containers(c) {
    for (const [x, y] of [
      [-0.85, 0.15],
      [0.05, 0.15],
      [-0.4, -0.5],
    ] as const) {
      c.fillRect(x, y, 0.8, 0.55);
    }
  },
  crane(c) {
    path(c, [[-0.45, 0.9], [-0.45, -0.75]]);
    path(c, [[-0.8, -0.55], [0.9, -0.55]]);
    path(c, [[-0.45, -0.75], [0.9, -0.55]]);
    path(c, [[0.6, -0.55], [0.6, 0.2]]);
    c.fillRect(0.45, 0.2, 0.3, 0.25);
    path(c, [[-0.8, 0.9], [-0.1, 0.9]]);
  },
  field(c) {
    for (const x of [-0.55, 0.05, 0.6]) {
      path(c, [[x, 0.8], [x - 0.25, -0.1]]);
      path(c, [[x, 0.8], [x, -0.45]]);
      path(c, [[x, 0.8], [x + 0.25, -0.1]]);
    }
  },
};

/** Strokes the line through `points`. */
function path(c: CanvasRenderingContext2D, points: (readonly [number, number])[]) {
  c.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
  c.stroke();
}

/** A house `size` across centred on (x, y): its roof and walls in outline, or filled with a door in `door`'s colour. */
function house(c: CanvasRenderingContext2D, x: number, y: number, size: number, door?: string) {
  const h = size;
  c.beginPath();
  c.moveTo(x - h, y);
  c.lineTo(x, y - h);
  c.lineTo(x + h, y);
  c.lineTo(x + h * 0.75, y);
  c.lineTo(x + h * 0.75, y + h * 0.85);
  c.lineTo(x - h * 0.75, y + h * 0.85);
  c.lineTo(x - h * 0.75, y);
  c.closePath();
  if (!door) {
    c.stroke();
    return;
  }
  c.fill();
  c.save();
  c.fillStyle = door;
  c.fillRect(x - h * 0.18, y + h * 0.3, h * 0.36, h * 0.55);
  c.restore();
}
