import * as THREE from 'three';
import type { Facing } from '../../game/district';
import type { PoliceStation, PoliceStationPropKind, PoliceStationRoomName, PoliceStationStorey } from '../../game/policeStation';
import { PALETTE } from './palette';
import { arrow, disc, exitSign, ground, onBoard, OUT, rect, rounded, signMeshes, stroke, write, type Board, type Paint, type Sign } from './signCanvas';

const C = PALETTE.policeStation.signs;

/** The rooms with a plate over the door: the number and the name on it. */
const ROOMS: Partial<Record<PoliceStationRoomName, { number: string; name: string }>> = {
  'duty-room': { number: '101', name: 'ЧЕРГОВА ЧАСТИНА' },
  statements: { number: '102', name: 'ПРИЙОМ ЗАЯВ' },
  cells: { number: '103', name: 'ІЗОЛЯТОР' },
  interrogation: { number: '104', name: 'КІМНАТА ДОПИТІВ' },
  observation: { number: '105', name: 'СПОСТЕРЕЖЕННЯ' },
  armoury: { number: '106', name: 'ЗБРОЙОВА КІМНАТА' },
  wc: { number: 'WC', name: 'ТУАЛЕТ' },
  detectives: { number: '201', name: 'СЛІДЧИЙ ВІДДІЛ' },
  chief: { number: '202', name: 'НАЧАЛЬНИК ВІДДІЛУ' },
  briefing: { number: '203', name: 'ЗАЛ ІНСТРУКТАЖУ' },
  lockers: { number: '204', name: 'РОЗДЯГАЛЬНЯ' },
  'break-room': { number: '205', name: 'КІМНАТА ВІДПОЧИНКУ' },
  evidence: { number: '206', name: 'РЕЧОВІ ДОКАЗИ' },
};

/** The boards lit from inside (parts of tools/forma/police-station.forma): the duty room's over its glass, the way on from the lobby, the exits. */
const LIT_BOARDS: Board[] = [
  ['board_duty', 'west', banner('ЧЕРГОВА ЧАСТИНА')],
  ['board_way_lobby', 'north', way('СЛУЖБОВІ ПРИМІЩЕННЯ', 'ізолятор · допити · сходи на 2 поверх')],
  ['board_exit_main', 'south', exit('ВИХІД', 'down')],
  ['board_exit_corridor', 'south', exit('ВИХІД', 'up')],
  ['board_exit_stairs', 'north', exit('СХОДИ', 'up')],
  ['board_exit_hall', 'north', exit('ВИХІД', 'up')],
  ['board_exit_stairs_up', 'north', exit('СХОДИ', 'down')],
];

/** The detectives' office has two doors, a plate over each. */
const DETECTIVES = plate('detectives');
/** The plates over the rooms' doors: painted, not lit. */
const PLATES: Board[] = [
  ['board_duty_room', 'south', plate('duty-room')],
  ['board_statements', 'east', plate('statements')],
  ['board_cells', 'north', plate('cells')],
  ['board_interrogation', 'north', plate('interrogation')],
  ['board_observation', 'north', plate('observation')],
  ['board_armoury', 'north', plate('armoury')],
  ['board_wc', 'north', plate('wc')],
  ['board_detectives', 'east', DETECTIVES],
  ['board_detectives_back', 'south', DETECTIVES],
  ['board_chief', 'west', plate('chief')],
  ['board_briefing', 'north', plate('briefing')],
  ['board_lockers', 'north', plate('lockers')],
  ['board_break_room', 'north', plate('break-room')],
  ['board_evidence', 'north', plate('evidence')],
];

/** The posters along the corridors, on paper. */
const POSTERS: Board[] = [
  ['poster_1', 'south', callUs],
  ['poster_2', 'south', scammers],
  ['poster_3', 'south', seatBelt],
  ['poster_4', 'north', lockYourCar],
  ['poster_5', 'north', joinUs],
  ['poster_6', 'north', soberDriving],
  ['poster_7', 'south', motto],
  ['poster_8', 'south', gunSafety],
  ['poster_9', 'north', noBribes],
  ['poster_10', 'north', dutyRoster],
  ['poster_11', 'north', callUs],
];
/** The plans of the way out, one on each storey's corridor: which board, which storey; one reads them facing south. */
const PLANS: [part: string, storey: PoliceStationStorey][] = [
  ['plan_0', 0],
  ['plan_1', 1],
];

/**
 * The faces of the furnishings that are drawn on (see tools/forma/police-station-props.forma), in metres: how wide and
 * high, how high over the floor their foot is, how far out from the furnishing's middle.
 */
const FACES = {
  'wanted-board': { width: 1.5, height: 1.1, foot: 0.9, out: 0.012 },
  'notice-board': { width: 1.1, height: 0.8, foot: 1.1, out: 0.012 },
  'case-board': { width: 2.3, height: 1.25, foot: 0.85, out: 0.012 },
  'honour-board': { width: 1.9, height: 1.3, foot: 0.8, out: 0.012 },
  'projector-screen': { width: 2.2, height: 1.32, foot: 1.06, out: 0 },
  'monitor-wall': { width: 2.3, height: 1.2, foot: 0.92, out: -0.002 },
  television: { width: 1.22, height: 0.68, foot: 1.47, out: 0.035 },
} satisfies Partial<Record<PoliceStationPropKind, { width: number; height: number; foot: number; out: number }>>;

/** How finely each sort of sign is painted (pixels to the centimetre). */
const FINE = { board: 2.4, plate: 2.2, poster: 2.6, face: 3.4 };

/**
 * What is written and drawn about the Police Station: on its boards, over its doors, on its posters and plans (the
 * parts of its model, each in the world where `partBox` has it); on its furnishings: the boards of the wanted, of
 * notices, of the case, of honour, the briefing's slide, the cameras' screens, the television. All of it on one canvas,
 * in two meshes: `lit` what is lit from inside (or projected, or a screen), `paper` what is not.
 */
