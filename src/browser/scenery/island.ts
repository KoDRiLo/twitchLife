import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WorldLayout } from '../../game/district';
import { slabBetween, type Vec3 } from '../../game/geometry';
import { hillMesh, LIGHTHOUSE, ROPE_BRIDGE, ropeBridgeShape, type Hill, type RopeBridge } from '../../game/island';
import { glowMaterial, projectUVs, tinted, type SolidScenery } from './helpers';
import { pick, seededRandom } from '../../game/random';
import { PALETTE } from './palette';
import { WOOD_METRES, woodTexture } from './wood';
import { GRASS_METRES, grassTexture } from './grass';

/**
 * The island's ground (m): up to this high it is wet sand, then dry sand; above it grass; and wherever it is steeper
 * than this (the upward share of its slope's normal), bare rock: a cliff.
 */
const SHORE = { wet: -0.25, dry: 0.9, cliff: 0.55 };
/**
 * The lighthouse's look (m): red and white bands up its tapering tower, the gallery round its top, the lantern and
 * the roof over it, the door at its foot.
 */
const TOWER = { bands: 5, topRadius: 1.9 };
const GALLERY = { radius: 2.5, thickness: 0.3, railing: 0.9 };
const LANTERN = { radius: 1.15, height: 1.8, intensity: 3.2 };
const ROOF = { radius: 1.6, height: 1.4 };
const DOOR = { width: 1.1, height: 2.1 };
/**
 * The beams the lantern sweeps round: how long, how wide they spread, how bright, how fast they turn (rad/s), and in
 * how many steps they fade along their length.
 */
const BEAM = { length: 70, radius: 5, opacity: 0.2, speed: 0.55, fadeSteps: 12 };
/**
 * The rope bridge's look (m): the bars of its deck (how far apart, how deep, how thick) and how much their shades
 * differ, the ropes' thickness, the net's strands, the posts at its ends and how far over the nets they stand, the
 * stairs' treads.
 */
const BAR = { pitch: 0.3, depth: 0.22, thickness: 0.09 };
const BAR_SHADES = ['#ffffff', '#f2e4d4', '#e6d2bc', '#fff1e0', '#d9c4ac'];
const ROPE = { radius: 0.035, strand: 0.012, strandPitch: 0.3 };
const POST = { size: 0.22, over: 0.45, bottom: -3.6 };
const TREAD = { rise: 0.24, thickness: 0.07 };

export interface Island extends SolidScenery {
  /** Turns the lighthouse's beams to the time. */
  update(seconds: number): void;
}

/** The hills out at sea, the lighthouse on its hill and the rope bridges. */
export function createIsland(world: WorldLayout): Island {
  const group = new THREE.Group();
  const obstacles: THREE.Object3D[] = [];
  const beams: THREE.Object3D[] = [];
  const grass = grassTexture();
  for (const hill of world.hills) {
    const ground = hillGround(hill, grass);
    group.add(...ground);
    obstacles.push(...ground);
    if (hill.lighthouse) {
      const lighthouse = createLighthouse(hill);
      group.add(lighthouse.group);
      obstacles.push(...lighthouse.obstacles);
      beams.push(lighthouse.beams);
    }
  }
  if (world.ropeBridges.length > 0) group.add(ropeBridges(world.ropeBridges));
  return {
    group,
    obstacles,
    update(seconds) {
      for (const beam of beams) beam.rotation.y = seconds * BEAM.speed;
    },
  };
}

/**
 * A hill's surface, the same as its collider's: grass (`grass`, tinted) wherever it is gentle and above the sand;
 * the rest each triangle in one colour, bare rock on its cliffs, wet sand at the water's edge, then sand.
 */
