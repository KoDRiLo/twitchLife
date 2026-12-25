import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { distanceToArea } from '../../game/designs';
import type { CityLayout, GroundPoint } from '../../game/district';
import type { RaceSnapshot } from '../../game/game';
import { pick, seededRandom } from '../../game/random';
import { besideTrack, GRANDSTAND, GRID, onTrack, PIT_BUILDING, speedwayFootprint, type Barrier, type Speedway, type SpeedwayBuilding } from '../../game/speedway';
import { childNamed } from '../assets';
import { racerName, racerResult, raceTime } from '../raceText';
import { bakedGeometry, bySquare, canvasTexture, glowMaterial, solidGeometry, type SolidScenery } from './helpers';
import { dimIndoors } from './home';
import { litWindow, windowPanes } from './litWindows';
import { PALETTE } from './palette';

const COLOURS = PALETTE.speedway;
const MODEL = 'speedway.glb';

/** How the models' parts glow; how many of the windows are lit after dark; how brightly a garage's lamps light it, all day. */
const GLOW = { window: 0.9, lamp: 2, neon: 1.8, beacon: 2.6, startLamp: 2.6 };
const LIT_WINDOWS = 0.6;
const GARAGE_LAMPS = 0.3;

/**
 * What is painted on the ground (m): the asphalt `lift` over it, the gravel under that, the kerbs and the paint over it,
 * each also a step nearer in the depth buffer; how much the floodlights light it after dark; and in how many points of
 * the track a piece of it is drawn, to be passed by out of sight.
 */
const TRACK = { lift: { gravel: 0.02, asphalt: 0.03, paint: 0.04 }, floodlit: { asphalt: 1.4, paint: 0.14, gravel: 0.12 }, piece: 50, metres: 7.5 };
/** The lines along the track's edges, the kerbs outside them round corners bending more than `bend` (1/m) and on the outside of the way out of them; the gravel outside the sharp ones. */
const EDGE = { line: 0.22, kerb: 1.2, bend: 1 / 100, sharp: 1 / 45, gravel: 12.6 };
/** The line a lap starts at: squares so big, so many rows of them. */
const CHEQUERS = { square: 0.75, rows: 2 };
/** A box on the grid: half its width, how far it reaches ahead of the car's middle, how long its sides are; the Player's, all round. */
const BOX = { half: 1.35, ahead: 2.9, sides: 1.6, line: 0.16, players: { half: 1.75, ahead: 3.2, line: 0.22 } };
/** Before each garage a place for a car (m, off the building's front): its near end, its far one, half its width; the pit lane's line beyond them. */
const PIT_PLACE = { near: 1.5, far: 6.7, half: 2.4, line: 0.14, lane: 8.2 };
/** The arrow over the Player's box: how high, how far it bobs, how big (m). */
const MARKER = { height: 4.4, bob: 0.35, size: 0.5 };

/** Where the spectators sit: a share of the seats, in so many crowds, each jumping up in its own time when there is something to see. */
const CROWD = { share: 0.42, crowds: 3, jump: 0.28, rate: 7 };
/** The seats' columns (their middles, m, along x), and where the first row's pans are (m; see speedway.forma). */
const SEATS = { from: [-20.5, -10.5, 1.5, 11.5], each: 10, y: 1.83, z: 6.42 };

/** The Speedway is drawn from this near on (m): further off, the fog hides it. */
const SEEN = 420;
/** How often the big screens may change (s). */
const SCREEN_EVERY = 0.4;
const SCREEN = { width: 13.9, height: 7.9, pixels: 64, bright: 0.75 };
/** What the boards along the grandstands' feet say. */
const ADS = ['CORAL BAY', 'КЛУБ «ФЛАМІНГО»', 'ПАЛЬНЕ «НЕОН»', 'РАДІО КОРАЛОВОЇ БУХТИ'];

/** The Speedway as the game goes: its lamps and screens by the Race, its spectators on their feet. */
export interface SpeedwayScenery extends SolidScenery {
  update(race: RaceSnapshot | undefined, seconds: number, camera: THREE.Vector3): void;
}

