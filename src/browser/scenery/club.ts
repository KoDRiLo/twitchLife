import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CLUB, type Club, type ClubSide } from '../../game/club';
import type { CityLayout } from '../../game/district';
import { childNamed } from '../assets';
import { canvasTexture, glowMaterial, type SolidScenery } from './helpers';
import { dimIndoors, wallAround } from './home';
import { PALETTE } from './palette';

const COLOURS = PALETTE.club;

/** The neon lines (m): how thick; how high round the room inside the ones along its walls are. */
const NEON = { thickness: 0.07, rows: [0.9, 3.4] };
/** The sign over the door (m): how wide and high, how high its bottom over the door's top. */
const SIGN = { width: 8, height: 2.2, over: 0.35 };
/** The dance floor's tiles (m): how big, how wide the dark seams between them; how fast the colours move (per second). */
const TILE = { size: 1, seam: 0.08, pace: 1.6 };
/** The disco ball: how fast it turns (rad/s). */
const DISCO_SPIN = 0.6;
/** How brightly the neon glows. */
const GLOW = 2.4;
/** How the lamps light the room, violet. */
const LAMPS = 1.3;
/** The disco ball's mirrors: how much they shine of themselves. */
const MIRROR_GLOW = 0.55;
/**
 * The spotlights' beams from the ceiling's corners over the dance floor (m): how far in from the walls they hang, how
 * wide a beam is where it falls, how clear it is; how fast it sways (per second).
 */
const BEAM = { inset: 1.2, radius: 0.9, opacity: 0.03, pace: 0.7 };

/** The way a prop's model is turned to face `side` (its front looks +Z). */
const TURN: Record<ClubSide, number> = { south: 0, west: -Math.PI / 2, north: Math.PI, east: Math.PI / 2 };

/** The Clubs, and what moves in them: the dance floor's lights, the disco ball. */
export function createClubs(city: CityLayout, props: GLTF): SolidScenery & { update(seconds: number): void } {
  const group = new THREE.Group();
  const obstacles: THREE.Object3D[] = [];
  const updates: ((seconds: number) => void)[] = [];
  for (const club of city.clubs) {
    const built = createClub(club, props);
    group.add(built.group);
    obstacles.push(...built.obstacles);
    updates.push(built.update);
  }
  return { group, obstacles, update: (seconds) => updates.forEach((update) => update(seconds)) };
}

/**
 * The Club «Flamingo»: a one-storey box in deep violet, pink neon round its roof's edge, its name in neon over its
 * open door, framed in cyan. Inside, dark and lit violet: the dance floor's tiles lighting up in waves of colour under
 * a turning disco ball; the stage at the back, the DJ's booth on it between tall speakers; the bar along the west
 * wall, its shelf of bottles lit behind it; the lounge's sofas in the east; neon lines round the walls.
 */
