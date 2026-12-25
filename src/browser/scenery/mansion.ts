import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CityLayout } from '../../game/district';
import type { Box } from '../../game/geometry';
import { FLAT_FURNITURE, MANSION, mansionParts, type Mansion, type MansionSide } from '../../game/mansion';
import { childNamed } from '../assets';
import { boxGeometry, canvasTexture, glowMaterial, type SolidScenery } from './helpers';
import { dimIndoors, wallAround, type Opening } from './home';
import { PALETTE } from './palette';

const COLOURS = PALETTE.mansion;

/** A window frame, how thick (m); a doorway's threshold, how high. */
const FRAME = 0.07;
const THRESHOLD = 0.03;
/** The lights in the ceilings (m): square, one every so many metres each way. */
const CEILING_LIGHT = { size: 0.5, every: 4 };
/** The parapets round the roof terraces (m): a white wall this high, glass over it up to the solid's top. */
const PARAPET_WALL = 0.45;
/** How many metres one repeat of the parquet's texture covers, and of the bathroom's marble tiles. */
const PARQUET_METRES = 2.4;
const MARBLE_METRES = 1.2;
/** The Hedge's leaves: how many metres one repeat of their texture covers. */
export const HEDGE_METRES = 2;
/** The stone posts either side of each gate (m): how wide, how high, and the lamp on top. */
const GATE_POST = { width: 0.7, height: 2.9 };
/** How much of the light outside reaches in (see dimIndoors), and the white walls' own light against the sunset's tint. */
const WHITE_GLOW = 0.2;

/** A furnishing's model turned to face `facing`: its front looks +Z, south. */
const TURN: Record<MansionSide, number> = { south: 0, west: -Math.PI / 2, north: Math.PI, east: Math.PI / 2 };

/** Every Mansion (see createMansion). */
export function createMansions(city: CityLayout, props: GLTF): SolidScenery {
  const group = new THREE.Group();
  const obstacles: THREE.Object3D[] = [];
  for (const mansion of city.mansions) {
    const built = createMansion(mansion, props);
    group.add(built.group);
    obstacles.push(...built.obstacles);
  }
  return { group, obstacles };
}

/**
 * The Mansion: white, modern, two storeys under a flat roof, tall windows of clear glass in dark frames all round; its
 * garage wing at the east end (its doors are drawn with the City's other garage doors); a band of warm stone between
 * the storeys. Inside, wooden floors, the stairs, warm lights in the ceilings, its furniture. On the roofs the terraces'
 * pale stone, glass over low white walls round them, the stair house. Behind it, the pool: its water, its white coping
 * and steps. Round the grounds the Hedge, stone posts at its gates.
 */