export function createPoliceStationSigns(station: PoliceStation, partBox: (part: string) => THREE.Box3) {
  const onProps = (kind: keyof typeof FACES, paint: Paint) =>
    station.props.filter((prop) => prop.kind === kind).map(({ box: { center, halfExtents }, facing }): Sign => {
      const { width, height, foot, out } = FACES[kind];
      const at = new THREE.Vector3(center.x + OUT[facing].x * out, center.y - halfExtents.y + foot + height / 2, center.z + OUT[facing].z * out);
      return { at, facing, width, height, paint, fine: FINE.face };
    });
  const plans = PLANS.map(([part, storey]) => {
    const sign: Sign = onBoard(partBox, FINE.poster)([part, 'north', (c, w, h) => evacuationPlan(c, w, h, station, storey, sign.at)]);
    return sign;
  });
  const lit = [
    ...LIT_BOARDS.map(onBoard(partBox, FINE.board)),
    ...onProps('monitor-wall', cameras),
    ...onProps('projector-screen', slide),
    ...onProps('television', news),
  ];
  const paper = [
    ...PLATES.map(onBoard(partBox, FINE.plate)),
    ...POSTERS.map(onBoard(partBox, FINE.poster)),
    ...plans,
    ...onProps('wanted-board', wanted),
    ...onProps('notice-board', notices),
    ...onProps('case-board', caseBoard),
    ...onProps('honour-board', honours),
  ];
  return signMeshes(lit, paper, C.board);
}

// --- Drawing, in centimetres ---

/** A star of five points, `r` from its middle to them. */
function star(c: CanvasRenderingContext2D, colour: string, x: number, y: number, r: number) {
  c.fillStyle = colour;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const [d, a] = [i % 2 ? r * 0.4 : r, -Math.PI / 2 + (i * Math.PI) / 5];
    c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  c.closePath();
  c.fill();
}

/** The police's badge: a gold shield, a star on it; `s` from its middle to its top. */
function badge(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.fillStyle = C.gold;
  c.beginPath();
  c.moveTo(x, y - s);
  c.lineTo(x + s * 0.8, y - s * 0.65);
  c.quadraticCurveTo(x + s * 0.8, y + s * 0.5, x, y + s);
  c.quadraticCurveTo(x - s * 0.8, y + s * 0.5, x - s * 0.8, y - s * 0.65);
  c.closePath();
  c.fill();
  star(c, C.blue, x, y - s * 0.05, s * 0.45);
}

/** Somebody's head and shoulders, `s` high, their foot on y. */
function bust(c: CanvasRenderingContext2D, colour: string, x: number, y: number, s: number) {
  disc(c, colour, x, y - s * 0.66, s * 0.24);
  rect(c, colour, x - s * 0.09, y - s * 0.46, s * 0.18, s * 0.14);
  c.fillStyle = colour;
  c.beginPath();
  c.ellipse(x, y, s * 0.42, s * 0.36, 0, Math.PI, 0);
  c.fill();
}

/** A pin, red, with a glint. */
function pin(c: CanvasRenderingContext2D, x: number, y: number, r = 1.1) {
  disc(c, C.red, x, y, r);
  disc(c, 'rgb(255 255 255 / 0.6)', x - r * 0.3, y - r * 0.3, r * 0.3);
}

/** Lines of writing too small to read: `rows` of them from (x, y) down, `w` long, the last shorter. */
function scribble(c: CanvasRenderingContext2D, colour: string, x: number, y: number, w: number, rows: number, gap: number, thick = gap * 0.32) {
  for (let i = 0; i < rows; i++) rect(c, colour, x, y + i * gap, i === rows - 1 ? w * 0.6 : w * (0.86 + 0.14 * ((i * 7) % 3) / 2), thick);
}

/** A sheet pinned on a board, its shadow under it, a little turned. */
function sheet(c: CanvasRenderingContext2D, colour: string, x: number, y: number, w: number, h: number, turn: number, contents?: (c: CanvasRenderingContext2D) => void) {
  c.save();
  c.translate(x + w / 2, y + h / 2);
  c.rotate((turn * Math.PI) / 180);
  rect(c, 'rgb(0 0 0 / 0.25)', -w / 2 + 0.6, -h / 2 + 0.8, w, h);
  rect(c, colour, -w / 2, -h / 2, w, h);
  c.translate(-w / 2, -h / 2);
  contents?.(c);
  pin(c, w / 2, 2);
  c.restore();
}

// --- The boards ---

/** The duty room's board: the badge, its words. */
function banner(text: string): Paint {
  return (c, w, h) => {
    rect(c, C.board, 0, 0, w, h);
    rect(c, C.blue, 0, h - 3, w, 3);
    badge(c, h * 0.62, h * 0.46, h * 0.34);
    write(c, text, (w + h * 1.2) / 2, h * 0.46, h * 0.46, C.letters, { weight: 800, room: w - h * 1.4 - 10 });
  };
}

/** Which way to go: an arrow on ahead, where to, and under it, smaller, what is there. */
function way(text: string, more: string): Paint {
  return (c, w, h) => {
    rect(c, C.board, 0, 0, w, h);
    rect(c, C.blue, 0, 0, h, h);
    arrow(c, C.letters, h / 2, h / 2, h * 0.3, 'up');
    const room = w - h - 12;
    write(c, text, h + 6, h * 0.36, h * 0.36, C.letters, { align: 'left', weight: 800, room });
    write(c, more, h + 6, h * 0.74, h * 0.23, C.faint, { align: 'left', weight: 600, room });
  };
}