/**
 * The Speedway: its track painted on the ground with its kerbs, its grid and its pit lane; what stands round it, each
 * building the part of the model named after it, all of them one mesh per material; its Barriers and fences, by squares
 * of the City; the spectators in the grandstands. The camera keeps out of the buildings.
 */
export function createSpeedway(city: CityLayout, model: GLTF): SpeedwayScenery {
  const group = new THREE.Group();
  const { speedway } = city;
  if (!speedway) return { group, obstacles: [], update: () => {} };
  const random = seededRandom(1959);
  const marker = playersMarker(speedway);
  const screens = createScreens(speedway);
  const buildings = createBuildings(speedway, model, random);
  const crowds = createCrowds(speedway, model, random);
  group.add(createTrack(speedway), marker.object, buildings.group, screens.object, ...createSigns(speedway), ...createBarriers(speedway, model), ...crowds.meshes);

  const solid = new THREE.Mesh(mergeGeometries(city.solids.filter(({ kind }) => kind === 'speedway').map(solidGeometry)), new THREE.MeshBasicMaterial());
  solid.visible = false;
  group.add(solid);
  return {
    group,
    obstacles: [solid],
    update(race, seconds, camera) {
      group.visible = distanceToArea(speedway.area, camera) < SEEN;
      if (!group.visible) return;
      buildings.setLamps(race?.lamps ?? 0, race?.go ?? false);
      marker.update(race?.phase === 'grid' && race.rivals.length > 0, seconds);
      screens.update(race, seconds);
      crowds.update(race !== undefined && (race.phase === 'racing' || race.showing), seconds);
    },
  };
}

const placedAt = ({ centre, turn }: SpeedwayBuilding) => new THREE.Matrix4().makeRotationY(turn).setPosition(centre.x, centre.y, centre.z);

/** Each mesh of the part called `name`, its shape moved by `placed` from the part's own frame (it is laid out in the model to be seen: its pieces, if it has several, each on its own). */
function bakedParts(model: GLTF, name: string, placed: THREE.Matrix4) {
  const part = childNamed(model.scene, name, MODEL);
  model.scene.updateMatrixWorld(true);
  const { x, y, z } = part.position.lengthSq() === 0 && part.children[0] ? part.children[0].position : part.position;
  const own = placed.clone().multiply(new THREE.Matrix4().makeTranslation(-x, -y, -z));
  const found: { source: THREE.MeshStandardMaterial; geometry: THREE.BufferGeometry }[] = [];
  part.traverse((node) => {
    if (node instanceof THREE.Mesh) found.push({ source: node.material as THREE.MeshStandardMaterial, geometry: bakedGeometry(node.geometry, own.clone().multiply(node.matrixWorld)) });
  });
  return found;
}