function createClub(club: Club, models: GLTF) {
  const { floor, building, door, stage, danceFloor } = club;
  const { wall, height } = CLUB;
  const [west, east] = [building.center.x - building.halfExtents.x, building.center.x + building.halfExtents.x];
  const [north, south] = [building.center.z - building.halfExtents.z, building.center.z + building.halfExtents.z];
  const top = floor + height;
  const group = new THREE.Group();

  // The walls, the door cut out of the front one, and the roof over them.
  const walls = [
    ...wallAround('x', west, east, north, north + wall, floor, top, []),
    ...wallAround('z', north, south, west, west + wall, floor, top, []),
    ...wallAround('z', north, south, east - wall, east, floor, top, []),
    ...wallAround('x', west, east, south - wall, south, floor, top, [{ a0: door.from, a1: door.to, y0: floor, y1: floor + door.height }]),
    new THREE.BoxGeometry(east - west, CLUB.roof, south - north).translate((west + east) / 2, top + CLUB.roof / 2, (north + south) / 2),
  ];
  // Inside the walls a second skin, dark, so the room is dark whichever way the light outside falls.
  const lining = [
    new THREE.PlaneGeometry(east - west - 2 * wall, height).translate((west + east) / 2, floor + height / 2, north + wall + 0.01),
    new THREE.PlaneGeometry(south - north - 2 * wall, height).rotateY(Math.PI / 2).translate(west + wall + 0.01, floor + height / 2, (north + south) / 2),
    new THREE.PlaneGeometry(south - north - 2 * wall, height).rotateY(-Math.PI / 2).translate(east - wall - 0.01, floor + height / 2, (north + south) / 2),
    ...[
      [west + wall, door.from, floor, top],
      [door.to, east - wall, floor, top],
      [door.from, door.to, floor + door.height, top],
    ].map(([a, b, y0, y1]) => new THREE.PlaneGeometry(b! - a!, y1! - y0!).rotateY(Math.PI).translate((a! + b!) / 2, (y0! + y1!) / 2, south - wall - 0.01)),
    new THREE.PlaneGeometry(east - west - 2 * wall, south - north - 2 * wall).rotateX(Math.PI / 2).translate((west + east) / 2, top - 0.01, (north + south) / 2),
  ];
  const floorSlab = new THREE.BoxGeometry(east - west - 2 * wall, 0.04, south - north - 2 * wall).translate((west + east) / 2, floor + 0.02, (north + south) / 2);
  const stageBox = new THREE.BoxGeometry(2 * stage.halfExtents.x, 2 * stage.halfExtents.y, 2 * stage.halfExtents.z).translate(stage.center.x, stage.center.y, stage.center.z);

  // Neon: round the roof's edge outside; round the door; round the room inside, in two lines; along the stage's edge.
  const pink: THREE.BufferGeometry[] = [];
  const cyan: THREE.BufferGeometry[] = [];
  const violet: THREE.BufferGeometry[] = [];
  const n = NEON.thickness;
  const line = (into: THREE.BufferGeometry[], x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
    into.push(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  const roofTop = top + CLUB.roof;
  line(pink, west - n, east + n, roofTop - n, roofTop, south, south + n);
  line(pink, west - n, east + n, roofTop - n, roofTop, north - n, north);
  line(pink, west - n, west, roofTop - n, roofTop, north, south);
  line(pink, east, east + n, roofTop - n, roofTop, north, south);
  for (const [x0, x1] of [[door.from - 2 * n, door.from - n], [door.to + n, door.to + 2 * n]]) line(cyan, x0!, x1!, floor, floor + door.height + 2 * n, south, south + n);
  line(cyan, door.from - 2 * n, door.to + 2 * n, floor + door.height + n, floor + door.height + 2 * n, south, south + n);
  NEON.rows.forEach((y, row) => {
    const into = row === 0 ? cyan : violet;
    const [w, e, nn, s] = [west + wall, east - wall, north + wall, south - wall];
    line(into, w, e, floor + y, floor + y + n, nn, nn + 0.03);
    line(into, w, w + 0.03, floor + y, floor + y + n, nn, s);
    line(into, e - 0.03, e, floor + y, floor + y + n, nn, s);
    if (floor + y > floor + door.height) line(into, w, e, floor + y, floor + y + n, s - 0.03, s);
    else {
      line(into, w, door.from - 0.3, floor + y, floor + y + n, s - 0.03, s);
      line(into, door.to + 0.3, e, floor + y, floor + y + n, s - 0.03, s);
    }
  });
  const stageSouth = stage.center.z + stage.halfExtents.z;
  const stageTop = stage.center.y + stage.halfExtents.y;
  line(pink, stage.center.x - stage.halfExtents.x, stage.center.x + stage.halfExtents.x, stageTop - 0.12, stageTop - 0.05, stageSouth, stageSouth + 0.03);

  const material = (color: string, options: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...options });
  const mesh = (geometries: THREE.BufferGeometry[], m: THREE.Material) => new THREE.Mesh(mergeGeometries(geometries), m);
  const shell = mesh(walls, material(COLOURS.facade, { roughness: 0.7 }));
  group.add(
    shell,
    mesh(lining, material(COLOURS.inside, { roughness: 0.9 })),
    mesh([floorSlab], material(COLOURS.floor, { roughness: 0.25, metalness: 0.3 })),
    mesh([stageBox], material(COLOURS.stage, { roughness: 0.2, metalness: 0.4 })),
    mesh(pink, glowMaterial(COLOURS.pink, GLOW, { cityLight: false })),
    mesh(cyan, glowMaterial(COLOURS.cyan, GLOW, { cityLight: false })),
    mesh(violet, glowMaterial(COLOURS.violet, GLOW, { cityLight: false })),
  );

  // The sign over the door: its name in neon, a flamingo beside it.
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(SIGN.width, SIGN.height),
    new THREE.MeshBasicMaterial({ map: signTexture(), transparent: true, toneMapped: false, depthWrite: false }),
  );
  sign.position.set((west + east) / 2, floor + door.height + SIGN.over + SIGN.height / 2, south + 0.05);
  group.add(sign);

  // The furnishings, each its model fitted to its solid and turned to face its way.
  for (const { kind, box, facing } of club.props) {
    const prop = fitted(childNamed(models.scene, kind, 'club-props.glb'), box, facing);
    group.add(prop);
  }

  // The dance floor, tile by tile, each its own colour that moves on in waves.
  const [across, along] = [Math.floor((danceFloor.east - danceFloor.west) / TILE.size), Math.floor((danceFloor.south - danceFloor.north) / TILE.size)];
  const tiles = new THREE.InstancedMesh(
    new THREE.BoxGeometry(TILE.size - TILE.seam, 0.02, TILE.size - TILE.seam),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    across * along,
  );
  const [x0, z0] = [(danceFloor.west + danceFloor.east) / 2 - (across * TILE.size) / 2, (danceFloor.north + danceFloor.south) / 2 - (along * TILE.size) / 2];
  const at = new THREE.Matrix4();
  for (let i = 0; i < across; i++) {
    for (let j = 0; j < along; j++) {
      tiles.setMatrixAt(i * along + j, at.makeTranslation(x0 + (i + 0.5) * TILE.size, floor + 0.05, z0 + (j + 0.5) * TILE.size));
    }
  }
  const colours = COLOURS.danceFloor.map((colour) => new THREE.Color(colour));
  const shade = new THREE.Color();
  const lightTiles = (seconds: number) => {
    const beat = seconds * TILE.pace;
    for (let i = 0; i < across; i++) {
      for (let j = 0; j < along; j++) {
        const wave = Math.floor(beat + Math.hypot(i - across / 2, j - along / 2) * 0.6);
        const colour = colours[(((wave + i + 2 * j) % colours.length) + colours.length) % colours.length]!;
        // Each tile flares on its beat and fades till the next.
        const flare = 0.35 + 0.65 * (1 - (beat + Math.hypot(i, j) * 0.6 - Math.floor(beat + Math.hypot(i, j) * 0.6)));
        tiles.setColorAt(i * along + j, shade.copy(colour).multiplyScalar(0.9 * flare));
      }
    }
    tiles.instanceColor!.needsUpdate = true;
  };
  lightTiles(0);
  group.add(tiles);

  // The disco ball, over the middle of the dance floor, hanging from the ceiling, its mirrors glinting.
  const disco = childNamed(models.scene, 'disco-ball', 'club-props.glb').clone();
  disco.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.MeshStandardMaterial)) return;
    if (object.name.includes('mirror')) {
      object.material = object.material.clone();
      object.material.emissive.set('#d9d2ff');
      object.material.emissiveIntensity = MIRROR_GLOW;
      object.material.flatShading = true;
    }
  });
  disco.position.set((danceFloor.west + danceFloor.east) / 2, top - new THREE.Box3().setFromObject(disco).max.y, (danceFloor.north + danceFloor.south) / 2);
  group.add(disco);

  // The spotlights' beams, from the ceiling's corners down on the dance floor, swaying.
  const floorMiddle = new THREE.Vector3((danceFloor.west + danceFloor.east) / 2, floor, (danceFloor.north + danceFloor.south) / 2);
  const beams = [
    [west + wall + BEAM.inset, north + wall + BEAM.inset, COLOURS.pink],
    [east - wall - BEAM.inset, north + wall + BEAM.inset, COLOURS.cyan],
    [west + wall + BEAM.inset, south - wall - BEAM.inset, COLOURS.violet],
    [east - wall - BEAM.inset, south - wall - BEAM.inset, COLOURS.pink],
  ].map(([x, z, colour], index) => {
    const from = new THREE.Vector3(x as number, top - 0.1, z as number);
    const length = from.distanceTo(floorMiddle);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(BEAM.radius, length, 24, 1, true).translate(0, -length / 2, 0).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: colour as string, transparent: true, opacity: BEAM.opacity, blending: THREE.AdditiveBlending,
        depthWrite: false, toneMapped: false,
      }),
    );
    cone.position.copy(from);
    group.add(cone);
    return { cone, phase: index * 1.7 };
  });
  const target = new THREE.Vector3();
  const sway = (seconds: number) => {
    for (const { cone, phase } of beams) {
      const angle = seconds * BEAM.pace + phase;
      target.set(floorMiddle.x + Math.sin(angle) * 2.5, floor, floorMiddle.z + Math.cos(angle * 1.3) * 1.5);
      cone.lookAt(target);
    }
  };
  sway(0);

  // Indoors, the room: lit dim and violet; the neon in the furnishings still glows.
  const rooms = [{ west: west + wall / 2, east: east - wall / 2, bottom: floor - 1, top: top - 0.001, north: north + wall / 2, south: south - wall / 2 }];
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    for (const m of Array.isArray(object.material) ? object.material : [object.material]) {
      if (m instanceof THREE.MeshStandardMaterial && !m.userData.indoors) dimIndoors(m, rooms, { lamps: LAMPS, lampColour: COLOURS.lamps, glow: true });
    }
  });

  return {
    group,
    obstacles: [shell],
    update(seconds: number) {
      lightTiles(seconds);
      disco.rotation.y = seconds * DISCO_SPIN;
      sway(seconds);
    },
  };
}