function hillGround(hill: Hill, grass: THREE.Texture): THREE.Mesh[] {
  const { vertices, indices } = hillMesh(hill);
  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  indexed.setIndex(new THREE.BufferAttribute(indices, 1));
  const geometry = indexed.toNonIndexed();
  const position = geometry.getAttribute('position');
  const lawn: number[] = [];
  const bare: number[] = [];
  const bareColours: number[] = [];
  const colour = new THREE.Color();
  for (let i = 0; i < position.count; i += 3) {
    const centre = [0, 1, 2].reduce(
      (sum, k) => ({ x: sum.x + position.getX(i + k) / 3, y: sum.y + position.getY(i + k) / 3, z: sum.z + position.getZ(i + k) / 3 }),
      { x: 0, y: 0, z: 0 },
    );
    // A fixed scatter, so the cliffs' shades are always in the same places.
    const scatter = Math.abs(Math.sin(centre.x * 12.9898 + centre.z * 78.233) * 43758.5453) % 1;
    // How steep the triangle is: its normal's upward share (1 flat, 0 a sheer wall).
    const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, i + k));
    const flatness = Math.abs(new THREE.Vector3().crossVectors(b!.clone().sub(a!), c!.clone().sub(a!)).normalize().y);
    const corners = [a!, b!, c!].flatMap(({ x, y, z }) => [x, y, z]);
    if (flatness >= SHORE.cliff && centre.y >= SHORE.dry) {
      lawn.push(...corners);
      continue;
    }
    colour.set(
      flatness < SHORE.cliff
        ? scatter < 0.5
          ? PALETTE.rock.cliff
          : PALETTE.rock.cliffDark
        : centre.y < SHORE.wet
          ? PALETTE.island.wetSand
          : PALETTE.island.sand,
    );
    bare.push(...corners);
    for (let k = 0; k < 3; k++) bareColours.push(colour.r, colour.g, colour.b);
  }
  const meshes: THREE.Mesh[] = [];
  if (lawn.length > 0) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(lawn, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute((lawn.length / 3) * 2, 2));
    geometry.computeVertexNormals();
    projectUVs(geometry, GRASS_METRES);
    meshes.push(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: grass, color: PALETTE.island.grass, roughness: 0.95 })));
  }
  if (bare.length > 0) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(bare, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(bareColours, 3));
    geometry.computeVertexNormals();
    meshes.push(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 })));
  }
  return meshes;
}