/** The buildings, one mesh per material; the garages lit inside all day. The start gantry's lamps go on and off. */
function createBuildings({ buildings }: Speedway, model: GLTF, random: () => number) {
  const parts = new Map<string, { material: THREE.Material; geometries: THREE.BufferGeometry[] }>();
  const into = (key: string, material: () => THREE.Material, geometry: THREE.BufferGeometry) => {
    const part = parts.get(key) ?? parts.set(key, { material: material(), geometries: [] }).get(key)!;
    part.geometries.push(geometry);
  };
  const glowing = (source: THREE.MeshStandardMaterial, intensity: number, cityLight = true) => glowMaterial(`#${source.color.getHexString()}`, intensity, { cityLight });
  for (const building of buildings) {
    for (const { source, geometry } of bakedParts(model, building.design, placedAt(building))) {
      const { name } = source;
      if (name === 'glass') {
        const { lit, dark } = windowPanes(geometry, random, LIT_WINDOWS, COLOURS.windowLight);
        if (dark) into(name, () => source.clone(), dark);
        for (const [colour, panes] of lit) into(`${name}:${colour}`, () => litWindow(source, colour, GLOW.window), panes);
      } else if (name === 'lamp') into(name, () => glowing(source, GLOW.lamp), geometry);
      else if (name.startsWith('neon')) into(name, () => glowing(source, GLOW.neon), geometry);
      else if (name === 'beacon') into(name, () => glowing(source, GLOW.beacon), geometry);
      else if (name === 'garage-lamp') into(name, () => glowing(source, 1.4, false), geometry);
      else if (name.startsWith('start-')) into(name, () => glowMaterial(COLOURS.lamps.dark, 1, { cityLight: false }), geometry);
      else into(name, () => source.clone(), geometry);
    }
  }
  const group = new THREE.Group();
  const rooms = buildings.filter(({ design }) => design === 'pit-building').map(garages);
  for (const { material, geometries } of parts.values()) {
    if (rooms.length > 0 && material instanceof THREE.MeshStandardMaterial) {
      dimIndoors(material, rooms, { lamps: GARAGE_LAMPS, lampColour: COLOURS.garageLamps, glow: material.emissive.getHex() !== 0, allDay: true });
    }
    group.add(new THREE.Mesh(mergeGeometries(geometries), material));
  }

  const lampOf = (name: string) => parts.get(name)?.material as THREE.MeshBasicMaterial | undefined;
  const { lamps } = COLOURS;
  const light = (name: string, on: boolean, colour: string, dark: string) => lampOf(name)?.color.set(on ? colour : dark).multiplyScalar(on ? GLOW.startLamp : 1);
  let shown = '';
  return {
    group,
    /** Lights so many of the gantry's red lamps, or the green ones. */
    setLamps(red: number, green: boolean) {
      if (shown === `${red}:${green}`) return;
      shown = `${red}:${green}`;
      for (let lamp = 1; lamp <= 5; lamp++) light(`start-red-${lamp}`, lamp <= red, lamps.red, lamps.dark);
      light('start-green', green, lamps.green, lamps.darkGreen);
    },
  };
}

/** The garages as dimIndoors takes them: one room, half way into the pit building's walls, up to their ceiling. */
function garages(building: SpeedwayBuilding) {
  const { west, east, north, south } = speedwayFootprint(building);
  const into = PIT_BUILDING.wall / 2;
  return { west: west + into, east: east - into, north: north + into, south: south - into, bottom: building.centre.y - 1, top: building.centre.y + PIT_BUILDING.floor };
}

/** A flat face on the ground through four points, seen from above, `y` high. */
function face(y: number, ...points: [GroundPoint, GroundPoint, GroundPoint, GroundPoint]) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap(({ x, z }) => [x, y, z]), 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(points.flatMap(() => [0, 1, 0]), 3));
  const [a, b, c] = points;
  // Whichever way round they come, its front is up.
  const up = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) > 0;
  geometry.setIndex(up ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
  return geometry;
}

/** What is painted, colour by colour: faces of one mesh. */
function createPaint() {
  const geometries: THREE.BufferGeometry[] = [];
  return {
    add(geometry: THREE.BufferGeometry, colour: string) {
      const { r, g, b } = new THREE.Color(colour);
      geometry.setAttribute('color', new THREE.Float32BufferAttribute([0, 1, 2, 3].flatMap(() => [r, g, b]), 3));
      geometries.push(geometry);
    },
    merged: () => mergeGeometries(geometries),
  };
}

/** The ground's paint: over the ground by a step more, lit by the floodlights after dark. */
function groundMaterial(step: number, floodlit: number, options: THREE.MeshStandardMaterialParameters) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -step, polygonOffsetUnits: -step * 4, ...options });
  // Lit evenly from above, as by the floodlights, in its own colours.
  material.emissive.set('#ffffff');
  material.emissiveIntensity = floodlit;
  material.userData.cityLight = { emissiveIntensity: floodlit };
  return material;
}

