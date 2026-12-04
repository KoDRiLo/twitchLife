import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CONCRETE_FENCE, HOSPITAL_CANOPY, PASSAGE_ROOF, type CityLayout, type Doorway } from '../../game/district';
import type { Box } from '../../game/geometry';
import { seededRandom } from '../../game/random';
import { canvasTexture, projectUVs, solidGeometry, type SolidScenery } from './helpers';
import { PALETTE } from './palette';

const COLOURS = PALETTE.hospital;

/** One storey of the hospital's walls (m), and one bay of them: one window, as the facade texture repeats. */
const STOREY = 3.6;
/** Its parapet round the roof (m): how high over the roof, how thick; the coloured band round the top of its walls. */
const PARAPET = { height: 0.9, thickness: 0.35 };
const BAND = { height: 1.1 };
/** Its entrances' glass doors (m): how wide and high; the sign over each canopy, and the big one at the top of the front. */
const DOORS = { main: { width: 5, height: 3 }, emergency: { width: 4, height: 3.2 } };
const SIGN = { main: { width: 9, height: 1.6, above: 0.5 }, emergency: { height: 1.5 } };
const FRONT_SIGN = { width: 18, height: 4.4, under: 1.6 };
/** The helipad painted on its roof (m). */
const HELIPAD = { radius: 7 };
/** A concrete fence's precast panels, one texture repeat each, and its posts (m). */
const PANEL = 2.4;
const POST = { size: 0.3, above: 0.12 };
/** How many metres of post one repeat of its plain concrete covers. */
const POST_TEXTURE_METRES = 1;

/**
 * The hospitals: each of their blocks white with ribbons of windows and a teal band round its top, a parapet round
 * its roof; on the tallest a helipad, and a red cross and the name at the top of the side the main entrance faces.
 * Glass doors under a canopy at the main entrance and in the passage through the one-storey emergency department, a
 * red sign over each end of the passage; and the concrete fences round their grounds.
 */
