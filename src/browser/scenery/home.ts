import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CityLayout } from '../../game/district';
import type { Box } from '../../game/geometry';
import { HOME, homeParts, type Home } from '../../game/home';
import { GARAGE_DOOR, garageDoorway } from '../../game/garageDoor';
import { boxGeometry, glowMaterial, type SolidScenery } from './helpers';
import { furnitureGeometry } from './homeFurniture';
import { createPosters } from './homePosters';
import { PALETTE } from './palette';

const COLOURS = PALETTE.home;

/**
 * The Home's windows (m): an ordinary one, how wide and high and how high its sill is over its floor, and how far apart
 * their middles are at most; the big picture windows on the ground floor's front; their frames, how thick; how far
 * any window keeps from a corner or a doorway.
 */
const WINDOW = { width: 1.6, height: 1.6, sill: 0.9, spacing: 3.2 };
const PICTURE_WINDOW = { width: 2.6, height: 2.3, sill: 0.25 };
const FRAME = 0.07;
/** How high a doorway's threshold stands over the floor (m). */
const THRESHOLD = 0.03;
const CLEAR = 0.6;
/** The front door, swung open into the house almost flat against the wall (rad), and how thick it is (m). */
const DOOR = { open: (170 * Math.PI) / 180, thickness: 0.06 };
/** The neon line under the edge of the house's roof (m): how thick. */
const NEON = 0.08;
/** How brightly the lamps and bottles in the Home glow. */
const FURNITURE_GLOW = 1.6;
/** How much the white walls light themselves, against the sunset's tint. */
const WHITE_GLOW = 0.22;
/**
 * How much of the light outside reaches in: the sun's (or the moon's) straight in, and the sky's all round. Nothing
 * casts shadows, so without this the rooms would be as bright as the walls out in the sun.
 */
const INDOORS = { direct: 0.15, sky: 0.5, lamps: 0.7 };
/** The lights in the ceilings (m), square, one every so many metres along each floor. */
const CEILING_LIGHT = { size: 0.6, every: 4 };

/** A rectangle on a wall's face: from `a0` to `a1` along it, from `y0` to `y1` up it. */
export interface Opening {
  a0: number;
  a1: number;
  y0: number;
  y1: number;
}

/**
 * A wall along X (`axis` 'x', from `t0` to `t1` thick) or along Z, from `a0` to `a1` along it and `y0` to `y1` up it,
 * as boxes round its `openings`: cut into strips at every opening's sides, each strip whole but where openings are.
 */
export function wallAround(axis: 'x' | 'z', a0: number, a1: number, t0: number, t1: number, y0: number, y1: number, openings: Opening[]) {
  const pieces: THREE.BufferGeometry[] = [];
  const piece = (pa: number, pb: number, py0: number, py1: number) => {
    if (pb - pa < 1e-3 || py1 - py0 < 1e-3) return;
    const [w, h, d] = [pb - pa, py1 - py0, t1 - t0];
    const geometry = axis === 'x' ? new THREE.BoxGeometry(w, h, d) : new THREE.BoxGeometry(d, h, w);
    const [mid, y, across] = [(pa + pb) / 2, (py0 + py1) / 2, (t0 + t1) / 2];
    pieces.push(axis === 'x' ? geometry.translate(mid, y, across) : geometry.translate(across, y, mid));
  };
  const cuts = [...new Set([a0, a1, ...openings.flatMap(({ a0: o0, a1: o1 }) => [o0, o1])])].sort((p, q) => p - q);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [pa, pb] = [cuts[i]!, cuts[i + 1]!];
    const holes = openings.filter(({ a0: o0, a1: o1 }) => o0 < pb - 1e-6 && o1 > pa + 1e-6).sort((p, q) => p.y0 - q.y0);
    let at = y0;
    for (const { y0: h0, y1: h1 } of holes) {
      piece(pa, pb, at, h0);
      at = h1;
    }
    piece(pa, pb, at, y1);
  }
  return pieces;
}