/** The track: its asphalt, the gravel outside its sharp corners, its edge lines, kerbs, start line, grid and pit lane. */
function createTrack({ track, grid, buildings }: Speedway): THREE.Object3D {
  const { points, width } = track;
  const count = points.length;
  const half = width / 2;
  const point = (i: number) => points[((i % count) + count) % count]!;
  const beside = (i: number, left: number): GroundPoint => {
    const { x, z, dx, dz } = point(i);
    return { x: x + dz * left, z: z - dx * left };
  };
  /** The strip of the track from its point `i` to the next, between two distances left of its middle. */
  const strip = (i: number, y: number, a: number, b: number) => face(y, beside(i, a), beside(i + 1, a), beside(i + 1, b), beside(i, b));
  const group = new THREE.Group();

  const asphalt = asphaltTexture();
  // The texture lights as it is coloured.
  const surface = groundMaterial(2, TRACK.floodlit.asphalt, { map: asphalt, emissiveMap: asphalt, roughness: 0.95 });
  for (let from = 0; from < count; from += TRACK.piece) {
    const strips = Array.from({ length: Math.min(TRACK.piece, count - from) }, (_, n) => strip(from + n, TRACK.lift.asphalt, half, -half));
    const geometry = mergeGeometries(strips);
    const position = geometry.getAttribute('position');
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: position.count }, (_, i) => [position.getX(i) / TRACK.metres, position.getZ(i) / TRACK.metres]).flat(), 2));
    group.add(new THREE.Mesh(geometry, surface));
  }

  const gravel: THREE.BufferGeometry[] = [];
  const paint = createPaint();
  const { lift } = TRACK;
  points.forEach(({ bend }, i) => {
    for (const side of [1, -1]) {
      paint.add(strip(i, lift.paint, side * half, side * (half - EDGE.line)), COLOURS.paint);
      // Inside a corner a kerb; outside it one where the way out of it leads.
      const inside = bend * side > EDGE.bend;
      const outOf = Math.abs(bend) < EDGE.bend && [1, 2, 3, 4, 5, 6].some((n) => point(i - n).bend * -side > EDGE.bend);
      if (inside || outOf) paint.add(strip(i, lift.paint, side * half, side * (half + EDGE.kerb)), COLOURS.kerb[i % 2]!);
      if (bend * -side > EDGE.sharp) gravel.push(strip(i, lift.gravel, side * half, side * EDGE.gravel));
    }
  });

  // The start line: chequers across the track.
  const across = Math.round(width / CHEQUERS.square);
  const cell = width / across;
  for (let row = 0; row < CHEQUERS.rows; row++) {
    for (let n = 0; n < across; n++) {
      const [a, b] = [half - n * cell, half - (n + 1) * cell];
      const [from, to] = [row * cell, (row + 1) * cell];
      paint.add(face(lift.paint + 0.005, besideTrack(track, from, a), besideTrack(track, to, a), besideTrack(track, to, b), besideTrack(track, from, b)), (n + row) % 2 ? '#17161c' : COLOURS.paint);
    }
  }
  // The grid: a line before each car, and a little of one down either side of it.
  for (const { along, left } of grid.slice(0, -1)) {
    for (const [a, b, c, d] of bracket(BOX)) paint.add(patch(track, lift.paint + 0.005, along + a!, along + b!, left + c!, left + d!), COLOURS.paint);
  }
  // The pit lane: a place before each garage, and the line along the lane.
  for (const building of buildings) {
    if (building.design !== 'pit-building') continue;
    const placed = placedAt(building);
    const front = PIT_BUILDING.depth / 2;
    const { near, far, half: wide, line, lane } = PIT_PLACE;
    const stripe = (x0: number, x1: number, z0: number, z1: number) => {
      const at = (x: number, z: number) => new THREE.Vector3(x, 0, front + z).applyMatrix4(placed);
      paint.add(face(lift.paint, at(x0, z0), at(x1, z0), at(x1, z1), at(x0, z1)), COLOURS.paint);
    };
    for (let garage = 0; garage < PIT_BUILDING.garages; garage++) {
      const x = (garage - (PIT_BUILDING.garages - 1) / 2) * PIT_BUILDING.bay;
      stripe(x - wide, x - wide + line, near, far);
      stripe(x + wide - line, x + wide, near, far);
      stripe(x - wide, x + wide, far - line, far);
    }
    stripe(-PIT_BUILDING.width / 2, PIT_BUILDING.width / 2, lane, lane + line * 2);
  }
  const painted = groundMaterial(4, TRACK.floodlit.paint, { vertexColors: true });
  group.add(new THREE.Mesh(paint.merged(), painted));
  const gravelly = groundMaterial(1, TRACK.floodlit.gravel, { color: COLOURS.gravel });
  gravelly.emissive.set(COLOURS.gravel);
  if (gravel.length > 0) group.add(new THREE.Mesh(mergeGeometries(gravel), gravelly));
  return group;
}

