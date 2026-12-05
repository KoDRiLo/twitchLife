import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CityLayout } from '../../game/district';
import type { Box } from '../../game/geometry';
import { garageBayRows, garageLevelTop, PARKING_GARAGE, parkingGarageParts, type GarageRamp, type ParkingGarage, type SlopedBox } from '../../game/parkingGarage';
import { CONCRETE_METRES, concreteTexture } from './concrete';
import { boxGeometry, canvasTexture, glowMaterial, projectUVs, solidGeometry, type SolidScenery } from './helpers';
import { PALETTE } from './palette';

const COLOURS = PALETTE.parkingGarage;

/** How thick the asphalt over a deck is drawn (m): just over its concrete, under the painted bays. */
const ASPHALT = 0.006;
/** The yellow stripe along the foot of each parapet, on its inner face (m): how high. */
const STRIPE = 0.25;
/** The neon line along the outer face of each parapet, just under its top (m): how thick, how far under its top. */
const NEON = { thickness: 0.09, under: 0.12 };
/** The lights under each deck (m): long panels, so wide and long, one every so many metres each way. */
const LIGHT = { width: 0.35, length: 1.6, every: 8 };
/** How brightly they glow. */
const LIGHT_GLOW = 1.4;
const NEON_GLOW = 2.2;
/** The P sign on the roof deck's parapet, at each corner over a street (m): how big, how far in from the corner. */
const SIGN = { size: 3, inset: 4 };
const SIGN_GLOW = 0.85;
/** How far anything drawn on a face stands off it (m). */
const OFF = 0.02;
/** The paint on its floors (m): how far over the asphalt; how wide its lines are. */
const PAINT = { lift: 0.006, line: 0.12 };
/** The dashed line down the middle of each ramp (m): how long each dash, how far apart they start. */
const RAMP_DASH = { length: 1.5, every: 3 };
/** The arrows painted where each ramp starts and ends, one in each lane (m): how long, how wide the head and shaft. */
const ARROW = { length: 4, head: 1.6, headLength: 1.4, shaft: 0.45, fromRamp: 4 };
/** The level's number painted on its floor beyond each ramp (m): how big, how far on from the ramp's end. */
const LEVEL_NUMBER = { size: 4.5, fromRamp: 10 };

/**
 * The steel fence round the ground floor (m): its posts, so thick, at most so far apart; its rails, so thick, the low one
 * so high; its bars between them, so thick, so far apart.
 */
const FENCE = { post: 0.1, postEvery: 3, rail: 0.06, low: 0.12, bar: 0.025, barEvery: 0.16 };

/** The Parking Garages: see createParkingGarage. */
export function createParkingGarages(city: CityLayout): SolidScenery {
  const group = new THREE.Group();
  const obstacles: THREE.Object3D[] = [];
  const texture = concreteTexture();
  for (const garage of city.parkingGarages) {
    const built = createParkingGarage(garage, texture);
    group.add(built.group);
    obstacles.push(...built.obstacles);
  }
  return { group, obstacles };
}

/** A big white P on blue, the parking sign. */
function signTexture() {
  return canvasTexture(256, 256, (context) => {
    context.fillStyle = COLOURS.sign;
    context.fillRect(0, 0, 256, 256);
    context.strokeStyle = COLOURS.signText;
    context.lineWidth = 12;
    context.strokeRect(14, 14, 228, 228);
    context.fillStyle = COLOURS.signText;
    context.font = 'bold 200px sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('P', 128, 140);
  });
}

/**
 * A Parking Garage of pale board-marked concrete: its decks, ramps and the fill under them asphalt on top, its columns
 * and parapets bare concrete with a yellow stripe along each parapet's foot; long white lights under each deck; a neon
 * line along the outside of each parapet (blue round the deck, pink round the open roof deck), and a blue P sign on the
 * roof deck's parapet over each street corner.
 */
