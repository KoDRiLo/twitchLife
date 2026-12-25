import RAPIER from '@dimforge/rapier3d-compat';
import { isSurface, SURFACE_TOP, tileAt, tileCentre, type DistrictLayout, type GroundPoint, type TileKind, type WorldLayout } from './district';
import { inArea } from './designs';
import { groveFootprint, isHouseLot } from './groveHouses';
import { rotate, type Quat, type Vec3 } from './geometry';
import { seededRandom } from './random';
import { rockyShoreHeight } from './rockyShore';
import { SEA_ROCK_SHAPES } from './seaRockShapes';
import { hillHeight, hillRadiusAt, LIGHTHOUSE, ROPE_BRIDGE, ropeBridgeShape, type Hill, type RopeBridge } from './island';

/** The kinds of palm: tall leaning coconut, straight royal, shaggy fan, and short thick date palm. */
export const PALM_KINDS = ['coconut-palm', 'royal-palm', 'fan-palm', 'date-palm'] as const;
export type PalmKind = (typeof PALM_KINDS)[number];

/**
 * The kinds of Sea Rock, standing out of the sea round Lighthouse Island: a tall leaning stack, a wide low shelf, a
 * twin peak, a small knobbly rock; each is one of the rocks in public/models/rocks/sea-rocks.glb.
 */
export const SEA_ROCK_KINDS = ['sea-rock-tall', 'sea-rock-shelf', 'sea-rock-twin', 'sea-rock-knob'] as const;
export type SeaRockKind = (typeof SEA_ROCK_KINDS)[number];
/** Which rock in the model each kind of Sea Rock is. */
export const SEA_ROCK_MODEL: Record<SeaRockKind, keyof typeof SEA_ROCK_SHAPES> = {
  'sea-rock-tall': 'rock_a',
  'sea-rock-shelf': 'rock_b',
  'sea-rock-twin': 'rock_c',
  'sea-rock-knob': 'rock_d',
};
export const isSeaRock = (kind: FixtureKind): kind is SeaRockKind => (SEA_ROCK_KINDS as readonly string[]).includes(kind);

/** What a Fixture is: a palm, a street lamp, a boulder on a rocky shore, a big broadleaf shade tree, or a Sea Rock. */
export type FixtureKind = PalmKind | 'street-lamp' | 'boulder' | 'shade-tree' | SeaRockKind;

/** A Fixture standing in the City, as placed. */
export interface Fixture {
  kind: FixtureKind;
  /** The foot of its trunk or pole, on the surface. */
  position: Vec3;
  /** Its turn about the vertical (rad), then its lean about its own side-to-side axis (rad, positive towards +Z). */
  yaw: number;
  tilt: number;
  /** Its size relative to FIXTURE_SHAPES. */
  scale: number;
}

/**
 * The solid part of each kind of Fixture at scale 1: its trunk or pole, a cylinder from its foot up; a boulder's
 * radius is the least it reaches out from its middle, its height how tall it stands (see boulderPoints).
 */
export const FIXTURE_SHAPES: Record<FixtureKind, { radius: number; height: number }> = {
  'coconut-palm': { radius: 0.2, height: 7.5 },
  'royal-palm': { radius: 0.3, height: 9 },
  'fan-palm': { radius: 0.26, height: 8.5 },
  'date-palm': { radius: 0.45, height: 3.8 },
  'street-lamp': { radius: 0.1, height: 5 },
  boulder: { radius: 0.6, height: 1.3 },
  // Its trunk up to where it branches; the crown spreads far over it.
  'shade-tree': { radius: 0.38, height: 3.4 },
  // A Sea Rock: about the least it reaches out from its middle at its foot, and its top (see SEA_ROCK_SHAPES).
  'sea-rock-tall': { radius: 1.6, height: 7 },
  'sea-rock-shelf': { radius: 2.2, height: 3.1 },
  'sea-rock-twin': { radius: 1.3, height: 5.2 },
  'sea-rock-knob': { radius: 1.3, height: 2.9 },
};

