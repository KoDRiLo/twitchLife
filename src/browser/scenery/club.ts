import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CLUB, clubParts, type Club, type ClubSide } from '../../game/club';
import type { CityLayout } from '../../game/district';
import { childNamed } from '../assets';
import { createClubPosters } from './clubPosters';
import { boxGeometry, canvasTexture, glowMaterial, type SolidScenery } from './helpers';
import { dimIndoors, wallAround, type Opening } from './home';
import { joinAlike } from '../joined';
import { PALETTE } from './palette';

const COLOURS = PALETTE.club;

/** The neon lines (m): how thick; how high over the floor the hall's lines run round its walls. */
const NEON = { thickness: 0.07, rows: [0.9, 3.6, 6.6] };
/** The signs over the door (m): how wide and high, how high the bottom of the first over the door's top. */
const SIGN = { width: 9, height: 2.4, over: 0.3 };
const KARAOKE_SIGN = { width: 6, height: 1.1 };
/** The dance floor's tiles (m): how big, how wide the dark seams between them; how fast the colours move (per second). */
const TILE = { size: 0.8, seam: 0.07, pace: 1.6 };
/** The disco ball: how fast it turns (rad/s); how much bigger than its model. */
const DISCO = { spin: 0.6, scale: 1.6 };
/** How brightly the neon glows. */
const GLOW = 2.4;
/** How the lamps light the room, violet. */
const LAMPS = 1.3;
/** The disco ball's mirrors: how much they shine of themselves. */
const MIRROR_GLOW = 0.55;
/**
 * The spotlights' beams from the hall's ceiling over the dance floor (m): how far in from the walls they hang, how
 * wide a beam is where it falls, how clear it is; how fast it sways (per second).
 */
const BEAM = { inset: 1.2, radius: 1, opacity: 0.03, pace: 0.7 };
/** Each karaoke room's own neon colour, from west to east. */
const KARAOKE_NEON = [COLOURS.pink, COLOURS.cyan, COLOURS.violet, '#ffe14d'];

/** The Club's inside is drawn with the camera this near its middle (m): from further off nothing in it is seen through the door. */
const INSIDE_WITHIN = 75;

/** The way a prop's model is turned to face `side` (its front looks +Z). */
const TURN: Record<ClubSide, number> = { south: 0, west: -Math.PI / 2, north: Math.PI, east: Math.PI / 2 };

/** The Clubs, and what moves in them: the dance floor's lights, the disco ball, the beams, the karaoke words. */
export function createClubs(city: CityLayout, props: GLTF): SolidScenery & { update(seconds: number, camera: THREE.Vector3): void } {
  const group = new THREE.Group();
  const obstacles: THREE.Object3D[] = [];
  const updates: ((seconds: number, camera: THREE.Vector3) => void)[] = [];
  for (const club of city.clubs) {
    const built = createClub(club, props);
    group.add(built.group);
    obstacles.push(...built.obstacles);
    updates.push(built.update);
  }
  return { group, obstacles, update: (seconds, camera) => updates.forEach((update) => update(seconds, camera)) };
}

/**
 * The Club «Flamingo»: a two-storey box in deep violet, pink neon round its roof's edge, its name in neon over its
 * open door, framed in cyan, «KARAOKE» over that. Inside, dark and lit violet. The door opens into a corridor, the
 * cloakroom's counter in its west wall, coats on racks behind; the corridor leads into the high hall: the round dance
 * floor of tiles lighting up in waves of colour under a turning disco ball, sofas and round tables round it on rugs,
 * the stage at the back with the DJ's booth between tall speakers, the bar along the west wall, the stairs up the
 * east wall to the gallery over the front of the hall, the karaoke rooms off it; a lounge in the south-east corner.
 * Neon lines round the walls, posters on them.
 */
