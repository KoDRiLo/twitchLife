import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BENCH, BIN, FLOWER_BED, flowerBedSolids, kerbSolids, type CityLayout } from '../../game/district';
import type { Box } from '../../game/geometry';
import { pick, seededRandom } from '../../game/random';
import { projectUVs, tinted } from './helpers';
import { GRANITE_METRES, graniteTexture } from './plazaTiles';
import { PALETTE } from './palette';

/**
 * The lawns' railing (m): posts so far apart and so thick, each with a ball on top; a rail along the top and one low
 * down; upright pickets between, each so thick and so far apart.
 */
const RAILING = { postEvery: 1.5, post: 0.06, ball: 0.05, rail: 0.03, lowRail: 0.12, picket: 0.018, picketEvery: 0.14 };
/**
 * A bench's look (m): the slats of its seat and back (how many, how thick, the gaps between them), its two cast-iron
 * ends (how thick, how far in from the seat's ends), the armrests on them.
 */
const SLATS = { seat: 4, back: 3, thickness: 0.035, gap: 0.025 };
const ENDS = { thickness: 0.06, inset: 0.12, arm: 0.2 };
/** A bin's look (m): a rim round the top of its drum, and the dark opening inside it. */
const DRUM = { rim: 0.025, opening: 0.17 };

/**
 * A flower bed's look (m): the kerb's coping, a little wider than it and chamfered; a granite post at each corner, a
 * little taller; how far under the kerb's top the soil lies; the leafy clumps and the flowers over them, so many per
 * square metre and so big.
 */
const BED = { coping: 0.05, post: 0.36, postRise: 0.12, soilUnder: 0.1, clumpsPerSquareMetre: 5, clump: [0.16, 0.26], flowers: 3, flower: 0.07 };