function createMansion(mansion: Mansion, props: GLTF) {
  const { floor, levels, house, garage, grounds, pool } = mansion;
  const parts = mansionParts(mansion);
  const { wall, slab } = MANSION;
  const [X, Z] = [(local: number) => grounds.west + local, (local: number) => grounds.north + local];
  const edges = (b: Box) => [b.center.x - b.halfExtents.x, b.center.x + b.halfExtents.x, b.center.z - b.halfExtents.z, b.center.z + b.halfExtents.z] as const;
  const [west, split, north, south] = edges(house);
  const [, east, , garageSouth] = edges(garage);
  const [l0, l1, l2] = levels;

  /** Windows from–to along a wall (local metres), from `bottom` (over level `level`) up to `top`. */
  const windows = (along: (local: number) => number, level: number, spans: [number, number][], bottom = 0.3, top = 2.95): Opening[] =>
    spans.map(([a, b]) => ({ a0: along(a), a1: along(b), y0: level + bottom, y1: level + top }));
  const door = ({ from, to, bottom, height }: { from: number; to: number; bottom: number; height: number }): Opening => ({ a0: from, a1: to, y0: bottom, y1: bottom + height });
  const upper = (spans: [number, number][], along: (local: number) => number) => windows(along, l1, spans, 0.25, 2.95);
  type Wall = { axis: 'x' | 'z'; a0: number; a1: number; t0: number; t1: number; bottom: number; top: number; doors: Opening[]; windows: Opening[] };
  const walls: Wall[] = [
    // The house's front: the front door, tall windows either side downstairs, the bedrooms' windows upstairs.
    {
      axis: 'x', a0: west, a1: split, t0: south - wall, t1: south, bottom: l0, top: l2, doors: [door(mansion.frontDoor)],
      windows: [...windows(X, l0, [[26, 32], [33, 38.8], [43.6, 47.4], [49, 54], [55, 59]]), ...upper([[26, 30], [31, 35.4], [37, 41], [43, 47.4], [49, 53], [55, 59]], X)],
    },
    // Its back: the back door out to the pool, windows over the garden.
    {
      axis: 'x', a0: west, a1: split, t0: north, t1: north + wall, bottom: l0, top: l2, doors: [door(mansion.backDoor)],
      windows: [...windows(X, l0, [[38, 43.2], [48.6, 53], [54.5, 59]]), ...upper([[46, 58.5]], X)],
    },
    {
      axis: 'z', a0: north + wall, a1: south - wall, t0: west, t1: west + wall, bottom: l0, top: l2, doors: [],
      windows: [...windows(Z, l0, [[57, 63], [66, 76.5]]), ...upper([[57.5, 63.4], [64.6, 70.5], [71.5, 77]], Z)],
    },
    // Between the house and the garage: the doorway into it, the door out onto its roof upstairs.
    {
      axis: 'z', a0: north + wall, a1: south - wall, t0: split - wall, t1: split, bottom: l0, top: l2, doors: [door(mansion.garageDoorway), door(mansion.roofDoorway)],
      windows: [...windows(Z, l0, [[73, 77]], 0.9), ...upper([[55, 59], [73, 77]], Z)],
    },
    // The garage: high windows along its back and east side; its doors along its front.
    { axis: 'x', a0: split, a1: east, t0: north, t1: north + wall, bottom: l0, top: l1 - slab, doors: [], windows: windows(X, l0, [[62, 72], [73, 82]], 2, 2.9) },
    { axis: 'z', a0: north + wall, a1: garageSouth - wall, t0: east - wall, t1: east, bottom: l0, top: l1 - slab, doors: [], windows: windows(Z, l0, [[56, 70]], 2, 2.9) },
    {
      axis: 'x', a0: split, a1: east, t0: garageSouth - wall, t1: garageSouth, bottom: l0, top: l1 - slab, windows: [],
      doors: mansion.garageDoors.map(({ x, width, height }) => ({ a0: x - width / 2, a1: x + width / 2, y0: l0, y1: l0 + height })),
    },
    // Inside, the walls between the rooms.
    ...mansion.partitions.map(({ axis, a0, a1, t0, t1, bottom, top, doors }) => ({ axis, a0, a1, t0, t1, bottom, top, windows: [], doors: doors.map(door) })),
  ];

  const white: THREE.BufferGeometry[] = [];
  const frames: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  const cuboid = (into: THREE.BufferGeometry[], x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
    into.push(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  for (const { axis, a0, a1, t0, t1, bottom, top, doors, windows: panes } of walls) {
    white.push(...wallAround(axis, a0, a1, t0, t1, bottom, top, [...doors, ...panes]));
    const middle = (t0 + t1) / 2;
    const along = (into: THREE.BufferGeometry[], b0: number, b1: number, y0: number, y1: number, depth: number) =>
      axis === 'x' ? cuboid(into, b0, b1, y0, y1, middle - depth / 2, middle + depth / 2) : cuboid(into, middle - depth / 2, middle + depth / 2, y0, y1, b0, b1);
    for (const { a0: w0, a1: w1, y0, y1 } of panes) {
      const depth = t1 - t0 - 0.04;
      along(frames, w0, w0 + FRAME, y0, y1, depth);
      along(frames, w1 - FRAME, w1, y0, y1, depth);
      along(frames, w0, w1, y0, y0 + FRAME, depth);
      along(frames, w0, w1, y1 - FRAME, y1, depth);
      // Tall panes, a slim mullion every metre and a half or so.
      const bars = Math.max(0, Math.round((w1 - w0) / 1.6) - 1);
      for (let i = 1; i <= bars; i++) {
        const at = w0 + ((w1 - w0) * i) / (bars + 1);
        along(frames, at - FRAME / 2, at + FRAME / 2, y0, y1, depth);
      }
      const pane = new THREE.PlaneGeometry(w1 - w0, y1 - y0);
      if (axis === 'z') pane.rotateY(Math.PI / 2);
      glass.push(axis === 'x' ? pane.translate((w0 + w1) / 2, (y0 + y1) / 2, middle) : pane.translate(middle, (y0 + y1) / 2, (w0 + w1) / 2));
    }
    for (const { a0: d0, a1: d1, y0, y1 } of doors) {
      along(frames, d0, d0 + FRAME, y0, y1, t1 - t0 + 0.02);
      along(frames, d1 - FRAME, d1, y0, y1, t1 - t0 + 0.02);
      along(frames, d0 + FRAME, d1 - FRAME, y1 - FRAME, y1, t1 - t0 + 0.02);
      along(frames, d0 + FRAME, d1 - FRAME, y0, y0 + THRESHOLD, t1 - t0 + 0.04);
    }
  }
  // A band of warm stone round the house between its storeys, and along the top of its walls and the garage's.
  const band = 0.25;
  cuboid(trim, west - 0.05, split, l1 - band, l1, south, south + 0.05);
  cuboid(trim, west - 0.05, split, l1 - band, l1, north - 0.05, north);
  cuboid(trim, west - 0.05, west, l1 - band, l1, north - 0.05, south + 0.05);
  cuboid(trim, split, east + 0.05, l1 - band, l1, garageSouth, garageSouth + 0.05);
  cuboid(trim, split, east + 0.05, l1 - band, l1, north - 0.05, north);
  cuboid(trim, east, east + 0.05, l1 - band, l1, north - 0.05, garageSouth + 0.05);

  // The slabs: white, wood on the floors inside, the terraces' stone on the roofs; the stairs; the ceilings' lights.
  const wood: THREE.BufferGeometry[] = [];
  const deck: THREE.BufferGeometry[] = [];
  const concrete: THREE.BufferGeometry[] = [];
  const plane = (into: THREE.BufferGeometry[], x0: number, x1: number, z0: number, z1: number, y: number) =>
    into.push(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2));
  plane(wood, west + wall, split - wall, north + wall, south - wall, l0 + 0.01);
  // The bathroom's floor: marble tiles over the boards.
  const marble: THREE.BufferGeometry[] = [];
  plane(marble, X(54.075), split - wall, Z(64.075), south - wall, l1 + 0.01);
  plane(concrete, split, east - wall, north + wall, garageSouth, l0 + 0.01);
  white.push(...parts.floors.map(boxGeometry));
  for (const { center: c, halfExtents: h } of parts.floors) {
    const top = c.y + h.y;
    const indoors = Math.abs(top - l1) < 0.01 && c.x < split;
    plane(indoors ? wood : deck, c.x - h.x, c.x + h.x, c.z - h.z, c.z + h.z, top + 0.005);
  }
  const stairs = parts.stairs.map(boxGeometry);
  const lights: THREE.BufferGeometry[] = [];
  const stairwell = (x: number, z: number) => x > X(MANSION.stairs.west) - 0.8 && x < X(MANSION.stairs.west + 7.5) + 0.5 && z < north + wall + 2 * MANSION.stairs.width + 0.9;
  for (const [ceiling, x0, x1, z1] of [[l1 - slab, west, split, south], [l2 - slab, west, split, south], [l1 - slab, split, east, garageSouth]] as const) {
    for (let x = x0 + CEILING_LIGHT.every / 2; x < x1 - 1; x += CEILING_LIGHT.every) {
      for (let z = north + CEILING_LIGHT.every / 2; z < z1 - 1; z += CEILING_LIGHT.every) {
        if (!stairwell(x, z)) lights.push(new THREE.BoxGeometry(CEILING_LIGHT.size, 0.04, CEILING_LIGHT.size).translate(x, ceiling - 0.03, z));
      }
    }
  }

  // Railings: glass under a metal rail; the parapets: a low white wall, glass over it, a metal rail on top.
  const metal: THREE.BufferGeometry[] = [];
  const glassOver = (b: Box, from: number) => {
    const [x0, x1, z0, z1] = edges(b);
    const top = b.center.y + b.halfExtents.y;
    cuboid(metal, x0, x1, top - 0.05, top, z0, z1);
    const pane = x1 - x0 > z1 - z0 ? new THREE.PlaneGeometry(x1 - x0, top - 0.05 - from) : new THREE.PlaneGeometry(z1 - z0, top - 0.05 - from).rotateY(Math.PI / 2);
    glass.push(pane.translate(b.center.x, (from + top - 0.05) / 2, b.center.z));
  };
  // Over each step of the second flight a piece of railing: drawn as one sloping glass panel under a sloping rail along
  // each side, a post at each end; the others level.
  const flight = MANSION.stairs.tread;
  const sloping = new Map<number, Box[]>();
  for (const rail of parts.railings) {
    const steps = Math.abs(2 * rail.halfExtents.x - flight) < 1e-6 && rail.halfExtents.z < 0.05;
    if (steps) sloping.set(rail.center.z, [...(sloping.get(rail.center.z) ?? []), rail]);
    else glassOver(rail, rail.center.y - rail.halfExtents.y);
  }
  for (const [z, pieces] of sloping) {
    pieces.sort((a, b) => a.center.x - b.center.x);
    const [first, last] = [pieces[0]!, pieces[pieces.length - 1]!];
    // Along the steps' nosings: from the low end's top step edge to the high end's.
    const bottomOf = (b: Box) => b.center.y - b.halfExtents.y;
    const [xHigh, xLow] = [first.center.x - first.halfExtents.x, last.center.x + last.halfExtents.x];
    const [yHigh, yLow] = [bottomOf(first), bottomOf(last)];
    const height = MANSION.railing.height;
    const [run, climb] = [xLow - xHigh, yLow - yHigh];
    const pane = new THREE.PlaneGeometry(run, height - 0.05);
    const position = pane.getAttribute('position');
    for (let i = 0; i < position.count; i++) position.setY(i, position.getY(i) + (position.getX(i) / run) * climb);
    pane.computeVertexNormals();
    glass.push(pane.translate((xHigh + xLow) / 2, (yHigh + yLow + height - 0.05) / 2, z));
    metal.push(
      new THREE.BoxGeometry(Math.hypot(run, climb) + 0.04, 0.05, 0.08).rotateZ(Math.atan2(climb, run)).translate((xHigh + xLow) / 2, (yHigh + yLow) / 2 + height - 0.025, z),
    );
    cuboid(metal, xHigh - 0.03, xHigh + 0.03, yHigh, yHigh + height, z - 0.03, z + 0.03);
    cuboid(metal, xLow - 0.03, xLow + 0.03, yLow, yLow + height, z - 0.03, z + 0.03);
  }
  // A wooden handrail on brackets along the back wall, up the first flight.
  {
    const [x0, x1] = [X(MANSION.stairs.west), X(MANSION.stairs.west + MANSION.stairs.steps * flight)];
    const [y0, y1] = [l0 + 0.9, l1 + 0.9];
    const z = north + wall + 0.06;
    stairs.push(new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0), 0.05, 0.05).rotateZ(Math.atan2(y1 - y0, x1 - x0)).translate((x0 + x1) / 2, (y0 + y1) / 2, z));
    for (let x = x0 + 0.5; x < x1; x += 1.5) cuboid(metal, x - 0.015, x + 0.015, y0 + ((x - x0) / (x1 - x0)) * (y1 - y0) - 0.1, y0 + ((x - x0) / (x1 - x0)) * (y1 - y0), north + wall, z);
  }
  for (const parapet of parts.parapets) {
    const [x0, x1, z0, z1] = edges(parapet);
    const bottom = parapet.center.y - parapet.halfExtents.y;
    cuboid(white, x0, x1, bottom, bottom + PARAPET_WALL, z0, z1);
    glassOver(parapet, bottom + PARAPET_WALL);
  }
  white.push(...parts.stairHouse.map(boxGeometry));

  // The pool: its water just under the paving, a white coping round its edge, white steps down at its west end.
  const [p0, p1, q0, q1] = edges(pool);
  const coping: THREE.BufferGeometry[] = [...parts.poolSteps.map(boxGeometry)];
  const c = 0.5;
  cuboid(coping, p0 - c, p1 + c, floor, floor + 0.04, q0 - c, q0);
  cuboid(coping, p0 - c, p1 + c, floor, floor + 0.04, q1, q1 + c);
  cuboid(coping, p0 - c, p0, floor, floor + 0.04, q0, q1);
  cuboid(coping, p1, p1 + c, floor, floor + 0.04, q0, q1);
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(p1 - p0, q1 - q0).rotateX(-Math.PI / 2).translate((p0 + p1) / 2, mansion.water, (q0 + q1) / 2),
    new THREE.MeshStandardMaterial({ color: COLOURS.water, emissive: COLOURS.water, emissiveIntensity: 0.25, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.6, depthWrite: false }),
  );

  // The Hedge, its leaves; the stone posts at its gates, a lamp on each.
  const hedge = mergeGeometries([...parts.hedge, ...parts.maze].map((box) => worldUV(boxGeometry(box), HEDGE_METRES)));
  const posts: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  const t = MANSION.hedge.thickness;
  for (const { from, to } of mansion.gates) {
    for (const x of [from, to]) {
      const w = GATE_POST.width / 2;
      // Over the Hedge's end, a little into the gate, so no face of it lies on one of the Hedge's.
      const [x0, x1] = x === from ? [x - w * 2, x + 0.03] : [x - 0.03, x + w * 2];
      cuboid(posts, x0, x1, floor, floor + GATE_POST.height, grounds.south - t - 0.05, grounds.south + 0.05);
      lamps.push(new THREE.SphereGeometry(0.18, 12, 8).translate((x0 + x1) / 2, floor + GATE_POST.height + 0.18, grounds.south - t / 2));
    }
  }

  const material = (color: string, options: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...options });
  const mesh = (geometries: THREE.BufferGeometry[], m: THREE.Material) => new THREE.Mesh(mergeGeometries(geometries), m);
  const shell = mesh(white, material(COLOURS.wall, { emissive: COLOURS.wall, emissiveIntensity: WHITE_GLOW }));
  const panes = mesh(glass, new THREE.MeshStandardMaterial({ color: COLOURS.glass, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
  const leaves = new THREE.Mesh(hedge, new THREE.MeshStandardMaterial({ map: hedgeTexture(), color: '#ffffff', roughness: 1 }));
  const group = new THREE.Group();
  group.add(
    shell,
    panes,
    mesh(trim, material(COLOURS.trim, { roughness: 0.7 })),
    mesh(frames, material(COLOURS.frame, { roughness: 0.4, metalness: 0.4 })),
    mesh(wood.map((plane) => worldUV(plane, PARQUET_METRES)), new THREE.MeshStandardMaterial({ map: parquetTexture(), roughness: 0.55 })),
    mesh(marble.map((plane) => worldUV(plane, MARBLE_METRES)), new THREE.MeshStandardMaterial({ map: marbleTilesTexture(), roughness: 0.25 })),
    mesh(deck, material(COLOURS.deck, { roughness: 0.8 })),
    mesh(concrete, material(COLOURS.garageFloor, { roughness: 0.95 })),
    mesh(stairs, material(COLOURS.stairs, { roughness: 0.6 })),
    mesh(metal, material(COLOURS.metal, { roughness: 0.35, metalness: 0.7 })),
    mesh(lights, glowMaterial(COLOURS.light, 1.3)),
    mesh(coping, material(COLOURS.coping, { roughness: 0.5 })),
    water,
    leaves,
    mesh(posts, material(COLOURS.post, { roughness: 0.7 })),
    mesh(lamps, glowMaterial(COLOURS.light, 1.8)),
  );

  // Its furniture, each piece its model, turned to face its way, standing on its floor.
  for (const { kind, box, facing } of mansion.furniture) {
    const model = childNamed(props.scene, kind, 'mansion-props.glb').clone();
    model.position.set(0, 0, 0);
    model.rotation.set(0, 0, 0);
    // A rug's model is a metre square: stretched to its size. Every other model is made at its piece's size.
    if (FLAT_FURNITURE.has(kind)) {
      const sideways = facing === 'east' || facing === 'west';
      model.scale.set(2 * (sideways ? box.halfExtents.z : box.halfExtents.x), 1, 2 * (sideways ? box.halfExtents.x : box.halfExtents.z));
    }
    const holder = new THREE.Group();
    holder.add(model);
    holder.rotation.y = TURN[facing];
    holder.position.set(box.center.x, box.center.y - box.halfExtents.y, box.center.z);
    group.add(holder);
  }

  // Indoors, inside the house's and the garage's walls up to their ceilings: only some of the light outside, the lamps.
  const rooms = [
    { west: west + wall / 2, east: split - wall / 2, bottom: floor - 1, top: l2 - slab - 0.01, north: north + wall / 2, south: south - wall / 2 },
    { west: split - wall / 2, east: east - wall / 2, bottom: floor - 1, top: l1 - slab - 0.01, north: north + wall / 2, south: garageSouth - wall / 2 },
  ];
  const dimmed = new Set<THREE.Material>();
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    // The models' materials are shared by every copy: each is dimmed once.
    for (const m of Array.isArray(object.material) ? object.material : [object.material]) {
      if (m instanceof THREE.MeshStandardMaterial && !m.transparent && !m.userData.indoors && !dimmed.has(m)) {
        dimmed.add(m);
        dimIndoors(m, rooms);
      }
    }
  });
  return { group, obstacles: [shell, panes, leaves] };
}