function createParkingGarage(garage: ParkingGarage, texture: THREE.Texture): SolidScenery {
  const group = new THREE.Group();
  const parts = parkingGarageParts(garage);
  const { west, east, north, south, levels, ramps } = garage;
  const { slab, parapet } = PARKING_GARAGE;

  // Bare concrete: the decks' slabs, columns, parapets, the ramps' walls and railings and the fill under them. (The fence
  // round the ground floor is steel: see createFence.)
  const concrete = mergeGeometries([
    ...[...parts.decks, ...parts.columns, ...parts.parapets, ...parts.walls, ...parts.fill].map(boxGeometry),
    ...[...parts.ramps, ...parts.railings].map((piece) => solidGeometry({ kind: 'parking-garage', ...piece })),
  ]);
  projectUVs(concrete, CONCRETE_METRES);
  const concreteMesh = new THREE.Mesh(concrete, new THREE.MeshStandardMaterial({ map: texture, color: COLOURS.concrete, roughness: 0.95 }));

  // Asphalt over each deck and down each ramp.
  const asphalt = mergeGeometries([
    ...parts.decks.map(({ center, halfExtents }) =>
      boxGeometry({ center: { ...center, y: center.y + halfExtents.y + ASPHALT / 2 }, halfExtents: { ...halfExtents, y: ASPHALT / 2 } }),
    ),
    ...parts.ramps.map((piece) => solidGeometry({ kind: 'parking-garage', ...onTop(piece, ASPHALT, 0) })),
  ]);
  const asphaltMesh = new THREE.Mesh(asphalt, new THREE.MeshStandardMaterial({ color: COLOURS.asphalt, roughness: 0.9, flatShading: true }));
  group.add(concreteMesh, asphaltMesh);

  // The yellow stripe along the foot of the parapets round each deck, on their inner faces: but where a ramp's wall
  // stands along that side at that level.
  const t = parapet.thickness;
  const stripes = levels.slice(1).flatMap((top): Box[] => {
    const y = top + STRIPE / 2;
    const strip = (x0: number, x1: number, z0: number, z1: number): Box => ({
      center: { x: (x0 + x1) / 2, y, z: (z0 + z1) / 2 },
      halfExtents: { x: (x1 - x0) / 2, y: STRIPE / 2, z: (z1 - z0) / 2 },
    });
    /** The side from `north + t` to `south - t` between `x0` and `x1`, but for the walls of ramps along it. */
    const side = (x0: number, x1: number, onWest: boolean): Box[] => {
      const walls = ramps
        .filter((ramp) => (ramp.west - west < east - ramp.east) === onWest && ramp.bottom <= top && ramp.top >= top)
        .map(({ low, high }) => [Math.min(low, high), Math.max(low, high)] as const)
        .sort((p, q) => p[0] - q[0]);
      const pieces: Box[] = [];
      let at = north + t;
      for (const [w0, w1] of walls) {
        if (w0 > at) pieces.push(strip(x0, x1, at, w0));
        at = Math.max(at, w1);
      }
      if (south - t > at) pieces.push(strip(x0, x1, at, south - t));
      return pieces;
    };
    return [
      strip(west + t, east - t, north + t, north + t + OFF),
      strip(west + t, east - t, south - t - OFF, south - t),
      ...side(west + t, west + t + OFF, true),
      ...side(east - t - OFF, east - t, false),
    ];
  });
  group.add(new THREE.Mesh(mergeGeometries(stripes.map(boxGeometry)), new THREE.MeshStandardMaterial({ color: COLOURS.stripe, roughness: 0.7 })));

  // Neon along the outside of each deck's parapets, just under their tops.
  levels.slice(1).forEach((top, index) => {
    const y = top + parapet.height - NEON.under;
    const n = NEON.thickness;
    const line = (x0: number, x1: number, z0: number, z1: number): Box => ({
      center: { x: (x0 + x1) / 2, y, z: (z0 + z1) / 2 },
      halfExtents: { x: (x1 - x0) / 2, y: n / 2, z: (z1 - z0) / 2 },
    });
    const lines = [
      line(west - OFF, east + OFF, north - OFF - n, north - OFF),
      line(west - OFF, east + OFF, south + OFF, south + OFF + n),
      line(west - OFF - n, west - OFF, north - OFF, south + OFF),
      line(east + OFF, east + OFF + n, north - OFF, south + OFF),
    ];
    const colour = index === levels.length - 2 ? COLOURS.roofNeon : COLOURS.deckNeon;
    group.add(new THREE.Mesh(mergeGeometries(lines.map(boxGeometry)), glowMaterial(colour, NEON_GLOW)));
  });

  // Lights under each deck, over the level below it: in rows across it, wherever the deck is there over them.
  const lights: THREE.BufferGeometry[] = [];
  levels.slice(1).forEach((top, index) => {
    const y = top - slab - OFF;
    for (let x = west + LIGHT.every / 2; x < east; x += LIGHT.every) {
      for (let z = north + LIGHT.every / 2; z < south; z += LIGHT.every) {
        if (garageLevelTop(garage, x, z, index + 1) === undefined) continue;
        lights.push(boxGeometry({ center: { x, y, z }, halfExtents: { x: LIGHT.length / 2, y: OFF / 2, z: LIGHT.width / 2 } }));
      }
    }
  });
  if (lights.length > 0) group.add(new THREE.Mesh(mergeGeometries(lights), glowMaterial(COLOURS.light, LIGHT_GLOW)));

  group.add(createMarkings(garage, parts.ramps));

  // A P sign on the outside of the roof deck's parapet, near each corner, on the street sides (east and south) and north.
  const roof = levels[levels.length - 1]!;
  // Lit, but not so bright that it blooms.
  const sign = new THREE.MeshBasicMaterial({ map: signTexture(), color: new THREE.Color(1, 1, 1).multiplyScalar(SIGN_GLOW) });
  const y = roof + parapet.height + SIGN.size / 2 - 0.2;
  const signs: [number, number, number][] = [
    [east + 0.05, south - SIGN.inset, Math.PI / 2],
    [east + 0.05, north + SIGN.inset, Math.PI / 2],
    [east - SIGN.inset, south + 0.05, 0],
    [west + SIGN.inset, south + 0.05, 0],
    [west + SIGN.inset, north - 0.05, Math.PI],
  ];
  for (const [x, z, yaw] of signs) {
    const board = new THREE.Mesh(new THREE.PlaneGeometry(SIGN.size, SIGN.size), sign);
    board.position.set(x, y, z);
    board.rotation.y = yaw;
    group.add(board);
  }
  // Each sign on two concrete posts behind it, down onto the parapet.
  const posts = signs.flatMap(([x, z, yaw]) => {
    const along = yaw === 0 || yaw === Math.PI ? { x: 1, z: 0 } : { x: 0, z: 1 };
    const inward = yaw === 0 ? -1 : yaw === Math.PI ? 1 : -1;
    const back = yaw === Math.PI / 2 ? { x: inward * 0.15, z: 0 } : { x: 0, z: inward * 0.15 };
    const backing = boxGeometry({
      center: { x: x + back.x * 0.5, y, z: z + back.z * 0.5 },
      halfExtents: along.x ? { x: SIGN.size / 2 + 0.1, y: SIGN.size / 2 + 0.1, z: 0.05 } : { x: 0.05, y: SIGN.size / 2 + 0.1, z: SIGN.size / 2 + 0.1 },
    });
    return [backing, ...[-1, 1].map((side) =>
      boxGeometry({
        center: { x: x + side * along.x * SIGN.size * 0.35 + back.x, y: roof + parapet.height + 0.6, z: z + side * along.z * SIGN.size * 0.35 + back.z },
        halfExtents: { x: 0.1, y: 0.6 + 0.01, z: 0.1 },
      }),
    )];
  });
  group.add(new THREE.Mesh(mergeGeometries(posts), new THREE.MeshStandardMaterial({ color: COLOURS.concrete, roughness: 0.9 })));

  const fence = createFence(parts.fences);
  if (fence) group.add(fence);

  return { group, obstacles: [concreteMesh, asphaltMesh] };
}