/**
 * A copy of the prop `model` (its front looking +Z, standing on y=0), turned to face `facing` and stretched to fill
 * `box` (a world box, from its floor up).
 */
function fitted(model: THREE.Object3D, box: { center: THREE.Vector3Like; halfExtents: THREE.Vector3Like }, facing: ClubSide) {
  const copy = model.clone();
  // Every copy its own materials, so lighting it indoors does not touch the model's.
  copy.traverse((object) => {
    if (object instanceof THREE.Mesh) object.material = Array.isArray(object.material) ? object.material.map((m) => m.clone()) : object.material.clone();
  });
  copy.position.set(0, 0, 0);
  copy.rotation.set(0, 0, 0);
  copy.scale.set(1, 1, 1);
  copy.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(copy).getSize(new THREE.Vector3());
  const sideways = facing === 'east' || facing === 'west';
  const [wide, deep] = sideways ? [2 * box.halfExtents.z, 2 * box.halfExtents.x] : [2 * box.halfExtents.x, 2 * box.halfExtents.z];
  const holder = new THREE.Group();
  copy.scale.set(wide / size.x, (2 * box.halfExtents.y) / size.y, deep / size.z);
  holder.add(copy);
  holder.rotation.y = TURN[facing];
  holder.position.set(box.center.x, box.center.y - box.halfExtents.y, box.center.z);
  return holder;
}

