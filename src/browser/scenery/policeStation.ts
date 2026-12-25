import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CityLayout, Facing } from '../../game/district';
import type { Vec3 } from '../../game/geometry';
import { POLICE_STATION, policeStationParts, type PoliceStation } from '../../game/policeStation';
import { childNamed } from '../assets';
import { addTo, bakedGeometry, boxGeometry, canvasTexture, glowMaterial, type SolidScenery } from './helpers';
import { dimIndoors } from './home';
import { PALETTE } from './palette';
import { createPoliceStationSigns } from './policeStationSigns';

const COLOURS = PALETTE.policeStation;

/** How the models' parts glow (see glowMaterial): its lamps, the screens, the little lights on its machines; the red light on its mast after dark. */
const GLOW = { lamp: 1.2, screen: 1.1, neon: 2.4, sign: 1.4 };
/** How brightly its lamps light it inside, day and night. */
const LAMPS = 0.72;
/**
 * The entrance's glass doors: how near somebody must come for them to slide open (m), how long that takes (s); their
 * leaves (parts of the model, where they are shut), and how far each slides, along the wall (m).
 */
const DOORS = {
  reach: 4.5,
  takes: 0.6,
  leaves: [
    { part: 'door-main-w', x: -1.2, z: 0 },
    { part: 'door-main-e', x: 1.2, z: 0 },
  ],
} as const;
/** The furnishings are drawn while the camera is within this of the station's walls (m): farther off, nobody sees them through its windows. */
const FURNISHINGS_SEEN = 60;
/**
 * Where things are on the building's model (m, from its origin, see tools/forma/police-station.forma): the front of
 * the blue panel for the sign, how high its middle is; the front of the porch.
 */
const MODEL = { signPanel: { front: 6.58, at: 8.05 }, porchFront: 9.3 };
/** The sign on the panel (m). */
const SIGN = { width: 6.1, height: 0.95 };
/** The painted lines of the parking bays (m), how wide. */
const LINE = 0.12;

const TURN: Record<Facing, number> = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 };

/**
 * Every Police Station. `update` slides the entrance's doors open for whoever of `people` is near them (so many
 * `seconds` on from the last), and draws what is inside only while the camera is near.
 */
export function createPoliceStations(city: CityLayout, models: { building: GLTF; props: GLTF }): SolidScenery & { update(seconds: number, camera: Vec3, people: Vec3[]): void } {
  const group = new THREE.Group();
  const obstacles: THREE.Object3D[] = [];
  const built = city.policeStations.map((station) => createPoliceStation(station, models));
  for (const station of built) {
    group.add(station.group);
    obstacles.push(...station.obstacles);
  }
  return { group, obstacles, update: (seconds, camera, people) => built.forEach((station) => station.update(seconds, camera, people)) };
}

/**
 * A Police Station (tools/forma/police-station.forma) where it stands, its furnishings about it
 * (police-station-props.forma), merged into one mesh per material: white, two storeys, blue bands, the entrance block
 * with its glass doors under a canopy, flagpoles before it; inside, its lobby, the duty room behind glass, the cells,
 * the rooms upstairs, lit by its lamps day and night, their screens glowing; its signs; «ПОЛІЦІЯ» on the panel over the
 * entrance; the yard before it, the path from the gate to the porch, the parking bays painted on asphalt. The Metal
 * Fence round it is drawn with the City's other Metal Fences. The camera keeps out of its walls, floors and stairs.
 */
