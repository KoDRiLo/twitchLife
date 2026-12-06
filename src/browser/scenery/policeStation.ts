import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CityLayout } from '../../game/district';
import { POLICE_STATION, type PoliceStation } from '../../game/policeStation';
import { boxGeometry, canvasTexture, glowMaterial, type SolidScenery } from './helpers';
import { PALETTE } from './palette';

const COLOURS = PALETTE.policeStation;

/** The windows (m): how wide, how high, how far apart along a wall, how high over each storey's floor. */
const WINDOW = { width: 1.5, height: 1.5, every: 3, sill: 1, depth: 0.08 };
/** The blue band round the building between its storeys, and the one under its roof (m): how high, how far proud. */
const BAND = { height: 0.45, proud: 0.06 };
/** The parapet round the roof (m), and the canopy over the main entrance: how far out, how wide past the doors, how high. */
const PARAPET = { height: 0.5, thickness: 0.25 };
const CANOPY = { out: 2.2, past: 2.4, at: 3, thickness: 0.25 };
/** The sign over the canopy (m), and the beacons on its corners: how big, how often (per second) they swap. */
const SIGN = { width: 5.6, height: 0.9 };
const BEACON = { size: 0.42, rate: 1.6, glow: 3 };
/** The painted lines of the parking bays (m), how wide. */
const LINE = 0.12;

/** Every Police Station, and its beacons flashing blue and red in turn. */
export function createPoliceStations(city: CityLayout): SolidScenery & { update(seconds: number): void } {
  const group = new THREE.Group();
  const obstacles: THREE.Object3D[] = [];
  const updates: ((seconds: number) => void)[] = [];
  for (const station of city.policeStations) {
    const built = createPoliceStation(station);
    group.add(built.group);
    obstacles.push(built.shell);
    updates.push(built.update);
  }
  return { group, obstacles, update: (seconds) => updates.forEach((update) => update(seconds)) };
}

/**
 * A Police Station: the white two-storey building with blue bands round it, rows of windows, the main entrance in the
 * middle of its front under a canopy (its glass doors shut), «ПОЛІЦІЯ» over it and a beacon at either end of the
 * canopy; the yard before it, the path from the gate to the doors, the parking bays painted on asphalt. The Metal
 * Fence round it is drawn with the City's other Metal Fences.
 */
