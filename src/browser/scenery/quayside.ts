import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SURFACE_TOP, type WorldLayout } from '../../game/district';
import { BOLLARD, onQuayside, quaysideLength, type Quayside } from '../../game/quayside';
import { CONCRETE_METRES, concreteTexture } from './concrete';
import { bySquare, projectUVs, tinted, type SolidScenery } from './helpers';
import { PALETTE } from './palette';

/**
 * The quay's edge (m): the coping stones along it (how wide on the quay, how far out over the wall, how thick, how high
 * over the quay), and the yellow line painted on the quay, so far in from the edge and so wide.
 */
const COPING = { width: 0.5, over: 0.06, thickness: 0.1, lift: 0.012 };
const LINE = { inFromEdge: 0.9, width: 0.12, lift: 0.004 };
/**
 * The quay's wall, drawn just out from the quay's own side (so the two never meet face to face): how far out, and the
 * heights (over the water) where it turns from dry concrete to wet, and from wet to weed, and how far down the weed goes.
 */
const WALL = { out: 0.015, wetFrom: 0.14, weedFrom: 0.05, weedTo: -0.6 };
/**
 * Rubber fenders hung on the wall, one every so far (between the bollards), each so wide, deep and long from just under
 * the coping; and a ladder in place of every so many of them: its rails' gap and thickness, its rungs' spacing, how far
 * it stands off the wall, and how far below the water it goes. All of it thinner than the gap a moored ship keeps.
 */
const FENDER = { every: BOLLARD.every, width: 0.4, depth: 0.2, length: 1.7, belowTop: 0.12 };
const LADDER = { everyNth: 4, width: 0.5, rail: 0.035, rung: 0.3, off: 0.12, below: 1.6 };

/** The quaysides' look: coping and a yellow line along their edges, the wet wall, fenders, ladders, and the bollards. */
export function createQuaysides(world: WorldLayout): SolidScenery {
  const group = new THREE.Group();
  if (world.quaysides.length === 0) return { group, obstacles: [] };
  const water = world.waterLevel;
  const coping: THREE.BufferGeometry[] = [];
  const lines: THREE.BufferGeometry[] = [];
  const walls: THREE.BufferGeometry[] = [];
  const fenders: THREE.BufferGeometry[] = [];
  const ladders: THREE.BufferGeometry[] = [];

  for (const side of world.quaysides) {
    const length = quaysideLength(side);
    const turn = Math.atan2(side.out.x, side.out.z);
    /** A box `width` across (out from the quay: `out0` to `out1` from the edge) and `y0` to `y1` high, `along` the run. */
    const piece = (from: number, to: number, out0: number, out1: number, y0: number, y1: number) => {
      const middle = onQuayside(side, (from + to) / 2, -(out0 + out1) / 2);
      // Built facing +z (out), then turned to face the water.
      return new THREE.BoxGeometry(to - from, y1 - y0, out1 - out0).rotateY(turn).translate(middle.x, (y0 + y1) / 2, middle.z);
    };
    coping.push(piece(0, length, -COPING.width, COPING.over, side.top - COPING.thickness + COPING.lift, side.top + COPING.lift));
    lines.push(piece(0, length, -LINE.inFromEdge - LINE.width, -LINE.inFromEdge, side.top + LINE.lift - 0.002, side.top + LINE.lift));
    walls.push(wallFace(side, length, water));

    // Fenders between the bollards, and every so often a ladder in their stead.
    const count = Math.floor(length / FENDER.every);
    const first = (length - (count - 1) * FENDER.every) / 2;
    for (let i = 0; i < count; i++) {
      const at = first + i * FENDER.every;
      if (at < FENDER.width || at > length - FENDER.width) continue;
      if (i % LADDER.everyNth === 2) {
        ladders.push(...ladder(side, at, water, piece));
        continue;
      }
      const top = side.top - FENDER.belowTop;
      fenders.push(piece(at - FENDER.width / 2, at + FENDER.width / 2, WALL.out, WALL.out + FENDER.depth, top - FENDER.length, top));
    }
  }

  const concrete = concreteTexture();
  const copingGeometry = mergeGeometries(coping);
  projectUVs(copingGeometry, CONCRETE_METRES / 4);
  const wallGeometry = mergeGeometries(walls);
  projectUVs(wallGeometry, CONCRETE_METRES / 2);
  const solidColour = (colour: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color: colour, roughness: 0.8, ...extra });
  group.add(
    new THREE.Mesh(copingGeometry, new THREE.MeshStandardMaterial({ map: concrete, color: PALETTE.quayside.coping, roughness: 0.85 })),
    new THREE.Mesh(mergeGeometries(lines), solidColour(PALETTE.quayside.line, { roughness: 0.6 })),
    new THREE.Mesh(wallGeometry, new THREE.MeshStandardMaterial({ map: concrete, vertexColors: true, roughness: 0.9 })),
  );
  if (fenders.length > 0) group.add(new THREE.Mesh(mergeGeometries(fenders), solidColour(PALETTE.quayside.fender, { roughness: 0.95 })));
  if (ladders.length > 0) group.add(new THREE.Mesh(mergeGeometries(ladders), solidColour(PALETTE.quayside.ladder, { roughness: 0.4, metalness: 0.7 })));
  const bollards = createBollards(world);
  group.add(...bollards);
  return { group, obstacles: bollards };
}

