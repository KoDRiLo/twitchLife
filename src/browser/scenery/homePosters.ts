import * as THREE from 'three';
import { HOME, type Home, type Side } from '../../game/home';
import { PALETTE } from './palette';

const COLOURS = PALETTE.home.posters;

/** What a poster shows: drawn on a canvas, `width` × `height` of it to the metre. */
type Design = 'sunset' | 'palms' | 'wave' | 'night-drive' | 'shapes';

/**
 * The posters on the Home's walls, in metres from the house's north-west corner: on which storey, the point on the
 * wall's face it hangs at (its middle, how high over the floor), which way it faces, how big, what it shows.
 */
const POSTERS: { design: Design; storey: 0 | 1; x: number; z: number; y: number; facing: Side; width: number; height: number }[] = [
  // Downstairs, in the hall: beside the dressing room's doorway, beside the bathroom's, on the wall to the garage.
  { design: 'palms', storey: 0, x: 3.25, z: 4.56, y: 1.55, facing: 'south', width: 0.6, height: 0.85 },
  { design: 'shapes', storey: 0, x: 15.55, z: 4.56, y: 1.6, facing: 'south', width: 0.8, height: 1.1 },
  { design: 'sunset', storey: 0, x: 16.75, z: 6.7, y: 1.6, facing: 'west', width: 1, height: 1.4 },
  // Upstairs: in the hall, either side of the bedrooms' doorways and by the bar; over the double bed; over the desk.
  { design: 'night-drive', storey: 1, x: 2.6, z: 7.74, y: 1.6, facing: 'north', width: 1, height: 1.4 },
  { design: 'wave', storey: 1, x: 10.5, z: 7.74, y: 1.6, facing: 'north', width: 0.9, height: 1.2 },
  { design: 'palms', storey: 1, x: 13.26, z: 9.9, y: 1.6, facing: 'east', width: 0.9, height: 1.2 },
  { design: 'sunset', storey: 1, x: 6.84, z: 9.8, y: 1.65, facing: 'west', width: 1.3, height: 0.8 },
  { design: 'shapes', storey: 1, x: 11.1, z: 7.86, y: 1.65, facing: 'south', width: 0.7, height: 0.95 },
];

/** Canvas pixels to the metre. */
const RESOLUTION = 256;
/** The frame round each poster: how wide, how far out from the wall. */
const FRAME = { border: 0.025, depth: 0.025 };
/** A little light of their own, so they read in the rooms' warm light. */
const POSTER_GLOW = 0.35;
const TURN: Record<Side, number> = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 };

/** The Home's posters: each in a slim dark frame on its wall. */
export function createPosters(home: Home): THREE.Group {
  const west = home.house.center.x - home.house.halfExtents.x;
  const north = home.house.center.z - home.house.halfExtents.z;
  const group = new THREE.Group();
  const frameMaterial = new THREE.MeshStandardMaterial({ color: COLOURS.frame, roughness: 0.5 });
  for (const { design, storey, x, z, y, facing, width, height } of POSTERS) {
    const texture = new THREE.CanvasTexture(draw(design, Math.round(width * RESOLUTION), Math.round(height * RESOLUTION)));
    texture.colorSpace = THREE.SRGBColorSpace;
    const poster = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(width + 2 * FRAME.border, height + 2 * FRAME.border, FRAME.depth), frameMaterial);
    frame.position.z = FRAME.depth / 2;
    const print = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshStandardMaterial({ map: texture, emissive: '#ffffff', emissiveMap: texture, emissiveIntensity: POSTER_GLOW, roughness: 0.6 }),
    );
    print.position.z = FRAME.depth + 0.002;
    poster.add(frame, print);
    poster.rotation.y = TURN[facing];
    poster.position.set(west + x, home.floor + storey * HOME.storey + y, north + z);
    group.add(poster);
  }
  return group;
}