/** The railings round the lawns of the plaza and the Hospital, the benches and their bins, and the flower beds. */
export function createParkFurniture(city: CityLayout): THREE.Group {
  const group = new THREE.Group();
  const iron: THREE.BufferGeometry[] = [];
  for (const { kind, box } of city.solids) {
    if (kind !== 'park-fence') continue;
    const { center, halfExtents: half } = box;
    const alongX = half.x > half.z;
    const length = 2 * (alongX ? half.x : half.z);
    const bottom = center.y - half.y;
    const top = center.y + half.y;
    /** A geometry made along x at `along` metres from the piece's start, turned to run along it. */
    const place = (geometry: THREE.BufferGeometry, along: number) =>
      (alongX ? geometry : geometry.rotateY(Math.PI / 2)).translate(
        center.x + (alongX ? along - length / 2 : 0),
        0,
        center.z + (alongX ? 0 : along - length / 2),
      );
    const posts = Math.max(1, Math.round(length / RAILING.postEvery));
    for (let i = 0; i <= posts; i++) {
      const along = (length * i) / posts;
      iron.push(place(new THREE.BoxGeometry(RAILING.post, top - bottom, RAILING.post).translate(0, (bottom + top) / 2, 0), along));
      iron.push(place(new THREE.SphereGeometry(RAILING.ball, 8, 6).translate(0, top + RAILING.ball * 0.8, 0), along));
    }
    for (const y of [top - RAILING.rail, bottom + RAILING.lowRail]) {
      iron.push(place(new THREE.BoxGeometry(length, RAILING.rail, RAILING.rail).translate(0, y, 0), length / 2));
    }
    for (let along = RAILING.picketEvery; along < length - 0.01; along += RAILING.picketEvery) {
      iron.push(place(new THREE.BoxGeometry(RAILING.picket, top - bottom - 0.04, RAILING.picket).translate(0, bottom + (top - bottom - 0.04) / 2, 0), along));
    }
  }

  const wood: THREE.BufferGeometry[] = [];
  const bins: THREE.BufferGeometry[] = [];
  const openings: THREE.BufferGeometry[] = [];
  for (const { at, heading, bin } of city.benches) {
    // Built facing -Z (the sitter looks north), its back towards +Z, then turned to its heading.
    const parts: THREE.BufferGeometry[] = [];
    const slats: THREE.BufferGeometry[] = [];
    const { length, depth, seat, back } = BENCH;
    const seatSlat = (depth - (SLATS.seat - 1) * SLATS.gap) / SLATS.seat;
    for (let i = 0; i < SLATS.seat; i++) {
      const z = -depth / 2 + seatSlat / 2 + i * (seatSlat + SLATS.gap);
      slats.push(new THREE.BoxGeometry(length, SLATS.thickness, seatSlat).translate(0, seat - SLATS.thickness / 2, z));
    }
    // The back leans a little, behind the seat.
    const backHeight = back - seat - 0.05;
    const backSlat = (backHeight - (SLATS.back - 1) * SLATS.gap) / SLATS.back;
    for (let i = 0; i < SLATS.back; i++) {
      const y = seat + 0.08 + backSlat / 2 + i * (backSlat + SLATS.gap);
      slats.push(new THREE.BoxGeometry(length, backSlat, SLATS.thickness).rotateX(-0.12).translate(0, y, depth / 2 - 0.04 + (y - seat) * 0.12));
    }
    for (const side of [-1, 1]) {
      const x = side * (length / 2 - ENDS.inset);
      // Each cast-iron end: a front leg, a back leg running up to carry the back, a rail under the seat, an armrest.
      parts.push(
        new THREE.BoxGeometry(ENDS.thickness, seat - SLATS.thickness, 0.06).translate(x, (seat - SLATS.thickness) / 2, -depth / 2 + 0.06),
        new THREE.BoxGeometry(ENDS.thickness, back, 0.06).translate(x, back / 2, depth / 2 - 0.03),
        new THREE.BoxGeometry(ENDS.thickness, 0.05, depth).translate(x, seat - SLATS.thickness - 0.025, 0),
        new THREE.BoxGeometry(ENDS.thickness, 0.04, depth * 0.8).translate(x, seat + ENDS.arm, 0.02),
        new THREE.BoxGeometry(ENDS.thickness, ENDS.arm, 0.04).translate(x, seat + ENDS.arm / 2, -depth / 2 + 0.1),
      );
    }
    const turn = (geometry: THREE.BufferGeometry) => geometry.rotateY(heading).translate(at.x, at.y, at.z);
    wood.push(...slats.map(turn));
    iron.push(...parts.map(turn));

    // The bin: a slatted-look drum on the ground, a rim round its top, dark inside.
    const { radius, height } = BIN;
    bins.push(
      new THREE.CylinderGeometry(radius, radius * 0.92, height - DRUM.rim, 14).translate(bin.x, bin.y + (height - DRUM.rim) / 2, bin.z),
      new THREE.TorusGeometry(radius - DRUM.rim / 2, DRUM.rim, 6, 16).rotateX(Math.PI / 2).translate(bin.x, bin.y + height - DRUM.rim, bin.z),
    );
    openings.push(new THREE.CircleGeometry(DRUM.opening + 0.04, 14).rotateX(-Math.PI / 2).translate(bin.x, bin.y + height - DRUM.rim + 0.001, bin.z));
  }

  group.add(...createFlowerBeds(city));

  const ironMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.park.iron, roughness: 0.5, metalness: 0.6 });
  if (iron.length > 0) group.add(new THREE.Mesh(mergeGeometries(iron), ironMaterial));
  if (wood.length > 0) group.add(new THREE.Mesh(mergeGeometries(wood), new THREE.MeshStandardMaterial({ color: PALETTE.park.slats, roughness: 0.8 })));
  if (bins.length > 0) {
    group.add(
      new THREE.Mesh(mergeGeometries(bins), new THREE.MeshStandardMaterial({ color: PALETTE.park.bin, roughness: 0.55, metalness: 0.4 })),
      new THREE.Mesh(mergeGeometries(openings), new THREE.MeshStandardMaterial({ color: PALETTE.park.binInside, roughness: 1 })),
    );
  }
  return group;
}

/**
 * Each flower bed: its kerb of light granite blocks with a coping and a post at each corner, the soil inside, and
 * leafy clumps all over it, flowers of many colours on them. The fountains have the same kerb.
 */
