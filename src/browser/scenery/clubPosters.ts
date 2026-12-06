import * as THREE from 'three';
import type { Club, ClubSide } from '../../game/club';
import { PALETTE } from './palette';

const COLOURS = PALETTE.club;

/** What a poster shows. */
type Design = 'flamingo' | 'dj-night' | 'karaoke' | 'vinyl' | 'cocktail' | 'neon-palms' | 'banner' | `room-${number}`;

/**
 * The Club's posters, in metres from its north-west corner (outside its walls): on which storey, the point on the
 * wall's face it hangs at (its middle, how high over the floor), which way it faces, how big, what it shows.
 */
const POSTERS: { design: Design; storey: 0 | 1; x: number; z: number; y: number; facing: ClubSide; width: number; height: number }[] = [
  // The hall: the banner over the stage; on the back wall either side of it; over the bar; up the stairs' wall.
  { design: 'banner', storey: 0, x: 12, z: 0.3, y: 4.6, facing: 'south', width: 7, height: 1.6 },
  { design: 'dj-night', storey: 0, x: 1.8, z: 0.3, y: 2.4, facing: 'south', width: 1.1, height: 1.5 },
  { design: 'neon-palms', storey: 0, x: 4.6, z: 0.3, y: 2.6, facing: 'south', width: 1.6, height: 1.1 },
  { design: 'vinyl', storey: 0, x: 19.4, z: 0.3, y: 2.6, facing: 'south', width: 1.6, height: 1.1 },
  { design: 'cocktail', storey: 0, x: 22.3, z: 0.3, y: 2.4, facing: 'south', width: 1.1, height: 1.5 },
  { design: 'cocktail', storey: 0, x: 0.3, z: 5, y: 3.4, facing: 'east', width: 1.2, height: 1.6 },
  { design: 'flamingo', storey: 0, x: 0.3, z: 8.4, y: 3.4, facing: 'east', width: 1.2, height: 1.6 },
  { design: 'dj-night', storey: 0, x: 23.7, z: 2.6, y: 2.4, facing: 'west', width: 1.1, height: 1.5 },
  { design: 'neon-palms', storey: 0, x: 23.7, z: 6.8, y: 3.6, facing: 'west', width: 1.5, height: 1.1 },
  { design: 'karaoke', storey: 0, x: 23.7, z: 9.8, y: 5.3, facing: 'west', width: 1.1, height: 1.5 },
  // Under the gallery, on the hall's front wall.
  { design: 'flamingo', storey: 0, x: 2.2, z: 12.9, y: 1.9, facing: 'north', width: 1, height: 1.4 },
  { design: 'vinyl', storey: 0, x: 5.2, z: 12.9, y: 1.9, facing: 'north', width: 1.4, height: 1 },
  { design: 'cocktail', storey: 0, x: 8.6, z: 12.9, y: 1.9, facing: 'north', width: 1, height: 1.4 },
  { design: 'neon-palms', storey: 0, x: 15.6, z: 12.9, y: 1.9, facing: 'north', width: 1.4, height: 1 },
  { design: 'dj-night', storey: 0, x: 21.2, z: 12.9, y: 1.9, facing: 'north', width: 1, height: 1.4 },
  // The corridor, the cloakroom, the lounge.
  { design: 'flamingo', storey: 0, x: 13.9, z: 14.4, y: 1.6, facing: 'west', width: 0.8, height: 1.1 },
  { design: 'karaoke', storey: 0, x: 13.9, z: 16.4, y: 1.6, facing: 'west', width: 0.8, height: 1.1 },
  { design: 'dj-night', storey: 0, x: 10.1, z: 17.0, y: 1.7, facing: 'east', width: 0.6, height: 0.85 },
  { design: 'vinyl', storey: 0, x: 0.3, z: 15.4, y: 2.2, facing: 'east', width: 1.2, height: 0.85 },
  { design: 'neon-palms', storey: 0, x: 17.7, z: 17.7, y: 2.1, facing: 'north', width: 1.6, height: 1.1 },
  { design: 'cocktail', storey: 0, x: 23.7, z: 15.1, y: 2.1, facing: 'west', width: 0.9, height: 1.2 },
  // Upstairs: along the gallery between the karaoke rooms' doors; each room's number over its door; in the rooms.
  ...[1.5, 6.15, 12, 17.85].map((x, i) => ({
    design: (['dj-night', 'flamingo', 'vinyl', 'cocktail'] as const)[i]!, storey: 1 as const, x, z: 12.9, y: 1.5, facing: 'north' as const, width: 0.9, height: 1.25,
  })),
  ...[3.2, 9.1, 14.9, 20.8].map((x, i) => ({
    design: `room-${i + 1}` as Design, storey: 1 as const, x, z: 12.9, y: 2.6, facing: 'north' as const, width: 1.6, height: 0.45,
  })),
  ...[[0.3, 6.05], [6.25, 11.9], [12.1, 17.75], [17.95, 23.7]].flatMap(([w, e], i) => [
    { design: 'karaoke' as Design, storey: 1 as const, x: w!, z: 14.8, y: 1.7, facing: 'east' as const, width: 0.9, height: 1.2 },
    { design: (['neon-palms', 'flamingo', 'dj-night', 'vinyl'] as const)[i]!, storey: 1 as const, x: e!, z: 14.8, y: 1.7, facing: 'west' as const, width: 0.9, height: 1.2 },
  ]),
];