/** A patch of the track from `from` to `to` along it, between two distances left of its middle. */
const patch = (track: Speedway['track'], y: number, from: number, to: number, a: number, b: number) =>
  face(y, besideTrack(track, from, a), besideTrack(track, to, a), besideTrack(track, to, b), besideTrack(track, from, b));

/** A box on the grid about the car's middle: its lines, each from where to where along the track, and left of its middle. */
const bracket = ({ half, ahead, sides, line }: { half: number; ahead: number; sides: number; line: number }): [number, number, number, number][] => [
  [ahead - line, ahead, half, -half],
  [ahead - sides, ahead - line, half, half - line],
  [ahead - sides, ahead - line, -half + line, -half],
];

/** The Player's box on the grid, glowing, and an arrow over it, while it waits for them. */
function playersMarker({ track, grid }: Speedway) {
  const { along, left } = grid[GRID.places - 1]!;
  const { half, ahead, line } = BOX.players;
  const y = TRACK.lift.paint + 0.01;
  const lines = [...bracket({ half, ahead, sides: 2 * ahead, line }), [-ahead, -ahead + line, half, -half] as const];
  const material = glowMaterial(COLOURS.box, 1, { cityLight: false });
  material.polygonOffset = true;
  material.polygonOffsetFactor = -5;
  material.polygonOffsetUnits = -20;
  const bright = material.color.clone();
  const box = new THREE.Mesh(mergeGeometries(lines.map(([a, b, c, d]) => patch(track, y, along + a, along + b, left + c, left + d))), material);
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(MARKER.size, MARKER.size * 1.6, 4).rotateX(Math.PI), glowMaterial(COLOURS.box, 1.3, { cityLight: false }));
  const at = besideTrack(track, along, left);
  arrow.position.set(at.x, MARKER.height, at.z);
  const object = new THREE.Group();
  object.add(box, arrow);
  return {
    object,
    update(waiting: boolean, seconds: number) {
      arrow.visible = waiting;
      material.color.copy(bright).multiplyScalar(waiting ? 1.3 + 0.5 * Math.sin(seconds * 4) : 0.7);
      arrow.position.y = MARKER.height + MARKER.bob * Math.sin(seconds * 3);
      arrow.rotation.y = seconds * 1.6;
    },
  };
}

/** Asphalt, near black, with a fine grit in it. */
function asphaltTexture() {
  const random = seededRandom(66);
  return canvasTexture(256, 256, (c) => {
    c.fillStyle = COLOURS.asphalt.ground;
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6000; i++) {
      c.fillStyle = pick(random, COLOURS.asphalt.specks);
      const size = random() < 0.15 ? 2 : 1;
      c.fillRect(Math.floor(random() * 256), Math.floor(random() * 256), size, size);
    }
  });
}

