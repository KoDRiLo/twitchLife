import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SURFACE_TOP, tileCentre, WOODEN_FENCE, type CityLayout } from '../../game/district';
import { seededRandom } from '../../game/random';
import { canvasTexture } from './helpers';
import { PALETTE } from './palette';

/**
 * The corn (m): how tall it stands (give or take `vary`; well over a Wooden Fence, so it shows over it), how far apart its rows run (east–west), how often a row
 * across them (north–south) fills in what a row seen edge-on leaves bare; how wide one repeat of its texture is.
 */
const CORN = { height: 3.6, vary: 0.3, rows: 1, across: 2, textureWidth: 2 };
/** A Wooden Fence's posts (m): how far apart at most, how thick, how far above its boards. */
const POST = { every: 2.4, size: 0.16, above: 0.12 };
/** One board of a Wooden Fence (m), on its texture. */
const BOARD_WIDTH = 0.15;

/** Stalks of corn side by side, leaves off them, tassels on top, on a clear background (for alpha testing). */
function cornTexture() {
  const random = seededRandom(1984);
  const [width, height] = [256, 296];
  return canvasTexture(width, height, (context) => {
    const { leaf, leafLight, tassel } = PALETTE.corn;
    for (let i = 0; i < 14; i++) {
      const x = (i + 0.5) * (width / 14) + (random() - 0.5) * 8;
      const top = 18 + random() * 30;
      context.strokeStyle = leaf;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(x, height);
      context.lineTo(x + (random() - 0.5) * 6, top);
      context.stroke();
      // Long leaves arching out either side, all the way up.
      for (let y = height - 20; y > top + 20; y -= 18 + random() * 14) {
        const side = random() < 0.5 ? -1 : 1;
        const reach = 18 + random() * 22;
        context.fillStyle = random() < 0.4 ? leafLight : leaf;
        context.beginPath();
        context.moveTo(x, y);
        context.quadraticCurveTo(x + side * reach * 0.6, y - 26, x + side * reach, y + 6);
        context.quadraticCurveTo(x + side * reach * 0.5, y - 14, x, y + 5);
        context.fill();
      }
      // The tassel, and now and then an ear.
      context.strokeStyle = tassel;
      context.lineWidth = 2;
      for (let t = -2; t <= 2; t++) {
        context.beginPath();
        context.moveTo(x, top + 10);
        context.lineTo(x + t * 3, top - 4 + Math.abs(t) * 3);
        context.stroke();
      }
      if (random() < 0.5) {
        context.fillStyle = tassel;
        context.beginPath();
        context.ellipse(x + 4, height * 0.55 + random() * 30, 4, 12, 0.3, 0, Math.PI * 2);
        context.fill();
      }
    }
  });
}

/** Weathered vertical boards, side by side. */
function boardTexture() {
  const random = seededRandom(1985);
  const boards = 8;
  return canvasTexture(boards * 32, 256, (context) => {
    const colour = new THREE.Color();
    for (let i = 0; i < boards; i++) {
      colour.set(PALETTE.woodenFence.board).offsetHSL(0, 0, (random() - 0.5) * 0.08);
      context.fillStyle = `#${colour.getHexString()}`;
      context.fillRect(i * 32, 0, 32, 256);
      // Grain, and the gap to the next board.
      context.strokeStyle = 'rgba(60, 40, 25, 0.25)';
      context.lineWidth = 1;
      for (let g = 0; g < 4; g++) {
        const x = i * 32 + 4 + random() * 24;
        context.beginPath();
        context.moveTo(x, 0);
        context.lineTo(x + (random() - 0.5) * 4, 256);
        context.stroke();
      }
      context.fillStyle = 'rgba(40, 25, 15, 0.7)';
      context.fillRect(i * 32 + 30, 0, 2, 256);
    }
  });
}

/** A vertical plane of corn from (x0, z0) to (x1, z1) on the ground at `y`, `height` tall. */
function cornRow(x0: number, z0: number, x1: number, z1: number, y: number, height: number) {
  const length = Math.hypot(x1 - x0, z1 - z0);
  const u = length / CORN.textureWidth;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, z0, x1, y, z1, x1, y + height, z1, x0, y + height, z0], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, u, 0, u, 1, 0, 1], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  return geometry;
}

/** The corn standing in rows over every cornfield tile, and the Wooden Fences round them. */
export function createCornfields(city: CityLayout): THREE.Group {
  const group = new THREE.Group();
  const random = seededRandom(1986);
  const rows: THREE.BufferGeometry[] = [];
  const y = SURFACE_TOP.cornfield;
  for (const district of city.districts) {
    const { tileSize, kinds } = district.grid;
    kinds.forEach((row, r) =>
      row.forEach((kind, c) => {
        if (kind !== 'cornfield') return;
        const { x, z } = tileCentre(district, r, c);
        const [x0, x1, z0, z1] = [x - tileSize / 2, x + tileSize / 2, z - tileSize / 2, z + tileSize / 2];
        const tall = () => CORN.height + (random() - 0.5) * 2 * CORN.vary;
        for (let along = z0 + CORN.rows / 2; along < z1; along += CORN.rows) rows.push(cornRow(x0, along, x1, along, y, tall()));
        for (let across = x0 + CORN.across / 2; across < x1; across += CORN.across) rows.push(cornRow(across, z0, across, z1, y, tall()));
      }),
    );
  }
  if (rows.length > 0) {
    group.add(
      new THREE.Mesh(
        mergeGeometries(rows),
        new THREE.MeshStandardMaterial({ map: cornTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 }),
      ),
    );
  }

  const boards: THREE.BufferGeometry[] = [];
  const posts: THREE.BufferGeometry[] = [];
  const texture = boardTexture();
  const repeat = (8 * BOARD_WIDTH);
  for (const { kind, box } of city.solids) {
    if (kind !== 'wooden-fence') continue;
    const { center, halfExtents: half } = box;
    const alongX = half.x >= half.z;
    const length = 2 * (alongX ? half.x : half.z);
    const height = 2 * half.y;
    const bottom = center.y - half.y;
    const run = new THREE.BoxGeometry(length, height, WOODEN_FENCE.thickness);
    // The boards' texture repeats along the run, one board every BOARD_WIDTH.
    const uv = run.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (length / repeat));
    if (!alongX) run.rotateY(Math.PI / 2);
    boards.push(run.translate(center.x, center.y, center.z));
    const count = Math.max(1, Math.ceil(length / POST.every));
    for (let i = 0; i <= count; i++) {
      const at = -length / 2 + (length * i) / count;
      const post = new THREE.BoxGeometry(POST.size, height + POST.above, POST.size).translate(alongX ? at : 0, (height + POST.above) / 2, alongX ? 0 : at);
      posts.push(post.translate(center.x, bottom, center.z));
    }
  }
  if (boards.length > 0) {
    group.add(
      new THREE.Mesh(mergeGeometries(boards), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95 })),
      new THREE.Mesh(mergeGeometries(posts), new THREE.MeshStandardMaterial({ color: PALETTE.woodenFence.post, roughness: 0.95 })),
    );
  }
  return group;
}
