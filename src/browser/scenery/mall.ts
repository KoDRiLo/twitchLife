import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DistrictLayout } from '../../game/district';
import { pick, seededRandom } from '../../game/random';
import { canvasTexture, glowMaterial } from './helpers';
import { PALETTE } from './palette';

const COLOURS = PALETTE.mall;

/** Metres of wall covered by one repeat of the concrete texture (two board-marked panels across, four up). */
const CONCRETE_METRES = 6;
/** Metres of curtain wall covered by one repeat of the glass texture: 16 panes across, two storeys up. */
const GLASS = { width: 24, height: 8 };
/** Each side is split into bays about this wide (m) between the corner pylons. */
const BAY = 6;
const PYLON = { width: 3, depth: 0.6, above: 2 };
/** The ground floor's shop windows, the concrete band over them, and the top of the glass above it (m). */
const SHOP = { bottom: 0.3, top: 4.4 };
const BAND = { bottom: 4.6, top: 5.6, out: 0.35 };
const GLASS_TOP = 12.6;
/** How many shop-window looks the shop texture holds, stacked top to bottom. */
const SHOP_LOOKS = 4;
const NEON_INTENSITY = 2.6;

export interface Mall {
  group: THREE.Group;
  /** Meshes the camera must not look through. */
  obstacles: THREE.Object3D[];
}

type Part = 'concrete' | 'band' | 'curtain' | 'shops' | 'atrium' | 'trim' | 'pylonNeon' | 'downlight' | 'sign';

/** How each side of the Mall is dressed: shop windows on the ground floor, glass above, and the entrance. */
interface SideLook {
  /** Which way the side faces (unit, on the ground). */
  out: { x: number; z: number };
  shops: boolean;
  /** A curtain wall of glass all along its upper floors, or else ribbon windows. */
  curtain: boolean;
  /** The main entrance: a full-height glass atrium in its middle bays, a canopy, and the rooftop sign above. */
  entrance: boolean;
  neonPylons: boolean;
}

/**
 * The Mall, built over the District's 'mall' solids (one block): a concrete frame with corner pylons, glass curtain
 * walls and glowing shop windows, the entrance atrium on its south side under a canopy and a neon rooftop sign.
 * Everything stays inside its solid box but the band, the pylons and the canopy, which stand out a little.
 */