/** The Barriers, steel or of tyres, their faces to the track, and before the grandstands the catch fences on them; those of each square of the City one mesh per material. */
function createBarriers({ track, barriers, buildings }: Speedway, model: GLTF): THREE.Mesh[] {
  const stands = buildings.filter(({ design }) => design === 'grandstand').map(speedwayFootprint);
  const materials = new Map<string, THREE.Material>();
  return bySquare(barriers, (barrier) => barrier).flatMap((square) => {
    const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const put = (name: string, barrier: Barrier) => {
      const { x, z, heading, half } = barrier;
      // Along it is the part's x; its front, the part's +z, looks at the track.
      const turn = heading + (onTrack(track, barrier).left > 0 ? Math.PI / 2 : -Math.PI / 2);
      const placed = new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(half / 2, 1, 1)).setPosition(x, 0, z);
      for (const { source, geometry } of bakedParts(model, name, placed)) {
        const material = materials.get(source.name) ?? materials.set(source.name, source.clone()).get(source.name)!;
        const list = parts.get(material) ?? parts.set(material, []).get(material)!;
        list.push(geometry);
      }
    };
    for (const barrier of square) {
      put(barrier.tyres ? 'tyre-wall' : 'barrier', barrier);
      if (stands.some((stand) => distanceToArea(stand, barrier) < 11)) put('catch-fence', barrier);
    }
    return [...parts].map(([material, geometries]) => new THREE.Mesh(mergeGeometries(geometries), material));
  });
}

/** The spectators, sitting here and there in the grandstands, in a few crowds. */
function createCrowds({ buildings }: Speedway, model: GLTF, random: () => number) {
  const seats: THREE.Matrix4[] = [];
  for (const stand of buildings.filter(({ design }) => design === 'grandstand')) {
    const placed = placedAt(stand);
    for (let row = 0; row < GRANDSTAND.rows; row++) {
      for (const from of SEATS.from) {
        for (let n = 0; n < SEATS.each; n++) {
          if (random() < CROWD.share) seats.push(placed.clone().multiply(new THREE.Matrix4().makeTranslation(from + n, SEATS.y + row * GRANDSTAND.rise, SEATS.z - row * GRANDSTAND.tread)));
        }
      }
    }
  }
  const pieces = bakedParts(model, 'spectator', new THREE.Matrix4());
  const colour = new THREE.Color();
  const crowds = Array.from({ length: CROWD.crowds }, (_, crowd) => {
    const theirs = seats.filter((_, i) => i % CROWD.crowds === crowd);
    const colours = theirs.map(() => pick(random, COLOURS.clothes));
    return pieces.map(({ source, geometry }) => {
      const mesh = new THREE.InstancedMesh(geometry, source.clone(), theirs.length);
      theirs.forEach((seat, i) => {
        mesh.setMatrixAt(i, seat);
        if (source.name === 'clothes') mesh.setColorAt(i, colour.set(colours[i]!));
      });
      mesh.computeBoundingSphere();
      return mesh;
    });
  });
  return {
    meshes: crowds.flat(),
    /** On their feet, jumping, or sitting still. */
    update(excited: boolean, seconds: number) {
      crowds.forEach((meshes, crowd) => {
        const up = excited ? CROWD.jump * Math.max(0, Math.sin(seconds * CROWD.rate + (crowd * Math.PI * 2) / CROWD.crowds)) : 0;
        for (const mesh of meshes) mesh.position.y = up;
      });
    },
  };
}

/** A board in a building's own frame: its middle, its size (m), and which way it looks from the building's front (rad). */
interface Board {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  turn?: number;
}

/** A face with `texture` on it, `board` of `building`. */
function boardOf(building: SpeedwayBuilding, { x, y, z, width, height, turn = 0 }: Board, material: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.position.set(x, y, z).applyMatrix4(placedAt(building));
  mesh.rotation.y = building.turn + turn;
  return mesh;
}