/** Windows along a wall from `a0` to `a1`, evenly spread, clear of its corners and of `doorways` (from–to along it). */
function windowsAlong(a0: number, a1: number, y0: number, height: number, doorways: [number, number][] = [], width = WINDOW.width): Opening[] {
  const free: [number, number][] = [];
  let at = a0 + CLEAR;
  for (const [d0, d1] of [...doorways].sort((p, q) => p[0] - q[0])) {
    free.push([at, d0 - CLEAR]);
    at = d1 + CLEAR;
  }
  free.push([at, a1 - CLEAR]);
  return free.flatMap(([f0, f1]) => {
    const spacing = WINDOW.spacing + width - WINDOW.width;
    const count = Math.floor((f1 - f0 + (spacing - width)) / spacing);
    if (count < 1) return [];
    const step = (f1 - f0) / count;
    return Array.from({ length: count }, (_, i) => {
      const middle = f0 + step * (i + 0.5);
      return { a0: middle - width / 2, a1: middle + width / 2, y0, y1: y0 + height };
    });
  });
}

/** The Homes (see createHome); `update` rolls their garage doors as far open as the snapshot has them, in its order. */
export function createHomes(city: CityLayout): SolidScenery & { update(garageDoors: number[]): void } {
  const group = new THREE.Group();
  const obstacles: THREE.Object3D[] = [];
  const built = city.homes.map(createHome);
  for (const home of built) {
    group.add(home.group);
    obstacles.push(...home.obstacles);
  }
  return { group, obstacles, update: (garageDoors) => built.forEach((home, index) => home.rollGarageDoor(garageDoors[index] ?? 0)) };
}

/**
 * The Player's Home, white and modern: a two-storey house under a flat roof, a neon line under its edge, with a
 * one-storey garage at its east end. Windows of clear glass in slim dark frames all round, big picture windows on the
 * ground floor's front; the front door standing open into the house, the garage door (see garageDoorSections) shut or rolled up under its ceiling.
 * Inside: wooden floors, the stairs up along the north wall to the upper floor, a glass railing round the stairwell,
 * warm lights in the ceilings; the garage's concrete floor.
 */
