import { tileKindAt, type CityDefinition, type CityLayout, type DistrictDefinition, type DistrictLayout, type GroundPoint, type LandmarkDefinition, type PropKind, type SolidKind } from './district';
import type { Box, Vec3 } from './geometry';
import type { Fixture } from './fixtures';
import { coralBay } from './coralBay';
import { pointAlong, type RoadGraph } from './roads';
import type { VehicleKind } from './vehicleTypes';
import { NO_INPUT, STEP_SECONDS, type Game, type InputFrame, type PickupKind } from './game';

/** A Breakable Prop for a test layout: what it is and where it stands. */
export interface PropSpot {
  at: Vec3;
  prop: PropKind;
}

/** Steps `game` with the same input for (about) `seconds` of simulated time. */
export function hold(game: Game, input: InputFrame, seconds: number) {
  const ticks = Math.round(seconds / STEP_SECONDS);
  for (let i = 0; i < ticks; i++) game.step(input);
}

/**
 * A hand-made test layout: flat ground with its top at y = 0, extra solids, and the Landmarks the simulation needs.
 * Solids default to kind "building".
 */
export function flatLayout(options: {
  size?: number;
  start?: Vec3;
  /** Where the sports car (the first Vehicle, "parking") is parked, facing north. */
  parking?: Vec3;
  /** More parked Vehicles, named parking-2, parking-3…; heading in radians (0 faces north, -Z). */
  vehicles?: { at: Vec3; vehicle: VehicleKind; heading?: number }[];
  /** Target Dummy spots, named dummy-1, dummy-2… */
  dummies?: Vec3[];
  /** Breakable Prop spots, named prop-1, prop-2… */
  props?: PropSpot[];
  /** Named places (for the Map Screen and a Destination), by name and what the Map Screen calls them. */
  places?: { name: string; label: string; at: Vec3 }[];
  /** Pickups, named pickup-1, pickup-2… */
  pickups?: { at: Vec3; pickup: PickupKind }[];
  solids?: (Box & { kind?: SolidKind })[];
  fixtures?: Fixture[];
}): DistrictLayout {
  const size = options.size ?? 100;
  const half = size / 2;
  return {
    name: 'Test ground',
    width: size,
    depth: size,
    solids: [
      { kind: 'road', box: { center: { x: 0, y: -0.5, z: 0 }, halfExtents: { x: half, y: 0.5, z: half } } },
      ...(options.solids ?? []).map(({ kind = 'building', ...box }) => ({ kind, box })),
    ],
    water: [],
    waterLevel: -1,
    hills: [],
    rockyShores: [],
    quaysides: [],
    ropeBridges: [],
    ships: [],
    checkpoints: [],
    benches: [],
    flowerBeds: [],
    fountains: [],
    hospitals: [],
    grounds: [],
    homes: [],
    clubs: [],
    malls: [],
    mansions: [],
    policeStations: [],
    townBuildings: [],
    groveBuildings: [],
    militaryBases: [],
    pylons: [],
    parkingGarages: [],
    parkingBays: [],
    landmarks: [
      { name: 'start', kind: 'player-start', position: options.start ?? { x: 0, y: 0, z: 0 } },
      {
        name: 'parking',
        kind: 'vehicle-parking',
        position: options.parking ?? { x: half - 5, y: 0, z: 0 },
        vehicle: 'sedan-sports',
        heading: 0,
      },
      ...(options.vehicles ?? []).map(({ at, vehicle, heading = 0 }, index) => ({
        name: `parking-${index + 2}`,
        kind: 'vehicle-parking' as const,
        position: at,
        vehicle,
        heading,
      })),
      ...(options.dummies ?? []).map((position, index) => ({
        name: `dummy-${index + 1}`,
        kind: 'target-dummy' as const,
        position,
      })),
      ...(options.props ?? []).map(({ at, prop }, index) => ({
        name: `prop-${index + 1}`,
        kind: 'breakable-prop' as const,
        position: at,
        prop,
      })),
      ...(options.pickups ?? []).map(({ at, pickup }, index) => ({
        name: `pickup-${index + 1}`,
        kind: 'pickup' as const,
        position: at,
        pickup,
      })),
      ...(options.places ?? []).map(({ name, label, at }) => ({ name, kind: 'place' as const, position: at, label })),
    ],
    fixtures: options.fixtures ?? [],
    centre: { x: 0, z: 0 },
    grid: { tileSize: size, columns: 1, rows: 1, kinds: [['road']] },
  };
}