/** The names on the buildings: over the start and the way in and on the footbridge both ways, the grandstands' letters and the boards along their feet, the garages' numbers, the podium's wall. */
function createSigns({ buildings, name }: Speedway): THREE.Object3D[] {
  const made = new Map<string, THREE.Material>();
  const sign = (text: string, width: number, height: number, colour: string) => {
    const key = `${text}:${width}`;
    return made.get(key) ?? made.set(key, signMaterial(text, width, height, colour)).get(key)!;
  };
  const { pink, cyan } = COLOURS.signs;
  const title = `АВТОДРОМ «${name.toUpperCase()}»`;
  let stands = 0;
  return buildings.flatMap((building) => {
    const put = (board: Board, text: string, colour: string) => boardOf(building, board, sign(text, board.width, board.height, colour));
    switch (building.design) {
      case 'start-gantry': {
        const board = { x: 0, y: 8.22, width: 14.8, height: 1.6 };
        return [put({ ...board, z: 0.65 }, title, pink), put({ ...board, z: -0.65, turn: Math.PI }, title, pink)];
      }
      case 'entrance-arch': {
        const board = { x: 0, y: 9, width: 24.8, height: 2.6 };
        return [put({ ...board, z: 0.53 }, title, pink), put({ ...board, z: -0.53, turn: Math.PI }, title, pink)];
      }
      case 'footbridge': {
        const board = { y: 6.6, z: 0, width: 14.6, height: 1.6 };
        return [put({ ...board, x: 2.29, turn: Math.PI / 2 }, 'CORAL BAY GRAND PRIX', cyan), put({ ...board, x: -2.29, turn: -Math.PI / 2 }, 'CORAL BAY GRAND PRIX', cyan)];
      }
      case 'grandstand': {
        const letter = 'ABCDEFGH'[stands]!;
        const ads = [ADS[stands % ADS.length]!, ADS[(stands + 1) % ADS.length]!];
        stands += 1;
        return [
          put({ x: 0, y: 13.05, z: 6.81, width: 9, height: 0.56 }, `ТРИБУНА ${letter}`, cyan),
          ...ads.map((ad, i) => put({ x: i ? 11 : -11, y: 1.3, z: 7.33, width: 15, height: 1.5 }, ad, i ? cyan : pink)),
        ];
      }
      case 'podium':
        return [put({ x: 0, y: 2.7, z: -2.07, width: 9.6, height: 3.4 }, 'CORAL BAY GRAND PRIX', pink)];
      case 'pit-building':
        return Array.from({ length: PIT_BUILDING.garages }, (_, i) =>
          put({ x: (i - (PIT_BUILDING.garages - 1) / 2) * PIT_BUILDING.bay, y: 4.05, z: PIT_BUILDING.depth / 2 + 0.05, width: 1.2, height: 0.72 }, String(i + 1), pink),
        );
      default:
        return [];
    }
  });
}

/** `text` in tubes of neon, pale, `colour` round them, on a dark board; lit after dark. */
function signMaterial(text: string, width: number, height: number, colour: string) {
  const perMetre = Math.min(70, 1600 / width);
  const [w, h] = [Math.round(width * perMetre), Math.round(height * perMetre)];
  const texture = canvasTexture(w, h, (c) => {
    c.fillStyle = COLOURS.signs.board;
    c.fillRect(0, 0, w, h);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    fitFont(c, text, h * 0.66, w * 0.92);
    c.shadowColor = colour;
    c.shadowBlur = h * 0.2;
    c.fillStyle = colour;
    c.fillText(text, w / 2, h * 0.53);
    c.shadowBlur = h * 0.08;
    c.fillStyle = `#${new THREE.Color(colour).lerp(new THREE.Color(COLOURS.signs.letters), 0.25).getHexString()}`;
    c.fillText(text, w / 2, h * 0.53);
  });
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  return new THREE.MeshStandardMaterial({ map: texture, emissive: '#ffffff', emissiveMap: texture, emissiveIntensity: 0.6, roughness: 0.6 });
}

/** Sets the boldest font `size` pixels high, or as small as `text` needs to go into `most` pixels. */
function fitFont(c: CanvasRenderingContext2D, text: string, size: number, most: number) {
  const font = (px: number) => `800 ${px}px system-ui, sans-serif`;
  c.font = font(size);
  const wide = c.measureText(text).width;
  if (wide > most) c.font = font((size * most) / wide);
}