function createClub(club: Club, models: GLTF) {
  const { floor, building, door, stage, danceFloor, upstairs, ceiling, gallery } = club;
  const { wall, slab } = CLUB;
  const parts = clubParts(club);
  const [west, east] = [building.center.x - building.halfExtents.x, building.center.x + building.halfExtents.x];
  const [north, south] = [building.center.z - building.halfExtents.z, building.center.z + building.halfExtents.z];
  const [w, e, n, s] = [west + wall, east - wall, north + wall, south - wall];
  const group = new THREE.Group();

  /** A box from (x0, y0, z0) to (x1, y1, z1), into `into`. */
  const cuboid = (into: THREE.BufferGeometry[], x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
    into.push(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));

  // The walls, the door cut out of the front one, and the roof over them.
  const frontDoor: Opening = { a0: door.from, a1: door.to, y0: floor, y1: floor + door.height };
  const walls = [
    ...wallAround('x', west, east, north, n, floor, ceiling, []),
    ...wallAround('z', north, south, west, w, floor, ceiling, []),
    ...wallAround('z', north, south, e, east, floor, ceiling, []),
    ...wallAround('x', west, east, s, south, floor, ceiling, [frontDoor]),
    ...parts.roof.map(boxGeometry),
  ];
  // Inside the walls a second skin, dark, so the rooms are dark whichever way the light outside falls; the ceiling.
  const plane = (width: number, height: number) => new THREE.PlaneGeometry(width, height);
  const tall = ceiling - floor;
  const lining = [
    plane(e - w, tall).translate((w + e) / 2, floor + tall / 2, n + 0.01),
    plane(s - n, tall).rotateY(Math.PI / 2).translate(w + 0.01, floor + tall / 2, (n + s) / 2),
    plane(s - n, tall).rotateY(-Math.PI / 2).translate(e - 0.01, floor + tall / 2, (n + s) / 2),
    ...[
      [w, door.from, floor, ceiling],
      [door.to, e, floor, ceiling],
      [door.from, door.to, floor + door.height, ceiling],
    ].map(([a, b, y0, y1]) => plane(b! - a!, y1! - y0!).rotateY(Math.PI).translate((a! + b!) / 2, (y0! + y1!) / 2, s - 0.01)),
    plane(e - w, s - n).rotateX(Math.PI / 2).translate((w + e) / 2, ceiling - 0.01, (n + s) / 2),
    // The walls between the rooms, round their doorways and the cloakroom's window.
    ...club.partitions.flatMap(({ axis, a0, a1, t0, t1, bottom, top, doors }) =>
      wallAround(axis, a0, a1, t0, t1, bottom, top, doors.map(({ from, to, height }) => ({ a0: from, a1: to, y0: bottom, y1: bottom + height }))),
    ),
    // The upper floor's slab, its underside the ceiling over the front of the hall.
    ...parts.floors.map(boxGeometry),
  ];
  // The floors: glossy dark downstairs; carpet upstairs; the stage, the steps.
  const floors = [plane(e - w, s - n).rotateX(-Math.PI / 2).translate((w + e) / 2, floor + 0.01, (n + s) / 2)];
  const carpet = parts.floors.map(({ center: c, halfExtents: h }) => plane(2 * h.x, 2 * h.z).rotateX(-Math.PI / 2).translate(c.x, c.y + h.y + 0.005, c.z));
  const dark = [...parts.stage, ...parts.stairs].map(boxGeometry);

  // Neon: round the roof's edge outside; round the door; round the hall inside, in lines; along the stage's edge, the
  // steps' noses, the gallery's edge; round each karaoke room under its ceiling, each its colour.
  const glows = new Map<string, THREE.BufferGeometry[]>();
  const neon = (colour: string) => glows.get(colour) ?? glows.set(colour, []).get(colour)!;
  const [pink, cyan, violet] = [neon(COLOURS.pink), neon(COLOURS.cyan), neon(COLOURS.violet)];
  const t = NEON.thickness;
  const roofTop = ceiling + CLUB.roof;
  cuboid(pink, west - t, east + t, roofTop - t, roofTop, south, south + t);
  cuboid(pink, west - t, east + t, roofTop - t, roofTop, north - t, north);
  cuboid(pink, west - t, west, roofTop - t, roofTop, north, south);
  cuboid(pink, east, east + t, roofTop - t, roofTop, north, south);
  // The band between the storeys across the front, broken where the signs hang.
  const signHalf = SIGN.width / 2 + 0.2;
  cuboid(violet, west - t, (west + east) / 2 - signHalf, upstairs - t, upstairs, south, south + t);
  cuboid(violet, (west + east) / 2 + signHalf, east + t, upstairs - t, upstairs, south, south + t);
  for (const [x0, x1] of [[door.from - 2 * t, door.from - t], [door.to + t, door.to + 2 * t]]) cuboid(cyan, x0!, x1!, floor, floor + door.height + 2 * t, south, south + t);
  cuboid(cyan, door.from - 2 * t, door.to + 2 * t, floor + door.height + t, floor + door.height + 2 * t, south, south + t);
  const frontWall = club.partitions.find(({ name }) => name === 'hall-front')!;
  NEON.rows.forEach((y, row) => {
    const into = [cyan, violet, pink][row]!;
    const height = floor + y;
    // Under the gallery the lines stop at the hall's front wall; over it, at the gallery's own front wall.
    const southEnd = height < upstairs ? frontWall.t0 : s;
    cuboid(into, w, e, height, height + t, n, n + 0.03);
    cuboid(into, w, w + 0.03, height, height + t, n, southEnd);
    cuboid(into, e - 0.03, e, height, height + t, n, southEnd);
  });
  const stageSouth = stage.center.z + stage.halfExtents.z;
  const stageTop = stage.center.y + stage.halfExtents.y;
  cuboid(pink, stage.center.x - stage.halfExtents.x, stage.center.x + stage.halfExtents.x, stageTop - 0.12, stageTop - 0.05, stageSouth, stageSouth + 0.03);
  for (const { center: c, halfExtents: h } of parts.stairs) {
    const [top, nose] = [c.y + h.y, c.z - h.z];
    cuboid(cyan, c.x - h.x + 0.05, c.x + h.x - 0.05, top - 0.05, top - 0.02, nose - 0.02, nose);
  }
  const [railing] = parts.railing;
  cuboid(pink, railing!.center.x - railing!.halfExtents.x, railing!.center.x + railing!.halfExtents.x, upstairs - 0.12, upstairs - 0.05, gallery - 0.03, gallery);
  club.karaoke.forEach(({ west: kw, east: ke, north: kn, south: ks }, i) => {
    const into = neon(KARAOKE_NEON[i % KARAOKE_NEON.length]!);
    const y = ceiling - 0.15;
    cuboid(into, kw + 0.1, ke - 0.1, y, y + t, kn + 0.12, kn + 0.15);
    cuboid(into, kw + 0.1, ke - 0.1, y, y + t, ks - 0.05, ks - 0.02);
    cuboid(into, kw + 0.1, kw + 0.13, y, y + t, kn + 0.12, ks - 0.02);
    cuboid(into, ke - 0.13, ke - 0.1, y, y + t, kn + 0.12, ks - 0.02);
  });
  // The corridor's ceiling: a pink line down its middle, lighting the way in.
  const { corridor } = club;
  cuboid(pink, (corridor.west + corridor.east) / 2 - 0.04, (corridor.west + corridor.east) / 2 + 0.04, upstairs - slab - 0.04, upstairs - slab, corridor.north + 0.2, corridor.south - 0.2);

  // The railing along the gallery: glass under a chrome rail; the handrail up the stairs' open side likewise, sloping.
  const glass: THREE.BufferGeometry[] = [];
  const metal: THREE.BufferGeometry[] = [];
  const rh = CLUB.railing.height;
  for (const { center: c, halfExtents: h } of parts.railing) {
    const [x0, x1, z0, z1, y0, y1] = [c.x - h.x, c.x + h.x, c.z - h.z, c.z + h.z, c.y - h.y, c.y + h.y];
    cuboid(metal, x0, x1, y1 - 0.05, y1, z0 - 0.02, z1 + 0.02);
    glass.push(plane(x1 - x0, y1 - y0 - 0.05).translate(c.x, (y0 + y1 - 0.05) / 2, c.z));
  }
  {
    const steps = parts.handrail;
    const [foot, top] = [steps[0]!, steps[steps.length - 1]!];
    const x = foot.center.x;
    const [z0, z1, end] = [foot.center.z - foot.halfExtents.z, top.center.z - top.halfExtents.z, top.center.z + top.halfExtents.z];
    const [y0, y1] = [foot.center.y - foot.halfExtents.y, top.center.y - top.halfExtents.y];
    const [run, climb] = [z1 - z0, y1 - y0];
    const pane = plane(run, rh - 0.05).rotateY(-Math.PI / 2);
    const position = pane.getAttribute('position');
    for (let i = 0; i < position.count; i++) position.setY(i, position.getY(i) + (position.getZ(i) / run) * climb);
    pane.computeVertexNormals();
    glass.push(pane.translate(x, (y0 + y1 + rh - 0.05) / 2, (z0 + z1) / 2));
    metal.push(
      new THREE.BoxGeometry(CLUB.railing.thickness + 0.04, 0.05, Math.hypot(run, climb) + 0.04)
        .rotateX(-Math.atan2(climb, run))
        .translate(x, (y0 + y1) / 2 + rh - 0.025, (z0 + z1) / 2),
    );
    cuboid(metal, x - 0.04, x + 0.04, y1 + rh - 0.05, y1 + rh, z1, end + 0.02);
    cuboid(metal, x - 0.025, x + 0.025, floor, y0 + rh, z0 - 0.02, z0 + 0.03);
  }

  const material = (color: string, options: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...options });
  const mesh = (geometries: THREE.BufferGeometry[], m: THREE.Material) => new THREE.Mesh(mergeGeometries(geometries), m);
  const shell = mesh(walls, material(COLOURS.facade, { roughness: 0.7 }));
  const inner = mesh(lining, material(COLOURS.inside, { roughness: 0.9 }));
  group.add(
    shell,
    inner,
    mesh(floors, material(COLOURS.floor, { roughness: 0.25, metalness: 0.3 })),
    mesh(carpet, material(COLOURS.carpet, { roughness: 1 })),
    mesh(dark, material(COLOURS.stage, { roughness: 0.2, metalness: 0.4 })),
    mesh(metal, material('#cfd0d8', { roughness: 0.25, metalness: 0.9 })),
    mesh(glass, new THREE.MeshStandardMaterial({
      color: '#b8a8ff', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false,
    })),
    ...[...glows].map(([colour, geometries]) => mesh(geometries, glowMaterial(colour, GLOW, { cityLight: false }))),
  );

  // The signs over the door: its name in neon, a flamingo beside it; «KARAOKE» over it, on the upper storey.
  const signMesh = (texture: THREE.Texture, width: number, height: number, y: number) => {
    const sign = new THREE.Mesh(plane(width, height), new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, depthWrite: false }));
    sign.position.set((west + east) / 2, y, south + 0.05);
    group.add(sign);
  };
  signMesh(signTexture(), SIGN.width, SIGN.height, floor + door.height + SIGN.over + SIGN.height / 2);
  signMesh(karaokeSignTexture(), KARAOKE_SIGN.width, KARAOKE_SIGN.height, upstairs + 1.6);

  // The furnishings, each its model fitted to its box and turned to face its way.
  const inside = new THREE.Group();
  for (const { kind, box, facing } of club.props) inside.add(fitted(childNamed(models.scene, kind, 'club-props.glb'), box, facing));
  inside.add(createClubPosters(club));

  // The words on each karaoke screen, a line lighting up as it is sung.
  const screens = club.props.filter(({ kind }) => kind === 'karaoke-screen').map(({ box: { center: c, halfExtents: h } }, i) => {
    const lyrics = lyricsCanvas();
    const texture = new THREE.CanvasTexture(lyrics.canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const words = new THREE.Mesh(plane(2 * h.x * 0.84, 2 * h.y * 0.5), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
    // On the screen's glass, facing north into the room.
    words.rotation.y = Math.PI;
    words.position.set(c.x, c.y - h.y + 2 * h.y * 0.66, c.z - h.z + 0.27);
    inside.add(words);
    return { lyrics, texture, offset: i * 2.3 };
  });
  let sungLine = -1;
  const sing = (seconds: number) => {
    const line = Math.floor(seconds / 2.5);
    if (line === sungLine) return;
    sungLine = line;
    for (const { lyrics, texture, offset } of screens) {
      lyrics.draw(line + Math.round(offset));
      texture.needsUpdate = true;
    }
  };
  sing(0);

  // The dance floor, round, tile by tile, each its own colour that moves on in waves; a pink neon ring round it.
  const across = Math.ceil((2 * danceFloor.radius) / TILE.size);
  const spots: [number, number, number, number][] = [];
  for (let i = 0; i < across; i++) {
    for (let j = 0; j < across; j++) {
      const [dx, dz] = [(i + 0.5 - across / 2) * TILE.size, (j + 0.5 - across / 2) * TILE.size];
      if (Math.hypot(dx, dz) + TILE.size * 0.5 <= danceFloor.radius) spots.push([dx, dz, i, j]);
    }
  }
  const tiles = new THREE.InstancedMesh(
    new THREE.BoxGeometry(TILE.size - TILE.seam, 0.02, TILE.size - TILE.seam),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    spots.length,
  );
  const at = new THREE.Matrix4();
  spots.forEach(([dx, dz], k) => tiles.setMatrixAt(k, at.makeTranslation(danceFloor.x + dx, floor + 0.03, danceFloor.z + dz)));
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(danceFloor.radius - 0.05, danceFloor.radius + 0.06, 96).rotateX(-Math.PI / 2).translate(danceFloor.x, floor + 0.045, danceFloor.z),
    glowMaterial(COLOURS.pink, GLOW, { cityLight: false }),
  );
  const colours = COLOURS.danceFloor.map((colour) => new THREE.Color(colour));
  const shade = new THREE.Color();
  const lightTiles = (seconds: number) => {
    const beat = seconds * TILE.pace;
    spots.forEach(([, , i, j], k) => {
      const out = Math.hypot(i - across / 2, j - across / 2);
      const wave = Math.floor(beat + out * 0.6);
      const colour = colours[(((wave + i + 2 * j) % colours.length) + colours.length) % colours.length]!;
      // Each tile flares on its beat and fades till the next, the waves running out from the middle.
      const phase = beat + Math.hypot(i, j) * 0.6;
      tiles.setColorAt(k, shade.copy(colour).multiplyScalar(0.9 * (0.35 + 0.65 * (1 - (phase - Math.floor(phase))))));
    });
    tiles.instanceColor!.needsUpdate = true;
  };
  lightTiles(0);
  inside.add(tiles, ring);

  // The disco ball, over the middle of the dance floor, hanging from the hall's high ceiling, its mirrors glinting.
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
  disco.scale.setScalar(DISCO.scale);
  disco.position.set(danceFloor.x, ceiling - new THREE.Box3().setFromObject(disco).max.y, danceFloor.z);
  inside.add(disco);

  // The spotlights' beams, from the hall's ceiling down on the dance floor, swaying: from its back corners, and from
  // over the gallery's corners.
  const floorMiddle = new THREE.Vector3(danceFloor.x, floor, danceFloor.z);
  const beams = [
    [w + BEAM.inset, n + BEAM.inset, COLOURS.pink],
    [e - BEAM.inset, n + BEAM.inset, COLOURS.cyan],
    [w + BEAM.inset, gallery - 0.5, COLOURS.violet],
    [e - BEAM.inset - 1.4, gallery - 0.5, COLOURS.pink],
    [danceFloor.x, n + BEAM.inset, '#ffe14d'],
  ].map(([x, z, colour], index) => {
    const from = new THREE.Vector3(x as number, ceiling - 0.1, z as number);
    const length = from.distanceTo(floorMiddle);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(BEAM.radius, length, 24, 1, true).translate(0, -length / 2, 0).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: colour as string, transparent: true, opacity: BEAM.opacity, blending: THREE.AdditiveBlending,
        depthWrite: false, toneMapped: false,
      }),
    );
    cone.position.copy(from);
    inside.add(cone);
    return { cone, phase: index * 1.7 };
  });
  const target = new THREE.Vector3();
  const sway = (seconds: number) => {
    for (const { cone, phase } of beams) {
      const angle = seconds * BEAM.pace + phase;
      target.set(floorMiddle.x + Math.sin(angle) * 2.5, floor, floorMiddle.z + Math.cos(angle * 1.3) * 2);
      cone.lookAt(target);
    }
  };
  sway(0);

  // The furnishings of like materials as one, all but the disco ball, which turns.
  const inDisco = new Set<THREE.Object3D>();
  disco.traverse((node) => inDisco.add(node));
  const furnished = joinAlike(inside, (mesh) => inDisco.has(mesh));
  group.add(furnished);

  // Indoors, all its rooms: lit dim and violet; the neon in the furnishings still glows.
  const rooms = [{ west: west + wall / 2, east: east - wall / 2, bottom: floor - 1, top: ceiling - 0.001, north: north + wall / 2, south: south - wall / 2 }];
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    for (const m of Array.isArray(object.material) ? object.material : [object.material]) {
      if (m instanceof THREE.MeshStandardMaterial && !m.transparent && !m.userData.indoors) dimIndoors(m, rooms, { lamps: LAMPS, lampColour: COLOURS.lamps, glow: true });
    }
  });

  return {
    group,
    // The camera stays on the Player's side of the walls, the walls between the rooms and the upper floor.
    obstacles: [shell, inner],
    update(seconds: number, camera: THREE.Vector3) {
      furnished.visible = Math.hypot(camera.x - building.center.x, camera.z - building.center.z) < INSIDE_WITHIN;
      if (!furnished.visible) return;
      lightTiles(seconds);
      disco.rotation.y = seconds * DISCO.spin;
      sway(seconds);
      sing(seconds);
    },
  };
}