/** A poster's picture. */
function draw(design: Design, w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [w, h];
  const g = canvas.getContext('2d')!;
  const gradient = (stops: string[], y0 = 0, y1 = h) => {
    const fill = g.createLinearGradient(0, y0, 0, y1);
    stops.forEach((colour, i) => fill.addColorStop(i / (stops.length - 1), colour));
    return fill;
  };
  const title = (text: string, y: number, colour: string, size = w * 0.13) => {
    g.font = `bold ${size}px sans-serif`;
    g.textAlign = 'center';
    g.fillStyle = colour;
    g.fillText(text, w / 2, y);
  };
  const sun = (cx: number, cy: number, r: number, stripes: number) => {
    g.save();
    g.beginPath();
    g.arc(cx, cy, r, 0, 2 * Math.PI);
    g.clip();
    g.fillStyle = gradient([COLOURS.sunTop, COLOURS.sunBottom], cy - r, cy + r);
    g.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    g.fillStyle = COLOURS.night;
    for (let i = 0; i < stripes; i++) {
      const y = cy + r * (0.15 + (i * 0.85) / stripes);
      g.fillRect(cx - r, y, 2 * r, r * 0.04 * (i + 1));
    }
    g.restore();
  };
  const palm = (x: number, base: number, tall: number, colour: string) => {
    g.strokeStyle = colour;
    g.fillStyle = colour;
    g.lineWidth = tall * 0.05;
    g.beginPath();
    g.moveTo(x, base);
    g.quadraticCurveTo(x + tall * 0.15, base - tall * 0.5, x + tall * 0.05, base - tall);
    g.stroke();
    const top = { x: x + tall * 0.05, y: base - tall };
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i * Math.PI) / 6;
      g.beginPath();
      g.moveTo(top.x, top.y);
      g.quadraticCurveTo(
        top.x + Math.cos(a) * tall * 0.3,
        top.y + Math.sin(a) * tall * 0.3 - tall * 0.1,
        top.x + Math.cos(a) * tall * 0.45,
        top.y + Math.sin(a) * tall * 0.15 + tall * 0.12,
      );
      g.lineWidth = tall * 0.04;
      g.stroke();
    }
  };

  switch (design) {
    case 'sunset': {
      g.fillStyle = gradient([COLOURS.night, COLOURS.purple, COLOURS.pink, COLOURS.orange], 0, h * 0.62);
      g.fillRect(0, 0, w, h);
      const horizon = h * 0.62;
      sun(w / 2, horizon - Math.min(w, h) * 0.05, Math.min(w, h) * 0.32, 6);
      g.fillStyle = COLOURS.night;
      g.fillRect(0, horizon, w, h - horizon);
      g.strokeStyle = COLOURS.pink;
      g.lineWidth = Math.max(1, w * 0.006);
      for (let i = -10; i <= 10; i++) {
        g.beginPath();
        g.moveTo(w / 2 + i * w * 0.04, horizon);
        g.lineTo(w / 2 + i * w * 0.25, h);
        g.stroke();
      }
      for (let i = 1; i < 8; i++) {
        const y = horizon + (h - horizon) * (i / 8) ** 1.8;
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y);
        g.stroke();
      }
      break;
    }
    case 'palms': {
      g.fillStyle = gradient([COLOURS.pink, COLOURS.orange]);
      g.fillRect(0, 0, w, h);
      sun(w * 0.5, h * 0.42, w * 0.3, 5);
      palm(w * 0.18, h * 0.86, h * 0.6, COLOURS.night);
      palm(w * 0.72, h * 0.86, h * 0.48, COLOURS.night);
      g.fillStyle = COLOURS.night;
      g.fillRect(0, h * 0.85, w, h * 0.15);
      title('CORAL BAY', h * 0.95, COLOURS.pink, w * 0.14);
      break;
    }
    case 'wave': {
      g.fillStyle = gradient([COLOURS.sky, COLOURS.teal]);
      g.fillRect(0, 0, w, h);
      sun(w * 0.7, h * 0.25, w * 0.15, 0);
      for (let band = 0; band < 3; band++) {
        g.fillStyle = [COLOURS.teal, COLOURS.deepSea, COLOURS.night][band]!;
        g.beginPath();
        const base = h * (0.55 + band * 0.12);
        g.moveTo(0, h);
        g.lineTo(0, base);
        for (let x = 0; x <= w; x += w / 40) g.lineTo(x, base + Math.sin((x / w) * Math.PI * (2 + band) + band) * h * 0.04);
        g.lineTo(w, h);
        g.fill();
      }
      g.strokeStyle = COLOURS.foam;
      g.lineWidth = w * 0.03;
      g.beginPath();
      g.arc(w * 0.3, h * 0.62, w * 0.22, Math.PI * 1.05, Math.PI * 1.95);
      g.stroke();
      title('SURF', h * 0.18, COLOURS.foam, w * 0.2);
      break;
    }
    case 'night-drive': {
      g.fillStyle = gradient([COLOURS.night, COLOURS.purple]);
      g.fillRect(0, 0, w, h);
      g.fillStyle = COLOURS.foam;
      for (let i = 0; i < 40; i++) g.fillRect((i * 97) % w, (i * 53) % (h * 0.5), 2, 2);
      g.strokeStyle = COLOURS.neonPink;
      g.lineWidth = w * 0.02;
      // A low sports car in neon line, its wheels and the road.
      const y = h * 0.66;
      g.beginPath();
      g.moveTo(w * 0.1, y);
      g.lineTo(w * 0.12, y - h * 0.06);
      g.lineTo(w * 0.35, y - h * 0.08);
      g.lineTo(w * 0.48, y - h * 0.15);
      g.lineTo(w * 0.7, y - h * 0.15);
      g.lineTo(w * 0.85, y - h * 0.07);
      g.lineTo(w * 0.9, y);
      g.closePath();
      g.stroke();
      g.strokeStyle = COLOURS.neonBlue;
      for (const x of [0.28, 0.74]) {
        g.beginPath();
        g.arc(w * x, y, w * 0.07, 0, 2 * Math.PI);
        g.stroke();
      }
      g.fillStyle = COLOURS.neonBlue;
      g.fillRect(0, y + w * 0.08, w, h * 0.01);
      title('NIGHT', h * 0.2, COLOURS.neonPink, w * 0.2);
      title('DRIVE', h * 0.2 + w * 0.2, COLOURS.neonBlue, w * 0.2);
      break;
    }
    case 'shapes': {
      g.fillStyle = COLOURS.paper;
      g.fillRect(0, 0, w, h);
      g.fillStyle = COLOURS.pink;
      g.beginPath();
      g.arc(w * 0.35, h * 0.35, w * 0.25, 0, 2 * Math.PI);
      g.fill();
      g.fillStyle = COLOURS.teal;
      g.fillRect(w * 0.45, h * 0.45, w * 0.4, h * 0.3);
      g.fillStyle = COLOURS.orange;
      g.beginPath();
      g.moveTo(w * 0.15, h * 0.9);
      g.lineTo(w * 0.45, h * 0.6);
      g.lineTo(w * 0.6, h * 0.9);
      g.fill();
      g.strokeStyle = COLOURS.night;
      g.lineWidth = w * 0.02;
      g.beginPath();
      for (let i = 0; i < 6; i++) g.lineTo(w * (0.55 + i * 0.07), h * (0.2 + (i % 2) * 0.06));
      g.stroke();
      break;
    }
  }
  return canvas;
}