/** The big screens, all showing the same: how to begin a Race; the lights; the order they are in; how it went. */
function createScreens({ buildings, name }: Speedway) {
  const [w, h] = [Math.round(SCREEN.width * SCREEN.pixels), Math.round(SCREEN.height * SCREEN.pixels)];
  let context!: CanvasRenderingContext2D;
  const texture = canvasTexture(w, h, (c) => (context = c));
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  const material = new THREE.MeshBasicMaterial({ map: texture, color: new THREE.Color().setScalar(SCREEN.bright), toneMapped: false });
  const object = new THREE.Group();
  for (const building of buildings) {
    if (building.design === 'big-screen') object.add(boardOf(building, { x: 0, y: 9, z: 0.58, width: SCREEN.width, height: SCREEN.height }, material));
  }
  let shown = '';
  let next = 0;
  return {
    object,
    update(race: RaceSnapshot | undefined, seconds: number) {
      if (seconds < next) return;
      next = seconds + SCREEN_EVERY;
      const what = screenOf(race, name);
      const key = JSON.stringify(what);
      if (key === shown) return;
      shown = key;
      paintScreen(context, w, h, what);
      texture.needsUpdate = true;
    },
  };
}

/** What a big screen shows: a heading, and either lines of the standings or a few words under it. */
interface Shown {
  heading: string;
  lines: { place: number; name: string; livery?: number; end: string }[];
  words: string[];
}

function screenOf(race: RaceSnapshot | undefined, name: string): Shown {
  if (race && (race.phase === 'racing' || race.showing)) {
    const leader = race.standings[0];
    return {
      heading: race.showing || !leader ? 'ФІНІШ' : `КОЛО ${Math.min(race.laps, leader.laps + 1)} / ${race.laps}`,
      lines: race.standings.map((standing, i) => ({ place: i + 1, name: racerName(standing), livery: standing.rival, end: racerResult(standing) })),
      words: [],
    };
  }
  if (race?.phase === 'lights') return { heading: 'УВАГА!', lines: [], words: ['рушай, коли червоні вогні згаснуть'] };
  return {
    heading: name.toUpperCase(),
    lines: [],
    words: ['стань автомобілем у рожеву рамку', `на старті — і заїзд почнеться`, race?.best !== undefined ? `найкраще коло: ${raceTime(race.best)}` : 'три кола · п’ять суперників'],
  };
}

function paintScreen(c: CanvasRenderingContext2D, w: number, h: number, { heading, lines, words }: Shown) {
  const { board, letters, pink, cyan, dim } = COLOURS.signs;
  c.shadowBlur = 0;
  c.fillStyle = board;
  c.fillRect(0, 0, w, h);
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  const top = lines.length > 0 ? h * 0.11 : h * 0.3;
  fitFont(c, heading, lines.length > 0 ? h * 0.13 : h * 0.24, w * 0.9);
  c.shadowColor = pink;
  c.shadowBlur = h * 0.04;
  c.fillStyle = pink;
  c.fillText(heading, w / 2, top);
  c.fillStyle = letters;
  c.fillText(heading, w / 2, top);
  c.shadowBlur = 0;
  words.forEach((text, i) => {
    fitFont(c, text, h * 0.085, w * 0.9);
    c.fillStyle = i === words.length - 1 && words.length > 1 ? cyan : letters;
    c.fillText(text, w / 2, h * (0.58 + i * 0.13));
  });
  lines.forEach(({ place, name, livery, end }, i) => {
    const y = h * (0.255 + i * 0.13);
    const players = livery === undefined;
    if (players) {
      c.fillStyle = pink;
      c.fillRect(w * 0.03, y - h * 0.056, w * 0.94, h * 0.112);
    }
    c.font = `800 ${h * 0.085}px system-ui, sans-serif`;
    c.textAlign = 'right';
    c.fillStyle = players ? letters : cyan;
    c.fillText(String(place), w * 0.1, y);
    c.fillStyle = players ? letters : COLOURS.liveries[livery]!.body;
    c.fillRect(w * 0.125, y - h * 0.032, w * 0.022, h * 0.064);
    c.textAlign = 'left';
    c.fillStyle = letters;
    c.fillText(name, w * 0.17, y);
    c.textAlign = 'right';
    c.fillStyle = players ? letters : dim;
    c.fillText(end, w * 0.96, y);
  });
}
