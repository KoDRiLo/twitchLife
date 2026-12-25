import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { tileCentre, type CityLayout } from '../../game/district';
import { pick, seededRandom } from '../../game/random';
import { seabedHeight } from '../../game/water';
import { bySquare } from './helpers';
import { PALETTE } from './palette';

/**
 * What lies about on the beaches (per sand tile: how many, fewest to most): shells and starfish anywhere on the sand,
 * seaweed washed up where the sand meets the water; and seaweed growing on the sand under the shallows, where it is
 * deep enough.
 */
const SHELLS = { count: [1, 4], size: [1.3, 2] } as const;
const STARFISH = { chance: 0.45, size: [1.3, 1.9] } as const;
const WASHED_UP = { count: [2, 4], size: [0.9, 1.5] } as const;
const UNDERWATER = { count: [4, 9], shallowest: 0.18, reach: [0.55, 0.9] } as const;
/** Keeps clear of palm trunks and anything standing on the sand (m). */
const CLEAR_OF_FIXTURES = 0.7;

/**
 * Shells, starfish and seaweed on the City's beaches and in the shallows: nothing solid, only something to see,
 * each kind one instanced mesh a square of the City (see bySquare), in its own colours.
 */
export function createBeachLife(city: CityLayout): THREE.Group {
  const random = seededRandom(2024);
  const between = ([low, high]: readonly [number, number]) => low + random() * (high - low);
  const many = ([low, high]: readonly [number, number]) => low + Math.floor(random() * (high - low + 1));
  const standing = city.fixtures.filter(({ kind }) => kind !== 'street-lamp');
  const clear = (x: number, z: number) =>
    standing.every(({ position }) => Math.hypot(position.x - x, position.z - z) > CLEAR_OF_FIXTURES);

  const kinds = {
    scallop: { geometry: scallopGeometry(), colours: PALETTE.beachLife.shells, placed: [] as Placed[] },
    conch: { geometry: conchGeometry(), colours: PALETTE.beachLife.shells, placed: [] as Placed[] },
    starfish: { geometry: starfishGeometry(), colours: PALETTE.beachLife.starfish, placed: [] as Placed[] },
    washedUp: { geometry: washedUpGeometry(), colours: PALETTE.beachLife.washedUp, placed: [] as Placed[] },
    growing: { geometry: bladeGeometry(), colours: PALETTE.beachLife.growing, placed: [] as Placed[] },
  };

  for (const district of city.districts) {
    const { kinds: tiles, tileSize } = district.grid;
    tiles.forEach((row, r) =>
      row.forEach((kind, c) => {
        const { x, z } = tileCentre(district, r, c);
        const somewhere = () => ({ x: x + (random() - 0.5) * tileSize * 0.95, z: z + (random() - 0.5) * tileSize * 0.95 });
        if (kind === 'beach') {
          for (let i = many(SHELLS.count); i > 0; i--) {
            const at = somewhere();
            const shell = random() < 0.6 ? kinds.scallop : kinds.conch;
            if (clear(at.x, at.z)) shell.placed.push({ ...at, y: 0, size: between(SHELLS.size), random: random() });
          }
          if (random() < STARFISH.chance) {
            const at = somewhere();
            if (clear(at.x, at.z)) kinds.starfish.placed.push({ ...at, y: 0, size: between(STARFISH.size), random: random() });
          }
          // Where the sea is beside it: seaweed washed up along that edge, on the wet sand.
          const sea = [-1, 1].find((side) => row[c + side] === 'shallow-water');
          if (sea) {
            for (let i = many(WASHED_UP.count); i > 0; i--) {
              const at = { x: x + sea * (tileSize / 2 - random() * tileSize * 0.3), z: z + (random() - 0.5) * tileSize };
              if (clear(at.x, at.z)) kinds.washedUp.placed.push({ ...at, y: 0, size: between(WASHED_UP.size), random: random() });
            }
          }
        }
        if (kind === 'shallow-water') {
          for (let i = many(UNDERWATER.count); i > 0; i--) {
            const at = somewhere();
            const seabed = seabedHeight(city, at);
            if (seabed === undefined) continue;
            const depth = city.waterLevel - seabed;
            if (depth < UNDERWATER.shallowest) continue;
            // Each a tuft reaching most of the way up to the surface, never through it.
            kinds.growing.placed.push({ ...at, y: seabed, size: depth * between(UNDERWATER.reach), random: random() });
          }
        }
      }),
    );
  }

  const group = new THREE.Group();
  for (const { geometry, colours, placed } of Object.values(kinds)) {
    if (placed.length === 0) continue;
    const material = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide });
    const colour = new THREE.Color();
    for (const together of bySquare(placed, (at) => at)) {
      const mesh = new THREE.InstancedMesh(geometry, material, together.length);
      together.forEach(({ x, y, z, size, random: turn }, i) => {
        mesh.setMatrixAt(
          i,
          new THREE.Matrix4().compose(
            new THREE.Vector3(x, y, z),
            new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn * Math.PI * 2),
            new THREE.Vector3(size, size, size),
          ),
        );
        mesh.setColorAt(i, colour.set(pick(random, colours)));
      });
      group.add(mesh);
    }
  }
  return group;
}