/** The lighthouse on its hill's top: banded tower, gallery, glowing lantern, roof, and the beams sweeping round. */
function createLighthouse(hill: Hill): SolidScenery & { beams: THREE.Object3D } {
  const { radius, height } = LIGHTHOUSE;
  const base = hill.height;
  const { x, z } = hill.centre;
  // The tower's eight sides lie where its collider's do: their middles `radius` out.
  const bottomRadius = radius / Math.cos(Math.PI / 8);
  const radiusAt = (y: number) => bottomRadius + ((TOWER.topRadius - bottomRadius) * y) / height;
  const white: THREE.BufferGeometry[] = [];
  const red: THREE.BufferGeometry[] = [];
  const band = height / TOWER.bands;
  for (let i = 0; i < TOWER.bands; i++) {
    const geometry = new THREE.CylinderGeometry(radiusAt((i + 1) * band), radiusAt(i * band), band, 8)
      .rotateY(Math.PI / 8)
      .translate(x, base + (i + 0.5) * band, z);
    (i % 2 === 0 ? white : red).push(geometry);
  }
  const top = base + height;
  const trim = [
    new THREE.CylinderGeometry(GALLERY.radius, GALLERY.radius, GALLERY.thickness, 24).translate(x, top, z),
    new THREE.TorusGeometry(GALLERY.radius - 0.05, 0.05, 6, 32).rotateX(Math.PI / 2).translate(x, top + GALLERY.railing, z),
    ...Array.from({ length: 16 }, (_, i) => {
      const angle = (i / 16) * Math.PI * 2;
      const r = GALLERY.radius - 0.05;
      return new THREE.BoxGeometry(0.06, GALLERY.railing, 0.06).translate(x + r * Math.cos(angle), top + GALLERY.railing / 2, z + r * Math.sin(angle));
    }),
    // The door, on the side facing the rope bridge (west).
    new THREE.BoxGeometry(0.2, DOOR.height, DOOR.width).translate(x - radius - 0.02, base + DOOR.height / 2, z),
  ];
  const roof = [
    new THREE.ConeGeometry(ROOF.radius, ROOF.height, 16).translate(x, top + GALLERY.thickness / 2 + LANTERN.height + ROOF.height / 2, z),
    new THREE.SphereGeometry(0.25, 10, 8).translate(x, top + GALLERY.thickness / 2 + LANTERN.height + ROOF.height + 0.15, z),
  ];
  const lanternY = top + GALLERY.thickness / 2 + LANTERN.height / 2;
  const tower = new THREE.Mesh(mergeGeometries(white), new THREE.MeshStandardMaterial({ color: PALETTE.lighthouse.white, roughness: 0.6, flatShading: true }));
  const bands = new THREE.Mesh(mergeGeometries(red), new THREE.MeshStandardMaterial({ color: PALETTE.lighthouse.red, roughness: 0.6, flatShading: true }));
  const group = new THREE.Group();
  group.add(
    tower,
    bands,
    new THREE.Mesh(mergeGeometries(trim), new THREE.MeshStandardMaterial({ color: PALETTE.lighthouse.trim, roughness: 0.5, metalness: 0.4 })),
    new THREE.Mesh(mergeGeometries(roof), new THREE.MeshStandardMaterial({ color: PALETTE.lighthouse.roof, roughness: 0.5 })),
    new THREE.Mesh(new THREE.CylinderGeometry(LANTERN.radius, LANTERN.radius, LANTERN.height, 12).translate(x, lanternY, z), glowMaterial(PALETTE.lighthouse.lantern, LANTERN.intensity)),
  );

  // Two beams, back to back, swept round the lantern.
  const beams = new THREE.Group();
  beams.position.set(x, lanternY, z);
  const beamMaterial = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: BEAM.opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const direction of [1, -1]) {
    const cone = new THREE.ConeGeometry(BEAM.radius, BEAM.length, 24, BEAM.fadeSteps, true).translate(0, -BEAM.length / 2, 0);
    // Brightest at the lantern, fading to nothing at its far end (added light: black adds none).
    const position = cone.getAttribute('position');
    const colours = new Float32Array(position.count * 3);
    const glow = new THREE.Color(PALETTE.lighthouse.beam);
    for (let i = 0; i < position.count; i++) {
      glow.clone().multiplyScalar((1 + position.getY(i) / BEAM.length) ** 2).toArray(colours, i * 3);
    }
    cone.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    cone.rotateZ((direction * Math.PI) / 2);
    beams.add(new THREE.Mesh(cone, beamMaterial));
  }
  group.add(beams);
  return { group, obstacles: [tower, bands], beams };
}

/**
 * Each rope bridge: a deck of separate wooden bars along a curve between ropes and nets, posts at its ends, its
 * platform and stairs.
 */