/** The steel fence where each of its solids stands: posts, a rail at its top and one near its foot, bars between. */
function createFence(fences: Box[]): THREE.Mesh | undefined {
  const pieces = fences.flatMap(({ center, halfExtents: half }) => {
    const alongX = half.x >= half.z;
    const [from, to] = alongX ? [center.x - half.x, center.x + half.x] : [center.z - half.z, center.z + half.z];
    const [bottom, top] = [center.y - half.y, center.y + half.y];
    /** A box `along` the run from `a0` to `a1`, `across` thick, `y0` to `y1` high, on the fence's line. */
    const piece = (a0: number, a1: number, across: number, y0: number, y1: number) =>
      boxGeometry({
        center: alongX ? { x: (a0 + a1) / 2, y: (y0 + y1) / 2, z: center.z } : { x: center.x, y: (y0 + y1) / 2, z: (a0 + a1) / 2 },
        halfExtents: alongX ? { x: (a1 - a0) / 2, y: (y1 - y0) / 2, z: across / 2 } : { x: across / 2, y: (y1 - y0) / 2, z: (a1 - a0) / 2 },
      });
    const geometries = [
      piece(from, to, FENCE.rail, top - FENCE.rail, top),
      piece(from, to, FENCE.rail, bottom + FENCE.low, bottom + FENCE.low + FENCE.rail),
    ];
    const posts = Math.max(1, Math.ceil((to - from) / FENCE.postEvery));
    for (let i = 0; i <= posts; i++) {
      const at = from + FENCE.post / 2 + ((to - from - FENCE.post) * i) / posts;
      geometries.push(piece(at - FENCE.post / 2, at + FENCE.post / 2, FENCE.post, bottom, top + 0.04));
    }
    for (let at = from + FENCE.barEvery; at < to - FENCE.barEvery / 2; at += FENCE.barEvery) {
      geometries.push(piece(at - FENCE.bar / 2, at + FENCE.bar / 2, FENCE.bar, bottom + FENCE.low, top - FENCE.rail));
    }
    return geometries;
  });
  if (pieces.length === 0) return undefined;
  return new THREE.Mesh(mergeGeometries(pieces), new THREE.MeshStandardMaterial({ color: COLOURS.fence, roughness: 0.5, metalness: 0.5 }));
}