interface Placed {
  x: number;
  y: number;
  z: number;
  /** Its scale: for a tuft growing under the water, its height (m). */
  size: number;
  /** Turns it about the vertical: 0 to 1 of a full turn. */
  random: number;
}

/** A scallop shell lying on the sand: a ribbed fan, domed a little, some 14 cm across. */
function scallopGeometry(): THREE.BufferGeometry {
  const ribs = 9;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  for (let i = 0; i <= ribs * 2; i++) {
    const angle = Math.PI * 0.1 + (Math.PI * 0.8 * i) / (ribs * 2);
    const r = i % 2 === 0 ? 0.075 : 0.068;
    shape.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
  }
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.006, bevelSegments: 2 });
  // Lying flat, its hinge towards -z, raised a touch so it sits on the sand.
  return geometry.rotateX(-Math.PI / 2).translate(0, 0.008, 0.035);
}

/** A conch lying on its side: a cone with a twist of whorls, some 13 cm long. */
function conchGeometry(): THREE.BufferGeometry {
  const whorls = [0, 1, 2, 3].map((i) =>
    new THREE.ConeGeometry(0.04 - i * 0.008, 0.05, 7).translate(0, i * 0.026, 0),
  );
  return mergeGeometries(whorls)
    .rotateZ(Math.PI / 2)
    .translate(0.03, 0.03, 0);
}

/** A starfish lying flat: five rounded arms, some 25 cm across. */
function starfishGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const arms = 5;
  for (let i = 0; i <= arms * 2; i++) {
    const angle = (Math.PI * i) / arms + Math.PI / 2;
    const r = i % 2 === 0 ? 0.125 : 0.045;
    const [x, y] = [Math.cos(angle) * r, Math.sin(angle) * r];
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2 });
  return geometry.rotateX(-Math.PI / 2).translate(0, 0.012, 0);
}

/** A clump of seaweed washed up on the sand: broad, wavy fronds lying flat in a tangle, some 70 cm across. */
function washedUpGeometry(): THREE.BufferGeometry {
  const random = seededRandom(77);
  const fronds = Array.from({ length: 6 }, (_, i) => {
    const length = 0.35 + random() * 0.3;
    const width = 0.07 + random() * 0.05;
    const frond = new THREE.PlaneGeometry(width, length, 1, 8).rotateX(-Math.PI / 2);
    const position = frond.getAttribute('position');
    for (let k = 0; k < position.count; k++) {
      const along = position.getZ(k) / length + 0.5;
      // Wider in the middle, wavy along its length, lying on the sand with its edges curling up a little.
      position.setX(k, position.getX(k) * Math.sin(Math.PI * Math.min(0.98, Math.max(0.02, along))) + Math.sin(along * 9 + i) * 0.03);
      position.setY(k, 0.006 + Math.abs(position.getX(k)) * 0.15 + i * 0.002);
    }
    frond.computeVertexNormals();
    return frond.translate(0, 0, length / 2 - 0.05).rotateY((i / 6) * Math.PI * 2 + random() * 0.6);
  });
  return mergeGeometries(fronds);
}

/** A tuft of seaweed growing up from the seabed, 1 m tall: a few narrow blades, each curving its own way. */
function bladeGeometry(): THREE.BufferGeometry {
  const blades = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const turn = (i / 7) * Math.PI * 2;
    const lean = 0.15 + (i % 3) * 0.08;
    const blade = new THREE.PlaneGeometry(0.18, 1, 1, 6).translate(0, 0.5, 0);
    const position = blade.getAttribute('position');
    for (let k = 0; k < position.count; k++) {
      const y = position.getY(k);
      // Narrowing to a tip, and bending over more towards it.
      position.setX(k, position.getX(k) * (1 - y * 0.6) + Math.sin(y * 7 + i) * 0.03);
      position.setZ(k, lean * y * y);
    }
    blade.computeVertexNormals();
    return blade.rotateY(turn).translate(Math.cos(turn) * 0.04, 0, Math.sin(turn) * 0.04);
  });
  return mergeGeometries(blades);
}