/**
 * The wall under a quayside's edge, from its top down to the seabed: dry concrete, dark below the reach of the
 * waves, and green with weed at the waterline. In bands, each a strip whose corners carry its colour.
 */
function wallFace(side: Quayside, length: number, water: number): THREE.BufferGeometry {
  const { out, wetFrom, weedFrom, weedTo } = WALL;
  const colours = { dry: new THREE.Color(PALETTE.quayside.wall), wet: new THREE.Color(PALETTE.quayside.wet), weed: new THREE.Color(PALETTE.quayside.weed) };
  // Heights down the wall and the colour at each; between them it blends.
  const stops: [number, THREE.Color][] = [
    [side.top, colours.dry],
    [water + wetFrom, colours.dry],
    [water + weedFrom, colours.wet],
    [water, colours.weed],
    [water + weedTo, colours.weed],
    [SURFACE_TOP['deep-water'] - 0.5, colours.wet],
  ];
  const a = onQuayside(side, 0, -out);
  const b = onQuayside(side, length, -out);
  const positions: number[] = [];
  const vertexColours: number[] = [];
  const indices: number[] = [];
  stops.forEach(([y, colour], i) => {
    positions.push(a.x, y, a.z, b.x, y, b.z);
    vertexColours.push(colour.r, colour.g, colour.b, colour.r, colour.g, colour.b);
    if (i > 0) {
      const [p, q, r, s] = [(i - 1) * 2, (i - 1) * 2 + 1, i * 2, i * 2 + 1];
      // Facing out, over the water.
      const facing = (b.x - a.x) * side.out.z - (b.z - a.z) * side.out.x;
      if (facing > 0) indices.push(p, r, q, q, r, s);
      else indices.push(p, q, r, q, s, r);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(vertexColours, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((positions.length / 3) * 2).fill(0), 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** A steel ladder down the wall into the water at `at` along `side`: two rails and the rungs between them. */
function ladder(
  side: Quayside,
  at: number,
  water: number,
  piece: (from: number, to: number, out0: number, out1: number, y0: number, y1: number) => THREE.BufferGeometry,
): THREE.BufferGeometry[] {
  const { width, rail, rung, off, below } = LADDER;
  const [top, bottom] = [side.top + 0.05, water - below];
  const out = WALL.out + off;
  const parts = [-1, 1].map((end) => piece(at + (end * width) / 2 - rail / 2, at + (end * width) / 2 + rail / 2, out - rail / 2, out + rail / 2, bottom, top));
  for (let y = top - rung; y > bottom; y -= rung) parts.push(piece(at - width / 2, at + width / 2, out - rail / 2, out + rail / 2, y - rail / 2, y + rail / 2));
  // The rails' tops bent back over the coping, to hold on to climbing out.
  for (const end of [-1, 1]) parts.push(piece(at + (end * width) / 2 - rail / 2, at + (end * width) / 2 + rail / 2, -0.3, out, top - rail, top));
  return parts;
}

/** The mooring bollards, where their solids stand: a dark iron post with a lip at its head, its cap painted yellow. */
function createBollards(world: WorldLayout): THREE.Mesh[] {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.4 });
  const bollards = world.solids.filter(({ kind }) => kind === 'bollard');
  return bySquare(bollards, ({ box }) => box.center).map((together) => {
    const parts = together.flatMap(({ box: { center, halfExtents: half } }) => {
      const [bottom, top] = [center.y - half.y, center.y + half.y];
      const r = half.x;
      return [
        tinted(new THREE.CylinderGeometry(r * 0.85, r, (top - bottom) * 0.8, 12).translate(center.x, bottom + (top - bottom) * 0.4, center.z), PALETTE.quayside.bollard),
        tinted(new THREE.CylinderGeometry(r * 1.25, r * 0.95, (top - bottom) * 0.12, 12).translate(center.x, bottom + (top - bottom) * 0.86, center.z), PALETTE.quayside.bollard),
        tinted(new THREE.CylinderGeometry(r * 1.05, r * 1.25, (top - bottom) * 0.08, 12).translate(center.x, top - (top - bottom) * 0.04, center.z), PALETTE.quayside.bollardCap),
      ];
    });
    return new THREE.Mesh(mergeGeometries(parts), material);
  });
}