export function createHospitals(city: CityLayout): SolidScenery {
  const group = new THREE.Group();
  const obstacles: THREE.Object3D[] = [];
  const textures = hospitalTextures();
  const walls: THREE.BufferGeometry[] = [];
  const roofs: THREE.BufferGeometry[] = [];
  const white: THREE.BufferGeometry[] = [];
  const bands: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const signs = new THREE.Group();

  for (const hospital of city.hospitals) {
    const { blocks, main, emergency, passage } = hospital;
    for (const [index, block] of blocks.entries()) {
      const { center, halfExtents: half } = block;
      const bottom = center.y - half.y;
      const top = center.y + half.y;
      // The walls up to the band; the band; the roof and the parapet round it.
      const wallTop = top - BAND.height;
      walls.push(new THREE.BoxGeometry(half.x * 2, wallTop - bottom, half.z * 2).translate(center.x, (bottom + wallTop) / 2, center.z));
      bands.push(new THREE.BoxGeometry(half.x * 2 + 0.1, BAND.height, half.z * 2 + 0.1).translate(center.x, top - BAND.height / 2, center.z));
      roofs.push(new THREE.PlaneGeometry(half.x * 2, half.z * 2).rotateX(-Math.PI / 2).translate(center.x, top + 0.01, center.z));
      const t = PARAPET.thickness;
      for (const [x, z, sx, sz] of [
        [0, -half.z + t / 2, half.x * 2, t],
        [0, half.z - t / 2, half.x * 2, t],
        [-half.x + t / 2, 0, t, half.z * 2],
        [half.x - t / 2, 0, t, half.z * 2],
      ] as const) {
        bands.push(new THREE.BoxGeometry(sx, PARAPET.height, sz).translate(center.x + x, top + PARAPET.height / 2, center.z + z));
      }
      if (index === 0) {
        // The tallest: plant and the helipad on its roof, the red cross and the name at the top of the side the main
        // entrance faces.
        white.push(new THREE.BoxGeometry(4, 2.2, 3).translate(center.x - half.x * 0.5, top + 1.1, center.z - half.z * 0.6));
        white.push(new THREE.BoxGeometry(3, 1.6, 5).translate(center.x + half.x * 0.45, top + 0.8, center.z - half.z * 0.65));
        signs.add(
          new THREE.Mesh(
            new THREE.CircleGeometry(Math.min(HELIPAD.radius, half.x - 2, half.z - 2), 40).rotateX(-Math.PI / 2).translate(center.x, top + 0.02, center.z + half.z * 0.2),
            new THREE.MeshStandardMaterial({ map: textures.helipad, roughness: 0.8, transparent: true }),
          ),
          sign(textures.frontSign, face(block, main.heading), FRONT_SIGN.width, FRONT_SIGN.height, wallTop - FRONT_SIGN.under - FRONT_SIGN.height / 2, 0.06),
        );
      } else if (top > STOREY * 2) {
        white.push(new THREE.BoxGeometry(3, 1.6, 3).translate(center.x - half.x * 0.3, top + 0.8, center.z));
      }
    }

    entrance(main, DOORS.main, glass, bands);
    entrance(emergency, DOORS.emergency, glass, bands);
    signs.add(
      sign(textures.mainSign, main, SIGN.main.width, SIGN.main.height, main.at.y + HOSPITAL_CANOPY.height + HOSPITAL_CANOPY.roof + SIGN.main.above + SIGN.main.height / 2, 0.06),
    );
    // Over each end of the passage, on its roof, the emergency department's sign.
    const { center, halfExtents: half } = passage;
    const alongX = half.x >= half.z;
    const roofTop = center.y + half.y + PASSAGE_ROOF;
    for (const side of [-1, 1]) {
      const end: Doorway = {
        at: { x: center.x + (alongX ? side * half.x : 0), y: 0, z: center.z + (alongX ? 0 : side * half.z) },
        heading: alongX ? -side * (Math.PI / 2) : side > 0 ? Math.PI : 0,
      };
      signs.add(sign(textures.emergencySign, end, 2 * (alongX ? half.z : half.x), SIGN.emergency.height, roofTop + SIGN.emergency.height / 2, 0.02));
    }
  }
  const ceilings: THREE.BufferGeometry[] = [];
  for (const solid of city.solids) {
    if (solid.kind !== 'hospital-canopy') continue;
    white.push(solidGeometry(solid));
    // Under each canopy's roof (the wide, flat piece), a lit ceiling.
    const { center, halfExtents: half } = solid.box;
    if (half.y < 0.5 && Math.min(half.x, half.z) > 1) {
      ceilings.push(new THREE.PlaneGeometry(half.x * 2 - 0.4, half.z * 2 - 0.4).rotateX(Math.PI / 2).translate(center.x, center.y - half.y - 0.01, center.z));
    }
  }

  const wallGeometry = walls.length > 0 ? mergeGeometries(walls) : undefined;
  if (wallGeometry) {
    projectUVs(wallGeometry, STOREY);
    const body = new THREE.Mesh(
      wallGeometry,
      new THREE.MeshStandardMaterial({
        map: textures.facade.map,
        emissive: '#ffffff',
        emissiveMap: textures.facade.emissiveMap,
        emissiveIntensity: 0.55,
        roughness: 0.6,
      }),
    );
    group.add(body);
    obstacles.push(body);
    group.add(new THREE.Mesh(mergeGeometries(roofs), new THREE.MeshStandardMaterial({ color: COLOURS.roof, roughness: 0.95 })));
    group.add(new THREE.Mesh(mergeGeometries(bands), new THREE.MeshStandardMaterial({ color: COLOURS.band, roughness: 0.5 })));
    group.add(new THREE.Mesh(mergeGeometries(white), new THREE.MeshStandardMaterial({ color: COLOURS.trim, roughness: 0.55 })));
    group.add(
      new THREE.Mesh(
        mergeGeometries(glass),
        new THREE.MeshStandardMaterial({ map: textures.doors, emissive: '#ffffff', emissiveMap: textures.doors, emissiveIntensity: 0.6, metalness: 0.4, roughness: 0.1 }),
      ),
    );
    group.add(signs);
    if (ceilings.length > 0) {
      group.add(new THREE.Mesh(mergeGeometries(ceilings), new THREE.MeshStandardMaterial({ color: COLOURS.trim, emissive: COLOURS.ceiling, emissiveIntensity: 0.6 })));
    }
  }

  const fences = createConcreteFences(city, textures);
  if (fences) {
    group.add(fences);
    obstacles.push(fences);
  }
  return { group, obstacles };
}

/** The middle of the foot of the side of `block` that faces `heading`, as a doorway there would stand. */
function face({ center, halfExtents: half }: Box, heading: number): Doorway {
  const out = { x: -Math.sin(heading), z: -Math.cos(heading) };
  const reach = Math.abs(out.x) > 0.5 ? half.x : half.z;
  return { at: { x: center.x + out.x * reach, y: 0, z: center.z + out.z * reach }, heading };
}

/** A doorway's own frame: its middle on the wall at the origin, x along the wall, y up, -z out of the building. */
function doorFrame({ at, heading }: Doorway) {
  return new THREE.Matrix4().makeTranslation(at.x, 0, at.z).multiply(new THREE.Matrix4().makeRotationY(heading));
}