function createPoliceStation(station: PoliceStation, models: { building: GLTF; props: GLTF }) {
  const group = new THREE.Group();
  const furnishings = new THREE.Group();
  group.add(furnishings);
  const building = models.building.scene;
  building.updateMatrixWorld(true);
  models.props.scene.updateMatrixWorld(true);
  const { origin } = station;
  const placed = new THREE.Matrix4().makeTranslation(origin.x, origin.y, origin.z);
  const made = new Map<string, THREE.Material>();
  const materialOf = (source: THREE.Material) => made.get(source.name) ?? made.set(source.name, materialFor(source as THREE.MeshStandardMaterial)).get(source.name)!;
  const part = (name: string) => childNamed(building, name, 'police-station.glb');

  // The building but its doors' leaves, merged by its materials; the one-way mirror only on its side towards the
  // interrogation room (the west), so that it is glass from the room behind it.
  const leaves = DOORS.leaves.map((leaf) => part(leaf.part));
  const walls = merger(group);
  eachMesh(building, (node, source) => {
    if (leaves.some((leaf) => isWithin(node, leaf))) return;
    const geometry = bakedGeometry(node.geometry, placed.clone().multiply(node.matrixWorld));
    walls.add(materialOf(source), source.name === 'one-way' ? facingWest(geometry) : geometry);
  });
  walls.build();

  // Its furnishings, each a copy of its kind's part turned as it stands.
  const things = merger(furnishings);
  for (const { kind, box, facing } of station.props) {
    const stands = new THREE.Matrix4().makeRotationY(TURN[facing]).setPosition(box.center.x, box.center.y - box.halfExtents.y, box.center.z);
    eachMesh(childNamed(models.props.scene, kind, 'police-station-props.glb'), (node, source) =>
      things.add(materialOf(source), bakedGeometry(node.geometry, stands.clone().multiply(node.matrixWorld))),
    );
  }
  things.build();

  const signs = createPoliceStationSigns(station, (name) => new THREE.Box3().setFromObject(part(name)).applyMatrix4(placed));
  group.add(signs.lit, signs.paper);

  // The sliding doors: each leaf on its own, from where it is shut; how far open they are (0 shut, 1 open).
  const { bay, wall, ceiling, wings } = POLICE_STATION;
  const door = {
    at: { x: origin.x, y: origin.y, z: origin.z + bay.north + wall / 2 },
    open: 0,
    leaves: DOORS.leaves.map(({ part: leaf, x, z }) => {
      const object = new THREE.Group();
      const pieces = merger(object);
      eachMesh(part(leaf), (node, source) => pieces.add(materialOf(source), bakedGeometry(node.geometry, placed.clone().multiply(node.matrixWorld))));
      pieces.build();
      group.add(object);
      return { object, x, z };
    }),
  };

  group.add(createYard(station));

  // Indoors, from half way into its outer walls to just over the upper ceiling: the wings, and the entrance block before
  // them (a little into the wings, so that nothing between them is out of doors). Lit by its lamps day and night; the
  // light from outside comes in only a little.
  const into = wall / 2;
  const roomOver = (west: number, east: number, north: number, south: number) => ({
    west: origin.x + west,
    east: origin.x + east,
    north: origin.z + north,
    south: origin.z + south,
    bottom: origin.y - 1,
    top: origin.y + ceiling + 0.05,
  });
  const rooms = [
    roomOver(wings.west + into, wings.east - into, wings.north + into, wings.south - into),
    roomOver(bay.west + into, bay.east - into, bay.north + into, wings.north + into + 0.05),
  ];
  const lit = new Set<THREE.MeshStandardMaterial>();
  group.traverse((node) => {
    if (node instanceof THREE.Mesh && node.material instanceof THREE.MeshStandardMaterial && !node.material.transparent) lit.add(node.material);
  });
  for (const material of lit) {
    dimIndoors(material, rooms, { lamps: LAMPS, lampColour: COLOURS.lamps, glow: material.emissive.getHex() !== 0, allDay: true });
  }

  const { closed, walls: solidWalls, floors, stairs, cells, canopy } = policeStationParts(station);
  const solid = new THREE.Mesh(mergeGeometries([...closed, ...solidWalls, ...floors, ...stairs, ...cells, ...canopy].map(boxGeometry)), new THREE.MeshBasicMaterial());
  solid.visible = false;
  group.add(solid);
  const around = new THREE.Box3().setFromObject(solid);

  return {
    group,
    obstacles: [solid],
    update(seconds: number, camera: Vec3, people: Vec3[]) {
      furnishings.visible = around.distanceToPoint(new THREE.Vector3(camera.x, camera.y, camera.z)) < FURNISHINGS_SEEN;
      const { at } = door;
      const wanted = people.some(({ x, y, z }) => Math.hypot(x - at.x, z - at.z) < DOORS.reach && Math.abs(y - at.y) < 3);
      door.open = THREE.MathUtils.clamp(door.open + (wanted ? seconds : -seconds) / DOORS.takes, 0, 1);
      const slid = THREE.MathUtils.smoothstep(door.open, 0, 1);
      for (const { object, x, z } of door.leaves) object.position.set(x * slid, 0, z * slid);
    },
  };
}

/**
 * The yard: the path from the gate to the porch; asphalt under the bays and the driveway, the bays' lines on it; and
 * «ПОЛІЦІЯ» on the blue panel over the entrance.
 */