/** A thin `height` slab lying on `piece`'s top face (a ramp's), its middle `along` metres down the slope from its middle. */
function onTop({ box: { center, halfExtents }, rotation }: SlopedBox, height: number, along: number, size?: { x: number; z: number }): SlopedBox {
  const turn = new THREE.Quaternion(rotation.x, rotation.y, rotation.z, rotation.w);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(turn);
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(turn);
  const middle = new THREE.Vector3(center.x, center.y, center.z)
    .addScaledVector(up, halfExtents.y + height / 2)
    .addScaledVector(forward, along);
  return {
    box: { center: middle, halfExtents: { x: size ? size.x / 2 : halfExtents.x, y: height / 2, z: size ? size.z / 2 : halfExtents.z } },
    rotation,
  };
}

/** An arrow flat on the floor, pointing north (-Z) from its middle, as a shape in the XZ plane. */
function arrowGeometry() {
  const { length, head, headLength, shaft } = ARROW;
  const shape = new THREE.Shape();
  const [tail, neck, tip] = [length / 2, -length / 2 + headLength, -length / 2];
  shape.moveTo(-shaft / 2, tail);
  shape.lineTo(shaft / 2, tail);
  shape.lineTo(shaft / 2, neck);
  shape.lineTo(head / 2, neck);
  shape.lineTo(0, tip);
  shape.lineTo(-head / 2, neck);
  shape.lineTo(-shaft / 2, neck);
  shape.closePath();
  // Laid flat facing up its tip points south: turned round, north.
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).rotateY(Math.PI);
}

/** A level's number, painted: white on nothing. */
function numberTexture(text: string) {
  return canvasTexture(256, 256, (context) => {
    context.clearRect(0, 0, 256, 256);
    context.fillStyle = '#ffffff';
    context.font = 'bold 230px sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, 128, 140);
  });
}

/**
 * The paint on every level of the Parking Garage: the bays of each row, a line either side of each and one across the
 * backs of the row; down each ramp a dashed line between its two lanes, and where it starts and ends an arrow in each
 * lane (keeping right), up it at its foot and down it at its top; and beyond each ramp's end, on the level it reaches
 * (and before the first, on the ground), the level's number, 1 the ground floor, to be read driving on.
 */
