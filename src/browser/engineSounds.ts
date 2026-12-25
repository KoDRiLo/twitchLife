import { VEHICLE_TYPES, type VehicleKind } from '../game/vehicleTypes';
import type { ClipName } from './clips';
import type { Gearbox } from './engineRevs';

/** An engine that is one even recording, which plays faster, and so higher, the higher it revs. */
export interface RevvingEngine {
  clip: ClipName;
  /** How fast the recording plays at no revs, and at its highest. */
  speed: readonly [number, number];
  /** How fast the Vehicle goes flat out in each gear, lowest gear first, as a share of its top speed. */
  gears: readonly number[];
}

/** The top gear reaches a little past the top speed, so that it is never quite flat out. */
const FIVE_GEARS = [0.22, 0.42, 0.64, 0.84, 1.09];
const SEDAN_CLASSIC: RevvingEngine = { clip: 'engine-sedan-classic', speed: [0.8, 2.2], gears: FIVE_GEARS };
const TRACTOR: RevvingEngine = { clip: 'engine-tractor', speed: [0.45, 1.4], gears: [0.4, 0.72, 1.09] };
const SUV: RevvingEngine = { clip: 'engine-suv', speed: [0.6, 1.8], gears: FIVE_GEARS };
/** The vans', the trucks' and the Tank's. */
const BIG: RevvingEngine = { clip: 'engine-big', speed: [0.6, 1.8], gears: FIVE_GEARS };
/** The racing ones are recorded at high revs: slowed down at a standstill, and little faster than recorded flat out. */
const RACING_SPEED = [0.4, 1.3] as const;
/** The Speedway's GT racer's, the Rivals' too. */
const GT: RevvingEngine = { clip: 'engine-gt', speed: RACING_SPEED, gears: FIVE_GEARS };
/** The open-wheeled racers'. */
const RACER: RevvingEngine = { clip: 'engine-racer', speed: RACING_SPEED, gears: FIVE_GEARS };
/** The sports cars' of the City's roads. */
const SPORTS: RevvingEngine = { clip: 'engine-sports', speed: RACING_SPEED, gears: FIVE_GEARS };

/** The kinds of Vehicle with such an engine; the others have the common one (see audio.ts). */
export const REVVING_ENGINES: Partial<Record<VehicleKind, RevvingEngine>> = {
  'sedan-classic': SEDAN_CLASSIC,
  tractor: TRACTOR,
  'tractor-police': TRACTOR,
  'tractor-shovel': TRACTOR,
  suv: SUV,
  'suv-luxury': SUV,
  'army-jeep': SUV,
  'swat-van': BIG,
  'army-truck': BIG,
  tank: BIG,
  ambulance: BIG,
  firetruck: BIG,
  'garbage-truck': BIG,
  delivery: BIG,
  'delivery-flat': BIG,
  truck: BIG,
  'truck-flat': BIG,
  van: BIG,
  'race-gt': GT,
  race: RACER,
  'race-future': RACER,
  'coupe-sports': SPORTS,
  'hatchback-sports': SPORTS,
  'sedan-sports': SPORTS,
};

/** The gearbox of a Vehicle of `kind` with that engine. */
export const gearboxOf = (kind: VehicleKind, { gears }: RevvingEngine): Gearbox => ({
  gears: gears.map((share) => share * VEHICLE_TYPES[kind].topSpeed),
  idle: 0.22,
});
