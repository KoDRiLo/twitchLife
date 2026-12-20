import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CONCRETE_FENCE, type CityLayout, type Facing } from '../../game/district';
import type { Vec3 } from '../../game/geometry';
import { HOSPITAL, hospitalParts, type Hospital } from '../../game/hospital';
import { seededRandom } from '../../game/random';
import { childNamed } from '../assets';
import { addTo, bakedGeometry, boxGeometry, canvasTexture, glowMaterial, projectUVs, type SolidScenery } from './helpers';
import { dimIndoors } from './home';
import { createHospitalSigns } from './hospitalSigns';
import { litWindow, windowPanes } from './litWindows';
import { PALETTE } from './palette';

const COLOURS = PALETTE.hospital;

/**
 * How the models' parts glow (see glowMaterial): its neon, its lamps, the screens; its windows, lit from inside after
 * dark; the letters and the crosses on its walls, after dark too, the white ones less, so that they do not bloom.
 */
const GLOW = { neon: 2.4, lamp: 1.2, screen: 1.1, window: 0.9, sign: 1.4, whiteSign: 0.75 };
/** How many of its windows are lit after dark: it never sleeps. */
const LIT_WINDOWS = 0.45;
/** How brightly its lamps light it inside, day and night. */
const LAMPS = 0.72;
/**
 * The entrances' glass doors: how near somebody must come for them to slide open (m), how long that takes (s); their
 * leaves (parts of the model, where they are shut), and how far each slides, along the wall (m).
 */
const DOORS = {
  reach: 4.5,
  takes: 0.6,
  main: [
    { part: 'door-main-n', x: 0, z: -2 },
    { part: 'door-main-s', x: 0, z: 2 },
  ],
  emergency: [
    { part: 'door-emergency-w', x: -1.5, z: 0 },
    { part: 'door-emergency-e', x: 1.5, z: 0 },
  ],
} as const;
/** The furnishings are drawn while the camera is within this of the Hospital's walls (m): farther off, nobody sees them through its windows. */
const FURNISHINGS_SEEN = 60;
/** A concrete fence's precast panels, one texture repeat each, and its posts (m). */
const PANEL = 2.4;
const POST = { size: 0.3, above: 0.12 };
/** How many metres of post one repeat of its plain concrete covers. */
const POST_TEXTURE_METRES = 1;

const TURN: Record<Facing, number> = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 };

/**
 * The Hospitals, and the concrete fences round their grounds. `update` slides the entrances' doors open for whoever of
 * `people` is near them (so many `seconds` on from the last), and draws what is inside only while the camera is near.
 */
export function createHospitals(city: CityLayout, models: { building: GLTF; props: GLTF }): SolidScenery & { update(seconds: number, camera: Vec3, people: Vec3[]): void } {
  const group = new THREE.Group();
  const obstacles: THREE.Object3D[] = [];
  const built = city.hospitals.map((hospital) => createHospital(hospital, models));
  for (const hospital of built) {
    group.add(hospital.group);
    obstacles.push(...hospital.obstacles);
  }
  const fences = createConcreteFences(city);
  if (fences) {
    group.add(fences);
    obstacles.push(fences);
  }
  return { group, obstacles, update: (seconds, camera, people) => built.forEach((hospital) => hospital.update(seconds, camera, people)) };
}

/**
 * A Hospital (tools/forma/hospital.forma) where it stands, its furnishings about it (hospital-props.forma), merged into
 * one mesh per material: its lamps, screens and neon glowing (the lamps outside and the red letters on its walls after
 * dark, as the City's lights do), some of its windows lit after dark, the inside lit by its lamps day and night; its
 * signs; its sliding doors. The camera keeps out of its walls, its floors and its stairs.
 */
