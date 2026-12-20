import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Facing } from '../../game/district';
import type { Hospital, HospitalPropKind, HospitalRoomName, HospitalStorey } from '../../game/hospital';
import { canvasTexture } from './helpers';
import { PALETTE } from './palette';

const C = PALETTE.hospital.signs;

/** Paints a sign `w` by `h` centimetres, its top left corner at the origin. */
type Paint = (c: CanvasRenderingContext2D, w: number, h: number) => void;

/** A line painted on the floor, leading to a department: the colour of its signs, and of its rooms on the plans. */
type Line = 'yellow' | 'red' | 'blue' | 'green' | 'teal';

/** The rooms with a plate over the door: the number and the name on it, the line that leads there. */
const ROOMS: Partial<Record<HospitalRoomName, { number: string; name: string; line: Line }>> = {
  laboratory: { number: '101', name: 'ЛАБОРАТОРІЯ', line: 'yellow' },
  ct: { number: '102', name: 'ТОМОГРАФІЯ', line: 'yellow' },
  'ct-control': { number: '103', name: 'ПУЛЬТ КТ', line: 'yellow' },
  office: { number: '104', name: 'ТЕРАПЕВТ', line: 'yellow' },
  procedures: { number: '105', name: 'МАНІПУЛЯЦІЙНА', line: 'red' },
  bays: { number: '106', name: 'ОГЛЯДОВІ БОКСИ', line: 'red' },
  resuscitation: { number: '107', name: 'ПРОТИШОКОВА', line: 'red' },
  wc: { number: 'WC', name: 'ТУАЛЕТ', line: 'teal' },
  'intensive-care': { number: '201', name: 'РЕАНІМАЦІЯ', line: 'blue' },
  'scrub-room': { number: '202', name: 'ПЕРЕДОПЕРАЦІЙНА', line: 'blue' },
  theatre: { number: '203', name: 'ОПЕРАЦІЙНА', line: 'blue' },
  'staff-room': { number: '204', name: 'ОРДИНАТОРСЬКА', line: 'blue' },
  'ward-1': { number: '205', name: 'ПАЛАТА 1', line: 'green' },
  'ward-2': { number: '206', name: 'ПАЛАТА 2', line: 'green' },
  'ward-3': { number: '207', name: 'ДИТЯЧА ПАЛАТА', line: 'green' },
  'ward-4': { number: '208', name: 'ПАЛАТА 4', line: 'green' },
};

/** A sign on one of the building's boards (a part of tools/forma/hospital.forma): on which side of it, what is on it. */
type Board = [part: string, facing: Facing, paint: Paint];

/** What is on more than one board (painted once, see paintAll). */
const RECEPTION = banner('РЕЄСТРАТУРА  ·  ІНФОРМАЦІЯ', C.board);
const WAY_OUT = exit('ВИХІД', 'down');
const TO_THE_LOBBY = way('teal', 'ВИХІД · РЕЄСТРАТУРА', 'ліфти · приймальне відділення');
const TO_THE_GALLERY = way('teal', 'КАФЕ · ЛІФТИ', 'сходи в хол');

/** The boards lit from inside: over the reception and the ways off the lobby, the exits, the screen with the queue, the cafe's menu. */
const LIT_BOARDS: Board[] = [
  ['board_reception', 'east', RECEPTION],
  ['board_reception', 'west', RECEPTION],
  ['board_queue', 'east', queue],
  ['board_north', 'east', way('yellow', 'ДІАГНОСТИКА', 'лабораторія · томографія · терапевт')],
  ['board_south', 'east', way('red', 'ПРИЙМАЛЬНЕ ВІДДІЛЕННЯ', 'бокси · маніпуляційна · туалет')],
  ['board_hall', 'north', banner('ПРИЙМАЛЬНЕ ВІДДІЛЕННЯ', C.lines.red, true)],
  ['board_upper_north', 'east', way('blue', 'ОПЕРАЦІЙНА · РЕАНІМАЦІЯ')],
  ['board_upper_south', 'east', way('green', 'ПАЛАТИ 1–4')],
  ['board_menu', 'north', menu],
  ['board_exit_main', 'west', WAY_OUT],
  ['board_exit_hall', 'north', WAY_OUT],
  ['board_exit_stairs', 'west', exit('СХОДИ', 'up')],
  ['board_exit_stairs_up', 'west', exit('СХОДИ', 'down')],
  ['board_way_north', 'east', way('yellow', 'ТОМОГРАФІЯ · ЛАБОРАТОРІЯ', 'сходи на 2 поверх')],
  ['board_way_north', 'west', TO_THE_LOBBY],
  ['board_way_south', 'east', way('red', 'БОКСИ · МАНІПУЛЯЦІЙНА', 'туалет · сходи на 2 поверх')],
  ['board_way_south', 'west', TO_THE_LOBBY],
  ['board_way_upper_north', 'east', way('blue', 'ОПЕРАЦІЙНА · РЕАНІМАЦІЯ', 'сходи на 1 поверх')],
  ['board_way_upper_north', 'west', TO_THE_GALLERY],
  ['board_way_upper_south', 'east', way('green', 'ПАЛАТИ 1–3', 'сходи на 1 поверх')],
  ['board_way_upper_south', 'west', TO_THE_GALLERY],
  ['board_resuscitation', 'south', banner('ПРОТИШОКОВА ПАЛАТА', C.lines.red, true)],
  ['board_triage', 'south', banner('РЕЄСТРАЦІЯ ПАЦІЄНТІВ', C.lines.red)],
];

/** The plates over the rooms' doors, and the bays' numbers: painted, not lit. */
const PLATES: Board[] = [
  ['board_laboratory', 'south', plate('laboratory')],
  ['board_ct', 'south', plate('ct')],
  ['board_ct_control', 'south', plate('ct-control')],
  ['board_office', 'south', plate('office')],
  ['board_intensive_care', 'south', plate('intensive-care')],
  ['board_scrub', 'south', plate('scrub-room')],
  ['board_theatre', 'south', plate('theatre')],
  ['board_staff', 'south', plate('staff-room')],
  ['board_wc', 'south', plate('wc')],
  ['board_procedures', 'north', plate('procedures')],
  ['board_bays', 'north', plate('bays')],
  ['board_resuscitation_back', 'north', plate('resuscitation')],
  ['board_ward_1', 'north', plate('ward-1')],
  ['board_ward_2', 'north', plate('ward-2')],
  ['board_ward_3', 'north', plate('ward-3')],
  ['board_ward_4', 'north', plate('ward-4')],
  ...[1, 2, 3].map((bay): Board => [`board_bay_${bay}`, 'south', bayNumber(bay)]),
];