/**
 * `city` with the Player starting at `at` (tile units) in `district` instead, and `extra` Landmarks added there (a
 * Vehicle parked beside them, say); on `level` of the Parking Garage there, if given.
 */
export function startingIn(
  city: CityDefinition,
  district: DistrictDefinition,
  at: LandmarkDefinition['at'],
  extra: LandmarkDefinition[] = [],
  level?: number,
): CityDefinition {
  const start: LandmarkDefinition = { name: 'start', kind: 'player-start', at, ...(level && { level }) };
  return {
    ...city,
    districts: city.districts.map((placed) => {
      const landmarks = placed.district.landmarks.filter(({ kind }) => kind !== 'player-start');
      return placed.district === district
        ? { ...placed, district: { ...district, landmarks: [start, ...landmarks, ...extra] } }
        : { ...placed, district: { ...placed.district, landmarks } };
    }),
  };
}

/** Where the Player is, or their Vehicle while they sit in one. */
export const where = (game: Game): Vec3 => {
  const { player, vehicles } = game.snapshot();
  return vehicles.find(({ id }) => id === player.vehicle)?.position ?? player.position;
};

/** Look yaws (rad): 0 looks north, and positive turns left. */
export const NORTH = 0;
export const WEST = Math.PI / 2;
export const SOUTH = Math.PI;
export const EAST = -Math.PI / 2;
/** Running ahead on foot, and driving ahead. */
export const walking: InputFrame = { ...NO_INPUT, move: { x: 0, z: 1 }, run: true };
export const driving: InputFrame = { ...NO_INPUT, move: { x: 0, z: 1 } };

/**
 * Turns the look to `yaw` and holds `input` for up to `seconds`, until the Player (or their Vehicle) is `there`;
 * `watch` sees where they are after every step.
 */
export function travel(
  game: Game,
  yaw: number,
  input: InputFrame,
  there: (at: Vec3) => boolean,
  seconds: number,
  watch?: (at: Vec3) => void,
) {
  game.step({ ...NO_INPUT, look: { yaw: yaw - game.snapshot().look.yaw, pitch: 0 } });
  for (let tick = 0; tick < seconds / STEP_SECONDS && !there(where(game)); tick++) {
    game.step(input);
    watch?.(where(game));
  }
}

/** The point `col` and `row` tiles (fractions too) from `layout`'s north-west corner, in metres. */
export const tilePoint = (layout: DistrictLayout, col: number, row: number): GroundPoint => ({
  x: layout.centre.x - layout.width / 2 + col * layout.grid.tileSize,
  z: layout.centre.z - layout.depth / 2 + row * layout.grid.tileSize,
});

/**
 * Coral Bay without Flamingo Key: the street before the Mansion's gates is then a long straight one between houses, to
 * chase and be chased along, and not the way onto the Sunset Bridge.
 */
export const coralBayAshore: CityDefinition = { ...coralBay, districts: coralBay.districts.filter(({ district }) => district.name !== 'Flamingo Key') };

/** The longest straight road lane of `city` that Traffic drives along level ground: over no Bridge. */
export const longestRoad = (city: Pick<CityLayout, 'districts'>, { lanes }: RoadGraph) =>
  lanes
    .filter((lane) => lane.junction === undefined && !lane.restricted && tileKindAt(city, pointAlong(lane, lane.length / 2).point) === 'road')
    .reduce((best, lane) => (lane.length > best.length ? lane : best));