/** A doorway's glass doors on the wall, a little proud of it, and a frame of teal round them. */
function entrance(
  doorway: Doorway,
  doors: { width: number; height: number },
  glass: THREE.BufferGeometry[],
  bands: THREE.BufferGeometry[],
) {
  // In the doorway's frame the outside is -z (heading 0 faces north, out of the wall).
  const frame = doorFrame(doorway);
  const y = doorway.at.y;
  glass.push(new THREE.PlaneGeometry(doors.width, doors.height).rotateY(Math.PI).translate(0, y + doors.height / 2, -0.04).applyMatrix4(frame));
  for (const side of [-1, 1]) {
    bands.push(new THREE.BoxGeometry(0.25, doors.height + 0.25, 0.12).translate((side * (doors.width + 0.25)) / 2, y + (doors.height + 0.25) / 2, -0.06).applyMatrix4(frame));
  }
  bands.push(new THREE.BoxGeometry(doors.width + 0.5, 0.25, 0.12).translate(0, y + doors.height + 0.125, -0.06).applyMatrix4(frame));
}

/** A sign facing out of a doorway, `width` by `height`, its middle `y` high and `out` metres out from the wall. */
function sign(texture: THREE.Texture, doorway: Doorway, width: number, height: number, y: number, out: number) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height).rotateY(Math.PI).translate(0, y, -out).applyMatrix4(doorFrame(doorway)),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false }),
  );
  return mesh;
}

/**
 * The concrete fences: precast panels with a relief, one between each pair of posts, the posts plain concrete with
 * caps a little higher.
 */
function createConcreteFences(city: CityLayout, textures: { panel: THREE.Texture; post: THREE.Texture }): THREE.Group | undefined {
  const panels: THREE.BufferGeometry[] = [];
  const posts: THREE.BufferGeometry[] = [];
  const { thickness } = CONCRETE_FENCE;
  for (const { kind, box } of city.solids) {
    if (kind !== 'concrete-fence') continue;
    const { center, halfExtents: half } = box;
    const alongX = half.x >= half.z;
    const length = 2 * (alongX ? half.x : half.z);
    const height = half.y * 2;
    const bottom = center.y - half.y;
    // Made along x from the run's start, then turned and set in place.
    const place = (geometry: THREE.BufferGeometry) =>
      (alongX ? geometry : geometry.rotateY(-Math.PI / 2)).translate(center.x - (alongX ? half.x : 0), bottom, center.z - (alongX ? 0 : half.z));
    const count = Math.max(1, Math.round(length / PANEL));
    const span = length / count;
    for (let i = 0; i < count; i++) {
      // Each panel's faces keep the box's own texture coordinates: one whole panel of the relief, post to post.
      panels.push(place(new THREE.BoxGeometry(span, height, thickness).translate(span * (i + 0.5), height / 2, 0)));
    }
    for (let i = 0; i <= count; i++) {
      const at = span * i;
      const post = new THREE.BoxGeometry(POST.size, height + POST.above, POST.size + 0.08).translate(at, (height + POST.above) / 2, 0);
      const cap = new THREE.BoxGeometry(POST.size + 0.1, 0.08, POST.size + 0.18).translate(at, height + POST.above + 0.04, 0);
      projectUVs(post, POST_TEXTURE_METRES);
      projectUVs(cap, POST_TEXTURE_METRES);
      posts.push(place(post), place(cap));
    }
  }
  if (panels.length === 0) return undefined;
  const group = new THREE.Group();
  group.add(
    new THREE.Mesh(mergeGeometries(panels), new THREE.MeshStandardMaterial({ map: textures.panel, roughness: 0.95 })),
    new THREE.Mesh(mergeGeometries(posts), new THREE.MeshStandardMaterial({ map: textures.post, color: COLOURS.post, roughness: 0.9 })),
  );
  return group;
}