function createHospital(hospital: Hospital, models: { building: GLTF; props: GLTF }) {
  const group = new THREE.Group();
  const furnishings = new THREE.Group();
  group.add(furnishings);
  const building = models.building.scene;
  building.updateMatrixWorld(true);
  models.props.scene.updateMatrixWorld(true);
  const placed = new THREE.Matrix4().makeTranslation(hospital.origin.x, hospital.origin.y, hospital.origin.z);
  const made = new Map<string, THREE.Material>();
  const materialOf = (source: THREE.Material) => made.get(source.name) ?? made.set(source.name, materialFor(source as THREE.MeshStandardMaterial)).get(source.name)!;
  const part = (name: string) => childNamed(building, name, 'hospital.glb');

  // The building but its doors' leaves, merged by its materials; its windows lit or dark, pane by pane.
  const leaves = [...DOORS.main, ...DOORS.emergency].map((leaf) => part(leaf.part));
  const windows = new Map<THREE.MeshStandardMaterial, THREE.BufferGeometry[]>();
  const walls = merger(group);
  eachMesh(building, (node, source) => {
    if (leaves.some((leaf) => isWithin(node, leaf))) return;
    const geometry = bakedGeometry(node.geometry, placed.clone().multiply(node.matrixWorld));
    if (source.name === 'window') addTo(windows, source, geometry);
    else walls.add(materialOf(source), geometry);
  });
  for (const [source, geometries] of windows) {
    const { lit, dark } = windowPanes(mergeGeometries(geometries), seededRandom(1999), LIT_WINDOWS, COLOURS.windowLight);
    if (dark) walls.add(materialOf(source), dark);
    for (const [colour, panes] of lit) walls.add(litWindow(source, colour, GLOW.window), panes);
  }
  walls.build();

  // Its furnishings, each a copy of its kind's part turned as it stands.
  const things = merger(furnishings);
  for (const { kind, box, facing } of hospital.props) {
    const stands = new THREE.Matrix4().makeRotationY(TURN[facing]).setPosition(box.center.x, box.center.y - box.halfExtents.y, box.center.z);
    eachMesh(childNamed(models.props.scene, kind, 'hospital-props.glb'), (node, source) =>
      things.add(materialOf(source), bakedGeometry(node.geometry, stands.clone().multiply(node.matrixWorld))),
    );
  }
  things.build();

  const signs = createHospitalSigns(hospital, (name) => new THREE.Box3().setFromObject(part(name)).applyMatrix4(placed));
  group.add(signs.lit, signs.paper);

  // The sliding doors: each leaf on its own, from where it is shut; how far open each pair is (0 shut, 1 open).
  const doors = ([['main', hospital.main], ['emergency', hospital.emergency]] as const).map(([name, { at }]) => ({
    at,
    open: 0,
    leaves: DOORS[name].map(({ part: leaf, x, z }) => {
      const object = new THREE.Group();
      const pieces = merger(object);
      eachMesh(part(leaf), (node, source) => pieces.add(materialOf(source), bakedGeometry(node.geometry, placed.clone().multiply(node.matrixWorld))));
      pieces.build();
      group.add(object);
      return { object, x, z };
    }),
  }));

  // Indoors, from half way into its outer walls to just over the ceilings: the two storeys of the middle block, and the
  // emergency hall; and under the passage's roof, to just inside its ends (each a little into the one before, so that
  // nothing between them is out of doors). Lit by its lamps day and night; the light from outside comes in only a little.
  const { blocks, wall, groundCeiling, ceiling } = HOSPITAL;
  const { origin, passage } = hospital;
  const into = wall / 2;
  const roomOver = (west: number, east: number, north: number, south: number, top: number) => ({
    west: origin.x + west,
    east: origin.x + east,
    north: origin.z + north,
    south: origin.z + south,
    bottom: origin.y - 1,
    top: origin.y + top + 0.05,
  });
  const { middle, north, south } = blocks;
  const rooms = [
    roomOver(middle.west + into, middle.east - into, middle.north + into, middle.south - into, ceiling),
    roomOver(north.west + into, north.east - into, north.north - into - 0.05, north.south - into, groundCeiling),
    roomOver(north.west + 0.02, north.east - 0.02, north.south - into - 0.05, south.north + into, 2 * passage.halfExtents.y),
  ];
  const lit = new Set<THREE.MeshStandardMaterial>();
  group.traverse((node) => {
    if (node instanceof THREE.Mesh && node.material instanceof THREE.MeshStandardMaterial && !node.material.transparent) lit.add(node.material);
  });
  for (const material of lit) {
    dimIndoors(material, rooms, { lamps: LAMPS, lampColour: COLOURS.lamps, glow: material.emissive.getHex() !== 0, allDay: true });
  }

  const { closed, walls: solidWalls, floors, stairs, canopy, passageRoof } = hospitalParts(hospital);
  const solid = new THREE.Mesh(mergeGeometries([...closed, ...solidWalls, ...floors, ...stairs, ...canopy, ...passageRoof].map(boxGeometry)), new THREE.MeshBasicMaterial());
  solid.visible = false;
  group.add(solid);
  const around = new THREE.Box3().setFromObject(solid);

  return {
    group,
    obstacles: [solid],
    update(seconds: number, camera: Vec3, people: Vec3[]) {
      furnishings.visible = around.distanceToPoint(new THREE.Vector3(camera.x, camera.y, camera.z)) < FURNISHINGS_SEEN;
      for (const door of doors) {
        const { at } = door;
        const wanted = people.some(({ x, y, z }) => Math.hypot(x - at.x, z - at.z) < DOORS.reach && Math.abs(y - at.y) < 3);
        door.open = THREE.MathUtils.clamp(door.open + (wanted ? seconds : -seconds) / DOORS.takes, 0, 1);
        const slid = THREE.MathUtils.smoothstep(door.open, 0, 1);
        for (const { object, x, z } of door.leaves) object.position.set(x * slid, 0, z * slid);
      }
    },
  };
}