/**
 * A street lamp as it is drawn, and as it falls once knocked down (see fallenLamps.ts): its pole has `sides` and tapers
 * from `foot` to `top` (radii, m, to its edges) up its height in FIXTURE_SHAPES, and its globe of `radius` sits on it,
 * its middle `above` the pole's top.
 */
export const STREET_LAMP = {
  pole: { sides: 6, foot: FIXTURE_SHAPES['street-lamp'].radius, top: 0.07 },
  globe: { radius: 0.28, above: 0.1 },
};

/**
 * The points a Sea Rock is the hull of, relative to its foot: its model's vertices, turned by its yaw and sized by
 * its scale.
 */
export function seaRockPoints(fixture: Fixture & { kind: SeaRockKind }): Vec3[] {
  const shape = SEA_ROCK_SHAPES[SEA_ROCK_MODEL[fixture.kind]];
  const rotation = fixtureRotation(fixture);
  return Array.from({ length: shape.length / 3 }, (_, i) => {
    const { x, y, z } = rotate(rotation, { x: shape[i * 3]!, y: shape[i * 3 + 1]!, z: shape[i * 3 + 2]! });
    return { x: x * fixture.scale, y: y * fixture.scale, z: z * fixture.scale };
  });
}

/**
 * A boulder's shape at scale 1 (m): points round its middle, each this far out at most and at least, and how far its
 * bottom is sunk into the ground. Its solid is the hull round them, and so is its look.
 */
const BOULDER = { points: 18, reach: 1.1, least: 0.8, sunk: 0.3 };

/**
 * The points a boulder is the hull of, relative to its foot and turned by its yaw: a lumpy, flattened ball, the same
 * every time for the same boulder.
 */
export function boulderPoints({ position, yaw, scale }: Fixture): Vec3[] {
  const random = seededRandom(Math.round(position.x * 73 + position.z * 131) >>> 0);
  const { points, reach, least, sunk } = BOULDER;
  const { height } = FIXTURE_SHAPES.boulder;
  const golden = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: points }, (_, i) => {
    // Spread evenly over a ball (a golden spiral), each pushed in or out a little.
    const y = 1 - (2 * (i + 0.5)) / points;
    const ring = Math.sqrt(1 - y * y);
    const angle = i * golden + yaw;
    const r = least + random() * (reach - least);
    const up = ((y + 1) / 2) * (height + sunk) - sunk;
    return { x: Math.cos(angle) * ring * r * scale, y: Math.max(-sunk, up) * scale, z: Math.sin(angle) * ring * r * scale };
  });
}

/** How far each kind of palm may lean either way (rad): coconut palms lean, the others grow nearly straight. */
const LEAN: Record<PalmKind, number> = { 'coconut-palm': 0.22, 'royal-palm': 0.03, 'fan-palm': 0.05, 'date-palm': 0.08 };

/** The row of palms on the sand along the promenade: which, and how likely each is; the first that comes up wins. */
const SEAFRONT_PALMS: [PalmKind, number][] = [
  ['coconut-palm', 0.35],
  ['royal-palm', 0.75],
  ['fan-palm', 1],
];
/** The palms in the House Lots' gardens: tall ones, their crowns over the roofs. */
const GARDEN_PALMS: [PalmKind, number][] = [
  ['royal-palm', 0.45],
  ['coconut-palm', 0.75],
  ['fan-palm', 1],
];
/** Which palms grow elsewhere, tile by tile, the same way. */
const PALMS_ON: Partial<Record<TileKind, [PalmKind, number][]>> = {
  beach: [
    ['coconut-palm', 0.85],
    ['fan-palm', 1],
  ],
  field: [
    ['date-palm', 0.4],
    ['fan-palm', 0.7],
    ['coconut-palm', 1],
  ],
  park: [
    ['date-palm', 0.6],
    ['fan-palm', 0.8],
    ['coconut-palm', 1],
  ],
};

/**
 * How likely a tile is to have a palm: most of the sand beside the promenade, half the parks, the sidewalks beside a
 * yard (a House Lot's) and less of the rest.
 */