function createHome(home: Home): SolidScenery & { rollGarageDoor(open: number): void } {
  const { floor, house, garage, door, garageDoor, innerDoor, upstairs } = home;
  const { wall, storey } = HOME;
  const parts = homeParts(home);
  const [west, split, east] = [house.center.x - house.halfExtents.x, garage.center.x - garage.halfExtents.x, garage.center.x + garage.halfExtents.x];
  const [north, south] = [house.center.z - house.halfExtents.z, house.center.z + house.halfExtents.z];
  const [houseTop, garageTop] = [floor + 2 * storey, upstairs];
  const [ground, first] = [floor + WINDOW.sill, upstairs + WINDOW.sill];

  // Each wall's doorways and windows.
  const frontDoor: Opening = { a0: door.from, a1: door.to, y0: floor, y1: floor + door.height };
  const pictureWindows = windowsAlong(west, split - wall, floor + PICTURE_WINDOW.sill, PICTURE_WINDOW.height, [[door.from, door.to]], PICTURE_WINDOW.width);
  const walls: { axis: 'x' | 'z'; a0: number; a1: number; t0: number; t1: number; bottom?: number; top: number; doors: Opening[]; windows: Opening[] }[] = [
    {
      axis: 'x', a0: west, a1: split, t0: north, t1: north + wall, top: houseTop, doors: [],
      windows: [...windowsAlong(west, split, ground, WINDOW.height), ...windowsAlong(west, split, first, WINDOW.height)],
    },
    {
      axis: 'z', a0: north, a1: south, t0: west, t1: west + wall, top: houseTop, doors: [],
      windows: [...windowsAlong(north, south, ground, WINDOW.height), ...windowsAlong(north, south, first, WINDOW.height)],
    },
    {
      axis: 'x', a0: west, a1: split, t0: south - wall, t1: south, top: houseTop, doors: [frontDoor],
      windows: [...pictureWindows, ...windowsAlong(west, split, first, WINDOW.height)],
    },
    {
      // Between the house and the garage: the doorway through it; over the garage's roof, the upper floor's windows.
      axis: 'z', a0: north, a1: south, t0: split - wall, t1: split, top: houseTop,
      doors: [{ a0: innerDoor.from, a1: innerDoor.to, y0: floor, y1: floor + innerDoor.height }],
      windows: windowsAlong(north, south, first, WINDOW.height),
    },
    {
      axis: 'x', a0: split, a1: east, t0: north, t1: north + wall, top: garageTop, doors: [],
      windows: windowsAlong(split, east, ground + 0.4, WINDOW.height - 0.6),
    },
    {
      axis: 'z', a0: north, a1: south, t0: east - wall, t1: east, top: garageTop, doors: [],
      windows: windowsAlong(north, south, ground + 0.4, WINDOW.height - 0.6),
    },
    {
      axis: 'x', a0: split, a1: east, t0: south - wall, t1: south, top: garageTop,
      doors: [{ a0: garageDoor.from, a1: garageDoor.to, y0: floor, y1: floor + garageDoor.height }],
      windows: [],
    },
    // Inside, the walls between the rooms, with their doorways.
    ...home.partitions.map(({ axis, a0, a1, t0, t1, bottom, top, doors }) => ({
      axis, a0, a1, t0, t1, bottom, top, windows: [],
      doors: doors.map(({ from, to, height }) => ({ a0: from, a1: to, y0: bottom, y1: bottom + height })),
    })),
  ];

  const white: THREE.BufferGeometry[] = [];
  const frames: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  /** A box from (x0, y0, z0) to (x1, y1, z1), into `into`. */
  const cuboid = (into: THREE.BufferGeometry[], x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
    into.push(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  for (const { axis, a0, a1, t0, t1, bottom = floor, top, doors, windows } of walls) {
    white.push(...wallAround(axis, a0, a1, t0, t1, bottom, top, [...doors, ...windows]));
    const middle = (t0 + t1) / 2;
    /** A box along the wall from `b0` to `b1`, up from `y0` to `y1`, `depth` thick across it. */
    const along = (into: THREE.BufferGeometry[], b0: number, b1: number, y0: number, y1: number, depth: number) =>
      axis === 'x'
        ? cuboid(into, b0, b1, y0, y1, middle - depth / 2, middle + depth / 2)
        : cuboid(into, middle - depth / 2, middle + depth / 2, y0, y1, b0, b1);
    for (const { a0: w0, a1: w1, y0, y1 } of windows) {
      // The frame round it, set in the wall's thickness, a bar across its middle; the glass in it.
      const depth = t1 - t0 - 0.04;
      along(frames, w0, w0 + FRAME, y0, y1, depth);
      along(frames, w1 - FRAME, w1, y0, y1, depth);
      along(frames, w0, w1, y0, y0 + FRAME, depth);
      along(frames, w0, w1, y1 - FRAME, y1, depth);
      along(frames, (w0 + w1) / 2 - FRAME / 2, (w0 + w1) / 2 + FRAME / 2, y0, y1, depth);
      const pane = new THREE.PlaneGeometry(w1 - w0, y1 - y0);
      if (axis === 'z') pane.rotateY(Math.PI / 2);
      glass.push(axis === 'x' ? pane.translate((w0 + w1) / 2, (y0 + y1) / 2, middle) : pane.translate(middle, (y0 + y1) / 2, (w0 + w1) / 2));
    }
    for (const { a0: d0, a1: d1, y1 } of doors) {
      // The doorway's frame, its jambs and the head, just inside it: no face of it on a face of the wall's.
      along(frames, d0, d0 + FRAME, bottom, y1, t1 - t0 + 0.02);
      along(frames, d1 - FRAME, d1, bottom, y1, t1 - t0 + 0.02);
      along(frames, d0 + FRAME, d1 - FRAME, y1 - FRAME, y1, t1 - t0 + 0.02);
      // The threshold across its foot, between the jambs, over the wall's whole thickness: low enough to step over unseen.
      along(frames, d0 + FRAME, d1 - FRAME, bottom, bottom + THRESHOLD, t1 - t0 + 0.04);
    }
  }
  white.push(...parts.roofs.map(boxGeometry));
  // A low parapet round each roof's edge, in the trim's grey.
  const trim: THREE.BufferGeometry[] = [];
  for (const roof of parts.roofs) {
    const { center: c, halfExtents: h } = roof;
    const [y0, y1] = [c.y + h.y, c.y + h.y + 0.35];
    const t = 0.2;
    cuboid(trim, c.x - h.x, c.x + h.x, y0, y1, c.z - h.z, c.z - h.z + t);
    cuboid(trim, c.x - h.x, c.x + h.x, y0, y1, c.z + h.z - t, c.z + h.z);
    cuboid(trim, c.x - h.x, c.x - h.x + t, y0, y1, c.z - h.z, c.z + h.z);
    cuboid(trim, c.x + h.x - t, c.x + h.x, y0, y1, c.z - h.z, c.z + h.z);
  }
  // The band between the storeys outside, round the house.
  const band = 0.18;
  cuboid(trim, west - 0.04, split + 0.001, upstairs - band, upstairs, south - 0.001, south + 0.04);
  cuboid(trim, west - 0.04, split, upstairs - band, upstairs, north - 0.04, north + 0.001);
  cuboid(trim, west - 0.04, west + 0.001, upstairs - band, upstairs, north - 0.04, south + 0.04);

  // Inside: the floors, the upper floor's slab (white under, wood on top), the stairs, the lights in the ceilings.
  const wood: THREE.BufferGeometry[] = [];
  const concrete: THREE.BufferGeometry[] = [];
  const floorPlane = (into: THREE.BufferGeometry[], x0: number, x1: number, z0: number, z1: number, y: number) =>
    into.push(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2));
  floorPlane(wood, west + wall, split - wall, north + wall, south - wall, floor + 0.01);
  floorPlane(concrete, split, east - wall, north + wall, south, floor + 0.01);
  white.push(...parts.floors.map(boxGeometry));
  for (const { center: c, halfExtents: h } of parts.floors) floorPlane(wood, c.x - h.x, c.x + h.x, c.z - h.z, c.z + h.z, c.y + h.y + 0.005);
  wood.push(...parts.stairs.map((step: Box) => boxGeometry(step)));
  const lights: THREE.BufferGeometry[] = [];
  for (const [ceiling, x0, x1] of [
    [upstairs - HOME.slab, west, split],
    [houseTop, west, split],
    [garageTop, split, east],
  ] as const) {
    for (let x = x0 + CEILING_LIGHT.every / 2; x < x1 - 1; x += CEILING_LIGHT.every) {
      for (const z of [north + (south - north) * 0.3, north + (south - north) * 0.7]) {
        const inStairwell = ceiling < upstairs && x > home.stairwell.west - 0.5 && x < home.stairwell.east + 0.5 && z < home.stairwell.south + 0.5;
        if (!inStairwell) lights.push(new THREE.BoxGeometry(CEILING_LIGHT.size, 0.04, CEILING_LIGHT.size).translate(x, ceiling - 0.03, z));
      }
    }
  }

  // The railing: glass panels under a metal handrail.
  const metal: THREE.BufferGeometry[] = [];
  for (const { center: c, halfExtents: h } of parts.railing) {
    const [x0, x1, z0, z1, y0, y1] = [c.x - h.x, c.x + h.x, c.z - h.z, c.z + h.z, c.y - h.y, c.y + h.y];
    cuboid(metal, x0 - 0.02, x1 + 0.02, y1 - 0.05, y1, z0 - 0.02, z1 + 0.02);
    const pane = h.x > h.z ? new THREE.PlaneGeometry(x1 - x0, y1 - y0 - 0.05) : new THREE.PlaneGeometry(z1 - z0, y1 - y0 - 0.05).rotateY(Math.PI / 2);
    glass.push(pane.translate(c.x, (y0 + y1 - 0.05) / 2, c.z));
  }

  // The handrail up the stairs' open side: a glass panel along the slope of the steps under a sloping metal rail, a
  // post at its foot; level over the top step, where it meets the railing upstairs.
  {
    const steps = parts.handrail;
    const [foot, top] = [steps[0]!, steps[steps.length - 1]!];
    const z = foot.center.z;
    const [x0, x1, end] = [foot.center.x - foot.halfExtents.x, top.center.x - top.halfExtents.x, top.center.x + top.halfExtents.x];
    const [y0, y1] = [foot.center.y - foot.halfExtents.y, top.center.y - top.halfExtents.y];
    const height = HOME.railing.height;
    const [run, climb] = [x1 - x0, y1 - y0];
    const pane = new THREE.PlaneGeometry(run, height - 0.05);
    const position = pane.getAttribute('position');
    for (let i = 0; i < position.count; i++) position.setY(i, position.getY(i) + (position.getX(i) / run) * climb);
    pane.computeVertexNormals();
    glass.push(pane.translate((x0 + x1) / 2, (y0 + y1 + height - 0.05) / 2, z));
    const rail = new THREE.BoxGeometry(Math.hypot(run, climb) + 0.04, 0.05, HOME.railing.thickness + 0.04)
      .rotateZ(Math.atan2(climb, run))
      .translate((x0 + x1) / 2, (y0 + y1) / 2 + height - 0.025, z);
    metal.push(rail);
    cuboid(metal, x1, end + 0.02, y1 + height - 0.05, y1 + height, z - HOME.railing.thickness / 2 - 0.02, z + HOME.railing.thickness / 2 + 0.02);
    cuboid(metal, x0 - 0.02, x0 + 0.03, floor, y0 + height, z - 0.025, z + 0.025);
  }

  // The front door, open into the house off its hinge at the doorway's west side.
  const leafWidth = door.to - door.from - 0.02;
  const leaf = new THREE.BoxGeometry(leafWidth, door.height - 0.02, DOOR.thickness)
    .translate(leafWidth / 2, (door.height - 0.02) / 2, -DOOR.thickness / 2)
    .rotateY(DOOR.open)
    .translate(door.from + 0.01, floor, south - wall);
  const handle = new THREE.BoxGeometry(0.04, 0.04, 0.14)
    .translate(leafWidth - 0.1, 1.05, -DOOR.thickness - 0.07)
    .rotateY(DOOR.open)
    .translate(door.from + 0.01, floor, south - wall);
  // The garage door's tracks: along each side of the doorway, back under the ceiling as far as the door goes.
  const trackTop = floor + garageDoor.height + GARAGE_DOOR_LOOK.track;
  for (const x of [garageDoor.from, garageDoor.to - 0.05]) {
    cuboid(metal, x, x + 0.05, trackTop - 0.06, trackTop, south - wall - garageDoor.height - 0.1, south - wall);
  }

  // The neon line round the top of the house's walls, under the parapet.
  const neon: THREE.BufferGeometry[] = [];
  const n = NEON;
  cuboid(neon, west - n, split + n, houseTop - n, houseTop, south, south + n);
  cuboid(neon, west - n, west, houseTop - n, houseTop, north - n, south + n);
  cuboid(neon, split, split + n, houseTop - n, houseTop, north - n, south + n);
  cuboid(neon, west - n, split + n, houseTop - n, houseTop, north - n, north);

  // The furniture in every room.
  const furniture = furnitureGeometry(home.furniture);
  glass.push(...furniture.glass);

  const material = (color: string, options: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...options });
  const mesh = (geometries: THREE.BufferGeometry[], m: THREE.Material) => new THREE.Mesh(mergeGeometries(geometries), m);
  // A touch of its own light, so it reads white under the sunset's pink.
  const shell = mesh(white, material(COLOURS.wall, { emissive: COLOURS.wall, emissiveIntensity: WHITE_GLOW }));
  const panes = mesh(glass, new THREE.MeshStandardMaterial({
    color: COLOURS.glass, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false,
  }));
  const group = new THREE.Group();
  group.add(
    shell,
    mesh(trim, material(COLOURS.trim, { emissive: COLOURS.trim, emissiveIntensity: WHITE_GLOW })),
    mesh(frames, material(COLOURS.frame, { roughness: 0.5, metalness: 0.3 })),
    panes,
    mesh(wood, material(COLOURS.floor, { roughness: 0.7 })),
    mesh(concrete, material(COLOURS.garageFloor, { roughness: 0.95 })),
    mesh([leaf, handle], material(COLOURS.door, { roughness: 0.6 })),
    mesh(metal, material(COLOURS.metal, { roughness: 0.4, metalness: 0.6 })),
    mesh(lights, glowMaterial(COLOURS.light, 1.4)),
    mesh(neon, glowMaterial(COLOURS.neon, 2.2)),
    mesh(furniture.solid, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })),
    ...[...furniture.glows].map(([colour, geometries]) => mesh(geometries, glowMaterial(colour, FURNITURE_GLOW))),
  );
  group.add(createPosters(home));
  const garageDoorSections = createGarageDoorSections(home, material(COLOURS.garageDoor, { roughness: 0.6 }));
  group.add(garageDoorSections.group);
  // Indoors: inside the house's walls up to its ceiling, and the garage's up to its own, half way into each wall (so
  // the outer faces, and the house's wall over the garage's roof, are out of doors).
  const rooms = [
    { west: west + wall / 2, east: split - wall / 2, bottom: floor - 1, top: houseTop - 0.01, north: north + wall / 2, south: south - wall / 2 },
    { west: split - wall / 2, east: east - wall / 2, bottom: floor - 1, top: garageTop - 0.01, north: north + wall / 2, south: south - wall / 2 },
  ];
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    for (const m of Array.isArray(object.material) ? object.material : [object.material]) {
      if (m instanceof THREE.MeshStandardMaterial && !m.transparent && !m.userData.indoors) dimIndoors(m, rooms);
    }
  });
  // The camera stays on the Player's side of the glass, as of the walls.
  return { group, obstacles: [shell, panes], rollGarageDoor: garageDoorSections.roll };
}