/** The hospital's textures: its facade, its doors, its signs, the helipad, and a concrete fence's panel. */
function hospitalTextures() {
  const random = seededRandom(1999);
  const size = 128;
  // One bay of one storey: white render, a wide window with a pale frame, sill under it.
  const paintFacade = (context: CanvasRenderingContext2D, lit: boolean) => {
    context.fillStyle = lit ? '#000000' : COLOURS.wall;
    context.fillRect(0, 0, size, size);
    const [x, y, w, h] = [14, 30, size - 28, 66];
    if (!lit) {
      context.fillStyle = COLOURS.frame;
      context.fillRect(x - 4, y - 4, w + 8, h + 8);
      context.fillStyle = COLOURS.glass;
      context.fillRect(x, y, w, h);
      context.fillStyle = 'rgb(255 255 255 / 0.25)';
      context.fillRect(x, y, w, 10);
      context.fillStyle = COLOURS.frame;
      context.fillRect(x + w / 2 - 2, y, 4, h);
      context.fillStyle = COLOURS.sill;
      context.fillRect(x - 8, y + h + 4, w + 16, 6);
    } else {
      context.fillStyle = COLOURS.windowLight;
      context.fillRect(x, y, w, h);
    }
  };
  // Some windows lit, more of them in the evening: the emissive map has four bays across, two storeys up.
  const facadeMap = canvasTexture(size, size, (context) => paintFacade(context, false));
  const emissiveMap = canvasTexture(size, size, (context) => {
    paintFacade(context, true);
    if (random() < 0.5) {
      context.fillStyle = '#000000';
      context.fillRect(size / 2, 0, size / 2, size);
    }
  });
  const doors = canvasTexture(256, 160, (context) => {
    context.fillStyle = COLOURS.doorGlass;
    context.fillRect(0, 0, 256, 160);
    context.fillStyle = COLOURS.doorLight;
    context.fillRect(16, 20, 224, 140);
    context.fillStyle = COLOURS.doorFrame;
    for (const x of [0, 124, 252]) context.fillRect(x, 0, 6, 160);
    context.fillRect(0, 0, 256, 12);
  });
  const lettering = (width: number, height: number, text: string, background: string, colour: string, cross: boolean) =>
    canvasTexture(width, height, (context) => {
      context.fillStyle = background;
      context.fillRect(0, 0, width, height);
      let x = width / 2;
      if (cross) {
        const s = height * 0.7;
        const cx = height * 0.65;
        const cy = height / 2;
        context.fillStyle = '#ffffff';
        context.fillRect(cx - s / 2 - 6, cy - s / 2 - 6, s + 12, s + 12);
        context.fillStyle = COLOURS.cross;
        context.fillRect(cx - s / 6, cy - s / 2, s / 3, s);
        context.fillRect(cx - s / 2, cy - s / 6, s, s / 3);
        x = (width + cx + s / 2) / 2;
      }
      context.fillStyle = colour;
      context.font = `bold ${Math.round(height * 0.52)}px sans-serif`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(text, x, height / 2 + 2);
    });
  const helipad = canvasTexture(256, 256, (context) => {
    context.clearRect(0, 0, 256, 256);
    context.fillStyle = COLOURS.helipad;
    context.beginPath();
    context.arc(128, 128, 124, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#ffffff';
    context.lineWidth = 8;
    context.beginPath();
    context.arc(128, 128, 104, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = '#ffffff';
    context.font = 'bold 150px sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('H', 128, 136);
  });
  helipad.wrapS = helipad.wrapT = THREE.ClampToEdgeWrapping;
  // A precast panel: grey concrete, a raised border, and the relief of diamonds across it.
  const panel = canvasTexture(128, 128, (context) => {
    context.fillStyle = COLOURS.concrete;
    context.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 500; i++) {
      context.fillStyle = random() < 0.5 ? 'rgb(0 0 0 / 0.06)' : 'rgb(255 255 255 / 0.06)';
      context.fillRect(random() * 128, random() * 128, 2, 2);
    }
    context.strokeStyle = 'rgb(255 255 255 / 0.22)';
    context.lineWidth = 3;
    context.strokeRect(5, 5, 118, 118);
    context.strokeStyle = 'rgb(0 0 0 / 0.16)';
    context.lineWidth = 2;
    context.strokeRect(8, 8, 112, 112);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const [cx, cy] = [16 + col * 32, 16 + row * 32];
        context.beginPath();
        context.moveTo(cx, cy - 12);
        context.lineTo(cx + 12, cy);
        context.lineTo(cx, cy + 12);
        context.lineTo(cx - 12, cy);
        context.closePath();
        context.fillStyle = 'rgb(255 255 255 / 0.12)';
        context.fill();
        context.strokeStyle = 'rgb(0 0 0 / 0.18)';
        context.stroke();
      }
    }
  });
  // A post: plain grey concrete, faintly mottled and pitted.
  const post = canvasTexture(64, 64, (context) => {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 260; i++) {
      context.fillStyle = random() < 0.6 ? `rgb(0 0 0 / ${0.04 + random() * 0.08})` : 'rgb(255 255 255 / 0.1)';
      const r = 1 + random() * 2;
      context.fillRect(random() * 64, random() * 64, r, r);
    }
  });
  return {
    post,
    facade: { map: facadeMap, emissiveMap },
    doors,
    panel,
    helipad,
    mainSign: lettering(512, 90, 'ГОЛОВНИЙ ВХІД', COLOURS.band, '#ffffff', false),
    frontSign: lettering(1024, 250, 'ЛІКАРНЯ', COLOURS.wall, COLOURS.cross, true),
    emergencySign: lettering(1024, 100, 'ПРИЙМАЛЬНЕ ВІДДІЛЕННЯ', COLOURS.cross, '#ffffff', false),
  };
}