/** The posters along the corridors and in the emergency hall, on paper. */
const POSTERS: Board[] = [
  ['poster_1', 'south', poster('БЕРЕЖІТЬ СЕРЦЕ', 'рух · сон · менше солі', ['#ffe3dc', '#ffb8ae'], C.ink, heartbeat)],
  ['poster_2', 'south', poster('СТАНЬ ДОНОРОМ', 'одна донація рятує три життя', ['#fff6ee', '#ffd9c9'], C.lines.red, bloodDrop)],
  ['poster_3', 'south', eyeChart],
  ['poster_4', 'south', poster('ПИЙТЕ ВОДУ', 'вісім склянок на день', ['#d8f3fb', '#8fd4ea'], C.ink, glassOfWater)],
  ['poster_6', 'north', poster('МИЙТЕ РУКИ', 'з милом, тридцять секунд', ['#2fb3ab', '#0f6f74'], C.letters, washedHand)],
  ['poster_7', 'north', poster('НЕ ПАЛІТЬ', 'дихайте на повні груди', ['#f7f3e6', '#e2dcc6'], C.ink, noSmoking)],
  ['poster_8', 'north', firstAid],
  ['poster_9', 'south', poster('ВАКЦИНАЦІЯ', 'захищає вас і ваших рідних', ['#e3ecff', '#a9c3f5'], C.ink, shield)],
  ['poster_10', 'north', poster('ТИХІШЕ', 'пацієнти відпочивають', ['#141d44', '#3c3f86'], C.moon, moonAndStars)],
  ['poster_11', 'north', poster('НЕ БІЙСЯ!', 'лікар — твій друг', ['#fff0b8', '#ffcf5c'], C.ink, bearDoctor)],
  ['poster_12', 'south', poster('10 000 КРОКІВ', 'щодня вздовж моря', ['#ffd39a', '#ff7f7b'], C.ink, walkByTheSea)],
];
/** The poster with the way out of the ground floor, and the side of it one reads it from. */
const EVACUATION = { part: 'poster_5', facing: 'north' } as const;

/**
 * The faces of the furnishings that are drawn on (see tools/forma/hospital-props.forma), in metres: how wide and high,
 * how high over the floor their foot is, how far out from the furnishing's middle.
 */
const FACES = {
  'info-board': { width: 1.12, height: 1.5, foot: 0.56, out: 0.025 },
  television: { width: 1.22, height: 0.68, foot: 1.68, out: 0.035 },
  totem: { width: 1.14, height: 2.5, foot: 0.75, out: 0.14 },
} satisfies Partial<Record<HospitalPropKind, { width: number; height: number; foot: number; out: number }>>;

/** How finely each sort of sign is painted (pixels to the centimetre). */
const FINE = { board: 2.4, plate: 2.2, poster: 2.6, face: 3.4, totem: 2.2 };
/** The canvas they are all painted on, packed in rows: how wide it is, the gap kept between them (pixels). */
const CANVAS = { width: 2048, gap: 8 };
/** How bright the signs lit from inside are: less than full, so that their white does not bloom. */
const SIGN_LIGHT = 0.82;
/** How far off its board each sign is (m). */
const OFF = 0.004;

const TURN: Record<Facing, number> = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 };
const OUT: Record<Facing, { x: number; z: number }> = { south: { x: 0, z: 1 }, north: { x: 0, z: -1 }, east: { x: 1, z: 0 }, west: { x: -1, z: 0 } };
const OPPOSITE: Record<Facing, Facing> = { south: 'north', north: 'south', east: 'west', west: 'east' };

/** A sign where it hangs: the middle of its face (a world point), which way that looks, how big it is (m); what paints it, how finely. */
interface Sign {
  at: THREE.Vector3;
  facing: Facing;
  width: number;
  height: number;
  paint: Paint;
  fine: number;
}

/**
 * What is written and drawn about the Hospital: on its boards, over its doors, on its posters (the parts of its model,
 * each in the world where `partBox` has it), on its televisions, on the board with its plan in the lobby and the one
 * with its name out on the plaza. All of it is on one canvas, in two meshes: `lit` the signs lit from inside, `paper`
 * those that are not, its material lit as the walls are.
 */
export function createHospitalSigns(hospital: Hospital, partBox: (part: string) => THREE.Box3) {
  const onBoard = (fine: number) => ([part, facing, paint]: Board): Sign => {
    const box = partBox(part);
    const size = box.getSize(new THREE.Vector3());
    const along = facing === 'north' || facing === 'south';
    const { x, z } = OUT[facing];
    const at = box.getCenter(new THREE.Vector3()).add(new THREE.Vector3((x * size.x) / 2, 0, (z * size.z) / 2));
    return { at, facing, width: along ? size.x : size.z, height: size.y, paint, fine };
  };
  const onProps = (kind: keyof typeof FACES, fine: number, paints: (index: number, at: { x: number; z: number }) => Paint[]) =>
    hospital.props.filter((prop) => prop.kind === kind).flatMap(({ box: { center, halfExtents }, facing }, index) => {
      const { width, height, foot, out } = FACES[kind];
      // The first on its front, the second, if there is one, on its back.
      return paints(index, center).map((paint, side): Sign => {
        const looks = side === 0 ? facing : OPPOSITE[facing];
        const at = new THREE.Vector3(center.x + OUT[looks].x * out, center.y - halfExtents.y + foot + height / 2, center.z + OUT[looks].z * out);
        return { at, facing: looks, width, height, paint, fine };
      });
    });

  const evacuation: Sign = onBoard(FINE.poster)([EVACUATION.part, EVACUATION.facing, (c, w, h) => evacuationPlan(c, w, h, hospital, evacuation.at)]);
  const lit = [
    ...LIT_BOARDS.map(onBoard(FINE.board)),
    ...onProps('television', FINE.face, (index) => [index % 2 === 0 ? seaChannel : newsChannel]),
    ...onProps('info-board', FINE.face, (_, at) => [(c, w, h) => directory(c, w, h, hospital, at)]),
    ...onProps('totem', FINE.totem, () => [totemFront, totemBack]),
  ];
  const paper = [...PLATES.map(onBoard(FINE.plate)), ...POSTERS.map(onBoard(FINE.poster)), evacuation];

  const { texture, uvs } = paintAll([...lit, ...paper]);
  const merged = (signs: Sign[]) => mergeGeometries(signs.map((sign) => signGeometry(sign, uvs.get(sign.paint)!)));
  return {
    lit: new THREE.Mesh(merged(lit), new THREE.MeshBasicMaterial({ map: texture, color: new THREE.Color().setScalar(SIGN_LIGHT) })),
    paper: new THREE.Mesh(merged(paper), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.7 })),
  };
}