/** `geometry`, a box, its UVs laid out in world metres on every face, one repeat every `metres`. */
function worldUV(geometry: THREE.BufferGeometry, metres: number) {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const [u, v] = Math.abs(normal.getX(i)) > 0.5 ? [z, y] : Math.abs(normal.getY(i)) > 0.5 ? [x, z] : [x, y];
    uv.setXY(i, u / metres, v / metres);
  }
  return geometry;
}

/** The Hedge's leaves: dark green, thick with small leaves in lighter greens. */
export function hedgeTexture() {
  const size = 256;
  const texture = canvasTexture(size, size, (c) => {
    c.fillStyle = COLOURS.hedge;
    c.fillRect(0, 0, size, size);
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 1400; i++) {
      const [x, y, r] = [random() * size, random() * size, 3 + random() * 6];
      const shade = random();
      c.fillStyle = shade < 0.4 ? '#24552a' : shade < 0.8 ? COLOURS.hedgeLight : '#63a556';
      c.beginPath();
      c.ellipse(x, y, r, r * 0.6, random() * Math.PI, 0, Math.PI * 2);
      c.fill();
    }
  });
  return texture;
}

/** Oak parquet: warm boards of many tones in staggered rows, their grain along them; a repeat 512 pixels square. */
function parquetTexture() {
  const size = 512;
  return canvasTexture(size, size, (c) => {
    c.fillStyle = '#a87a4f';
    c.fillRect(0, 0, size, size);
    let seed = 11;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const [long, short] = [128, 32];
    for (let row = -2; row < size / short + 2; row++) {
      for (let col = -2; col < size / long + 2; col++) {
        const tone = 0.93 + random() * 0.14;
        c.fillStyle = `rgb(${Math.round(168 * tone)}, ${Math.round(122 * tone)}, ${Math.round(79 * tone)})`;
        c.save();
        // Each row half a board along from the last.
        c.translate(col * long + ((row % 2) * long) / 2, row * short);
        c.fillRect(0, 0, long - 2, short - 2);
        c.fillStyle = 'rgba(60, 35, 18, 0.18)';
        for (let grain = 4; grain < short - 2; grain += 6) c.fillRect(0, grain, long - 2, 1);
        c.restore();
      }
    }
  });
}

/** White marble tiles, grey veins over them, thin grout between, a repeat of four tiles. */
function marbleTilesTexture() {
  const size = 512;
  return canvasTexture(size, size, (c) => {
    c.fillStyle = '#f1efec';
    c.fillRect(0, 0, size, size);
    let seed = 5;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    c.strokeStyle = 'rgba(120, 120, 130, 0.35)';
    for (let vein = 0; vein < 14; vein++) {
      c.lineWidth = 0.5 + random() * 1.5;
      c.beginPath();
      let [x, y] = [random() * size, random() * size];
      c.moveTo(x, y);
      for (let step = 0; step < 8; step++) c.lineTo((x += (random() - 0.3) * 60), (y += (random() - 0.5) * 60));
      c.stroke();
    }
    c.fillStyle = '#c9c5bf';
    for (const at of [0, size / 2]) {
      c.fillRect(at, 0, 3, size);
      c.fillRect(0, at, size, 3);
    }
  });
}