export function createMall(district: DistrictLayout): Mall | undefined {
  const boxes = district.solids.filter(({ kind }) => kind === 'mall').map(({ box }) => box);
  if (boxes.length === 0) return undefined;
  const west = Math.min(...boxes.map(({ center, halfExtents }) => center.x - halfExtents.x));
  const east = Math.max(...boxes.map(({ center, halfExtents }) => center.x + halfExtents.x));
  const north = Math.min(...boxes.map(({ center, halfExtents }) => center.z - halfExtents.z));
  const south = Math.max(...boxes.map(({ center, halfExtents }) => center.z + halfExtents.z));
  const height = Math.max(...boxes.map(({ center, halfExtents }) => center.y + halfExtents.y));
  const centre = { x: (west + east) / 2, z: (north + south) / 2 };
  const size = { x: east - west, z: south - north };

  const parts = new Map<Part, THREE.BufferGeometry[]>();
  const add = (part: Part, geometry: THREE.BufferGeometry) => {
    const list = parts.get(part);
    if (list) list.push(geometry);
    else parts.set(part, [geometry]);
  };

  add('concrete', new THREE.BoxGeometry(size.x, height, size.z).translate(centre.x, height / 2, centre.z));
  const random = seededRandom(1986);
  const looks: SideLook[] = [
    { out: { x: 0, z: 1 }, shops: true, curtain: true, entrance: true, neonPylons: true },
    { out: { x: 1, z: 0 }, shops: true, curtain: true, entrance: false, neonPylons: true },
    { out: { x: 0, z: -1 }, shops: false, curtain: false, entrance: false, neonPylons: false },
    { out: { x: -1, z: 0 }, shops: true, curtain: false, entrance: false, neonPylons: false },
  ];
  for (const look of looks) {
    const length = look.out.x === 0 ? size.x : size.z;
    const reach = look.out.x === 0 ? size.z / 2 : size.x / 2;
    const yaw = Math.atan2(look.out.x, look.out.z);
    const along = { x: Math.cos(yaw), z: -Math.sin(yaw) };
    // Local frame of a side: x along it from its left end (seen from outside), y up, z out of the wall.
    const toWorld = new THREE.Matrix4()
      .makeTranslation(
        centre.x + look.out.x * reach - (along.x * length) / 2,
        0,
        centre.z + look.out.z * reach - (along.z * length) / 2,
      )
      .multiply(new THREE.Matrix4().makeRotationY(yaw));
    dressSide(length, height, look, random, (part, geometry) => add(part, geometry.applyMatrix4(toWorld)));
  }

  // Plant on the roof: a few air-conditioning units.
  for (const [u, v] of [
    [-0.3, -0.2],
    [0.25, -0.25],
    [0.05, 0.2],
    [-0.15, 0.25],
  ] as const) {
    add('band', new THREE.BoxGeometry(3.2, 1.6, 2.2).translate(centre.x + u * size.x, height + 0.8, centre.z + v * size.z));
  }

  const textures = mallTextures();
  const concrete = new THREE.MeshStandardMaterial({ map: textures.concrete, roughness: 0.92 });
  const materials: Record<Part, THREE.Material> = {
    concrete,
    band: new THREE.MeshStandardMaterial({ map: textures.concrete, color: COLOURS.band, roughness: 0.9 }),
    curtain: new THREE.MeshStandardMaterial({
      map: textures.glass.map,
      emissive: '#ffffff',
      emissiveMap: textures.glass.emissiveMap,
      emissiveIntensity: 0.7,
      metalness: 0.85,
      roughness: 0.1,
      envMapIntensity: 1.5,
    }),
    shops: new THREE.MeshStandardMaterial({
      map: textures.shops,
      emissive: '#ffffff',
      emissiveMap: textures.shops,
      emissiveIntensity: 0.85,
      metalness: 0.2,
      roughness: 0.15,
    }),
    atrium: new THREE.MeshStandardMaterial({
      map: textures.atrium,
      emissive: '#ffffff',
      emissiveMap: textures.atrium,
      emissiveIntensity: 0.55,
      metalness: 0.3,
      roughness: 0.1,
    }),
    trim: glowMaterial(COLOURS.trim, NEON_INTENSITY),
    pylonNeon: glowMaterial(COLOURS.pylonNeon, NEON_INTENSITY),
    downlight: glowMaterial(COLOURS.downlight, 2),
    sign: new THREE.MeshBasicMaterial({
      map: textures.sign,
      color: new THREE.Color(1, 1, 1).multiplyScalar(2.4),
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  };

  const group = new THREE.Group();
  const obstacles: THREE.Object3D[] = [];
  for (const [part, geometries] of parts) {
    const geometry = mergeGeometries(geometries);
    if (part === 'concrete' || part === 'band') projectUVs(geometry, CONCRETE_METRES);
    const mesh = new THREE.Mesh(geometry, materials[part]);
    group.add(mesh);
    if (part === 'concrete' || part === 'curtain' || part === 'shops' || part === 'atrium') obstacles.push(mesh);
  }
  return { group, obstacles };
}

/** One side of the Mall, `length` long, in its own frame (see createMall). */
function dressSide(
  length: number,
  height: number,
  look: SideLook,
  random: () => number,
  add: (part: Part, geometry: THREE.BufferGeometry) => void,
) {
  const bays = Math.max(1, Math.round((length - 2 * PYLON.width) / BAY));
  const bay = (length - 2 * PYLON.width) / bays;
  const bayStart = (index: number) => PYLON.width + index * bay;
  const middle = Math.floor(bays / 2);
  const atriumBays = look.entrance ? (bays % 2 === 1 ? [middle - 1, middle, middle + 1] : [middle - 1, middle]) : [];
  const inAtrium = (index: number) => atriumBays.includes(index);

  // Ground floor: a shop window in each bay, with a pillar standing out between them.
  if (look.shops) {
    for (let index = 0; index < bays; index++) {
      if (inAtrium(index)) continue;
      const width = bay - 0.7;
      const shop = pane(width, SHOP.top - SHOP.bottom, 1, 1).translate(bayStart(index) + bay / 2, (SHOP.bottom + SHOP.top) / 2, 0.03);
      const look = Math.floor(random() * SHOP_LOOKS);
      const uv = shop.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (look + 1) / SHOP_LOOKS + uv.getY(i) / SHOP_LOOKS);
      add('shops', shop);
      if (index > 0 && !inAtrium(index - 1)) {
        add('band', new THREE.BoxGeometry(0.7, BAND.bottom, 0.5).translate(bayStart(index), BAND.bottom / 2, 0));
      }
    }
  }

  // Upper floors: one sweep of curtain wall between the pylons (around the atrium), or a ribbon window in each bay.
  if (look.curtain) {
    const runs: [number, number][] = [];
    for (let index = 0; index < bays; index++) {
      if (inAtrium(index)) continue;
      const last = runs.at(-1);
      if (last && last[1] === index) last[1] = index + 1;
      else runs.push([index, index + 1]);
    }
    for (const [first, end] of runs) {
      const from = bayStart(first);
      const width = (end - first) * bay;
      const glass = pane(width, GLASS_TOP - BAND.top, width / GLASS.width, (GLASS_TOP - BAND.top) / GLASS.height);
      const uv = glass.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + from / GLASS.width);
      add('curtain', glass.translate(from + width / 2, (BAND.top + GLASS_TOP) / 2, 0.03));
    }
  } else {
    for (let index = 0; index < bays; index++) {
      const width = bay - 1.2;
      add('curtain', pane(width, 3.2, width / GLASS.width, 3.2 / GLASS.height).translate(bayStart(index) + bay / 2, 8.8, 0.03));
    }
  }

  // The concrete band over the ground floor, the corner pylons, and the cap along the roof with its neon trim.
  add('band', new THREE.BoxGeometry(length + 2 * BAND.out, BAND.top - BAND.bottom, 2 * BAND.out).translate(length / 2, (BAND.bottom + BAND.top) / 2, 0));
  const pylonHeight = height + PYLON.above;
  for (const x of [PYLON.width / 2, length - PYLON.width / 2]) {
    add('concrete', new THREE.BoxGeometry(PYLON.width, pylonHeight, PYLON.depth).translate(x, pylonHeight / 2, 0));
    if (look.neonPylons) {
      add('pylonNeon', new THREE.BoxGeometry(0.18, pylonHeight - 2, 0.1).translate(x, pylonHeight / 2 + 0.5, PYLON.depth / 2 + 0.05));
    }
  }
  add('band', new THREE.BoxGeometry(length, 0.4, 0.6).translate(length / 2, height + 0.2, 0));
  add('trim', new THREE.BoxGeometry(length - 2 * PYLON.width, 0.14, 0.14).translate(length / 2, height + 0.47, 0.2));

  if (look.entrance) {
    const from = bayStart(atriumBays[0]!);
    const width = atriumBays.length * bay;
    const centre = from + width / 2;
    add('atrium', pane(width, GLASS_TOP - SHOP.bottom, 1, 1).translate(centre, (SHOP.bottom + GLASS_TOP) / 2, 0.03));
    // The canopy over the doors, lit from underneath.
    const canopy = { width: width + 2, depth: 4.5, bottom: BAND.bottom - 0.1, thickness: 0.4 };
    add('band', new THREE.BoxGeometry(canopy.width, canopy.thickness, canopy.depth).translate(centre, canopy.bottom + canopy.thickness / 2, canopy.depth / 2));
    for (const z of [1.2, canopy.depth - 0.6]) {
      add('downlight', new THREE.BoxGeometry(canopy.width - 1.5, 0.05, 0.16).translate(centre, canopy.bottom - 0.03, z));
    }
    // The rooftop sign, on two posts just behind the front edge.
    const sign = { width: 20, height: 3.6, back: -1.2 };
    const signBottom = height + 0.6;
    add('sign', pane(sign.width, sign.height, 1, 1).translate(centre, signBottom + sign.height / 2, sign.back));
    for (const x of [centre - sign.width * 0.35, centre + sign.width * 0.35]) {
      add('band', new THREE.BoxGeometry(0.3, sign.height, 0.3).translate(x, signBottom + sign.height / 2, sign.back - 0.25));
    }
  }
}