/** Canvas pixels to the metre. */
const RESOLUTION = 256;
const FRAME = { border: 0.03, depth: 0.025 };
/** They light themselves a little, so they read in the dark rooms; the room numbers more, like neon. */
const POSTER_GLOW = 0.45;
const SIGN_GLOW = 0.7;
const TURN: Record<ClubSide, number> = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 };

/** The Club's posters: each in a slim black frame on its wall. */
export function createClubPosters(club: Club): THREE.Group {
  const west = club.building.center.x - club.building.halfExtents.x;
  const north = club.building.center.z - club.building.halfExtents.z;
  const group = new THREE.Group();
  const frameMaterial = new THREE.MeshStandardMaterial({ color: '#0a0610', roughness: 0.4, metalness: 0.4 });
  for (const { design, storey, x, z, y, facing, width, height } of POSTERS) {
    const texture = new THREE.CanvasTexture(draw(design, Math.round(width * RESOLUTION), Math.round(height * RESOLUTION)));
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const poster = new THREE.Group();
    const sign = design.startsWith('room-');
    if (!sign) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(width + 2 * FRAME.border, height + 2 * FRAME.border, FRAME.depth), frameMaterial);
      frame.position.z = FRAME.depth / 2;
      poster.add(frame);
    }
    const print = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshStandardMaterial({
        map: texture, emissive: '#ffffff', emissiveMap: texture, emissiveIntensity: sign ? SIGN_GLOW : POSTER_GLOW, roughness: 0.6,
      }),
    );
    print.position.z = FRAME.depth + 0.002;
    poster.add(print);
    poster.rotation.y = TURN[facing];
    poster.position.set(west + x, (storey === 0 ? club.floor : club.upstairs) + y, north + z);
    group.add(poster);
  }
  return group;
}