/** Where a sign is on the canvas, as texture coordinates. */
interface Patch {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

/** Paints `signs` on one canvas, the tallest first, in rows one under another; each way of painting once, however many signs it is on. */
function paintAll(signs: Sign[]): { texture: THREE.Texture; uvs: Map<Paint, Patch> } {
  const { width, gap } = CANVAS;
  const patches = [...new Map(signs.map((sign) => [sign.paint, sign] as const)).values()]
    .map(({ paint, width: w, height: h, fine }) => ({ paint, fine, cm: [w * 100, h * 100] as const, w: Math.round(w * 100 * fine), h: Math.round(h * 100 * fine), x: 0, y: 0 }))
    .sort((a, b) => b.h - a.h);
  let [x, y, row] = [gap, gap, 0];
  for (const patch of patches) {
    if (x + patch.w + gap > width) [x, y, row] = [gap, y + row + gap, 0];
    [patch.x, patch.y] = [x, y];
    x += patch.w + gap;
    row = Math.max(row, patch.h);
  }
  const height = y + row + gap;
  const texture = canvasTexture(width, height, (c) => {
    c.fillStyle = C.board;
    c.fillRect(0, 0, width, height);
    for (const { paint, fine, cm, x: left, y: top, w, h } of patches) {
      c.save();
      c.beginPath();
      c.rect(left, top, w, h);
      c.clip();
      c.translate(left, top);
      c.scale(fine, fine);
      paint(c, ...cm);
      c.restore();
    }
  });
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  return {
    texture,
    uvs: new Map(patches.map(({ paint, x: left, y: top, w, h }) => [paint, { left: left / width, right: (left + w) / width, top: 1 - top / height, bottom: 1 - (top + h) / height }])),
  };
}

/** A sign's face where it hangs, showing its patch of the canvas. */
function signGeometry({ at, facing, width, height }: Sign, { left, right, bottom, top }: Patch) {
  const geometry = new THREE.PlaneGeometry(width, height);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, left + uv.getX(i) * (right - left), bottom + uv.getY(i) * (top - bottom));
  return geometry.rotateY(TURN[facing]).translate(at.x + OUT[facing].x * OFF, at.y, at.z + OUT[facing].z * OFF);
}

// --- Drawing, in centimetres ---

const rect = (c: CanvasRenderingContext2D, colour: string, x: number, y: number, w: number, h: number) => {
  c.fillStyle = colour;
  c.fillRect(x, y, w, h);
};

const rounded = (c: CanvasRenderingContext2D, colour: string, x: number, y: number, w: number, h: number, r: number) => {
  c.fillStyle = colour;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
};

const disc = (c: CanvasRenderingContext2D, colour: string, x: number, y: number, r: number) => {
  c.fillStyle = colour;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
};

/** A line through `points`, `width` thick. */
const stroke = (c: CanvasRenderingContext2D, colour: string, width: number, points: [number, number][]) => {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
  c.stroke();
};

/** From `top` to `bottom` colour all over it. */
const ground = (c: CanvasRenderingContext2D, w: number, h: number, [top, bottom]: [string, string]) => {
  const fill = c.createLinearGradient(0, 0, 0, h);
  fill.addColorStop(0, top);
  fill.addColorStop(1, bottom);
  c.fillStyle = fill;
  c.fillRect(0, 0, w, h);
};

/** One line of `text`, its letters `size` high: its middle at (x, y), or its left end there; squeezed if wider than `room`. */
function write(
  c: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  colour: string,
  { align = 'center', weight = 700, room }: { align?: 'center' | 'left' | 'right'; weight?: number; room?: number } = {},
) {
  c.font = `${weight} ${size}px system-ui, sans-serif`;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillStyle = colour;
  c.fillText(text, x, y + size * 0.06, room);
}

/** A cross, `r` from its middle to its ends. */
const cross = (c: CanvasRenderingContext2D, colour: string, x: number, y: number, r: number) => {
  rect(c, colour, x - r * 0.34, y - r, r * 0.68, r * 2);
  rect(c, colour, x - r, y - r * 0.34, r * 2, r * 0.68);
};