const PALM_CHANCE = { seafront: 0.9, besideYard: 0.9 } as const;
const PALM_CHANCE_ON: Partial<Record<TileKind, number>> = { park: 0.5, beach: 0.15, field: 0.06 };
/** A palm on a sidewalk stands this far (m) in from the yard's edge, leaving the rest of the sidewalk clear. */
const YARD_PALM_INSET = 0.9;

const pickPalm = (palms: [PalmKind, number][], roll: number) => palms.find(([, chance]) => roll < chance)![0];

/**
 * Palms on a hill: how many places to try, how high over the water the lowest may stand and how far out from its top
 * the highest (m), and how far they keep from the way up from a rope bridge (m).
 */
const ISLAND_PALMS = { tries: 16, aboveWater: 1.5, fromLighthouse: 2, offTheWay: 3.5, steepest: 0.4 };
/**
 * Boulders on a rocky shore, per tile: how many (fewest, most) and how big (scale), along its edge, further in, and
 * out in the sea off its edge (how far out, in tiles, and how deep their feet are sunk under the water, m); and the
 * rock of its floor, broken by low humps of it: boulders sunk all but their tops, standing this much (m) above it, low
 * enough for the Player to step up onto.
 * At the foot of a hill's cliffs: how many to try, how far round its foot they spread (m), how big. A hill is cliffs
 * when it rises more steeply than this (rise over run).
 */
const SHORE_BOULDERS = {
  edge: { count: [4, 6], scale: [1.6, 3.2] },
  inland: { count: [2, 3], scale: [0.8, 1.8] },
  offshore: { count: [1, 2], scale: [2.4, 3.6], out: [0.3, 1.2], sunk: 1.6 },
  floor: { count: [5, 8], scale: [0.8, 1.6], above: [0.08, 0.3] },
} as const;
const CLIFF_BOULDERS = { tries: 22, out: 5, scale: [2.6, 3.6] } as const;
const CLIFF_STEEPNESS = 1.5;
/**
 * Sea Rocks round a hill with a lighthouse: how many places to try, how far out beyond its foot they stand (m), how far
 * apart (m, between their reaches), how deep their feet are sunk into the seabed (m), and each kind's size (scale) and
 * how far it reaches out from its middle at scale 1 (m). They stand only in deep water, clear of rope bridges.
 */
const SEA_ROCKS = { tries: 40, out: [3, 13], apart: 1.5, sunk: 0.3 } as const;
const SEA_ROCK_SIZES: Record<SeaRockKind, { scale: readonly [number, number]; reach: number }> = {
  'sea-rock-tall': { scale: [1.1, 1.4], reach: 2.9 },
  'sea-rock-shelf': { scale: [1.4, 1.8], reach: 3.8 },
  'sea-rock-twin': { scale: [1.2, 1.6], reach: 3.2 },
  'sea-rock-knob': { scale: [1.5, 1.9], reach: 1.8 },
};

/** The seed of the Fixtures' placement: the same District always gets the same palms. */
const PLACEMENT_SEED = 305;
/**
 * Fixtures keep this far (m, at their foot) from Landmarks where something stands or appears, so nothing appears in a
 * trunk or is penned in by one; the Vehicle's parking spot needs room for its whole length.
 */
const CLEARANCE = 1.5;
const PARKING_CLEARANCE = 3.5;
/** Street lamps stand this far (in tiles) from their sidewalk tile's middle, towards the road. */
const LAMP_TOWARDS_ROAD = 0.4;

const NEIGHBOURS = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
] as const;

/**
 * Where a District's Fixtures stand, from its tiles: a row of palms on the sand along the promenade (the promenade
 * itself stays clear), a few more over the beach, dotted around parks, along the sidewalks at a yard's edge and here and there on a Field; street lamps on every other sidewalk tile that faces a road. None stand near a Landmark where
 * something stands or appears.
 */