/** Lines of a song, the one being sung lit in pink, the next in white under it. */
const LYRICS = [
  'Neon lights on Coral Bay',
  'We dance until the break of day',
  'Pink flamingo, take my hand',
  'Barefoot dancing on the sand',
  'Turn it up and sing along',
  'Tonight the night is ours, so long',
];

/** A karaoke screen's picture: `draw(line)` paints the `line`th line of the song and the next. */
function lyricsCanvas() {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [512, 288];
  const g = canvas.getContext('2d')!;
  const draw = (line: number) => {
    const fill = g.createLinearGradient(0, 0, 512, 288);
    fill.addColorStop(0, '#0b1650');
    fill.addColorStop(1, '#4a0b5a');
    g.fillStyle = fill;
    g.fillRect(0, 0, 512, 288);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'italic 700 30px system-ui, sans-serif';
    g.fillStyle = '#ffe14d';
    g.fillText('♪  FLAMINGO KARAOKE  ♪', 256, 44);
    const [now, next] = [LYRICS[line % LYRICS.length]!, LYRICS[(line + 1) % LYRICS.length]!];
    g.font = '700 32px system-ui, sans-serif';
    g.shadowColor = COLOURS.pink;
    g.shadowBlur = 14;
    g.fillStyle = '#ffb3d6';
    g.fillText(now, 256, 150);
    g.shadowBlur = 0;
    g.fillStyle = '#ffffff';
    g.fillText(next, 256, 210);
  };
  return { canvas, draw };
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

/** The upper sign's face: «KARAOKE» in cyan neon, a note either side. */
function karaokeSignTexture() {
  const [width, height] = [1024, 188];
  const texture = canvasTexture(width, height, (c) => {
    c.clearRect(0, 0, width, height);
    c.fillStyle = 'rgba(12, 6, 24, 0.8)';
    c.beginPath();
    c.roundRect(6, 6, width - 12, height - 12, 24);
    c.fill();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'italic 800 110px system-ui, sans-serif';
    c.fillStyle = '#d4fbff';
    c.shadowColor = COLOURS.cyan;
    for (const blur of [26, 10]) {
      c.shadowBlur = blur;
      c.fillText('KARAOKE', width / 2, height / 2 + 4);
    }
    c.fillStyle = '#ffe14d';
    c.shadowColor = '#ffe14d';
    c.fillText('♪', 120, height / 2);
    c.fillText('♪', width - 120, height / 2);
  });
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}