/** Gathers geometry by material; `build` adds it to `group`, one mesh for each. */
function merger(group: THREE.Group) {
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  return {
    add: (material: THREE.Material, geometry: THREE.BufferGeometry) => addTo(parts, material, geometry),
    build() {
      for (const [material, geometries] of parts) group.add(new THREE.Mesh(mergeGeometries(geometries), material));
    },
  };
}

/** Every mesh in `root`, with its material. */
function eachMesh(root: THREE.Object3D, visit: (mesh: THREE.Mesh, material: THREE.MeshStandardMaterial) => void) {
  root.traverse((node) => {
    if (node instanceof THREE.Mesh && !Array.isArray(node.material)) visit(node, node.material as THREE.MeshStandardMaterial);
  });
}

/** Whether `node` is `root`, or within it. */
function isWithin(node: THREE.Object3D, root: THREE.Object3D) {
  for (let at: THREE.Object3D | null = node; at; at = at.parent) if (at === root) return true;
  return false;
}

/**
 * The models' material `source` as the Hospital draws it, by its name: lamps, neon and screens glow day and night, the
 * lamps out on the street after dark, as the City's lights do, and so do the letters and the crosses on its walls (by
 * day they are plain paint); glass is clear (and hides nothing behind it).
 */
function materialFor(source: THREE.MeshStandardMaterial): THREE.Material {
  const { name } = source;
  const colour = `#${source.color.getHexString()}`;
  if (name === 'street-lamp') return glowMaterial(colour, GLOW.lamp);
  if (name === 'lamp') return glowMaterial(colour, GLOW.lamp, { cityLight: false });
  if (name === 'screen') return glowMaterial(colour, GLOW.screen, { cityLight: false });
  if (name.startsWith('neon')) return glowMaterial(colour, GLOW.neon, { cityLight: false });
  const material = source.clone();
  if (name.startsWith('sign-')) {
    material.emissive.copy(material.color);
    material.emissiveIntensity = name === 'sign-white' ? GLOW.whiteSign : GLOW.sign;
    material.userData.cityLight = { emissiveIntensity: material.emissiveIntensity };
  }
  if (material.transparent) material.depthWrite = false;
  return material;
}

/**
 * The concrete fences: precast panels with a relief, one between each pair of posts, the posts plain concrete with
 * caps a little higher.
 */
function createConcreteFences(city: CityLayout): THREE.Group | undefined {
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
  const textures = fenceTextures();
  const group = new THREE.Group();
  group.add(
    new THREE.Mesh(mergeGeometries(panels), new THREE.MeshStandardMaterial({ map: textures.panel, roughness: 0.95 })),
    new THREE.Mesh(mergeGeometries(posts), new THREE.MeshStandardMaterial({ map: textures.post, color: COLOURS.post, roughness: 0.9 })),
  );
  return group;
}

/** The fences' textures: a precast panel and a post. */
function fenceTextures() {
  const random = seededRandom(1999);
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
  return { panel, post };
}