export function placeFixtures(layout: Omit<DistrictLayout, 'fixtures'>): Fixture[] {
  const { grid } = layout;
  const random = seededRandom(PLACEMENT_SEED);
  const kindAt = (row: number, col: number): TileKind | undefined => grid.kinds[row]?.[col];
  const spots = layout.landmarks.filter(({ kind }) => kind !== 'place');
  const clear = (x: number, z: number) =>
    spots.every(
      ({ kind, position }) =>
        Math.hypot(position.x - x, position.z - z) >= (kind === 'vehicle-parking' ? PARKING_CLEARANCE : CLEARANCE),
    );

  // A yard is a House Lot's lawn. Parks, and other lawns, keep their palms off the sidewalks.
  const lots = layout.groveBuildings.filter(isHouseLot).map(groveFootprint);
  const isYard = (row: number, col: number) => kindAt(row, col) === 'lawn' && lots.some((lot) => inArea(lot, tileCentre(layout, row, col)));
  const fixtures: Fixture[] = [];
  grid.kinds.forEach((row, r) =>
    row.forEach((kind, c) => {
      const { x, z } = tileCentre(layout, r, c);
      const half = grid.tileSize / 2;
      const jitter = () => (random() - 0.5) * half;
      // Raised (on a terrace, say) so far over its surface's height.
      const lift = grid.lifts?.[r]?.[c] ?? 0;

      if (isSurface(kind)) {
        const seafront = kind === 'beach' && kindAt(r, c - 1) === 'promenade';
        const yard = kind === 'sidewalk' ? NEIGHBOURS.find(([dr, dc]) => isYard(r + dr, c + dc)) : undefined;
        const palmChance = seafront ? PALM_CHANCE.seafront : yard ? PALM_CHANCE.besideYard : (PALM_CHANCE_ON[kind] ?? 0);
        if (palmChance > 0 && random() < palmChance) {
          // Beside a yard, at the yard's edge of the sidewalk; elsewhere, anywhere round the tile's middle.
          const toYard = half - YARD_PALM_INSET;
          const foot = yard
            ? { x: x + (yard[1] === 0 ? jitter() : yard[1] * toYard), y: SURFACE_TOP[kind] + lift, z: z + (yard[0] === 0 ? jitter() : yard[0] * toYard) }
            : { x: x + jitter(), y: SURFACE_TOP[kind] + lift, z: z + jitter() };
          const palm = palmAt(pickPalm(seafront ? SEAFRONT_PALMS : PALMS_ON[yard ? 'park' : kind]!, random()), foot, random);
          if (clear(foot.x, foot.z)) fixtures.push(palm);
        }
      }

      if (kind === 'sidewalk' && (r + c) % 2 === 0) {
        const road = NEIGHBOURS.find(([dr, dc]) => kindAt(r + dr, c + dc) === 'road');
        if (road) {
          const edge = grid.tileSize * LAMP_TOWARDS_ROAD;
          const foot = { x: x + road[1] * edge, y: SURFACE_TOP.sidewalk + lift, z: z + road[0] * edge };
          if (clear(foot.x, foot.z)) fixtures.push({ kind: 'street-lamp', position: foot, yaw: 0, tilt: 0, scale: 1 });
        }
      }
    }),
  );
  for (const hill of layout.hills) fixtures.push(...islandPalms(hill, layout.ropeBridges, random));
  fixtures.push(...shoreBoulders(layout, random).filter(({ position }) => clear(position.x, position.z)));
  for (const hill of layout.hills) fixtures.push(...cliffBoulders(hill, layout.ropeBridges, random));
  for (const hill of layout.hills) fixtures.push(...seaRocks(hill, layout, random));
  return fixtures;
}

/**
 * Boulders strewn thick over the rocks of a rocky shore: big ones along its edge, over the water, smaller ones further
 * in, and great ones rising out of the sea just off it; none in the way of a rope bridge's stairs or its platform.
 */
