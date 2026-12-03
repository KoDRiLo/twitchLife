import RAPIER from '@dimforge/rapier3d-compat';
import { isSurface, SURFACE_TOP, tileCentre, type DistrictLayout, type TileKind, type WorldLayout } from './district';
import { rotate, type Quat, type Vec3 } from './geometry';
import { seededRandom } from './random';

/** The kinds of palm: tall leaning coconut, straight royal, shaggy fan, and short thick date palm. */
export const PALM_KINDS = ['coconut-palm', 'royal-palm', 'fan-palm', 'date-palm'] as const;
export type PalmKind = (typeof PALM_KINDS)[number];

/** What a Fixture is. */
export type FixtureKind = PalmKind | 'street-lamp';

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

/** The solid part of each kind of Fixture at scale 1: its trunk or pole, a cylinder from its foot up. */
export const FIXTURE_SHAPES: Record<FixtureKind, { radius: number; height: number }> = {
  'coconut-palm': { radius: 0.2, height: 7.5 },
  'royal-palm': { radius: 0.3, height: 9 },
  'fan-palm': { radius: 0.26, height: 8.5 },
  'date-palm': { radius: 0.45, height: 3.8 },
  'street-lamp': { radius: 0.1, height: 5 },
};

/** How far each kind of palm may lean either way (rad): coconut palms lean, the others grow nearly straight. */
const LEAN: Record<PalmKind, number> = { 'coconut-palm': 0.22, 'royal-palm': 0.03, 'fan-palm': 0.05, 'date-palm': 0.08 };

/** The row of palms on the sand along the promenade: which, and how likely each is; the first that comes up wins. */
const SEAFRONT_PALMS: [PalmKind, number][] = [
  ['coconut-palm', 0.35],
  ['royal-palm', 0.75],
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
 * yard (a park) and less of the rest.
 */
const PALM_CHANCE = { seafront: 0.9, besideYard: 0.5 } as const;
const PALM_CHANCE_ON: Partial<Record<TileKind, number>> = { park: 0.5, beach: 0.15, field: 0.06 };
/** A palm on a sidewalk stands this far (m) in from the yard's edge, leaving the rest of the sidewalk clear. */
const YARD_PALM_INSET = 0.9;

const pickPalm = (palms: [PalmKind, number][], roll: number) => palms.find(([, chance]) => roll < chance)![0];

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

  const fixtures: Fixture[] = [];
  grid.kinds.forEach((row, r) =>
    row.forEach((kind, c) => {
      const { x, z } = tileCentre(layout, r, c);
      const half = grid.tileSize / 2;
      const jitter = () => (random() - 0.5) * half;

      if (isSurface(kind)) {
        const seafront = kind === 'beach' && kindAt(r, c - 1) === 'promenade';
        const yard = kind === 'sidewalk' ? NEIGHBOURS.find(([dr, dc]) => kindAt(r + dr, c + dc) === 'park') : undefined;
        const palmChance = seafront ? PALM_CHANCE.seafront : yard ? PALM_CHANCE.besideYard : (PALM_CHANCE_ON[kind] ?? 0);
        if (random() < palmChance) {
          // Beside a yard, at the yard's edge of the sidewalk; elsewhere, anywhere round the tile's middle.
          const toYard = half - YARD_PALM_INSET;
          const foot = yard
            ? { x: x + (yard[1] === 0 ? jitter() : yard[1] * toYard), y: SURFACE_TOP[kind], z: z + (yard[0] === 0 ? jitter() : yard[0] * toYard) }
            : { x: x + jitter(), y: SURFACE_TOP[kind], z: z + jitter() };
          const palmKind = pickPalm(seafront ? SEAFRONT_PALMS : PALMS_ON[yard ? 'park' : kind]!, random());
          const palm: Fixture = {
            kind: palmKind,
            position: foot,
            yaw: random() * Math.PI * 2,
            tilt: (random() - 0.5) * 2 * LEAN[palmKind],
            scale: 0.85 + random() * 0.3,
          };
          if (clear(foot.x, foot.z)) fixtures.push(palm);
        }
      }

      if (kind === 'sidewalk' && (r + c) % 2 === 0) {
        const road = NEIGHBOURS.find(([dr, dc]) => kindAt(r + dr, c + dc) === 'road');
        if (road) {
          const edge = grid.tileSize * LAMP_TOWARDS_ROAD;
          const foot = { x: x + road[1] * edge, y: SURFACE_TOP.sidewalk, z: z + road[0] * edge };
          if (clear(foot.x, foot.z)) fixtures.push({ kind: 'street-lamp', position: foot, yaw: 0, tilt: 0, scale: 1 });
        }
      }
    }),
  );
  return fixtures;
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

/** Makes each Fixture solid: a fixed cylinder along its trunk or pole, leaning with it. */
export function addFixtures(world: RAPIER.World, layout: WorldLayout) {
  for (const fixture of layout.fixtures) {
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