function exit(text: string, to: 'up' | 'down'): Paint {
  return exitSign(text, to, C.exit, C.letters);
}

/** A room's plate: its number on police blue, its name. */
function plate(name: PoliceStationRoomName): Paint {
  const { number, name: called } = ROOMS[name]!;
  return (c, w, h) => {
    rect(c, C.paper, 0, 0, w, h);
    rect(c, C.blue, 0, 0, 30, h);
    write(c, number, 15, h / 2, 12, C.letters, { weight: 800, room: 26 });
    write(c, called, 30 + (w - 30) / 2, h / 2, 10.5, C.ink, { weight: 800, room: w - 38 });
    rect(c, C.blue, 30, h - 1.6, w - 30, 1.6);
  };
}

// --- The plans ---

/** The rooms that are ways through, plain on the plans. */
const WAYS = new Set<PoliceStationRoomName>(['lobby', 'corridor', 'stairwell', 'upper-hall', 'upper-corridor', 'upper-stairwell']);

/**
 * The plan of `storey` as one facing `up` sees it, the building's middle at (x, y), `scale` centimetres to the metre:
 * its walls, its rooms with their numbers, the ways through. Gives where a world point is on it.
 */
function plan(c: CanvasRenderingContext2D, { origin, rooms, doorways }: PoliceStation, storey: PoliceStationStorey, up: Facing, x: number, y: number, scale: number) {
  const at = (px: number, pz: number): [number, number] => {
    const [dx, dz] = [(px - origin.x) * scale, (pz - origin.z) * scale];
    return ({ north: [x + dx, y + dz], south: [x - dx, y - dz], west: [x - dz, y + dx], east: [x + dz, y - dx] } as Record<Facing, [number, number]>)[up];
  };
  const fill = (colour: string, { center, halfExtents }: PoliceStation['rooms'][number]['box'], more = 0) => {
    const [x0, y0] = at(center.x - halfExtents.x - more, center.z - halfExtents.z - more);
    const [x1, y1] = at(center.x + halfExtents.x + more, center.z + halfExtents.z + more);
    rect(c, colour, Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
  };
  const here = rooms.filter((room) => room.storey === storey);
  for (const { box } of here) fill(C.ink, box, 0.16);
  for (const { name, box } of here) fill(WAYS.has(name) ? C.floor : C.room, box);
  for (const doorway of doorways) if (doorway.storey === storey) fill(C.floor, doorway.box, 0.03);
  for (const { name, box } of here) {
    const room = ROOMS[name];
    if (!room) continue;
    const [nx, ny] = at(box.center.x, box.center.z);
    write(c, room.number, nx, ny, 3.4, C.ink, { weight: 800 });
  }
  return at;
}

/** The way out of `storey`: its plan as one sees it facing the board, the ways along the corridor out, or to the stairs. */
function evacuationPlan(c: CanvasRenderingContext2D, w: number, h: number, station: PoliceStation, storey: PoliceStationStorey, here: { x: number; z: number }) {
  rect(c, C.letters, 0, 0, w, h);
  rect(c, C.exit, 0, 0, w, 9);
  write(c, `ПЛАН ЕВАКУАЦІЇ · ${storey + 1} ПОВЕРХ`, w / 2, 4.6, 5.2, C.letters, { weight: 800, room: w - 6 });
  const at = plan(c, station, storey, 'south', w / 2, 30.5, 2.9);
  const { origin } = station;
  const from = (x: number, z: number) => at(origin.x + x, origin.z + z);
  // Along the corridor to the lobby and out at the front, or to the stairs and down them.
  const routes =
    storey === 0
      ? [[from(-11.2, 0.4), from(0, 0.4), from(0, -6.6)], [from(11.2, 0.4), from(0, 0.4)], [from(-8.2, 2.7), from(-6, 2.7), from(-6, 0.4)], [from(10.35, 3.2), from(10.35, 0.4)]]
      : [[from(-11.2, 0.4), from(10.35, 0.4), from(10.35, 2.6)], [from(0, -5.2), from(0, 0.4)]];
  for (const route of routes) stroke(c, C.exit, 0.9, route);
  const [ax, ay] = storey === 0 ? from(0, -7.3) : from(10.35, 3.4);
  arrow(c, C.exit, ax, ay, 2.4, storey === 0 ? 'down' : 'up');
  const [hx, hy] = at(here.x, here.z);
  disc(c, C.red, hx, hy, 1.4);
  disc(c, C.red, 6, 53, 1.4);
  write(c, 'ви тут', 9, 53, 3.4, C.ink, { align: 'left', weight: 600 });
  stroke(c, C.exit, 0.9, [[26, 53], [32, 53]]);
  write(c, 'шлях евакуації', 34, 53, 3.4, C.ink, { align: 'left', weight: 600, room: 22 });
  write(c, 'ПОЖЕЖА 101', w - 4, 51.2, 3, C.red, { align: 'right', weight: 800 });
  write(c, 'ПОЛІЦІЯ 102', w - 4, 55.2, 3, C.blue, { align: 'right', weight: 800 });
}

// --- The posters ---

/** A poster: its `title` across the top, a `line` under its picture, on a ground from one colour to another. */
function poster(title: string, line: string, colours: [string, string], ink: string, picture: Paint): Paint {
  return (c, w, h) => {
    ground(c, w, h, colours);
    picture(c, w, h);
    write(c, title, w / 2, 11, 8.4, ink, { weight: 800, room: w - 8 });
    write(c, line, w / 2, h - 8, 4.4, ink, { weight: 600, room: w - 8 });
  };
}

/** «102»: a telephone's handset over the number. */
function callUs(c: CanvasRenderingContext2D, w: number, h: number) {
  poster('ЗАВЖДИ ПОРУЧ', 'поліція · цілодобово · безкоштовно', ['#1a479f', '#0f2349'], C.letters, (c, w, h) => {
    c.save();
    c.translate(w / 2, h * 0.36);
    c.rotate(-0.5);
    stroke(c, C.letters, 6, [[-12, -3], [-8, 3], [8, 3], [12, -3]]);
    rounded(c, C.letters, -17, -7, 9, 6, 2);
    rounded(c, C.letters, 8, -7, 9, 6, 2);
    c.restore();
    write(c, '102', w / 2, h * 0.62, 26, C.gold, { weight: 900 });
    rect(c, C.gold, 14, h * 0.75, w - 28, 0.8);
  })(c, w, h);
}

/** A telephone with a warning on its screen. */
function scammers(c: CanvasRenderingContext2D, w: number, h: number) {
  poster('ОБЕРЕЖНО, ШАХРАЇ!', 'нікому не кажіть код із СМС', ['#ffd23f', '#f2a81d'], C.ink, (c, w, h) => {
    const [x, y] = [w / 2, h * 0.5];
    rounded(c, C.ink, x - 13, y - 24, 26, 46, 4);
    rect(c, '#dfe7ef', x - 10.5, y - 19, 21, 34);
    c.fillStyle = C.red;
    c.beginPath();
    c.moveTo(x, y - 14);
    c.lineTo(x + 9, y + 3);
    c.lineTo(x - 9, y + 3);
    c.closePath();
    c.fill();
    write(c, '!', x, y - 3.5, 11, C.letters, { weight: 900 });
    write(c, '****', x, y + 9.5, 5.5, C.ink, { weight: 800 });
    disc(c, '#55606e', x, y + 19, 1.6);
  })(c, w, h);
}

/** A seat, the belt across it. */
function seatBelt(c: CanvasRenderingContext2D, w: number, h: number) {
  poster('ПРИСТЕБНІТЬСЯ', 'ремінь безпеки рятує життя', ['#e8f1fb', '#b9d3ee'], C.ink, (c, w, h) => {
    const [x, y] = [w / 2, h * 0.5];
    rounded(c, '#3b4656', x - 13, y - 26, 20, 40, 6);
    rounded(c, '#3b4656', x - 13, y + 8, 34, 12, 5);
    rounded(c, '#3b4656', x - 9, y - 35, 12, 8, 3);
    stroke(c, C.red, 3.4, [[x + 6, y - 24], [x - 10, y + 12]]);
    stroke(c, C.red, 3.4, [[x - 12, y + 8], [x + 16, y + 8]]);
    rounded(c, '#aab4c0', x - 14, y + 5.5, 6, 5, 1);
  })(c, w, h);
}

/** A car at night, a bag left in it. */
function lockYourCar(c: CanvasRenderingContext2D, w: number, h: number) {
  poster('НЕ ЗАЛИШАЙТЕ ЦІННЕ', 'замикайте авто · ховайте речі', ['#14204a', '#2b3d80'], C.letters, (c, w, h) => {
    const [x, y] = [w / 2, h * 0.56];
    disc(c, '#fff3b0', w - 14, 26, 5);
    disc(c, '#2b3d80', w - 11.5, 24.5, 4.4);
    c.fillStyle = '#c9d1de';
    c.beginPath();
    c.moveTo(x - 30, y + 6);
    c.lineTo(x - 30, y - 4);
    c.lineTo(x - 18, y - 7);
    c.lineTo(x - 10, y - 17);
    c.lineTo(x + 12, y - 17);
    c.lineTo(x + 20, y - 7);
    c.lineTo(x + 30, y - 4);
    c.lineTo(x + 30, y + 6);
    c.closePath();
    c.fill();
    rect(c, '#3a4a7a', x - 8, y - 14, 9, 7);
    rect(c, '#3a4a7a', x + 3, y - 14, 9, 7);
    rounded(c, C.red, x + 4.5, y - 12, 5, 5, 1);
    for (const dx of [-18, 18]) {
      disc(c, '#1b2433', x + dx, y + 6, 6);
      disc(c, '#8a93a3', x + dx, y + 6, 2.4);
    }
    write(c, '!', x + 7, y - 25, 7, C.gold, { weight: 900 });
  })(c, w, h);
}

/** The badge, big. */
function joinUs(c: CanvasRenderingContext2D, w: number, h: number) {
  poster('ПРИЄДНУЙСЯ!', 'служи громаді Coral Bay', ['#2a5fc4', '#0f2349'], C.letters, (c, w, h) => {
    badge(c, w / 2, h * 0.47, 22);
    write(c, 'ПОЛІЦІЯ', w / 2, h * 0.73, 7, C.gold, { weight: 900 });
    write(c, 'набір триває', w / 2, h * 0.8, 4.2, C.faint, { weight: 600 });
  })(c, w, h);
}

/** A glass and a car's key, struck out. */
function soberDriving(c: CanvasRenderingContext2D, w: number, h: number) {
  poster('ВИПИВ — НЕ КЕРУЙ', 'тверезість за кермом рятує життя', ['#fbe9e7', '#f3b8ae'], C.ink, (c, w, h) => {
    const [x, y] = [w / 2, h * 0.5];
    c.fillStyle = '#e0a63a';
    c.beginPath();
    c.moveTo(x - 20, y - 18);
    c.lineTo(x - 4, y - 18);
    c.lineTo(x - 8, y + 8);
    c.lineTo(x - 16, y + 8);
    c.closePath();
    c.fill();
    rect(c, '#fff7e0', x - 20, y - 21, 16, 4);
    disc(c, '#3b4656', x + 13, y - 6, 6);
    disc(c, '#fbe9e7', x + 13, y - 6, 2.2);
    rect(c, '#3b4656', x + 11.5, y, 3, 16);
    rect(c, '#3b4656', x + 14.5, y + 10, 4, 2.4);
    rect(c, '#3b4656', x + 14.5, y + 14, 3, 2.4);
    c.strokeStyle = C.red;
    c.lineWidth = 3.6;
    c.beginPath();
    c.arc(x, y - 2, 27, 0, Math.PI * 2);
    c.stroke();
    stroke(c, C.red, 3.6, [[x - 19, y + 17], [x + 19, y - 21]]);
  })(c, w, h);
}

/** Honour, dignity, the law: the badge over the three words. */
function motto(c: CanvasRenderingContext2D, w: number, h: number) {
  ground(c, w, h, ['#0f2349', '#1a479f']);
  rect(c, C.gold, 6, 6, w - 12, 0.7);
  rect(c, C.gold, 6, h - 6.7, w - 12, 0.7);
  badge(c, w / 2, 27, 14);
  ['ЧЕСТЬ', 'ГІДНІСТЬ', 'ЗАКОН'].forEach((word, i) => write(c, word, w / 2, 56 + i * 12, 8.6, C.letters, { weight: 900, room: w - 12 }));
  write(c, 'ПОЛІЦІЯ CORAL BAY', w / 2, h - 12, 4, C.gold, { weight: 800 });
}

/** A pistol over a safe. */
function gunSafety(c: CanvasRenderingContext2D, w: number, h: number) {
  poster('ЗБРОЯ — У СЕЙФІ', 'перевір · розряди · здай черговому', ['#dfe3e8', '#aab4c0'], C.ink, (c, w, h) => {
    const [x, y] = [w / 2, h * 0.52];
    rounded(c, '#5b6676', x - 20, y - 4, 40, 34, 2);
    rect(c, '#4a5463', x - 16, y, 32, 26);
    disc(c, '#c9d1de', x + 6, y + 13, 5);
    disc(c, '#4a5463', x + 6, y + 13, 3);
    rect(c, '#c9d1de', x - 11, y + 11, 8, 4);
    c.fillStyle = C.ink;
    c.beginPath();
    c.moveTo(x - 16, y - 26);
    c.lineTo(x + 14, y - 26);
    c.lineTo(x + 14, y - 19);
    c.lineTo(x - 4, y - 19);
    c.lineTo(x - 6, y - 9);
    c.lineTo(x - 14, y - 9);
    c.lineTo(x - 12, y - 19);
    c.lineTo(x - 16, y - 19);
    c.closePath();
    c.fill();
    stroke(c, C.ink, 1.2, [[x - 5, y - 18], [x - 2, y - 13], [x - 7, y - 13]]);
  })(c, w, h);
}

/** Money in a hand, struck out. */
function noBribes(c: CanvasRenderingContext2D, w: number, h: number) {
  poster('ХАБАР — ЗЛОЧИН', 'бачили? повідомте: 102', ['#ffffff', '#e6e9ee'], C.ink, (c, w, h) => {
    const [x, y] = [w / 2, h * 0.5];
    for (const [dx, dy, turn] of [[-3, -6, -0.25], [2, -4, 0.05], [5, -1, 0.3]] as const) {
      c.save();
      c.translate(x + dx, y + dy);
      c.rotate(turn);
      rect(c, '#6fae6b', -11, -6, 22, 12);
      rect(c, '#4f8a4c', -9, -4, 18, 8);
      write(c, '₴', 0, 0, 6, '#d7f0d0', { weight: 800 });
      c.restore();
    }
    rounded(c, C.skin, x - 14, y + 4, 28, 12, 5);
    rounded(c, C.skin, x - 18, y + 1, 9, 6, 3);
    c.strokeStyle = C.red;
    c.lineWidth = 3.6;
    c.beginPath();
    c.arc(x, y + 1, 25, 0, Math.PI * 2);
    c.stroke();
    stroke(c, C.red, 3.6, [[x - 18, y + 18.5], [x + 18, y - 16.5]]);
  })(c, w, h);
}

/** Who is on duty when this week: the days across, the officers down, day shifts and nights. */
function dutyRoster(c: CanvasRenderingContext2D, w: number, h: number) {
  rect(c, C.paper, 0, 0, w, h);
  rect(c, C.blue, 0, 0, w, 15);
  write(c, 'ГРАФІК ЧЕРГУВАНЬ', w / 2, 7.5, 6.4, C.letters, { weight: 800, room: w - 8 });
  const days = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
  const people = ['Коваль', 'Мельник', 'Бондар', 'Ткаченко', 'Шевчук', 'Кравець', 'Олійник', 'Поліщук'];
  const [left, top, cell, row] = [22, 22, 6.6, 8];
  days.forEach((day, i) => write(c, day, left + cell * (i + 0.5), top, 3.4, C.ink, { weight: 800 }));
  people.forEach((name, j) => {
    const y = top + row * (j + 1);
    if (j % 2 === 0) rect(c, '#e6e2d6', 3, y - row / 2, w - 6, row);
    write(c, name, 4, y, 3.4, C.ink, { align: 'left', weight: 600, room: left - 6 });
    days.forEach((_, i) => {
      const shift = (i + j * 3) % 4;
      const x = left + cell * (i + 0.5);
      if (shift === 0) rounded(c, C.gold, x - 2.6, y - 2.6, 5.2, 5.2, 1);
      if (shift === 1) rounded(c, C.blue, x - 2.6, y - 2.6, 5.2, 5.2, 1);
      write(c, ['Д', 'Н', '–', '–'][shift]!, x, y, 3.4, shift === 1 ? C.letters : C.ink, { weight: 800 });
    });
  });
  rounded(c, C.gold, 6, h - 12, 5, 5, 1);
  write(c, 'день 8–20', 13, h - 9.5, 3.4, C.ink, { align: 'left', weight: 600 });
  rounded(c, C.blue, 38, h - 12, 5, 5, 1);
  write(c, 'ніч 20–8', 45, h - 9.5, 3.4, C.ink, { align: 'left', weight: 600 });
}

// --- On the furnishings ---

/** The board of the wanted: four of them, their faces, their names, what they did. */
function wanted(c: CanvasRenderingContext2D, w: number, h: number) {
  rect(c, C.cork, 0, 0, w, h);
  rect(c, C.blue, 0, 0, w, 13);
  write(c, 'РОЗШУКУЮТЬСЯ', w / 2, 6.8, 8.4, C.letters, { weight: 900 });
  const people = [
    { name: 'ГРИЦЕНКО В.', why: 'пограбування', turn: -2 },
    { name: 'ЛИСЕНКО О.', why: 'викрадення авто', turn: 1.5 },
    { name: 'БОЙКО М.', why: 'шахрайство', turn: -1 },
    { name: '«КАПІТАН»', why: 'контрабанда', turn: 2.5 },
  ];
  people.forEach(({ name, why, turn }, i) => {
    sheet(c, C.paper, 6 + i * 35.5, 20, 32, 70, turn, (c) => {
      rect(c, C.red, 0, 0, 32, 10);
      write(c, 'РОЗШУК', 16, 5.2, 6.4, C.letters, { weight: 900 });
      rect(c, '#b9bfc8', 4, 13, 24, 26);
      bust(c, '#4a5463', 16, 39, 22);
      write(c, name, 16, 45, 3.6, C.ink, { weight: 800, room: 29 });
      write(c, why, 16, 50, 3, C.red, { weight: 700, room: 29 });
      scribble(c, '#9aa2ad', 4, 55, 24, 3, 3);
      if (i === 0) write(c, 'ВИНАГОРОДА', 16, 66, 3.2, C.ink, { weight: 900 });
    });
  });
  write(c, 'Бачили? Телефонуйте 102', w / 2, h - 8, 6, C.letters, { weight: 800 });
}

/** The board of notices: when citizens are seen, a notice of lost papers, a note about keys, the canteen. */
function notices(c: CanvasRenderingContext2D, w: number, h: number) {
  rect(c, C.cork, 0, 0, w, h);
  sheet(c, C.paper, 5, 6, 46, 40, -1.5, (c) => {
    write(c, 'ПРИЙОМ ГРОМАДЯН', 23, 6, 3.8, C.blue, { weight: 900, room: 42 });
    ['Пн–Пт   9:00–18:00', 'Сб   10:00–14:00', 'Нд   вихідний'].forEach((line, i) => write(c, line, 4, 14 + i * 6, 3.2, C.ink, { align: 'left', weight: 600, room: 40 }));
    rect(c, C.red, 4, 32, 38, 0.5);
    write(c, 'чергова частина — цілодобово', 23, 36, 2.6, C.red, { weight: 700, room: 42 });
  });
  sheet(c, C.paper, 56, 5, 48, 34, 2, (c) => {
    write(c, 'ОГОЛОШЕННЯ', 24, 6, 4.2, C.ink, { weight: 900 });
    scribble(c, '#8f97a3', 4, 11, 40, 6, 3.6);
  });
  sheet(c, C.note, 60, 46, 24, 24, -4, (c) => {
    write(c, 'Ключі від', 12, 9, 3.2, C.ink, { weight: 600 });
    write(c, 'авто №3 —', 12, 13.5, 3.2, C.ink, { weight: 600 });
    write(c, 'у черговій!', 12, 18, 3.2, C.red, { weight: 800 });
  });
  sheet(c, '#d9ecff', 8, 52, 40, 22, 1, (c) => {
    write(c, 'ЗАГУБИЛИ ДОКУМЕНТИ?', 20, 6, 3, C.blue, { weight: 900, room: 36 });
    scribble(c, '#8f97a3', 3, 10, 34, 3, 3.4);
  });
  sheet(c, '#ffe0e6', 88, 44, 18, 28, 3, (c) => {
    write(c, 'Їдальня', 9, 7, 3, C.ink, { weight: 800 });
    scribble(c, '#b08a92', 3, 11, 12, 4, 3.4);
  });
}

/** The case the detectives are on: its card, the faces, the car, the map, notes, the red threads between them. */
function caseBoard(c: CanvasRenderingContext2D, w: number, h: number) {
  rect(c, C.cork, 0, 0, w, h);
  const points: Record<string, [number, number]> = {};
  const photo = (key: string, x: number, y: number, turn: number, picture: (c: CanvasRenderingContext2D) => void) => {
    sheet(c, C.letters, x, y, 28, 32, turn, (c) => {
      rect(c, C.photo, 2, 2, 24, 22);
      picture(c);
    });
    points[key] = [x + 14, y + 2];
  };
  sheet(c, C.paper, 86, 6, 58, 22, -0.5, (c) => {
    write(c, 'СПРАВА № 1407', 29, 8, 5.4, C.ink, { weight: 900 });
    write(c, 'пограбування ювелірної крамниці', 29, 15, 3, C.red, { weight: 700, room: 54 });
  });
  points.card = [115, 8];
  photo('first', 10, 10, -3, (c) => bust(c, '#4a5463', 14, 24, 20));
  photo('second', 14, 62, 2, (c) => bust(c, '#5b4a3e', 14, 24, 19));
  photo('third', 186, 12, 3, (c) => {
    bust(c, '#4a5463', 14, 24, 20);
    write(c, '?', 14, 13, 9, C.letters, { weight: 900 });
  });
  photo('car', 52, 46, -2, (c) => {
    rect(c, '#9aa7b4', 2, 2, 24, 22);
    rounded(c, '#5d6674', 4, 11, 20, 7, 2);
    rounded(c, '#5d6674', 8, 7, 12, 6, 2);
    disc(c, C.ink, 8.5, 18, 2.2);
    disc(c, C.ink, 19.5, 18, 2.2);
  });
  // The map: the sea, the streets, the shop ringed.
  sheet(c, '#e9eedf', 104, 40, 70, 50, 1, (c) => {
    rect(c, '#9cc8e4', 0, 34, 70, 16);
    for (const x of [12, 30, 48, 62]) rect(c, C.letters, x, 3, 2, 31);
    for (const y of [9, 21]) rect(c, C.letters, 2, y, 66, 2);
    c.strokeStyle = C.red;
    c.lineWidth = 0.9;
    c.beginPath();
    c.arc(39, 15, 5, 0, Math.PI * 2);
    c.stroke();
    stroke(c, C.blue, 0.9, [[39, 15], [39, 28], [62, 28]]);
  });
  points.map = [139, 42];
  const note = (key: string, x: number, y: number, turn: number, lines: string[]) => {
    sheet(c, C.note, x, y, 26, 18, turn, (c) => lines.forEach((line, i) => write(c, line, 13, 7.5 + i * 4.8, 3, C.ink, { weight: 700, room: 23 })));
    points[key] = [x + 13, y + 2];
  };
  note('camera', 190, 64, -3, ['23:40 — камера', 'на Набережній']);
  note('sedan', 52, 96, 2, ['сірий седан', 'номер ???']);
  note('alibi', 12, 100, -2, ['алібі?', 'перевірити']);
  note('witness', 150, 98, 3, ['свідок:', 'продавець кави']);
  for (const [a, b] of [['card', 'first'], ['card', 'third'], ['card', 'map'], ['first', 'second'], ['second', 'alibi'], ['car', 'sedan'], ['car', 'map'], ['map', 'camera'], ['map', 'witness'], ['third', 'camera']] as const) {
    stroke(c, C.red, 0.45, [points[a]!, points[b]!]);
  }
  for (const [x, y] of Object.values(points)) pin(c, x, y);
}

/** The board of honour: the best of the station, eight of them, their names and ranks. */
function honours(c: CanvasRenderingContext2D, w: number, h: number) {
  rect(c, C.board, 0, 0, w, h);
  rect(c, C.gold, 5, 5, w - 10, 0.8);
  rect(c, C.gold, 5, h - 5.8, w - 10, 0.8);
  badge(c, 22, 16, 8);
  badge(c, w - 22, 16, 8);
  write(c, 'ДОШКА ПОШАНИ', w / 2, 16, 10, C.gold, { weight: 900 });
  const people: [name: string, rank: string][] = [
    ['КОВАЛЬ О.М.', 'майор'],
    ['МЕЛЬНИК І.В.', 'капітан'],
    ['БОНДАР С.П.', 'капітан'],
    ['ТКАЧЕНКО А.Ю.', 'лейтенант'],
    ['ШЕВЧУК Н.О.', 'сержант'],
    ['КРАВЕЦЬ Д.І.', 'капрал'],
    ['ОЛІЙНИК Т.С.', 'сержант'],
    ['ПОЛІЩУК Р.В.', 'лейтенант'],
  ];
  people.forEach(([name, rank], i) => {
    const [x, y] = [14 + (i % 4) * 44, 30 + Math.floor(i / 4) * 49];
    rect(c, C.gold, x, y, 30, 34);
    rect(c, '#c3cad6', x + 1.2, y + 1.2, 27.6, 31.6);
    bust(c, ['#1a2b4d', '#24345a', '#2c3e66'][i % 3]!, x + 15, y + 32.8, 26);
    rect(c, '#0f1d3a', x + 8, y + 5, 14, 3.2);
    write(c, name, x + 15, y + 38.5, 3.4, C.letters, { weight: 800, room: 40 });
    write(c, rank, x + 15, y + 43, 3, C.faint, { weight: 600, room: 40 });
  });
}

/** The briefing's slide: the shift, the map with the patrols' routes, what to look out for. */
function slide(c: CanvasRenderingContext2D, w: number, h: number) {
  rect(c, '#f7f9fc', 0, 0, w, h);
  rect(c, C.board, 0, 0, w, 16);
  badge(c, 9, 8, 5.4);
  write(c, 'ІНСТРУКТАЖ · ЗМІНА «Б» · 08:00', 18, 8.3, 7.4, C.letters, { align: 'left', weight: 800, room: w - 24 });
  // The map: the sea to the south, the streets, three routes.
  const [mx, my, mw, mh] = [6, 22, 122, 104];
  rect(c, '#e4e8df', mx, my, mw, mh);
  rect(c, '#9cc8e4', mx, my + mh - 22, mw, 22);
  for (const x of [20, 44, 70, 96, 116]) rect(c, C.letters, mx + x, my, 3, mh - 22);
  for (const y of [14, 40, 64]) rect(c, C.letters, mx, my + y, mw, 3);
  rect(c, '#d9c7a0', mx, my + mh - 26, mw, 4);
  const routes: [string, [number, number][]][] = [
    ['#d32f2f', [[4, 80], [60, 80], [118, 80]]],
    ['#1a479f', [[21.5, 15.5], [71.5, 15.5], [71.5, 65.5], [21.5, 65.5], [21.5, 15.5]]],
    ['#e09b00', [[97.5, 4], [97.5, 41.5], [117.5, 41.5], [117.5, 76]]],
  ];
  for (const [colour, points] of routes) stroke(c, colour, 1.6, points.map(([x, y]): [number, number] => [mx + x, my + y]));
  star(c, C.red, mx + 46, my + 28, 3.6);
  // What each route is, who is to look out for what.
  const items: [string, string][] = [
    ['#d32f2f', 'МАРШРУТ 1 — НАБЕРЕЖНА'],
    ['#1a479f', 'МАРШРУТ 2 — ЦЕНТР'],
    ['#e09b00', 'МАРШРУТ 3 — ПОРТ'],
  ];
  items.forEach(([colour, text], i) => {
    rect(c, colour, 136, 27 + i * 11, 8, 3);
    write(c, text, 148, 28.5 + i * 11, 4.4, C.ink, { align: 'left', weight: 800, room: 68 });
  });
  rect(c, C.red, 136, 64, 78, 0.6);
  write(c, 'ОРІЄНТУВАННЯ', 136, 71, 5, C.red, { align: 'left', weight: 900 });
  ['сірий седан, без номерів', 'останній раз — Набережна, 23:40', 'не наближатися, викликати підтримку'].forEach((line, i) =>
    write(c, line, 136, 80 + i * 7, 3.8, C.ink, { align: 'left', weight: 600, room: 80 }),
  );
  write(c, 'Будьте уважні. Безпечної зміни!', 136, 120, 4.4, C.blue, { align: 'left', weight: 800, room: 80 });
}

/** The cameras: twelve screens, what each watches, the time, a red dot of the recording. */
function cameras(c: CanvasRenderingContext2D, w: number, h: number) {
  rect(c, '#05070a', 0, 0, w, h);
  const names = ['ХОЛ', 'ВХІД', 'ДВІР', 'ПАРКІНГ', 'КОРИДОР', 'ІЗОЛЯТОР', 'ІЗОЛЯТОР 2', 'ЗБРОЙОВА', 'СХОДИ', 'КОРИДОР 2', 'ХОЛ 2', 'ВОРОТА'];
  const [cols, rows, gap] = [4, 3, 1.4];
  const [cw, ch] = [(w - gap * (cols + 1)) / cols, (h - gap * (rows + 1)) / rows];
  names.forEach((name, i) => {
    const [x, y] = [gap + (i % cols) * (cw + gap), gap + Math.floor(i / cols) * (ch + gap)];
    c.save();
    c.beginPath();
    c.rect(x, y, cw, ch);
    c.clip();
    ground(c, w, h, ['#3a5a62', '#1d3036']);
    rect(c, C.feed, x, y, cw, ch);
    const kind = i % 4;
    if (kind === 0) {
      // A corridor going away.
      c.fillStyle = '#3f6670';
      c.beginPath();
      c.moveTo(x, y + ch);
      c.lineTo(x + cw * 0.42, y + ch * 0.45);
      c.lineTo(x + cw * 0.58, y + ch * 0.45);
      c.lineTo(x + cw, y + ch);
      c.closePath();
      c.fill();
      rect(c, '#577f89', x + cw * 0.42, y + ch * 0.2, cw * 0.16, ch * 0.25);
    } else if (kind === 1) {
      // Cars parked.
      rect(c, '#24393f', x, y + ch * 0.55, cw, ch * 0.45);
      for (const dx of [0.12, 0.42, 0.72]) rounded(c, '#6f959e', x + cw * dx, y + ch * 0.6, cw * 0.2, ch * 0.22, 1.5);
    } else if (kind === 2) {
      // Bars.
      for (let k = 0; k < 9; k++) rect(c, '#7fa3ab', x + 3 + k * (cw / 9), y, 0.8, ch);
      bust(c, '#1a2b30', x + cw * 0.55, y + ch, ch * 0.6);
    } else {
      // Somebody at a counter.
      rect(c, '#4b737c', x, y + ch * 0.6, cw, ch * 0.12);
      bust(c, '#1a2b30', x + cw * 0.35, y + ch * 0.62, ch * 0.5);
    }
    rect(c, 'rgb(0 0 0 / 0.45)', x, y, cw, 5.2);
    write(c, `КАМ ${String(i + 1).padStart(2, '0')} · ${name}`, x + 2, y + 2.7, 3, '#d9f2f5', { align: 'left', weight: 700, room: cw - 14 });
    disc(c, '#ff3b30', x + cw - 3, y + 2.6, 1.3);
    write(c, '14:20:07', x + cw - 2, y + ch - 3, 2.8, '#d9f2f5', { align: 'right', weight: 600 });
    c.restore();
  });
}

/** The news: somebody at a desk before the sea, the headline under them, the weather running along the foot. */
function news(c: CanvasRenderingContext2D, w: number, h: number) {
  ground(c, w, h, ['#1d4f9a', '#0d2148']);
  rect(c, '#3f7fd0', 0, h * 0.42, w, h * 0.14);
  for (const [x, top] of [[70, 18], [80, 10], [88, 22], [98, 14], [108, 20]] as const) rect(c, '#2d63ad', x, top, 8, h * 0.42 - top);
  bust(c, '#0b1a33', 42, h * 0.72, 30);
  rect(c, '#e8ecf2', 38.5, h * 0.72 - 13, 7, 6);
  rect(c, '#5b6a82', 10, h * 0.66, 64, h * 0.08);
  rect(c, C.red, 0, h - 21, 28, 9);
  write(c, 'НОВИНИ', 14, h - 16.4, 5, C.letters, { weight: 900 });
  rect(c, C.letters, 28, h - 21, w - 28, 9);
  write(c, 'НА НАБЕРЕЖНІЙ ВІДКРИЛИ ПАТРУЛЬНИЙ ПОСТ', 31, h - 16.4, 4.4, C.ink, { align: 'left', weight: 800, room: w - 34 });
  rect(c, C.board, 0, h - 12, w, 12);
  write(c, 'погода: +24° · море +21° · вітер слабкий · Coral Bay', 4, h - 6, 3.6, C.letters, { align: 'left', weight: 600, room: w - 8 });
}