function createMarkings(garage: ParkingGarage, rampSlabs: SlopedBox[]) {
  const group = new THREE.Group();
  const { levels, ramps } = garage;
  const floor = (level: number) => levels[level]! + (level > 0 ? ASPHALT : 0) + PAINT.lift;
  const paint = new THREE.MeshStandardMaterial({ color: PALETTE.roadMarking, roughness: 0.6 });
  const line = PAINT.line;

  const flat: THREE.BufferGeometry[] = [];
  const strip = (x0: number, x1: number, z0: number, z1: number, y: number) =>
    flat.push(boxGeometry({ center: { x: (x0 + x1) / 2, y, z: (z0 + z1) / 2 }, halfExtents: { x: (x1 - x0) / 2, y: 0.002, z: (z1 - z0) / 2 } }));
  for (const { level, west, east, north, south, count, facing } of garageBayRows(garage)) {
    const y = floor(level);
    for (let i = 0; i <= count; i++) {
      const x = west + ((east - west) * i) / count;
      strip(x - line / 2, x + line / 2, north, south, y);
    }
    const back = facing === 'south' ? north : south;
    strip(west - line / 2, east + line / 2, back - line / 2, back + line / 2, y);
  }

  const sloped: THREE.BufferGeometry[] = [];
  ramps.forEach((_, index) => {
    const slab = rampSlabs[index]!;
    const length = 2 * slab.box.halfExtents.z;
    for (let at = -length / 2 + RAMP_DASH.every / 2; at < length / 2 - RAMP_DASH.length / 2; at += RAMP_DASH.every) {
      sloped.push(solidGeometry({ kind: 'parking-garage', ...onTop(slab, 0.004, at, { x: line, z: RAMP_DASH.length }) }));
      sloped[sloped.length - 1]!.translate(0, ASPHALT, 0);
    }
  });

  const arrows: THREE.BufferGeometry[] = [];
  const arrow = arrowGeometry();
  ramps.forEach((ramp: GarageRamp) => {
    const middle = (ramp.west + ramp.east) / 2;
    const up = Math.sign(ramp.high - ramp.low); // which way along Z the ramp climbs
    const right = -up * (PARKING_GARAGE.ramp.width / 4);
    const [bottomLevel, topLevel] = [levels.indexOf(ramp.bottom), levels.indexOf(ramp.top)];
    const place = (x: number, z: number, level: number, towards: number) =>
      arrows.push(arrow.clone().rotateY(towards < 0 ? 0 : Math.PI).translate(x, floor(level), z));
    place(middle + right, ramp.low - up * ARROW.fromRamp, bottomLevel, up);
    place(middle - right, ramp.high + up * ARROW.fromRamp, topLevel, -up);
  });

  // Each level's number: before the first ramp on the ground, and beyond each ramp's top on the level it reaches.
  const numbers: [level: number, x: number, z: number, towards: number][] = [];
  ramps.forEach((ramp, index) => {
    const middle = (ramp.west + ramp.east) / 2;
    const up = Math.sign(ramp.high - ramp.low);
    if (index === 0) numbers.push([levels.indexOf(ramp.bottom), middle, ramp.low - up * LEVEL_NUMBER.fromRamp, up]);
    numbers.push([levels.indexOf(ramp.top), middle, ramp.high + up * LEVEL_NUMBER.fromRamp, up]);
  });
  for (const [level, x, z, towards] of numbers) {
    const material = new THREE.MeshStandardMaterial({ map: numberTexture(String(level + 1)), transparent: true, roughness: 0.6, color: PALETTE.roadMarking });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(LEVEL_NUMBER.size, LEVEL_NUMBER.size), material);
    // Flat, facing up, the top of the number away from whoever drives on towards it.
    plane.rotation.order = 'YXZ';
    plane.rotation.y = towards < 0 ? 0 : Math.PI;
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(x, floor(level) + 0.002, z);
    group.add(plane);
  }

  group.add(new THREE.Mesh(mergeGeometries([...flat, ...sloped]), paint));
  group.add(new THREE.Mesh(mergeGeometries(arrows), paint));
  return group;
}