function createYard(station: PoliceStation) {
  const { floor, origin, path, bays, driveway, grounds } = station;
  const { x, z } = origin;
  const group = new THREE.Group();

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(SIGN.width, SIGN.height),
    new THREE.MeshStandardMaterial({ map: signTexture(), emissive: '#ffffff', emissiveMap: signTexture(), emissiveIntensity: 0.3, roughness: 0.5 }),
  );
  // Facing north, just proud of the panel.
  sign.rotation.y = Math.PI;
  sign.position.set(x, floor + MODEL.signPanel.at, z - MODEL.signPanel.front - 0.01);
  group.add(sign);

  const paving: THREE.BufferGeometry[] = [];
  const asphalt: THREE.BufferGeometry[] = [];
  const lines: THREE.BufferGeometry[] = [];
  const flat = (into: THREE.BufferGeometry[], x0: number, x1: number, z0: number, z1: number, y: number) =>
    into.push(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2));
  flat(paving, path.west, path.east, path.north + 0.2, z - MODEL.porchFront + 0.1, floor + 0.012);
  const lot = { west: Math.min(driveway.from, ...bays.map(({ west }) => west)), east: Math.max(driveway.to, ...bays.map(({ east }) => east)) };
  const lotSouth = Math.max(...bays.map(({ south }) => south)) + 1;
  flat(asphalt, lot.west, lot.east, grounds.north + 0.2, lotSouth, floor + 0.01);
  for (const bay of bays) {
    for (const edge of [bay.west, bay.east]) flat(lines, edge - LINE / 2, edge + LINE / 2, bay.north, bay.south, floor + 0.016);
    flat(lines, bay.west, bay.east, bay.south - LINE, bay.south, floor + 0.016);
  }
  const material = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  group.add(
    new THREE.Mesh(mergeGeometries(paving), material(COLOURS.paving)),
    new THREE.Mesh(mergeGeometries(asphalt), material(COLOURS.asphalt)),
    new THREE.Mesh(mergeGeometries(lines), material('#f2f2f2')),
  );
  return group;
}

/** Of `geometry`, only the triangles that face west (−x). */
function facingWest(geometry: THREE.BufferGeometry) {
  const position = geometry.getAttribute('position');
  const index = geometry.index!.array;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const kept: number[] = [];
  for (let t = 0; t < index.length; t += 3) {
    a.fromBufferAttribute(position, index[t]!);
    b.fromBufferAttribute(position, index[t + 1]!);
    c.fromBufferAttribute(position, index[t + 2]!);
    if (b.sub(a).cross(c.sub(a)).x < 0) kept.push(index[t]!, index[t + 1]!, index[t + 2]!);
  }
  geometry.setIndex(kept);
  return geometry;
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
 * The models' material `source` as the Police Station draws it, by its name: lamps, screens and the little lights on
 * its machines glow day and night, its lamps out of doors after dark, as the City's lights do, and so does the red
 * light on its mast; glass is clear (and hides nothing behind it).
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
    material.emissiveIntensity = GLOW.sign;
    material.userData.cityLight = { emissiveIntensity: material.emissiveIntensity };
  }
  if (material.transparent) material.depthWrite = false;
  return material;
}

/** The sign: «ПОЛІЦІЯ» in white on blue, a white star on a shield before it. */
function signTexture() {
  const [width, height] = [820, 128];
  const texture = canvasTexture(width, height, (c) => {
    c.fillStyle = COLOURS.band;
    c.fillRect(0, 0, width, height);
    // The shield and its star.
    const [sx, sy, s] = [120, height / 2, 46];
    c.fillStyle = '#f2c230';
    c.beginPath();
    c.moveTo(sx, sy - s);
    c.lineTo(sx + s * 0.8, sy - s * 0.65);
    c.quadraticCurveTo(sx + s * 0.8, sy + s * 0.5, sx, sy + s);
    c.quadraticCurveTo(sx - s * 0.8, sy + s * 0.5, sx - s * 0.8, sy - s * 0.65);
    c.closePath();
    c.fill();
    c.fillStyle = COLOURS.band;
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const [r, a] = [i % 2 ? s * 0.18 : s * 0.45, -Math.PI / 2 + (i * Math.PI) / 5];
      c.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
    }
    c.closePath();
    c.fill();
    c.fillStyle = '#ffffff';
    c.font = '800 88px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('ПОЛІЦІЯ', width / 2 + 50, height / 2 + 4);
  });
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}