function createPoliceStation(station: PoliceStation) {
  const { floor, building, entrance, path, bays, driveway, grounds } = station;
  const { storey, storeys } = POLICE_STATION.building;
  const [west, east] = [building.center.x - building.halfExtents.x, building.center.x + building.halfExtents.x];
  const [north, south] = [building.center.z - building.halfExtents.z, building.center.z + building.halfExtents.z];
  const top = building.center.y + building.halfExtents.y;
  const group = new THREE.Group();
  const cuboid = (into: THREE.BufferGeometry[], x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
    into.push(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));

  // The walls and roof; the parapet round the roof.
  const white = [boxGeometry(building)];
  const t = PARAPET.thickness;
  cuboid(white, west, east, top, top + PARAPET.height, north, north + t);
  cuboid(white, west, east, top, top + PARAPET.height, south - t, south);
  cuboid(white, west, west + t, top, top + PARAPET.height, north, south);
  cuboid(white, east - t, east, top, top + PARAPET.height, north, south);

  // The blue bands: between the storeys, and under the parapet.
  const blue: THREE.BufferGeometry[] = [];
  const p = BAND.proud;
  for (const y of [floor + storey, top - BAND.height]) cuboid(blue, west - p, east + p, y, y + BAND.height, north - p, south + p);

  // The windows on every side, on every storey; on the front, none where the entrance and its canopy are.
  const glass: THREE.BufferGeometry[] = [];
  const d = WINDOW.depth;
  const along = (a0: number, a1: number, skip: [number, number] | undefined, at: (a: number, y: number) => void) => {
    const count = Math.floor((a1 - a0) / WINDOW.every);
    const first = (a0 + a1) / 2 - ((count - 1) * WINDOW.every) / 2;
    for (let level = 0; level < storeys; level++) {
      for (let i = 0; i < count; i++) {
        const a = first + i * WINDOW.every;
        if (level === 0 && skip && a + WINDOW.width / 2 > skip[0] && a - WINDOW.width / 2 < skip[1]) continue;
        at(a, floor + level * storey + WINDOW.sill + WINDOW.height / 2);
      }
    }
  };
  const [w2, h2] = [WINDOW.width / 2, WINDOW.height / 2];
  const doorway: [number, number] = [entrance.from - CANOPY.past, entrance.to + CANOPY.past];
  along(west, east, doorway, (x, y) => cuboid(glass, x - w2, x + w2, y - h2, y + h2, north - d, north));
  along(west, east, undefined, (x, y) => cuboid(glass, x - w2, x + w2, y - h2, y + h2, south, south + d));
  along(north, south, undefined, (z, y) => cuboid(glass, west - d, west, y - h2, y + h2, z - w2, z + w2));
  along(north, south, undefined, (z, y) => cuboid(glass, east, east + d, y - h2, y + h2, z - w2, z + w2));
  // The main entrance's glass doors, shut, in a dark frame.
  const frame: THREE.BufferGeometry[] = [];
  cuboid(frame, entrance.from - 0.12, entrance.to + 0.12, floor, floor + entrance.height + 0.12, north - 0.1, north);
  cuboid(glass, entrance.from, entrance.to, floor, floor + entrance.height, north - 0.14, north - 0.1);
  cuboid(frame, (entrance.from + entrance.to) / 2 - 0.04, (entrance.from + entrance.to) / 2 + 0.04, floor, floor + entrance.height, north - 0.16, north - 0.1);

  // The canopy over the entrance, on two posts.
  const [c0, c1] = doorway;
  const canopyAt = floor + CANOPY.at;
  cuboid(white, c0, c1, canopyAt, canopyAt + CANOPY.thickness, north - CANOPY.out, north);
  cuboid(blue, c0 - 0.02, c1 + 0.02, canopyAt, canopyAt + CANOPY.thickness * 0.6, north - CANOPY.out - 0.02, north - CANOPY.out + 0.1);
  for (const x of [c0 + 0.15, c1 - 0.15]) cuboid(frame, x - 0.08, x + 0.08, floor, canopyAt, north - CANOPY.out + 0.1, north - CANOPY.out + 0.26);

  // The yard: the path from the gate to the doors; asphalt under the bays and the driveway, the bays' lines on it.
  const paving: THREE.BufferGeometry[] = [];
  const asphalt: THREE.BufferGeometry[] = [];
  const lines: THREE.BufferGeometry[] = [];
  const flat = (into: THREE.BufferGeometry[], x0: number, x1: number, z0: number, z1: number, y: number) =>
    into.push(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2));
  flat(paving, path.west, path.east, path.north + 0.2, north - CANOPY.out + 0.3, floor + 0.012);
  flat(paving, c0, c1, north - CANOPY.out, north, floor + 0.012);
  const lot = { west: Math.min(driveway.from, ...bays.map(({ west: w }) => w)), east: Math.max(driveway.to, ...bays.map(({ east: e }) => e)) };
  const lotSouth = Math.max(...bays.map(({ south: s }) => s)) + 1;
  flat(asphalt, lot.west, lot.east, grounds.north + 0.2, lotSouth, floor + 0.01);
  for (const bay of bays) {
    for (const x of [bay.west, bay.east]) flat(lines, x - LINE / 2, x + LINE / 2, bay.north, bay.south, floor + 0.016);
    flat(lines, bay.west, bay.east, bay.south - LINE, bay.south, floor + 0.016);
  }

  const material = (color: string, options: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...options });
  const mesh = (geometries: THREE.BufferGeometry[], m: THREE.Material) => new THREE.Mesh(mergeGeometries(geometries), m);
  const shell = mesh(white, material(COLOURS.wall, { emissive: COLOURS.wall, emissiveIntensity: 0.15 }));
  group.add(
    shell,
    mesh(blue, material(COLOURS.band, { roughness: 0.5 })),
    mesh(glass, material(COLOURS.glass, { roughness: 0.15, metalness: 0.3, emissive: COLOURS.glass, emissiveIntensity: 0.35 })),
    mesh(frame, material(COLOURS.frame, { roughness: 0.4, metalness: 0.6 })),
    mesh(paving, material(COLOURS.paving, { roughness: 0.9 })),
    mesh(asphalt, material(COLOURS.asphalt, { roughness: 0.95 })),
    mesh(lines, material('#f2f2f2', { roughness: 0.7 })),
  );

  // «ПОЛІЦІЯ» over the canopy.
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(SIGN.width, SIGN.height), material('#ffffff', { map: signTexture(), emissive: '#ffffff', emissiveMap: signTexture(), emissiveIntensity: 0.35, roughness: 0.5 }));
  // Standing on the canopy's front edge, in front of the band and windows behind it.
  sign.rotation.y = Math.PI;
  const signFront = north - CANOPY.out - 0.03;
  sign.position.set((c0 + c1) / 2, canopyAt + CANOPY.thickness + SIGN.height / 2, signFront);
  group.add(sign);

  // The beacons at the canopy's ends, blue and red, flashing in turn.
  const beacon = (colour: string, x: number) => {
    const lit = new THREE.Mesh(new THREE.BoxGeometry(BEACON.size, BEACON.size * 0.8, BEACON.size), glowMaterial(colour, BEACON.glow, { cityLight: false }));
    const dark = new THREE.Mesh(lit.geometry, material(colour, { roughness: 0.3 }));
    // On the canopy, either side of the sign.
    for (const part of [lit, dark]) part.position.set(x, canopyAt + CANOPY.thickness + BEACON.size * 0.4, north - CANOPY.out + 0.25);
    group.add(lit, dark);
    return { lit, dark };
  };
  const beacons = [beacon(COLOURS.beaconBlue, (c0 + c1) / 2 - SIGN.width / 2 - 0.4), beacon(COLOURS.beaconRed, (c0 + c1) / 2 + SIGN.width / 2 + 0.4)];
  const flash = (seconds: number) => {
    const turn = Math.floor(seconds * BEACON.rate * 2) % 2;
    beacons.forEach(({ lit, dark }, i) => {
      lit.visible = i === turn;
      dark.visible = !lit.visible;
    });
  };
  flash(0);

  return { group, shell, update: flash };
}

/** The sign: «ПОЛІЦІЯ» in white on blue, a white line under it. */
function signTexture() {
  const [width, height] = [768, 141];
  const texture = canvasTexture(width, height, (c) => {
    c.fillStyle = COLOURS.band;
    c.fillRect(0, 0, width, height);
    c.fillStyle = '#ffffff';
    c.fillRect(24, height - 22, width - 48, 6);
    c.font = '800 96px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('ПОЛІЦІЯ', width / 2, height / 2 - 6);
  });
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}
