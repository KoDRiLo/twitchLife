import RAPIER from '@dimforge/rapier3d-compat';
import { SURFACE_TOP, tileCentre, type DistrictLayout, type TileKind } from './district';
import { rotate, type Quat, type Vec3 } from './geometry';
import { seededRandom } from './random';

/** What a Fixture is. */
export type FixtureKind = 'palm' | 'street-lamp';

/** A Fixture standing in a District, as placed. */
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
  palm: { radius: 0.22, height: 6.5 },
  'street-lamp': { radius: 0.1, height: 5 },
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
 * Where a District's Fixtures stand, from its tiles: palms along the promenade, on the beach next to it and dotted
 * around parks; street lamps on every other sidewalk tile that faces a road. None stand near a Landmark where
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

      if (kind !== 'building') {
        const palmChance =
          kind === 'promenade' ? 1 : kind === 'park' ? 0.35 : kind === 'beach' && kindAt(r, c - 1) === 'promenade' ? 0.4 : 0;
        if (random() < palmChance) {
          const foot = { x: x + jitter(), y: SURFACE_TOP[kind], z: z + jitter() };
          const palm: Fixture = {
            kind: 'palm',
            position: foot,
            yaw: random() * Math.PI * 2,
            tilt: (random() - 0.5) * 0.25,
            scale: 0.85 + random() * 0.35,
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

/** Makes each of the District's Fixtures solid: a fixed cylinder along its trunk or pole, leaning with it. */
export function addFixtures(world: RAPIER.World, district: DistrictLayout) {
  for (const fixture of district.fixtures) {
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