function ropeBridges(bridges: RopeBridge[]): THREE.Group {
  const boards: THREE.BufferGeometry[] = [];
  const shade = seededRandom(1984);
  const posts: THREE.BufferGeometry[] = [];
  const ropes: THREE.BufferGeometry[] = [];
  const strands: THREE.BufferGeometry[] = [];
  const { width, net, platform } = ROPE_BRIDGE;
  const slab = (a: Vec3, b: Vec3, slabWidth: number, thickness: number) => {
    const { box, rotation } = slabBetween(a, b, slabWidth, thickness);
    return new THREE.BoxGeometry(box.halfExtents.x * 2, box.halfExtents.y * 2, box.halfExtents.z * 2)
      .applyQuaternion(new THREE.Quaternion(rotation.x, rotation.y, rotation.z, rotation.w))
      .translate(box.center.x, box.center.y, box.center.z);
  };
  const rope = (points: Vec3[], radius = ROPE.radius) =>
    ropes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(({ x, y, z }) => new THREE.Vector3(x, y, z))), points.length * 4, radius, 5));
  const post = ({ x, z }: Vec3, bottom: number, top: number) =>
    posts.push(new THREE.BoxGeometry(POST.size, top - bottom, POST.size).translate(x, (top + bottom) / 2, z));
  /** A net between two ropes, from `a` to `b` along the deck: upright strands every so often, a rope halfway up. */
  const netBetween = (a: Vec3, b: Vec3) => {
    const length = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    const count = Math.max(1, Math.round(length / ROPE.strandPitch));
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const { x, y, z } = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
      strands.push(new THREE.CylinderGeometry(ROPE.strand, ROPE.strand, net, 3).translate(x, y + net / 2, z));
    }
  };

  for (const bridge of bridges) {
    const { at, plank, span, stairsFoot, stairsTop } = ropeBridgeShape(bridge);
    const { height, ground } = bridge;
    const beside = width / 2;
    const half = platform / 2;

    // Bars across the curve, a hand's width apart, each a solid piece of wood in its own shade.
    const count = Math.floor(span / BAR.pitch);
    for (let i = 0; i < count; i++) {
      const s = (i + 0.5) / count;
      const ds = BAR.depth / span / 2;
      boards.push(tinted(slab(plank(s - ds), plank(s + ds), width, BAR.thickness), pick(shade, BAR_SHADES)));
    }
    // Ropes along the top of the nets and at the deck's edges, the nets between them.
    for (const side of [-1, 1]) {
      const curve = (lift: number) => Array.from({ length: 17 }, (_, i) => {
        const point = plank(i / 16, side * beside);
        return { ...point, y: point.y + lift };
      });
      rope(curve(net));
      rope(curve(net / 2), ROPE.strand * 2);
      rope(curve(0.02));
      for (let i = 0; i < 16; i++) netBetween(plank(i / 16, side * beside), plank((i + 1) / 16, side * beside));
      // Posts at the bridge's two ends, the ropes tied to them.
      post(at(half, side * beside, 0), POST.bottom, height + net + POST.over);
      const far = plank(1, side * beside);
      post(far, far.y - 1.5, far.y + net + POST.over);
    }

    // The platform on four tall posts, netted round but where the stairs and the bridge leave it.
    boards.push(tinted(slab(at(-half, 0, height), at(half, 0, height), platform, ROPE_BRIDGE.platformThickness), BAR_SHADES[0]!));
    for (const along of [-half, half]) {
      for (const side of [-1, 1]) post(at(along, side * (half - POST.size / 2), 0), POST.bottom, height + net + POST.over);
    }
    for (const side of [-1, 1]) {
      const edge = side * (half - POST.size / 2);
      rope([at(-half, edge, height + net), at(half, edge, height + net)]);
      netBetween(at(-half, edge, height), at(half, edge, height));
      rope([at(half, side * beside, height + net), at(half, edge, height + net)]);
    }

    // The stairs: treads on two stringers, a rope handrail either side.
    const rise = height - ground;
    const steps = Math.max(1, Math.round(rise / TREAD.rise));
    const run = stairsTop - stairsFoot;
    for (let i = 0; i < steps; i++) {
      const y = ground + (rise * (i + 1)) / steps;
      const a = stairsFoot + (run * i) / steps;
      boards.push(tinted(slab(at(a, 0, y), at(a + run / steps, 0, y), platform - 0.3, TREAD.thickness), pick(shade, BAR_SHADES)));
    }
    for (const side of [-1, 1]) {
      const edge = side * (half - 0.1);
      boards.push(tinted(slab(at(stairsFoot, edge, ground), at(stairsTop, edge, height), 0.12, 0.35), BAR_SHADES[2]!));
      rope([at(stairsFoot, edge, ground + net), at(stairsTop, edge, height + net)]);
      post(at(stairsFoot, edge, 0), ground, ground + net + POST.over);
    }
  }

  const deck = mergeGeometries(boards);
  projectUVs(deck, WOOD_METRES);
  // The grain along the bars, across the bridge.
  const grain = woodTexture();
  grain.center.set(0.5, 0.5);
  grain.rotation = Math.PI / 2;
  const group = new THREE.Group();
  group.add(
    new THREE.Mesh(deck, new THREE.MeshStandardMaterial({ map: grain, vertexColors: true, roughness: 0.85 })),
    new THREE.Mesh(mergeGeometries(posts), new THREE.MeshStandardMaterial({ color: PALETTE.wood.post, roughness: 0.9 })),
    new THREE.Mesh(mergeGeometries(ropes), new THREE.MeshStandardMaterial({ color: PALETTE.rope.rope, roughness: 1 })),
    new THREE.Mesh(mergeGeometries(strands), new THREE.MeshStandardMaterial({ color: PALETTE.rope.net, roughness: 1 })),
  );
  return group;
}
