import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CityLayout } from '../../game/district';
import type { PoliceStation } from '../../game/policeStation';
import { canvasTexture, type SolidScenery } from './helpers';
import { PALETTE } from './palette';

const COLOURS = PALETTE.policeStation;

/**
 * Where things are on the building's model (m, from the middle of its footprint, see tools/forma/police-station.forma):
 * the front of the blue panel for the sign, how high its middle is; the front of the porch.
 */
const MODEL = { signPanel: { front: 6.58, at: 8.05 }, porchFront: 9.3 };
/** The sign on the panel (m). */
const SIGN = { width: 6.1, height: 0.95 };
/** The painted lines of the parking bays (m), how wide. */
const LINE = 0.12;

/** Every Police Station. */
export function createPoliceStations(city: CityLayout, model: GLTF): SolidScenery {
  const group = new THREE.Group();
  const obstacles: THREE.Object3D[] = [];
  for (const station of city.policeStations) {
    const built = createPoliceStation(station, model);
    group.add(built.group);
    // The model's meshes, not its group: the camera looks for what is in its way among these alone, not their children.
    built.building.traverse((part) => {
      if ((part as THREE.Mesh).isMesh) obstacles.push(part);
    });
  }
  return { group, obstacles };
}

/**
 * A Police Station: its building (the model: white, two storeys, blue bands, its entrance block with the glass doors
 * shut under a canopy, flagpoles before it), «ПОЛІЦІЯ» on the panel at the top of the entrance; the yard before it,
 * the path from the gate to the porch, the parking bays painted on asphalt. The Metal Fence round it is drawn with the
 * City's other Metal Fences.
 */
function createPoliceStation(station: PoliceStation, model: GLTF) {
  const { floor, building: box, path, bays, driveway, grounds } = station;
  const { x, z } = box.center;
  const group = new THREE.Group();

  // The model faces +Z; the building faces north (−Z).
  const building = model.scene.clone();
  building.position.set(x, floor, z);
  building.rotation.y = Math.PI;
  group.add(building);

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(SIGN.width, SIGN.height),
    new THREE.MeshStandardMaterial({ map: signTexture(), emissive: '#ffffff', emissiveMap: signTexture(), emissiveIntensity: 0.3, roughness: 0.5 }),
  );
  // Facing north, just proud of the panel.
  sign.rotation.y = Math.PI;
  sign.position.set(x, floor + MODEL.signPanel.at, z - MODEL.signPanel.front - 0.01);
  group.add(sign);

  // The yard: the path from the gate to the porch; asphalt under the bays and the driveway, the bays' lines on it.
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

  return { group, building };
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