/** A poster's picture. */
function draw(design: Design, w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [w, h];
  const g = canvas.getContext('2d')!;
  const s = Math.min(w, h);
  const gradient = (stops: string[], y0 = 0, y1 = h) => {
    const fill = g.createLinearGradient(0, y0, 0, y1);
    stops.forEach((colour, i) => fill.addColorStop(i / (stops.length - 1), colour));
    return fill;
  };
  const text = (words: string, x: number, y: number, colour: string, size: number, glow = colour, weight = 800) => {
    g.font = `italic ${weight} ${size}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = colour;
    g.shadowColor = glow;
    g.shadowBlur = size * 0.35;
    g.fillText(words, x, y);
    g.shadowBlur = 0;
  };
  const flamingo = (cx: number, cy: number, size: number, colour: string) => {
    g.save();
    g.strokeStyle = colour;
    g.lineWidth = size * 0.05;
    g.lineCap = g.lineJoin = 'round';
    g.shadowColor = colour;
    g.shadowBlur = size * 0.12;
    g.beginPath();
    g.ellipse(cx, cy, size * 0.3, size * 0.17, -0.2, 0, Math.PI * 2);
    g.moveTo(cx + size * 0.22, cy - size * 0.1);
    g.bezierCurveTo(cx + size * 0.5, cy - size * 0.25, cx + size * 0.1, cy - size * 0.4, cx + size * 0.27, cy - size * 0.53);
    g.bezierCurveTo(cx + size * 0.37, cy - size * 0.6, cx + size * 0.5, cy - size * 0.55, cx + size * 0.47, cy - size * 0.46);
    g.lineTo(cx + size * 0.56, cy - size * 0.35);
    g.moveTo(cx, cy + size * 0.17);
    g.lineTo(cx, cy + size * 0.5);
    g.moveTo(cx - size * 0.1, cy + size * 0.15);
    g.lineTo(cx - size * 0.2, cy + size * 0.32);
    g.lineTo(cx, cy + size * 0.32);
    g.stroke();
    g.restore();
  };

  switch (design) {
    case 'banner': {
      g.fillStyle = gradient(['#1a0830', '#2c0b45', '#1a0830']);
      g.fillRect(0, 0, w, h);
      g.strokeStyle = COLOURS.cyan;
      g.lineWidth = s * 0.04;
      g.shadowColor = COLOURS.cyan;
      g.shadowBlur = s * 0.1;
      g.strokeRect(s * 0.06, s * 0.06, w - s * 0.12, h - s * 0.12);
      g.shadowBlur = 0;
      flamingo(w * 0.12, h * 0.55, h * 0.75, COLOURS.pink);
      flamingo(w * 0.88, h * 0.55, h * 0.75, COLOURS.pink);
      text('FLAMINGO', w / 2, h * 0.42, '#ffd1e6', h * 0.42, COLOURS.pink);
      text('DANCE  ·  DRINKS  ·  KARAOKE', w / 2, h * 0.78, '#d4fbff', h * 0.13, COLOURS.cyan, 700);
      break;
    }
    case 'flamingo': {
      g.fillStyle = gradient(['#22083a', '#7a1a5c', '#ff7a59']);
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffcf5a';
      g.beginPath();
      g.arc(w / 2, h * 0.55, s * 0.32, 0, Math.PI * 2);
      g.fill();
      flamingo(w * 0.45, h * 0.55, s * 0.75, COLOURS.pink);
      text('FLAMINGO', w / 2, h * 0.12, '#ffffff', s * 0.15, COLOURS.pink);
      text('NIGHTS', w / 2, h * 0.9, '#ffe9f3', s * 0.12, COLOURS.violet);
      break;
    }
    case 'dj-night': {
      g.fillStyle = gradient(['#05030a', '#200d3a']);
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 14; i++) {
        const bar = h * (0.15 + 0.3 * Math.abs(Math.sin(i * 1.7)));
        g.fillStyle = i % 2 ? COLOURS.cyan : COLOURS.pink;
        g.fillRect(w * (0.08 + i * 0.062), h * 0.7 - bar, w * 0.045, bar);
      }
      text('DJ', w / 2, h * 0.16, '#ffffff', s * 0.28, COLOURS.cyan);
      text('SATURDAY', w / 2, h * 0.82, '#ffd1e6', s * 0.13, COLOURS.pink);
      text('22:00 — 06:00', w / 2, h * 0.93, '#d4fbff', s * 0.08, COLOURS.cyan, 600);
      break;
    }
    case 'karaoke': {
      g.fillStyle = gradient(['#0b1a3a', '#3a0b4a']);
      g.fillRect(0, 0, w, h);
      // A microphone, its head round, its handle down, notes about it.
      g.fillStyle = '#c9c9d6';
      g.beginPath();
      g.arc(w / 2, h * 0.38, s * 0.14, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#26262e';
      g.beginPath();
      g.moveTo(w / 2 - s * 0.07, h * 0.48);
      g.lineTo(w / 2 + s * 0.07, h * 0.48);
      g.lineTo(w / 2 + s * 0.03, h * 0.72);
      g.lineTo(w / 2 - s * 0.03, h * 0.72);
      g.fill();
      for (const [x, y] of [[0.2, 0.3], [0.8, 0.25], [0.25, 0.6], [0.78, 0.55]] as const) text('♪', w * x, h * y, '#ffe14d', s * 0.18, '#ffe14d');
      text('KARAOKE', w / 2, h * 0.1, '#ffffff', s * 0.17, COLOURS.violet);
      text('SING IT!', w / 2, h * 0.88, '#d4fbff', s * 0.14, COLOURS.cyan);
      break;
    }
    case 'vinyl': {
      g.fillStyle = gradient(['#ff2e88', '#b04dff']);
      g.fillRect(0, 0, w, h);
      for (const [cx, r] of [[0.32, 0.4], [0.7, 0.3]] as const) {
        const [x, y, rr] = [w * cx, h * 0.5, s * r];
        g.fillStyle = '#0a0a0e';
        g.beginPath();
        g.arc(x, y, rr, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#2a2a33';
        g.lineWidth = 1.5;
        for (let k = 0.45; k < 0.95; k += 0.08) {
          g.beginPath();
          g.arc(x, y, rr * k, 0, Math.PI * 2);
          g.stroke();
        }
        g.fillStyle = '#ffe14d';
        g.beginPath();
        g.arc(x, y, rr * 0.3, 0, Math.PI * 2);
        g.fill();
      }
      text('VINYL ONLY', w / 2, h * 0.9, '#ffffff', s * 0.13, '#000000');
      break;
    }
    case 'cocktail': {
      g.fillStyle = gradient(['#062a33', '#0b0b26']);
      g.fillRect(0, 0, w, h);
      // A cocktail glass: its bowl, the drink, the stem and foot, a slice of lime.
      const [cx, top] = [w / 2, h * 0.3];
      g.fillStyle = COLOURS.pink;
      g.beginPath();
      g.moveTo(cx - s * 0.3, top);
      g.lineTo(cx + s * 0.3, top);
      g.lineTo(cx, top + s * 0.32);
      g.fill();
      g.strokeStyle = '#d4fbff';
      g.lineWidth = s * 0.025;
      g.beginPath();
      g.moveTo(cx, top + s * 0.32);
      g.lineTo(cx, top + s * 0.62);
      g.moveTo(cx - s * 0.15, top + s * 0.62);
      g.lineTo(cx + s * 0.15, top + s * 0.62);
      g.stroke();
      g.fillStyle = '#3dff9a';
      g.beginPath();
      g.arc(cx + s * 0.26, top - s * 0.02, s * 0.09, 0, Math.PI * 2);
      g.fill();
      text('HAPPY HOUR', w / 2, h * 0.12, '#ffffff', s * 0.13, COLOURS.cyan);
      text('2 FOR 1', w / 2, h * 0.88, '#ffe14d', s * 0.16, '#ff9a2e');
      break;
    }
    case 'neon-palms': {
      g.fillStyle = gradient(['#12052a', '#5a1460', '#ff6a5a'], 0, h * 0.75);
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffcf5a';
      g.beginPath();
      g.arc(w / 2, h * 0.72, s * 0.3, Math.PI, 0);
      g.fill();
      g.fillStyle = '#0a0414';
      g.fillRect(0, h * 0.72, w, h);
      g.strokeStyle = '#0a0414';
      g.lineCap = 'round';
      for (const [x, tall] of [[0.18, 0.62], [0.82, 0.55], [0.68, 0.4]] as const) {
        g.lineWidth = s * 0.03;
        g.beginPath();
        g.moveTo(w * x, h * 0.74);
        g.quadraticCurveTo(w * x + s * 0.06, h * (0.74 - tall / 2), w * x + s * 0.02, h * (0.74 - tall));
        g.stroke();
        for (let i = 0; i < 6; i++) {
          const a = Math.PI + (i * Math.PI) / 5;
          g.beginPath();
          g.moveTo(w * x + s * 0.02, h * (0.74 - tall));
          g.quadraticCurveTo(
            w * x + Math.cos(a) * s * 0.15, h * (0.74 - tall) + Math.sin(a) * s * 0.12,
            w * x + Math.cos(a) * s * 0.22, h * (0.74 - tall) + s * 0.08,
          );
          g.lineWidth = s * 0.02;
          g.stroke();
        }
      }
      text('CORAL BAY', w / 2, h * 0.88, COLOURS.cyan, s * 0.13, COLOURS.cyan);
      break;
    }
    default: {
      // A karaoke room's number, in neon on black.
      g.fillStyle = '#07040c';
      g.fillRect(0, 0, w, h);
      const n = design.slice('room-'.length);
      const colour = [COLOURS.pink, COLOURS.cyan, COLOURS.violet, '#ffe14d'][(Number(n) - 1) % 4]!;
      // As big as fits: within the sign's height, and its width less a margin for the glow at either end.
      const words = `KARAOKE ${n}`;
      g.font = `italic 800 100px system-ui, sans-serif`;
      const size = Math.min(h * 0.55, (100 * w * 0.82) / g.measureText(words).width);
      text(words, w / 2, h / 2, '#ffffff', size, colour);
    }
  }
  return canvas;
}