/** The garage door's look (m): how many sections it is made of, how wide the gap between them, how far over the doorway its tracks run. */
const GARAGE_DOOR_LOOK = { sections: 6, gap: 0.03, track: 0.1 };

/**
 * The garage door: sections one over another across the doorway, in the outer part of the wall. Rolling up, each runs
 * up the doorway and, past its top, back along the tracks under the ceiling, lying flat: `roll(open)` puts them there
 * for the door `open` of the way up (0 shut, 1 all the way).
 */
function createGarageDoorSections(home: Home, material: THREE.Material) {
  const { x, y, z: south, width, height } = garageDoorway(home);
  const section = height / GARAGE_DOOR_LOOK.sections;
  const geometry = new THREE.BoxGeometry(width - 0.04, section - GARAGE_DOOR_LOOK.gap, GARAGE_DOOR.thickness);
  const group = new THREE.Group();
  const sections = Array.from({ length: GARAGE_DOOR_LOOK.sections }, () => group.add(new THREE.Mesh(geometry, material)).children.at(-1)!);
  const [top, inner, track] = [y + height, south - HOME.wall, y + height + GARAGE_DOOR_LOOK.track - 0.06 - GARAGE_DOOR.thickness];
  const roll = (open: number) => {
    sections.forEach((piece, index) => {
      // How far down the doorway this section's middle is from its top; less than nothing, back along the tracks.
      const down = (index + 0.5) * section - open * height;
      if (down >= 0) {
        piece.position.set(x, top - down, south - HOME.wall / 4);
        piece.rotation.x = 0;
      } else {
        piece.position.set(x, track, inner + down);
        piece.rotation.x = Math.PI / 2;
      }
    });
  };
  roll(0);
  return { group, roll };
}