function shoreBoulders(layout: Omit<DistrictLayout, 'fixtures'>, random: () => number): Fixture[] {
  const { grid } = layout;
  const { edge, inland, offshore, floor } = SHORE_BOULDERS;
  /** How far a boulder's top stands over its foot, at scale 1 (see boulderPoints: its topmost point). */
  const topAt = FIXTURE_SHAPES.boulder.height;
  const between = ([least, most]: readonly [number, number]) => least + random() * (most - least);
  /** How high the rocks' ground is at `point`: uneven, and out over the water off them (see rockyShoreHeight). */
  const groundAt = (point: GroundPoint) =>
    Math.max(-Infinity, ...layout.rockyShores.map((shore) => rockyShoreHeight(shore, point) ?? -Infinity));
  /** The same on the rocks themselves, where it always reaches; their plain floor if there is no shore. */
  const groundOn = (point: GroundPoint) => Math.max(SURFACE_TOP.rocks, groundAt(point));
  const boulders: Fixture[] = [];
  grid.kinds.forEach((row, r) =>
    row.forEach((kind, c) => {
      if (kind !== 'rocks') return;
      const { x, z } = tileCentre(layout, r, c);
      const half = grid.tileSize / 2;
      // Which side the sea is on, if this tile is at the shore's edge.
      const sea = [-1, 1].find((side) => row[c + side] === 'deep-water' || row[c + side] === 'shallow-water');
      const { count, scale } = sea ? edge : inland;
      // The floor first: humps of rock all over the tile, just breaking through it.
      const humps = floor.count[0] + Math.floor(random() * (floor.count[1] - floor.count[0] + 1));
      for (let i = 0; i < humps; i++) {
        const size = between(floor.scale);
        const point = { x: x + (random() - 0.5) * grid.tileSize * 0.9, z: z + (random() - 0.5) * grid.tileSize * 0.9 };
        const foot = { ...point, y: groundOn(point) + between(floor.above) - topAt * size };
        if (clearOfRopeBridges(foot, layout.ropeBridges, boulderReach(size))) {
          boulders.push({ kind: 'boulder', position: foot, yaw: random() * Math.PI * 2, tilt: 0, scale: size });
        }
      }
      const many = count[0] + Math.floor(random() * (count[1] - count[0] + 1));
      for (let i = 0; i < many; i++) {
        const across = sea ? sea * (half - random() * half * 0.8) : (random() - 0.5) * half * 1.6;
        const point = { x: x + across, z: z + (random() - 0.5) * grid.tileSize * 0.9 };
        const foot = { ...point, y: groundOn(point) };
        const size = scale[0] + random() * (scale[1] - scale[0]);
        if (clearOfRopeBridges(foot, layout.ropeBridges, boulderReach(size))) {
          boulders.push({ kind: 'boulder', position: foot, yaw: random() * Math.PI * 2, tilt: 0, scale: size });
        }
      }
      if (!sea) return;
      const out = offshore.count[0] + Math.floor(random() * (offshore.count[1] - offshore.count[0] + 1));
      for (let i = 0; i < out; i++) {
        const point = { x: x + sea * (half + between(offshore.out) * grid.tileSize), z: z + (random() - 0.5) * grid.tileSize };
        // Sunk into the sea, or into the rocks where they reach out under it.
        const foot = { ...point, y: Math.max(SURFACE_TOP.rocks - offshore.sunk, groundAt(point) - offshore.sunk / 2) };
        const size = between(offshore.scale);
        if (clearOfRopeBridges(foot, layout.ropeBridges, boulderReach(size))) {
          boulders.push({ kind: 'boulder', position: foot, yaw: random() * Math.PI * 2, tilt: 0, scale: size });
        }
      }
    }),
  );
  return boulders;
}