/** A plane `width` × `height` facing +z, its texture repeated `across` × `up` times. */
function pane(width: number, height: number, across: number, up: number) {
  const geometry = new THREE.PlaneGeometry(width, height);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * across, uv.getY(i) * up);
  return geometry;
}

/** Gives every face texture coordinates in metres of the world (one repeat per `metres`), seen along its normal. */
function projectUVs(geometry: THREE.BufferGeometry, metres: number) {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const [nx, ny, nz] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))];
    if (ny >= nx && ny >= nz) uv.setXY(i, x / metres, z / metres);
    else if (nx >= nz) uv.setXY(i, z / metres, y / metres);
    else uv.setXY(i, x / metres, y / metres);
  }
}

/** The Mall's textures, drawn once: concrete, curtain-wall glass (and which panes are lit), shops, atrium, sign. */
function mallTextures() {
  const random = seededRandom(1984);

  // Board-marked concrete: two panels across and four up per repeat, with joints, tie holes and a speckled grain.
  const concrete = canvasTexture(512, 512, (context) => {
    context.fillStyle = COLOURS.concrete;
    context.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) {
      context.fillStyle = random() < 0.5 ? 'rgba(60, 40, 60, 0.07)' : 'rgba(255, 255, 255, 0.08)';
      context.fillRect(random() * 512, random() * 512, 1 + random() * 2, 1 + random() * 2);
    }
    for (let i = 0; i < 14; i++) {
      context.fillStyle = 'rgba(80, 60, 80, 0.035)';
      context.fillRect(random() * 512, random() * 512, 6 + random() * 14, 60 + random() * 160);
    }
    context.fillStyle = COLOURS.joint;
    for (let x = 0; x < 512; x += 256) context.fillRect(x, 0, 2, 512);
    for (let y = 0; y < 512; y += 128) context.fillRect(0, y, 512, 2);
    context.fillStyle = COLOURS.tieHole;
    for (let x = 0; x < 512; x += 256) {
      for (let y = 0; y < 512; y += 128) {
        for (const [u, v] of [
          [0.18, 0.3],
          [0.82, 0.3],
          [0.18, 0.72],
          [0.82, 0.72],
        ] as const) {
          context.beginPath();
          context.arc(x + u * 256, y + v * 128, 3, 0, Math.PI * 2);
          context.fill();
        }
      }
    }
  });

  // Curtain wall: 1.5 m panes, each storey a tall vision pane over a dark spandrel; some panes lit from inside.
  const glassWidth = 1024;
  const glassHeight = 512;
  const paneWidth = glassWidth / (GLASS.width / 1.5);
  const storey = glassHeight / 2;
  const vision = storey * (3.1 / 4);
  const lit: (string | undefined)[] = [];
  const glassMap = canvasTexture(glassWidth, glassHeight, (context) => {
    for (let top = 0; top < glassHeight; top += storey) {
      for (let x = 0; x < glassWidth; x += paneWidth) {
        const gradient = context.createLinearGradient(0, top, 0, top + vision);
        const tint = new THREE.Color(COLOURS.glassTop).lerp(new THREE.Color(COLOURS.glassBottom), random() * 0.35);
        gradient.addColorStop(0, `#${tint.getHexString()}`);
        gradient.addColorStop(1, COLOURS.glassBottom);
        context.fillStyle = gradient;
        context.fillRect(x, top, paneWidth, vision);
        // A pale streak of reflected sky across some panes.
        if (random() < 0.35) {
          context.fillStyle = 'rgba(255, 220, 240, 0.16)';
          context.beginPath();
          context.moveTo(x + paneWidth * 0.2, top);
          context.lineTo(x + paneWidth * 0.55, top);
          context.lineTo(x + paneWidth * 0.1, top + vision);
          context.lineTo(x - paneWidth * 0.25, top + vision);
          context.fill();
        }
        context.fillStyle = COLOURS.spandrel;
        context.fillRect(x, top + vision, paneWidth, storey - vision);
        lit.push(random() < 0.22 ? pick(random, COLOURS.paneLight) : undefined);
      }
    }
    context.fillStyle = COLOURS.mullion;
    for (let x = 0; x < glassWidth; x += paneWidth) context.fillRect(x - 2, 0, 4, glassHeight);
    for (let top = 0; top < glassHeight; top += storey) {
      context.fillRect(0, top - 2, glassWidth, 5);
      context.fillRect(0, top + vision - 2, glassWidth, 4);
    }
  });
  const glassEmissive = canvasTexture(glassWidth, glassHeight, (context) => {
    context.fillStyle = '#000000';
    context.fillRect(0, 0, glassWidth, glassHeight);
    let index = 0;
    for (let top = 0; top < glassHeight; top += storey) {
      for (let x = 0; x < glassWidth; x += paneWidth) {
        const light = lit[index++];
        if (!light) continue;
        const gradient = context.createLinearGradient(0, top, 0, top + vision);
        gradient.addColorStop(0, 'rgba(0, 0, 0, 0)');
        gradient.addColorStop(1, light);
        context.fillStyle = gradient;
        context.fillRect(x + 2, top + 3, paneWidth - 4, vision - 5);
      }
    }
  });

  // Shop windows, one look per stacked band: a glowing interior with shelves, a lit fascia, a door, a frame.
  const shopWidth = 512;
  const shopHeight = 256;
  const shops = canvasTexture(shopWidth, shopHeight * SHOP_LOOKS, (context) => {
    for (let look = 0; look < SHOP_LOOKS; look++) {
      const top = look * shopHeight;
      const glow = COLOURS.shopGlow[look % COLOURS.shopGlow.length]!;
      const gradient = context.createLinearGradient(0, top, 0, top + shopHeight);
      gradient.addColorStop(0, glow);
      gradient.addColorStop(1, COLOURS.shopShade);
      context.fillStyle = gradient;
      context.fillRect(0, top, shopWidth, shopHeight);
      context.fillStyle = 'rgba(40, 20, 50, 0.55)';
      for (let shelf = 0; shelf < 3; shelf++) {
        const y = top + shopHeight * (0.45 + shelf * 0.16);
        for (let x = 20; x < shopWidth - 140; x += 60 + random() * 40) {
          context.fillRect(x, y - 18 - random() * 20, 30 + random() * 30, 18 + random() * 20);
        }
        context.fillRect(10, y, shopWidth - 150, 5);
      }
      context.fillStyle = COLOURS.fascia[look % COLOURS.fascia.length]!;
      context.fillRect(0, top, shopWidth, shopHeight * 0.13);
      context.fillStyle = 'rgba(20, 10, 30, 0.6)';
      context.fillRect(shopWidth - 120, top + shopHeight * 0.25, 90, shopHeight * 0.75);
      context.fillStyle = COLOURS.mullion;
      context.fillRect(0, top, shopWidth, 4);
      context.fillRect(0, top + shopHeight * 0.13, shopWidth, 4);
      context.fillRect(0, top + shopHeight - 6, shopWidth, 6);
      for (const x of [0, shopWidth / 3, shopWidth - 124, shopWidth - 30, shopWidth - 4]) context.fillRect(x, top, 4, shopHeight);
    }
  });

  // The atrium: three floors of warm light behind a grid of glass, the floor slabs, and the entrance doors.
  const atrium = canvasTexture(512, 512, (context) => {
    const gradient = context.createLinearGradient(0, 0, 0, 512);
    gradient.addColorStop(0, COLOURS.atriumTop);
    gradient.addColorStop(0.55, COLOURS.atriumGlow);
    gradient.addColorStop(1, COLOURS.atriumFloor);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 512, 512);
    const floorAt = (metres: number) => 512 - (metres / (GLASS_TOP - SHOP.bottom)) * 512;
    // Banners hanging down the atrium's void.
    for (const [x, colour] of [
      [70, COLOURS.fascia[0]!],
      [200, COLOURS.fascia[1]!],
      [330, COLOURS.fascia[3]!],
      [440, COLOURS.fascia[2]!],
    ] as const) {
      context.fillStyle = colour;
      context.globalAlpha = 0.75;
      context.fillRect(x, floorAt(GLASS_TOP - SHOP.bottom - 0.4), 34, floorAt(BAND.bottom + 4.6) - floorAt(GLASS_TOP - 0.7));
      context.globalAlpha = 1;
    }
    // The upper floors' balconies: a dark slab with a bright rail along it.
    for (const metres of [BAND.bottom, BAND.bottom + 4]) {
      context.fillStyle = 'rgba(50, 20, 55, 0.8)';
      context.fillRect(0, floorAt(metres), 512, 16);
      context.fillStyle = COLOURS.downlight;
      context.fillRect(0, floorAt(metres) - 14, 512, 3);
    }
    // Doors: three pairs, dark glass in bright frames.
    for (const x of [100, 222, 344]) {
      context.fillStyle = 'rgba(30, 15, 40, 0.7)';
      context.fillRect(x, floorAt(2.6), 68, floorAt(0) - floorAt(2.6));
      context.fillStyle = COLOURS.mullion;
      context.fillRect(x - 3, floorAt(2.6) - 3, 74, 5);
      context.fillRect(x + 32, floorAt(2.6), 4, floorAt(0) - floorAt(2.6));
    }
    context.fillStyle = COLOURS.mullion;
    for (let x = 0; x <= 512; x += 512 / 12) context.fillRect(x - 2, 0, 4, 512);
    for (const metres of [2.8, 6.8, 10.8]) context.fillRect(0, floorAt(metres), 512, 3);
  });

  // The rooftop sign: the Mall's name in pink neon outlined in cyan.
  const sign = canvasTexture(1024, 184, (context) => {
    context.clearRect(0, 0, 1024, 184);
    context.font = 'italic 900 118px "Trebuchet MS", "Arial Black", sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineJoin = 'round';
    context.shadowColor = COLOURS.signOutline;
    context.shadowBlur = 18;
    context.strokeStyle = COLOURS.signOutline;
    context.lineWidth = 12;
    context.strokeText('CORAL BAY MALL', 512, 96);
    context.shadowColor = COLOURS.sign;
    context.fillStyle = COLOURS.sign;
    context.fillText('CORAL BAY MALL', 512, 96);
  });
  sign.wrapS = sign.wrapT = THREE.ClampToEdgeWrapping;

  return { concrete, glass: { map: glassMap, emissiveMap: glassEmissive }, shops, atrium, sign };
}