/**
 * Makes `material` darker wherever it is indoors (inside one of `rooms`, world boxes): only INDOORS of the light from
 * outside reaches it there, and it does not light itself (unless by an emissive map: a poster, or unless it keeps
 * its `glow`: a neon strip); the lamps in the ceilings light it instead, `lamps` bright in `lampColour` when the City's
 * lights are full on (see `indoorLampsOf`).
 */
export function dimIndoors(
  material: THREE.MeshStandardMaterial,
  rooms: { west: number; east: number; bottom: number; top: number; north: number; south: number }[],
  { lamps: full = INDOORS.lamps, lampColour = COLOURS.light, glow = false }: { lamps?: number; lampColour?: string; glow?: boolean } = {},
) {
  material.userData.indoors = true;
  const lamps = { value: full };
  material.userData.indoorLamps = { uniform: lamps, full };
  const boxes = rooms.map(({ west, east, bottom, top, north, south }) => ({
    min: new THREE.Vector3(west, bottom, north),
    max: new THREE.Vector3(east, top, south),
  }));
  // Its own program for every number of rooms and whether its glow stays: the shader differs in both.
  const keepsGlow = Boolean(material.emissiveMap) || glow;
  material.customProgramCacheKey = () => `indoors:${boxes.length}:${keepsGlow}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.roomMin = { value: boxes.map(({ min }) => min) };
    shader.uniforms.roomMax = { value: boxes.map(({ max }) => max) };
    shader.uniforms.indoorLamps = lamps;
    shader.uniforms.lampColour = { value: new THREE.Color(lampColour) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vIndoorsAt;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvIndoorsAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vIndoorsAt;
        uniform vec3 roomMin[${boxes.length}];
        uniform vec3 roomMax[${boxes.length}];
        uniform float indoorLamps;
        uniform vec3 lampColour;
        float indoors() {
          for (int i = 0; i < ${boxes.length}; i++) {
            if (all(greaterThan(vIndoorsAt, roomMin[i])) && all(lessThan(vIndoorsAt, roomMax[i]))) return 1.0;
          }
          return 0.0;
        }`,
      )
      // Only the white walls' own light goes out indoors: a poster still glows.
      .replace('#include <emissivemap_fragment>', keepsGlow ? '#include <emissivemap_fragment>' : '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 1.0 - indoors();')
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        float inside = indoors();
        reflectedLight.directDiffuse *= mix(1.0, ${INDOORS.direct.toFixed(2)}, inside);
        reflectedLight.directSpecular *= mix(1.0, ${INDOORS.direct.toFixed(2)}, inside);
        reflectedLight.indirectDiffuse *= mix(1.0, ${INDOORS.sky.toFixed(2)}, inside);
        reflectedLight.indirectSpecular *= mix(1.0, ${INDOORS.sky.toFixed(2)}, inside);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * lampColour * indoorLamps * inside;`,
      );
  };
}