/** Boulders tumbled at the foot of a hill whose sides are cliffs, out of the sea; none under a rope bridge. */
function cliffBoulders(hill: Hill, bridges: RopeBridge[], random: () => number): Fixture[] {
  const steep = (hill.height - hill.base) / (hill.foot - hill.top) > CLIFF_STEEPNESS;
  if (!steep) return [];
  const { tries, out, scale } = CLIFF_BOULDERS;
  const boulders: Fixture[] = [];
  for (let i = 0; i < tries; i++) {
    const angle = random() * Math.PI * 2;
    const r = hill.foot + (random() - 0.4) * out;
    const point = { x: hill.centre.x + r * Math.cos(angle), z: hill.centre.z + r * Math.sin(angle) };
    const foot = { ...point, y: Math.max(hill.base, hillHeight(hill, point) ?? hill.base) };
    const size = scale[0] + random() * (scale[1] - scale[0]);
    if (clearOfRopeBridges(foot, bridges, boulderReach(size))) {
      boulders.push({ kind: 'boulder', position: foot, yaw: random() * Math.PI * 2, tilt: 0, scale: size });
    }
  }
  return boulders;
}

/**
 * Sea Rocks rising out of the deep water round a hill with a lighthouse, a ring of them a little way off its foot, each
 * clear of the others and of the rope bridges.
 */
function seaRocks(hill: Hill, layout: Omit<DistrictLayout, 'fixtures'>, random: () => number): Fixture[] {
  if (!hill.lighthouse) return [];
  const { tries, out, apart, sunk } = SEA_ROCKS;
  const rocks: (Fixture & { reach: number })[] = [];
  for (let i = 0; i < tries; i++) {
    const kind = SEA_ROCK_KINDS[i % SEA_ROCK_KINDS.length]!;
    const { scale, reach } = SEA_ROCK_SIZES[kind];
    const size = scale[0] + random() * (scale[1] - scale[0]);
    const angle = random() * Math.PI * 2;
    const r = hill.foot + out[0] + random() * (out[1] - out[0]);
    const point = { x: hill.centre.x + r * Math.cos(angle), z: hill.centre.z + r * Math.sin(angle) };
    const { row, col } = tileAt(layout, point);
    if (layout.grid.kinds[row]?.[col] !== 'deep-water') continue;
    const room = reach * size;
    if (rocks.some((rock) => Math.hypot(rock.position.x - point.x, rock.position.z - point.z) < rock.reach + room + apart)) continue;
    if (!clearOfRopeBridges(point, layout.ropeBridges, room)) continue;
    rocks.push({ kind, position: { ...point, y: hill.base - sunk }, yaw: random() * Math.PI * 2, tilt: 0, scale: size, reach: room });
  }
  return rocks.map(({ reach: _, ...rock }) => rock);
}

/** How far out from its middle a boulder of `size` may reach (m), for keeping it clear of things. */
const boulderReach = (size: number) => FIXTURE_SHAPES.boulder.radius * size * 1.8;

/** Whether a rock reaching `reach` (m) out from `foot` keeps clear of every rope bridge: its stairs, platform and planks. */
function clearOfRopeBridges(foot: GroundPoint, bridges: RopeBridge[], reach: number): boolean {
  return bridges.every((bridge) => {
    const { at, stairsFoot } = ropeBridgeShape(bridge);
    const room = ROPE_BRIDGE.platform / 2 + reach + 0.5;
    return distanceToSegment(foot, at(stairsFoot - 1, 0, 0), bridge.to) > room;
  });
}

/** A palm of `kind` at `foot`, turned, leaning and sized at random. */
/** A palm in a House Lot's garden, which kind and how it grows by where it stands, the same every time. */
export function gardenPalm(foot: Vec3): Fixture {
  const random = seededRandom(Math.round(foot.x * 37 + foot.z * 101) >>> 0);
  return palmAt(pickPalm(GARDEN_PALMS, random()), foot, random);
}

function palmAt(kind: PalmKind, foot: Vec3, random: () => number): Fixture {
  return {
    kind,
    position: foot,
    yaw: random() * Math.PI * 2,
    tilt: (random() - 0.5) * 2 * LEAN[kind],
    scale: 0.85 + random() * 0.3,
  };
}

/**
 * Palms scattered over a hill wherever it is gentle enough (its top, its slopes, not its cliffs), from round its
 * lighthouse out to where it nears the water, clear of the way up from where a rope bridge reaches it to its middle.
 */