/** The sign's face: «FLAMINGO» in pink neon, «CLUB» under it in cyan, a flamingo on one leg to its left. */
function signTexture() {
  const [width, height] = [1024, 282];
  const texture = canvasTexture(width, height, (c) => {
    c.clearRect(0, 0, width, height);
    c.fillStyle = 'rgba(20, 8, 32, 0.85)';
    c.beginPath();
    c.roundRect(6, 6, width - 12, height - 12, 28);
    c.fill();
    const glowing = (colour: string, draw: () => void) => {
      c.save();
      c.shadowColor = colour;
      for (const blur of [28, 12]) {
        c.shadowBlur = blur;
        draw();
      }
      c.shadowBlur = 0;
      c.restore();
    };
    c.lineWidth = 6;
    c.strokeStyle = COLOURS.violet;
    glowing(COLOURS.violet, () => {
      c.beginPath();
      c.roundRect(16, 16, width - 32, height - 32, 22);
      c.stroke();
    });
    // The flamingo: its body, its S-shaped neck and head with the beak, the leg it stands on and the one tucked up.
    c.strokeStyle = COLOURS.pink;
    c.lineWidth = 9;
    c.lineCap = c.lineJoin = 'round';
    glowing(COLOURS.pink, () => {
      c.beginPath();
      c.ellipse(150, 150, 62, 34, -0.2, 0, Math.PI * 2);
      c.moveTo(195, 128);
      c.bezierCurveTo(250, 100, 170, 70, 205, 45);
      c.bezierCurveTo(225, 30, 250, 40, 245, 58);
      c.lineTo(262, 80);
      c.moveTo(150, 184);
      c.lineTo(150, 250);
      c.moveTo(130, 180);
      c.lineTo(110, 215);
      c.lineTo(150, 215);
      c.stroke();
    });
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'italic 800 132px system-ui, sans-serif';
    c.fillStyle = '#ffd1e6';
    glowing(COLOURS.pink, () => c.fillText('FLAMINGO', 610, 118));
    c.font = '700 62px system-ui, sans-serif';
    c.fillStyle = '#d4fbff';
    glowing(COLOURS.cyan, () => c.fillText('C L U B', 610, 222));
  });
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}
