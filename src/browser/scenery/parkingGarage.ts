import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CityLayout } from '../../game/district';
import type { Box } from '../../game/geometry';
import { garageLevelTop, PARKING_GARAGE, parkingGarageParts, type ParkingGarage } from '../../game/parkingGarage';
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

  // Bare concrete: the decks' slabs, columns, parapets, the ramps' walls and railings and the fill under them.
  const concrete = mergeGeometries([
    ...[...parts.decks, ...parts.columns, ...parts.parapets, ...parts.walls, ...parts.fill].map(boxGeometry),
    ...parts.railings.map((piece) => solidGeometry({ kind: 'parking-garage', ...piece })),
  ]);
  projectUVs(concrete, CONCRETE_METRES);
  const concreteMesh = new THREE.Mesh(concrete, new THREE.MeshStandardMaterial({ map: texture, color: COLOURS.concrete, roughness: 0.95 }));

  // Asphalt over each deck and down each ramp.
  const asphalt = mergeGeometries([
    ...parts.decks.map(({ center, halfExtents }) =>
      boxGeometry({ center: { ...center, y: center.y + halfExtents.y + ASPHALT / 2 }, halfExtents: { ...halfExtents, y: ASPHALT / 2 } }),
    ),
    ...parts.ramps.map((piece) => solidGeometry({ kind: 'parking-garage', ...piece })),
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

  return { group, obstacles: [concreteMesh, asphaltMesh] };
}