function islandPalms(hill: Hill, bridges: RopeBridge[], random: () => number): Fixture[] {
  const { tries, aboveWater, fromLighthouse, offTheWay, steepest } = ISLAND_PALMS;
  const nearest = hill.lighthouse ? LIGHTHOUSE.radius + fromLighthouse : 0;
  const lowest = hillRadiusAt(hill, aboveWater);
  const ways = bridges.filter(({ to }) => hillHeight(hill, to) !== undefined).map(({ to }) => [to, hill.centre] as const);
  const palms: Fixture[] = [];
  for (let i = 0; i < tries; i++) {
    const angle = random() * Math.PI * 2;
    const r = nearest + random() * (lowest - nearest);
    const at = (distance: number) => ({ x: hill.centre.x + distance * Math.cos(angle), z: hill.centre.z + distance * Math.sin(angle) });
    const point = at(r);
    const slope = Math.abs((hillHeight(hill, at(r + 0.5)) ?? hill.base) - (hillHeight(hill, at(r - 0.5)) ?? hill.base));
    const palm = palmAt(pickPalm(PALMS_ON.park!, random()), { ...point, y: hillHeight(hill, point)! }, random);
    if (slope < steepest && ways.every(([from, to]) => distanceToSegment(point, from, to) > offTheWay)) palms.push(palm);
  }
  return palms;
}

/** How far `point` is from the segment from `a` to `b`, on the ground. */
function distanceToSegment(point: GroundPoint, a: GroundPoint, b: GroundPoint): number {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(point.x - (a.x + t * dx), point.z - (a.z + t * dz));
}

/** How a Fixture stands: turned by its yaw, then leaning by its tilt. */
export function fixtureRotation({ yaw, tilt }: Fixture): Quat {
  const turn = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
  const lean = { x: Math.sin(tilt / 2), y: 0, z: 0, w: Math.cos(tilt / 2) };
  // turn × lean: lean about the Fixture's own axis, then turn it.
  return {
    x: turn.w * lean.x,
    y: turn.y * lean.w,
    z: -turn.y * lean.x,
    w: turn.w * lean.w,
  };
}

/** The street lamps among the Fixtures, each with its name (a Vehicle can knock them down: see targets.ts). */
export const streetLamps = (layout: Pick<WorldLayout, 'fixtures'>) =>
  layout.fixtures
    .filter(({ kind }) => kind === 'street-lamp')
    .map((fixture, index) => ({ id: `street-lamp-${index + 1}`, fixture }));

/**
 * Makes each Fixture solid: a fixed cylinder along its trunk, leaning with it; a boulder, its hull. Not the street
 * lamps: a Vehicle can knock those down (see targets.ts).
 */
export function addFixtures(world: RAPIER.World, layout: WorldLayout) {
  for (const fixture of layout.fixtures) {
    if (fixture.kind === 'street-lamp') continue;
    if (fixture.kind === 'boulder') {
      const { x, y, z } = fixture.position;
      const hull = RAPIER.ColliderDesc.convexHull(new Float32Array(boulderPoints(fixture).flatMap((p) => [p.x, p.y, p.z])));
      if (hull) world.createCollider(hull.setTranslation(x, y, z));
      continue;
    }
    if (isSeaRock(fixture.kind)) {
      const { x, y, z } = fixture.position;
      const points = seaRockPoints({ ...fixture, kind: fixture.kind });
      const hull = RAPIER.ColliderDesc.convexHull(new Float32Array(points.flatMap((p) => [p.x, p.y, p.z])));
      if (hull) world.createCollider(hull.setTranslation(x, y, z));
      continue;
    }
    const { radius, height } = FIXTURE_SHAPES[fixture.kind];
    const halfHeight = (height * fixture.scale) / 2;
    const rotation = fixtureRotation(fixture);
    const middle = rotate(rotation, { x: 0, y: halfHeight, z: 0 });
    const { position } = fixture;
    world.createCollider(
      RAPIER.ColliderDesc.cylinder(halfHeight, radius * fixture.scale)
        .setTranslation(position.x + middle.x, position.y + middle.y, position.z + middle.z)
        .setRotation(rotation),
    );
  }
}