function createFlowerBeds(city: CityLayout): THREE.Mesh[] {
  const random = seededRandom(1994);
  const granite: THREE.BufferGeometry[] = [];
  const soil: THREE.BufferGeometry[] = [];
  const leaves: THREE.BufferGeometry[] = [];
  const flowers: THREE.BufferGeometry[] = [];
  const kerbs: [Box, Box[]][] = [
    ...city.flowerBeds.map((bed): [Box, Box[]] => [bed, flowerBedSolids(bed).map(({ box }) => box)]),
    ...city.fountains.map((basin): [Box, Box[]] => [basin, kerbSolids(basin, 'fountain').map(({ box }) => box)]),
  ];
  for (const [bed, sides] of kerbs) {
    const { center, halfExtents: half } = bed;
    const bottom = center.y - half.y;
    const top = center.y + half.y;
    for (const box of sides) {
      const { center: c, halfExtents: h } = box;
      const tone = pick(random, PALETTE.flowerBed.granite);
      granite.push(tinted(new THREE.BoxGeometry(h.x * 2, h.y * 2 - BED.coping, h.z * 2).translate(c.x, c.y - BED.coping / 2, c.z), tone));
      // The coping: a slab over the kerb, standing a little proud of it on both faces.
      granite.push(tinted(new THREE.BoxGeometry(h.x * 2 + 0.04, BED.coping, h.z * 2 + 0.04).translate(c.x, top - BED.coping / 2, c.z), PALETTE.flowerBed.granite[2]!));
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const [x, z] = [center.x + sx * (half.x - FLOWER_BED.kerb / 2), center.z + sz * (half.z - FLOWER_BED.kerb / 2)];
        granite.push(tinted(new THREE.BoxGeometry(BED.post, top - bottom + BED.postRise, BED.post).translate(x, (bottom + top + BED.postRise) / 2, z), PALETTE.flowerBed.granite[0]!));
        granite.push(tinted(new THREE.ConeGeometry(BED.post * 0.72, 0.1, 4).rotateY(Math.PI / 4).translate(x, top + BED.postRise + 0.05, z), PALETTE.flowerBed.granite[2]!));
      }
    }
    if (!city.flowerBeds.includes(bed)) continue;
    // The soil, inside the kerb.
    const [innerX, innerZ] = [half.x - FLOWER_BED.kerb, half.z - FLOWER_BED.kerb];
    const soilTop = top - BED.soilUnder;
    soil.push(new THREE.BoxGeometry(innerX * 2, soilTop - bottom, innerZ * 2).translate(center.x, (bottom + soilTop) / 2, center.z));
    // Clumps of leaves over it, each with a few flowers on top.
    const clumps = Math.round(innerX * 2 * innerZ * 2 * BED.clumpsPerSquareMetre);
    for (let i = 0; i < clumps; i++) {
      const size = BED.clump[0]! + random() * (BED.clump[1]! - BED.clump[0]!);
      const x = center.x + (random() * 2 - 1) * (innerX - size * 0.6);
      const z = center.z + (random() * 2 - 1) * (innerZ - size * 0.6);
      leaves.push(tinted(new THREE.IcosahedronGeometry(size, 0).scale(1, 0.7, 1).translate(x, soilTop + size * 0.35, z), pick(random, PALETTE.flowerBed.leaves)));
      const colour = pick(random, PALETTE.flowerBed.flowers);
      for (let f = 0; f < BED.flowers; f++) {
        const angle = random() * Math.PI * 2;
        const out = random() * size * 0.7;
        flowers.push(
          tinted(
            new THREE.OctahedronGeometry(BED.flower * (0.8 + random() * 0.5), 0).translate(x + Math.cos(angle) * out, soilTop + size * 0.75 + random() * 0.05, z + Math.sin(angle) * out),
            colour,
          ),
        );
      }
    }
  }
  if (granite.length === 0) return [];
  const stone = mergeGeometries(granite);
  projectUVs(stone, GRANITE_METRES);
  return [
    new THREE.Mesh(stone, new THREE.MeshStandardMaterial({ map: graniteTexture(), vertexColors: true, roughness: 0.4, metalness: 0.05 })),
    new THREE.Mesh(mergeGeometries(soil), new THREE.MeshStandardMaterial({ color: PALETTE.flowerBed.soil, roughness: 1 })),
    new THREE.Mesh(mergeGeometries(leaves), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true })),
    new THREE.Mesh(mergeGeometries(flowers), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, flatShading: true, emissive: '#ffffff', emissiveIntensity: 0.05 })),
  ];
}