/** An arrow, `r` from its middle to its point. */
function arrow(c: CanvasRenderingContext2D, colour: string, x: number, y: number, r: number, to: 'up' | 'down' | 'left' | 'right') {
  c.save();
  c.translate(x, y);
  c.rotate({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[to]);
  stroke(c, colour, r * 0.34, [[0, r * 0.85], [0, -r * 0.8]]);
  stroke(c, colour, r * 0.34, [[-r * 0.66, -r * 0.16], [0, -r * 0.83], [r * 0.66, -r * 0.16]]);
  c.restore();
}

function heart(c: CanvasRenderingContext2D, colour: string, x: number, y: number, r: number) {
  c.fillStyle = colour;
  c.beginPath();
  c.moveTo(x, y + r);
  c.bezierCurveTo(x - r * 1.9, y - r * 0.25, x - r * 0.95, y - r * 1.45, x, y - r * 0.5);
  c.bezierCurveTo(x + r * 0.95, y - r * 1.45, x + r * 1.9, y - r * 0.25, x, y + r);
  c.fill();
}

// --- The boards ---

/** A board's words across its middle, a cross before them if it is to have one. */
function banner(text: string, colour: string, withCross = false): Paint {
  return (c, w, h) => {
    rect(c, colour, 0, 0, w, h);
    rect(c, C.letters, 0, h - 1.4, w, 1.4);
    const size = h * 0.46;
    const room = w - (withCross ? h * 1.5 : 0) - 14;
    if (withCross) cross(c, C.letters, h * 0.72, h * 0.48, h * 0.3);
    write(c, text, withCross ? (w + h * 1.05) / 2 : w / 2, h * 0.48, size, C.letters, { room, weight: 800 });
  };
}

/** Which way to go: an arrow on ahead in the colour of the line on the floor, what is there, and under it, smaller, what else. */
function way(line: Line, text: string, more?: string): Paint {
  return (c, w, h) => {
    rect(c, C.board, 0, 0, w, h);
    rect(c, C.lines[line], 0, 0, h, h);
    arrow(c, line === 'yellow' ? C.ink : C.letters, h / 2, h / 2, h * 0.3, 'up');
    const room = w - h - 12;
    write(c, text, h + 6, more ? h * 0.36 : h * 0.5, h * (more ? 0.36 : 0.46), C.letters, { align: 'left', weight: 800, room });
    if (more) write(c, more, h + 6, h * 0.74, h * 0.23, C.faint, { align: 'left', weight: 600, room });
  };
}

/** The green sign of a way out: somebody running, `text`, an arrow. */
function exit(text: string, to: 'up' | 'down'): Paint {
  return (c, w, h) => {
    rect(c, C.exit, 0, 0, w, h);
    // The runner: head, trunk, arms, legs.
    const u = h / 35;
    const x = 22 * u;
    disc(c, C.letters, x + 4.5 * u, 7 * u, 3.1 * u);
    stroke(c, C.letters, 4.6 * u, [[x + 2 * u, 12.5 * u], [x - 0.5 * u, 19 * u]]);
    stroke(c, C.letters, 2.4 * u, [[x + 2 * u, 12.5 * u], [x + 8 * u, 15.5 * u], [x + 11.5 * u, 12.5 * u]]);
    stroke(c, C.letters, 2.4 * u, [[x + 1 * u, 12.5 * u], [x - 6 * u, 12 * u], [x - 8.5 * u, 17 * u]]);
    stroke(c, C.letters, 2.8 * u, [[x - 0.5 * u, 19.5 * u], [x + 5.5 * u, 23 * u], [x + 4 * u, 30 * u]]);
    stroke(c, C.letters, 2.8 * u, [[x - 1 * u, 19.5 * u], [x - 4 * u, 25.5 * u], [x - 11 * u, 26 * u]]);
    write(c, text, w / 2 + 6 * u, h / 2, h * 0.5, C.letters, { weight: 800, room: w - 78 * u });
    arrow(c, C.letters, w - 16 * u, h / 2, h * 0.28, to);
  };
}

/** A room's plate: its number on its line's colour, its name. */
function plate(name: HospitalRoomName): Paint {
  const room = ROOMS[name]!;
  return (c, w, h) => {
    rect(c, C.paper, 0, 0, w, h);
    rect(c, C.lines[room.line], 0, 0, 30, h);
    write(c, room.number, 15, h / 2, 13, room.line === 'yellow' ? C.ink : C.letters, { weight: 800, room: 26 });
    write(c, room.name, 30 + (w - 30) / 2, h / 2, 11.5, C.ink, { weight: 800, room: w - 38 });
  };
}

function bayNumber(bay: number): Paint {
  return (c, w, h) => {
    rect(c, C.paper, 0, 0, w, h);
    disc(c, C.lines.red, w / 2, h / 2, h * 0.42);
    write(c, String(bay), w / 2, h / 2, h * 0.6, C.letters, { weight: 800 });
  };
}

/** The screen in the lobby: whose turn it is, and where they are to go. */
function queue(c: CanvasRenderingContext2D, w: number, h: number) {
  rect(c, C.screen, 0, 0, w, h);
  rect(c, C.lines.teal, 0, 0, w, 22);
  write(c, 'ЕЛЕКТРОННА ЧЕРГА', 8, 11, 12, C.letters, { align: 'left', weight: 800 });
  write(c, '14:20', w - 8, 11, 12, C.letters, { align: 'right' });
  const waiting: [ticket: string, room: HospitalRoomName][] = [['А 104', 'office'], ['Л 037', 'laboratory'], ['К 012', 'ct'], ['М 058', 'procedures']];
  waiting.forEach(([ticket, name], i) => {
    const { number, name: called, line } = ROOMS[name]!;
    const y = 22 + ((h - 22) / waiting.length) * (i + 0.5);
    // The one called last, at the top, stands out.
    if (i === 0) rect(c, C.called, 0, 22, w, (h - 22) / waiting.length);
    rect(c, C.lines[line], 0, y - 9, 3, 18);
    write(c, ticket, 9, y, 15, i === 0 ? C.moon : C.letters, { align: 'left', weight: 800 });
    arrow(c, C.faint, 76, y, 5, 'right');
    write(c, number, 90, y, 15, i === 0 ? C.moon : C.letters, { align: 'left', weight: 800 });
    write(c, called, 124, y, 10.5, C.faint, { align: 'left', weight: 600, room: w - 130 });
  });
}

/** The cafe's board: its name with a cup, what there is. */
function menu(c: CanvasRenderingContext2D, w: number, h: number) {
  rect(c, C.slate, 0, 0, w, h);
  // A cup, steam over it.
  c.fillStyle = C.paper;
  c.beginPath();
  c.roundRect(16, 30, 24, 22, [2, 2, 9, 9]);
  c.fill();
  c.strokeStyle = C.paper;
  c.lineWidth = 3;
  c.beginPath();
  c.arc(41, 38, 5.5, -Math.PI / 2, Math.PI / 2);
  c.stroke();
  for (const x of [22, 28, 34]) stroke(c, C.faint, 1.6, [[x, 26], [x + 2.5, 21], [x - 0.5, 16], [x + 2, 11]]);
  write(c, 'КАФЕ', 60, 22, 17, C.moon, { align: 'left', weight: 800 });
  write(c, '«ПУЛЬС»', 60, 46, 19, C.letters, { align: 'left', weight: 800 });
  rect(c, C.faint, 160, 10, 0.8, h - 20);
  const menus = [['кава', 'чай з лимоном', 'какао'], ['сирники', 'круасани', 'сендвічі']];
  menus.forEach((dishes, column) =>
    dishes.forEach((dish, i) => {
      const [x, y] = [174 + column * 84, 16 + i * 19];
      disc(c, C.lines.teal, x, y, 2);
      write(c, dish, x + 6, y, 11.5, C.letters, { align: 'left', weight: 600, room: 72 });
    }),
  );
}

// --- The plans ---

/** What the rooms with no plate are on the plans: ways through, and the rest. */
const WAYS = new Set<HospitalRoomName>([
  'lobby', 'north-corridor', 'south-corridor', 'west-corridor', 'crossing', 'emergency-hall', 'gallery', 'upper-north-corridor', 'upper-south-corridor', 'upper-west-corridor',
]);

/**
 * The plan of `storey` as one facing `up` sees it, its middle block's middle at (x, y), `scale` centimetres to the metre:
 * the rooms with their numbers, in their lines' colours, the ways through between them. Gives where a world point is on it.
 */
function plan(c: CanvasRenderingContext2D, { origin, rooms, doorways }: Hospital, storey: HospitalStorey, up: Facing, x: number, y: number, scale: number) {
  const at = (px: number, pz: number): [number, number] => {
    const [dx, dz] = [(px - origin.x) * scale, (pz - origin.z) * scale];
    return ({ north: [x + dx, y + dz], south: [x - dx, y - dz], west: [x - dz, y + dx], east: [x + dz, y - dx] } as Record<Facing, [number, number]>)[up];
  };
  const fill = (colour: string, { center, halfExtents }: Hospital['rooms'][number]['box'], more = 0) => {
    const [x0, y0] = at(center.x - halfExtents.x - more, center.z - halfExtents.z - more);
    const [x1, y1] = at(center.x + halfExtents.x + more, center.z + halfExtents.z + more);
    rect(c, colour, Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
  };
  const here = rooms.filter((room) => room.storey === storey);
  for (const { box } of here) fill(C.ink, box, 0.5);
  for (const { name, box } of here) fill(WAYS.has(name) ? C.floor : ROOMS[name] ? C.lines[ROOMS[name].line] : C.faint, box);
  for (const doorway of doorways) if (doorway.storey === storey) fill(C.floor, doorway.box, 0.05);
  // The numbers last, over everything.
  for (const { name, box } of here) {
    const room = ROOMS[name];
    if (!room) continue;
    const [nx, ny] = at(box.center.x, box.center.z);
    const across = 2 * (up === 'north' || up === 'south' ? box.halfExtents.x : box.halfExtents.z) * scale;
    write(c, room.number, nx, ny, Math.min(2.6 * scale, across * 0.42), room.line === 'yellow' ? C.ink : C.letters, { weight: 800, room: across * 0.9 });
  }
  return at;
}

/** The board in the lobby: the plans of both storeys as one sees them facing the board, where one is, what the numbers mean. */
function directory(c: CanvasRenderingContext2D, w: number, h: number, hospital: Hospital, here: { x: number; z: number }) {
  rect(c, C.paper, 0, 0, w, h);
  rect(c, C.board, 0, 0, w, 19);
  cross(c, C.letters, 11, 9.5, 5);
  write(c, 'ПЛАН ЛІКАРНІ', 21, 9.5, 9, C.letters, { align: 'left', weight: 800 });
  const scale = 1.72;
  const [left, right, middle] = [w * 0.255, w * 0.755, 66];
  write(c, '1 ПОВЕРХ', left, 25, 5, C.ink, { weight: 800 });
  write(c, '2 ПОВЕРХ', right, 25, 5, C.ink, { weight: 800 });
  // The emergency hall, south of the middle block, is to the left: the ground floor's plan a little to the right of it.
  const at = plan(c, hospital, 0, 'west', left + 5.2, middle, scale);
  plan(c, hospital, 1, 'west', right, middle, scale);
  const [hx, hy] = at(here.x, here.z);
  disc(c, C.letters, hx, hy, 2.4);
  disc(c, C.lines.red, hx, hy, 1.8);
  // What the numbers mean, a column for each storey.
  for (const storey of [0, 1] as const) {
    const listed = hospital.rooms.filter((room) => room.storey === storey && ROOMS[room.name]);
    listed.forEach(({ name }, i) => {
      const { number, name: called, line } = ROOMS[name]!;
      const [x, y] = [storey === 0 ? 6 : w / 2 + 4, 109 + i * 4.75];
      rounded(c, C.lines[line], x, y - 2, 9, 4, 0.8);
      write(c, number, x + 4.5, y, 3.1, line === 'yellow' ? C.ink : C.letters, { weight: 800 });
      write(c, called, x + 11, y, 3.3, C.ink, { align: 'left', weight: 600, room: w / 2 - 20 });
    });
  }
  disc(c, C.lines.red, 10.5, 147, 1.6);
  write(c, 'ВИ ТУТ', 17, 147, 3.3, C.ink, { align: 'left', weight: 800 });
}

/** The way out of the ground floor: its plan as one sees it facing the poster, arrows along the corridors to the exits. */
function evacuationPlan(c: CanvasRenderingContext2D, w: number, h: number, hospital: Hospital, here: { x: number; z: number }) {
  rect(c, C.letters, 0, 0, w, h);
  rect(c, C.exit, 0, 0, w, 15);
  write(c, 'ПЛАН ЕВАКУАЦІЇ', w / 2, 7.5, 7, C.letters, { weight: 800, room: w - 8 });
  const at = plan(c, hospital, 0, EVACUATION.facing === 'north' ? 'south' : 'north', w / 2, 46, 1.6);
  // Along the corridors to the lobby and out, or through the hall of the emergency department.
  const { origin, main, emergency } = hospital;
  const from = (x: number, z: number) => at(origin.x + x, origin.z + z);
  const routes = [
    [from(-18, 3.1), from(8, 3.1), from(14, 1), at(main.at.x - 2, main.at.z)],
    [from(-18, -3.1), from(8, -3.1), from(14, -1)],
    [from(-13, 14.8), from(-2, 14.8), at(emergency.at.x, emergency.at.z - 1)],
    [from(12, 14.8), from(2, 14.8)],
  ];
  for (const route of routes) stroke(c, C.exit, 1.1, route);
  for (const [x, y, to] of [[...at(main.at.x + 1.6, main.at.z), 'left'], [...at(emergency.at.x, emergency.at.z + 1.6), 'up']] as const) arrow(c, C.exit, x, y, 3, to);
  const [hx, hy] = at(here.x, here.z);
  disc(c, C.lines.red, hx, hy, 1.7);
  disc(c, C.lines.red, 8, 72, 1.7);
  write(c, 'ви тут', 12, 72, 4.2, C.ink, { align: 'left', weight: 600 });
  stroke(c, C.exit, 1.1, [[32, 72], [40, 72]]);
  write(c, 'шлях до виходу', 43, 72, 4.2, C.ink, { align: 'left', weight: 600, room: 26 });
  rounded(c, C.lines.red, 5, 79, w - 10, 15, 2);
  write(c, 'ПОЖЕЖА — 101', w / 2, 86.5, 7.4, C.letters, { weight: 800, room: w - 16 });
}

// --- The posters ---

/** A poster: its `title` across the top, a `line` under its picture, on a ground from one colour to another. */
function poster(title: string, line: string, colours: [string, string], ink: string, picture: Paint): Paint {
  return (c, w, h) => {
    ground(c, w, h, colours);
    picture(c, w, h);
    write(c, title, w / 2, 12, 9.6, ink, { weight: 800, room: w - 8 });
    write(c, line, w / 2, h - 8, 4.8, ink, { weight: 600, room: w - 8 });
  };
}

/** A heart, its beat running across it. */
function heartbeat(c: CanvasRenderingContext2D, w: number, h: number) {
  const [x, y] = [w / 2, h * 0.53];
  heart(c, C.lines.red, x, y, 23);
  stroke(c, C.letters, 2.2, [[4, y], [x - 14, y], [x - 10, y - 5], [x - 6, y + 3], [x - 1, y - 15], [x + 5, y + 12], [x + 9, y - 4], [x + 12, y], [w - 4, y]]);
}

/** A drop of blood with a heart in it. */
function bloodDrop(c: CanvasRenderingContext2D, w: number, h: number) {
  const [x, y, r] = [w / 2, h * 0.58, 19];
  c.fillStyle = C.lines.red;
  c.beginPath();
  c.moveTo(x, y - r * 2);
  c.bezierCurveTo(x + r * 0.5, y - r * 1.1, x + r, y - r * 0.6, x + r, y);
  c.arc(x, y, r, 0, Math.PI);
  c.bezierCurveTo(x - r, y - r * 0.6, x - r * 0.5, y - r * 1.1, x, y - r * 2);
  c.fill();
  heart(c, C.letters, x, y + 1, 8.5);
  stroke(c, 'rgb(255 255 255 / 0.5)', 2, [[x - 13, y - 2], [x - 12, y - 9], [x - 8, y - 17]]);
}

/** Letters, smaller from row to row, to test one's eyes by. */
function eyeChart(c: CanvasRenderingContext2D, w: number, h: number) {
  rect(c, C.letters, 0, 0, w, h);
  let y = 13;
  for (const [row, size] of [['Ш Б', 17], ['М Н К', 12.5], ['І М Б Ш', 9.5], ['Б Н К М І', 7.2], ['Н Ш М І К Б', 5.4], ['Ш І Н Б К М', 4], ['К Н Ш М Б І', 3]] as const) {
    write(c, row, w / 2, y, size, C.ink, { weight: 700 });
    y += size * 0.62 + 6.6;
  }
  rect(c, C.lines.red, 10, h - 16, w - 20, 0.9);
  rect(c, C.lines.green, 10, h - 13.6, w - 20, 0.9);
  write(c, 'ПЕРЕВІР ЗІР · КАБ. 104', w / 2, h - 7, 4.4, C.ink, { weight: 700, room: w - 10 });
}

/** A glass of water, bubbles in it, a slice of lemon on its rim. */
function glassOfWater(c: CanvasRenderingContext2D, w: number, h: number) {
  const x = w / 2;
  const shape = (top: number, wide: number) => {
    c.beginPath();
    c.moveTo(x - wide, top);
    c.lineTo(x + wide, top);
    c.lineTo(x + 12, h * 0.8);
    c.lineTo(x - 12, h * 0.8);
    c.closePath();
  };
  disc(c, '#ffd23f', x + 16, h * 0.3, 8);
  disc(c, '#fff3b0', x + 16, h * 0.3, 6.4);
  c.fillStyle = 'rgb(255 255 255 / 0.55)';
  shape(h * 0.3, 17);
  c.fill();
  c.fillStyle = '#2f9fd6';
  shape(h * 0.42, 15.8);
  c.fill();
  for (const [dx, dy, r] of [[-7, 12, 1.6], [5, 20, 2.2], [-2, 28, 1.3], [8, 8, 1.4], [-9, 24, 1.1]] as const) disc(c, 'rgb(255 255 255 / 0.65)', x + dx, h * 0.42 + dy, r);
  c.strokeStyle = C.letters;
  c.lineWidth = 1.6;
  shape(h * 0.3, 17);
  c.stroke();
}

/** A hand, soap bubbles round it. */
function washedHand(c: CanvasRenderingContext2D, w: number, h: number) {
  const [x, y] = [w / 2 - 2, h * 0.58];
  rounded(c, C.skin, x - 12, y - 4, 24, 25, 8);
  for (const [dx, long] of [[-12, 18], [-5.8, 23], [0.4, 22], [6.6, 16]] as const) rounded(c, C.skin, x + dx, y - long, 5.4, long + 9, 2.7);
  c.save();
  c.translate(x + 9, y + 13);
  c.rotate(0.85);
  rounded(c, C.skin, -2.9, -20, 5.8, 23, 2.9);
  c.restore();
  for (const [dx, dy, r] of [[-20, 10, 6], [-14, 19, 4], [-24, 0, 3], [17, 17, 6.5], [25, 8, 3.6], [8, 23, 5], [-4, 22, 5.5], [-17, -14, 2.6], [22, -14, 4.2], [14, -24, 2.4]] as const) {
    disc(c, 'rgb(255 255 255 / 0.78)', x + dx, y + dy, r);
    disc(c, 'rgb(47 179 171 / 0.35)', x + dx, y + dy, r * 0.72);
    disc(c, C.letters, x + dx - r * 0.3, y + dy - r * 0.35, r * 0.2);
  }
}

/** A cigarette struck out. */
function noSmoking(c: CanvasRenderingContext2D, w: number, h: number) {
  const [x, y] = [w / 2, h * 0.54];
  disc(c, C.letters, x, y, 27);
  rect(c, C.ink, x - 17, y - 3, 26, 6);
  rect(c, '#f28a2e', x + 9, y - 3, 8, 6);
  stroke(c, C.faint, 2.2, [[x - 18, y - 7], [x - 15, y - 12], [x - 19, y - 16], [x - 15, y - 20]]);
  c.strokeStyle = C.lines.red;
  c.lineWidth = 5.4;
  c.beginPath();
  c.arc(x, y, 25, 0, Math.PI * 2);
  c.stroke();
  stroke(c, C.lines.red, 5.4, [[x - 17.5, y - 17.5], [x + 17.5, y + 17.5]]);
}

/** What to do first when someone falls ill, step by step. */
function firstAid(c: CanvasRenderingContext2D, w: number, h: number) {
  rect(c, C.letters, 0, 0, w, h);
  rect(c, C.lines.red, 0, 0, w, 20);
  cross(c, C.letters, 11, 10, 6);
  write(c, 'ПЕРША ДОПОМОГА', 20, 10, 6.4, C.letters, { align: 'left', weight: 800, room: w - 24 });
  const steps = [
    ['yellow', 'Чи безпечно довкола?'],
    ['blue', 'Чи дихає людина?'],
    ['red', 'Телефонуйте 103'],
    ['green', '30 натискань, 2 вдихи'],
  ] as const;
  steps.forEach(([line, text], i) => {
    const y = 32 + i * 15.5;
    disc(c, C.lines[line], 12, y, 6);
    write(c, String(i + 1), 12, y, 8, line === 'yellow' ? C.ink : C.letters, { weight: 800 });
    write(c, text, 22, y, 4.9, C.ink, { align: 'left', weight: 700, room: w - 26 });
  });
  write(c, 'не залишайте людину саму', w / 2, h - 6, 4, C.lines.teal, { weight: 700, room: w - 8 });
}

/** A shield with a cross on it, a syringe across its foot. */
function shield(c: CanvasRenderingContext2D, w: number, h: number) {
  const [x, y] = [w / 2, h * 0.52];
  const outline = (r: number) => {
    c.beginPath();
    c.moveTo(x, y - r * 1.1);
    c.quadraticCurveTo(x + r * 0.5, y - r * 0.75, x + r, y - r * 0.75);
    c.quadraticCurveTo(x + r * 1.05, y + r * 0.65, x, y + r * 1.2);
    c.quadraticCurveTo(x - r * 1.05, y + r * 0.65, x - r, y - r * 0.75);
    c.quadraticCurveTo(x - r * 0.5, y - r * 0.75, x, y - r * 1.1);
    c.fill();
  };
  c.fillStyle = C.letters;
  outline(26);
  c.fillStyle = C.lines.blue;
  outline(23);
  cross(c, C.letters, x, y - 3, 11);
  c.save();
  c.translate(x + 2, y + 21);
  c.rotate(-0.35);
  rounded(c, C.letters, -16, -4, 26, 8, 1.5);
  rect(c, C.lines.teal, -4, -3, 13, 6);
  rect(c, C.ink, 10, -0.5, 13, 1);
  rect(c, C.ink, -22, -0.9, 6, 1.8);
  rect(c, C.ink, -23.5, -4, 2, 8);
  c.restore();
}

function moonAndStars(c: CanvasRenderingContext2D, w: number, h: number) {
  const [x, y] = [w / 2 - 3, h * 0.5];
  // The moon: a disc with another, of the night's colour, over a side of it.
  disc(c, C.moon, x, y, 18);
  disc(c, '#262f67', x + 9, y - 6, 15.5);
  for (const [dx, dy, r] of [[22, -17, 1.4], [29, 2, 1], [-26, -18, 1.2], [-28, 14, 1], [16, 21, 1.3], [5, -24, 0.9], [26, 17, 0.8]] as const) disc(c, C.letters, x + dx, y + dy, r);
  write(c, 'z', x + 11, y - 2, 8, C.letters);
  write(c, 'z', x + 17, y - 8, 6, C.letters);
  write(c, 'z', x + 22, y - 12.5, 4.5, C.letters);
}

/** A bear with a stethoscope. */
function bearDoctor(c: CanvasRenderingContext2D, w: number, h: number) {
  const [x, y] = [w / 2, h * 0.45];
  // The coat, the ears, the head, the face.
  c.fillStyle = C.letters;
  c.beginPath();
  c.roundRect(x - 20, y + 16, 40, 30, [14, 14, 0, 0]);
  c.fill();
  for (const side of [-1, 1]) {
    disc(c, C.bear, x + side * 14, y - 13, 7);
    disc(c, C.bearFace, x + side * 14, y - 13, 3.8);
  }
  disc(c, C.bear, x, y + 2, 19);
  disc(c, C.bearFace, x, y + 9, 9);
  disc(c, C.ink, x, y + 5.5, 2.8);
  for (const side of [-1, 1]) disc(c, C.ink, x + side * 7, y - 3, 2);
  c.strokeStyle = C.ink;
  c.lineWidth = 1.3;
  c.beginPath();
  c.arc(x, y + 8.5, 4.5, 0.25, Math.PI - 0.25);
  c.stroke();
  c.strokeStyle = C.lines.teal;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x - 10, y + 18);
  c.bezierCurveTo(x - 10, y + 34, x + 8, y + 34, x + 8, y + 24);
  c.moveTo(x + 10, y + 18);
  c.lineTo(x + 8, y + 24);
  c.stroke();
  disc(c, C.lines.teal, x - 1, y + 33, 3.2);
  cross(c, C.lines.red, x + 13, y + 33, 3);
}

/** The sun over the sea, a palm, footprints along the sand. */
function walkByTheSea(c: CanvasRenderingContext2D, w: number, h: number) {
  disc(c, '#fff2c2', w * 0.64, h * 0.42, 12);
  rect(c, '#2a8fb8', 0, h * 0.46, w, h * 0.16);
  for (const [x, y, long] of [[40, 0.5, 14], [44, 0.54, 9], [8, 0.55, 10], [52, 0.585, 12]] as const) rect(c, 'rgb(255 255 255 / 0.5)', x, h * y, long, 0.8);
  rect(c, '#f6dca6', 0, h * 0.62, w, h * 0.38);
  stroke(c, '#7a4a2c', 2.6, [[12, h * 0.72], [14, h * 0.55], [18, h * 0.36]]);
  for (const [dx, dy] of [[13, -5], [14, 4], [7, 10], [-11, -5], [-12, 4], [-6, 10], [2, -11]] as const) {
    c.strokeStyle = '#1f7a4d';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(18, h * 0.36);
    c.quadraticCurveTo(18 + dx * 0.6, h * 0.36 + dy * 0.5 - 4, 18 + dx, h * 0.36 + dy);
    c.stroke();
  }
  for (let i = 0; i < 6; i++) {
    c.fillStyle = '#c9975a';
    c.save();
    c.translate(22 + i * 7.6, h * 0.83 - i * 2.4 + (i % 2) * 4.4);
    c.rotate(1.2);
    c.beginPath();
    c.ellipse(0, 0, 1.5, 3, 0, 0, Math.PI * 2);
    c.ellipse(0, -4, 1.3, 1.5, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
}

// --- The televisions, and the board out on the plaza ---

/** The sun going down into the sea. */
function seaChannel(c: CanvasRenderingContext2D, w: number, h: number) {
  ground(c, w, h * 0.62, ['#3a2a78', '#ff8f6b']);
  disc(c, '#ffe28a', w * 0.6, h * 0.5, 11);
  ground(c, w, 0, ['#1c4f83', '#1c4f83']);
  const sea = c.createLinearGradient(0, h * 0.62, 0, h);
  sea.addColorStop(0, '#d9697a');
  sea.addColorStop(1, '#1c3f7a');
  c.fillStyle = sea;
  c.fillRect(0, h * 0.62, w, h * 0.38);
  for (let i = 0; i < 9; i++) rect(c, 'rgb(255 230 160 / 0.7)', w * 0.6 - 10 + (i % 3) * 2 + i * 0.5, h * 0.65 + i * 2.6, 20 - i * 1.6, 0.8);
  stroke(c, '#120f2c', 2, [[20, h], [22, h * 0.6], [28, h * 0.32]]);
  for (const [dx, dy] of [[14, -4], [14, 5], [6, 10], [-12, -4], [-12, 5], [-5, 10], [1, -10]] as const) stroke(c, '#120f2c', 1.8, [[28, h * 0.32], [28 + dx * 0.55, h * 0.32 + dy * 0.4 - 2.5], [28 + dx, h * 0.32 + dy]]);
  rounded(c, 'rgb(0 0 0 / 0.35)', w - 27, 4, 23, 7, 1.5);
  write(c, 'CORAL TV', w - 15.5, 7.5, 4, C.letters);
}

/** The news: someone at a desk before the skyline, the headline and the weather under them. */
function newsChannel(c: CanvasRenderingContext2D, w: number, h: number) {
  ground(c, w, h, ['#12356b', '#2c7fb8']);
  for (const [x, wide, tall] of [[4, 9, 22], [14, 7, 34], [22, 10, 27], [80, 8, 30], [89, 11, 40], [101, 8, 24], [110, 9, 33]] as const) {
    rect(c, '#0c2450', x, 50 - tall, wide, tall);
    for (let i = 0; i < tall - 4; i += 4) rect(c, '#ffd98a', x + 1.8 + ((i / 4) % 2) * (wide * 0.4), 52 - tall + i, 1.4, 1.4);
  }
  // The shoulders, the neck, the head, the hair.
  rounded(c, '#7a1f3c', w / 2 - 16, 33, 32, 24, 9);
  rect(c, C.skin, w / 2 - 3, 26, 6, 9);
  disc(c, '#3a2417', w / 2, 17.5, 9.4);
  disc(c, C.skin, w / 2, 20, 7.6);
  rect(c, '#e9eef2', 24, 46, w - 48, 8);
  rect(c, C.lines.red, 0, 53, w, 8);
  write(c, 'НОВИНИ КОРАЛОВОЇ ЗАТОКИ', 4, 57, 5.2, C.letters, { align: 'left', weight: 800, room: w - 8 });
  rect(c, '#081a38', 0, 61, w, h - 61);
  write(c, 'завтра сонячно, +29°, море спокійне', 4, 64.5, 4.2, C.moon, { align: 'left', weight: 600, room: w - 8 });
}

/** The front of the board out on the plaza: the Hospital's name, and the ways in as one sees them from the street. */
function totemFront(c: CanvasRenderingContext2D, w: number, h: number) {
  rect(c, C.board, 0, 0, w, h);
  disc(c, C.letters, w / 2, 42, 29);
  cross(c, C.lines.red, w / 2, 42, 20);
  write(c, 'ЛІКАРНЯ', w / 2, 92, 21, C.letters, { weight: 800, room: w - 12 });
  write(c, 'CORAL HEIGHTS', w / 2, 111, 9.5, C.faint, { weight: 600, room: w - 12 });
  const sign = (y: number, colour: string, to: 'up' | 'left', lines: string[]) => {
    rounded(c, colour, 6, y, w - 12, 36, 3);
    arrow(c, C.letters, 23, y + 18, 10.5, to);
    lines.forEach((line, i) => write(c, line, 41, y + 18 + (i - (lines.length - 1) / 2) * 13, 10, C.letters, { align: 'left', weight: 800, room: w - 50 }));
  };
  sign(130, C.lines.teal, 'up', ['ГОЛОВНИЙ', 'ВХІД']);
  sign(171, C.lines.red, 'left', ['ПРИЙМАЛЬНЕ', 'ВІДДІЛЕННЯ']);
  write(c, 'ЦІЛОДОБОВО · 103', w / 2, 230, 10, C.letters, { weight: 800, room: w - 12 });
}

/** Its back, as one sees it going out. */
function totemBack(c: CanvasRenderingContext2D, w: number, h: number) {
  rect(c, C.board, 0, 0, w, h);
  heart(c, C.lines.red, w / 2, 76, 30);
  stroke(c, C.letters, 3, [[10, 74], [w / 2 - 18, 74], [w / 2 - 12, 66], [w / 2 - 6, 80], [w / 2, 54], [w / 2 + 8, 92], [w / 2 + 14, 68], [w / 2 + 18, 74], [w - 10, 74]]);
  write(c, 'БЕРЕЖІТЬ', w / 2, 138, 18, C.letters, { weight: 800, room: w - 14 });
  write(c, 'СЕБЕ', w / 2, 161, 18, C.letters, { weight: 800, room: w - 14 });
  write(c, 'швидка допомога', w / 2, 197, 9, C.faint, { weight: 600, room: w - 14 });
  write(c, '103', w / 2, 218, 24, C.letters, { weight: 800 });
}
