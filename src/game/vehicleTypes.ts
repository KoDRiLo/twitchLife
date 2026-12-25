import type { Vec3 } from './geometry';

/**
 * Every kind of Vehicle in the City, one per model: most made with dust3D (tools/dust3d); the Player's own nineties
 * sedan, the ambulance, the police car, the SWAT's armoured van and the army's jeep, truck and Tank with Forma (tools/forma);
 * the yellow sports coupe in Blender (tools/blender/coupe-sports.py). The renderer draws them. Their sizes come from the
 * models, all at one toy scale; how each drives (weight, pace) is set here.
 */
export type VehicleKind =
  | 'ambulance'
  | 'army-jeep'
  | 'army-truck'
  | 'coupe-sports'
  | 'delivery'
  | 'delivery-flat'
  | 'firetruck'
  | 'garbage-truck'
  | 'hatchback-sports'
  | 'kart'
  | 'police'
  | 'race'
  | 'race-future'
  | 'race-gt'
  | 'sedan'
  | 'sedan-classic'
  | 'sedan-sports'
  | 'suv'
  | 'suv-luxury'
  | 'swat-van'
  | 'tank'
  | 'taxi'
  | 'tractor'
  | 'tractor-police'
  | 'tractor-shovel'
  | 'truck'
  | 'truck-flat'
  | 'van';

interface WheelMeasure {
  /** The left wheel's centre (the right one mirrors it) and radius. */
  x: number;
  y: number;
  z: number;
  radius: number;
}

/**
 * Each model as measured at its own (toy) scale by tools/measure_vehicles.py: Y up, nose towards +Z, standing on y = 0;
 * its body's extent (without the wheels) and its front and back wheels.
 */
const MODELS: Record<
  VehicleKind,
  {
    body: { width: number; bottom: number; top: number; back: number; front: number };
    front: WheelMeasure;
    back: WheelMeasure;
  }
> = {
  ambulance: {
    body: { width: 1.617, bottom: 0.225, top: 1.664, back: -1.737, front: 1.645 },
    front: { x: 0.606, y: 0.225, z: 1.033, radius: 0.225 },
    back: { x: 0.606, y: 0.225, z: -0.866, radius: 0.225 },
  },
  'coupe-sports': {
    body: { width: 1.43, bottom: 0.121, top: 0.707, back: -1.348, front: 1.315 },
    front: { x: 0.578, y: 0.2, z: 0.789, radius: 0.2 },
    back: { x: 0.592, y: 0.2, z: -0.789, radius: 0.2 },
  },
  delivery: {
    body: { width: 1.632, bottom: 0.231, top: 1.658, back: -1.636, front: 1.666 },
    front: { x: 0.614, y: 0.267, z: 1.081, radius: 0.267 },
    back: { x: 0.614, y: 0.267, z: -0.947, radius: 0.267 },
  },
  'delivery-flat': {
    body: { width: 1.603, bottom: 0.267, top: 1.299, back: -1.682, front: 1.661 },
    front: { x: 0.599, y: 0.261, z: 0.996, radius: 0.261 },
    back: { x: 0.599, y: 0.261, z: -0.947, radius: 0.261 },
  },
  firetruck: {
    body: { width: 1.704, bottom: 0.255, top: 1.769, back: -1.779, front: 1.794 },
    front: { x: 0.635, y: 0.279, z: 1.105, radius: 0.279 },
    back: { x: 0.635, y: 0.279, z: -0.911, radius: 0.279 },
  },
  'garbage-truck': {
    body: { width: 1.646, bottom: 0.273, top: 1.554, back: -1.815, front: 1.751 },
    front: { x: 0.621, y: 0.279, z: 1.123, radius: 0.279 },
    back: { x: 0.621, y: 0.279, z: -0.808, radius: 0.279 },
  },
  'hatchback-sports': {
    body: { width: 1.458, bottom: 0.121, top: 0.859, back: -1.293, front: 1.281 },
    front: { x: 0.56, y: 0.197, z: 0.747, radius: 0.197 },
    back: { x: 0.56, y: 0.197, z: -0.741, radius: 0.197 },
  },
  kart: {
    body: { width: 0.971, bottom: 0.091, top: 0.608, back: -0.754, front: 0.673 },
    front: { x: 0.432, y: 0.122, z: 0.398, radius: 0.122 },
    back: { x: 0.465, y: 0.147, z: -0.559, radius: 0.147 },
  },
  police: {
    body: { width: 1.502, bottom: 0.194, top: 1.038, back: -1.571, front: 1.627 },
    front: { x: 0.563, y: 0.206, z: 0.88, radius: 0.206 },
    back: { x: 0.563, y: 0.206, z: -0.85, radius: 0.206 },
  },
  race: {
    body: { width: 1.316, bottom: 0.097, top: 0.748, back: -1.311, front: 1.421 },
    front: { x: 0.549, y: 0.206, z: 0.741, radius: 0.206 },
    back: { x: 0.542, y: 0.219, z: -0.801, radius: 0.219 },
  },
  'race-future': {
    body: { width: 1.357, bottom: 0.103, top: 0.741, back: -1.348, front: 1.396 },
    front: { x: 0.556, y: 0.213, z: 0.753, radius: 0.213 },
    back: { x: 0.556, y: 0.213, z: -0.729, radius: 0.213 },
  },
  'race-gt': {
    body: { width: 1.422, bottom: 0.086, top: 0.856, back: -1.412, front: 1.45 },
    front: { x: 0.592, y: 0.206, z: 0.832, radius: 0.206 },
    back: { x: 0.592, y: 0.206, z: -0.783, radius: 0.206 },
  },
  sedan: {
    body: { width: 1.458, bottom: 0.121, top: 0.85, back: -1.318, front: 1.32 },
    front: { x: 0.556, y: 0.194, z: 0.783, radius: 0.194 },
    back: { x: 0.556, y: 0.194, z: -0.759, radius: 0.194 },
  },
  'sedan-classic': {
    body: { width: 1.372, bottom: 0.112, top: 0.85, back: -1.369, front: 1.361 },
    front: { x: 0.531, y: 0.188, z: 0.82, radius: 0.188 },
    back: { x: 0.531, y: 0.188, z: -0.771, radius: 0.188 },
  },
  'sedan-sports': {
    body: { width: 1.458, bottom: 0.103, top: 0.801, back: -1.378, front: 1.36 },
    front: { x: 0.567, y: 0.2, z: 0.808, radius: 0.2 },
    back: { x: 0.567, y: 0.2, z: -0.771, radius: 0.2 },
  },
  suv: {
    body: { width: 1.545, bottom: 0.146, top: 1.129, back: -1.275, front: 1.354 },
    front: { x: 0.614, y: 0.304, z: 0.844, radius: 0.304 },
    back: { x: 0.614, y: 0.304, z: -0.729, radius: 0.304 },
  },
  'suv-luxury': {
    body: { width: 1.617, bottom: 0.182, top: 1.123, back: -1.448, front: 1.451 },
    front: { x: 0.606, y: 0.243, z: 0.874, radius: 0.243 },
    back: { x: 0.606, y: 0.243, z: -0.85, radius: 0.243 },
  },
  // The army's: a 4x4 truck with a canvas-covered bed; and the Tank, its body from its belly to its turret's roof (its
  // tracks reach down to the ground below that), its wheels hidden in its tracks.
  'army-jeep': {
    body: { width: 1.56, bottom: 0.243, top: 1.198, back: -1.506, front: 1.527 },
    front: { x: 0.65, y: 0.285, z: 0.911, radius: 0.285 },
    back: { x: 0.65, y: 0.285, z: -0.911, radius: 0.285 },
  },
  'army-truck': {
    body: { width: 2.072, bottom: 0.348, top: 1.8, back: -1.992, front: 2.162 },
    front: { x: 0.708, y: 0.334, z: 1.366, radius: 0.334 },
    back: { x: 0.708, y: 0.334, z: -1.063, radius: 0.334 },
  },
  tank: {
    body: { width: 2.617, bottom: 0.273, top: 1.427, back: -2.143, front: 2.095 },
    front: { x: 1.011, y: 0.273, z: 1.457, radius: 0.273 },
    back: { x: 1.011, y: 0.273, z: -1.457, radius: 0.273 },
  },
  'swat-van': {
    body: { width: 1.733, bottom: 0.24, top: 1.566, back: -1.835, front: 1.888 },
    front: { x: 0.606, y: 0.273, z: 1.093, radius: 0.273 },
    back: { x: 0.606, y: 0.273, z: -1.093, radius: 0.273 },
  },
  taxi: {
    body: { width: 1.487, bottom: 0.14, top: 1.038, back: -1.451, front: 1.436 },
    front: { x: 0.578, y: 0.209, z: 0.862, radius: 0.209 },
    back: { x: 0.578, y: 0.209, z: -0.808, radius: 0.209 },
  },
  tractor: {
    body: { width: 1.415, bottom: 0.219, top: 1.53, back: -1.02, front: 1.014 },
    front: { x: 0.498, y: 0.267, z: 0.656, radius: 0.267 },
    back: { x: 0.527, y: 0.498, z: -0.498, radius: 0.498 },
  },
  'tractor-police': {
    body: { width: 1.415, bottom: 0.219, top: 1.621, back: -1.02, front: 1.114 },
    front: { x: 0.498, y: 0.267, z: 0.656, radius: 0.267 },
    back: { x: 0.527, y: 0.498, z: -0.498, radius: 0.498 },
  },
  'tractor-shovel': {
    body: { width: 1.444, bottom: 0.088, top: 1.53, back: -1.02, front: 1.551 },
    front: { x: 0.498, y: 0.267, z: 0.656, radius: 0.267 },
    back: { x: 0.527, y: 0.498, z: -0.498, radius: 0.498 },
  },
  truck: {
    body: { width: 1.502, bottom: 0.2, top: 1.205, back: -1.515, front: 1.486 },
    front: { x: 0.578, y: 0.249, z: 0.911, radius: 0.249 },
    back: { x: 0.578, y: 0.249, z: -0.838, radius: 0.249 },
  },
  'truck-flat': {
    body: { width: 1.473, bottom: 0.243, top: 1.26, back: -1.328, front: 1.344 },
    front: { x: 0.556, y: 0.206, z: 0.838, radius: 0.206 },
    back: { x: 0.556, y: 0.206, z: -0.789, radius: 0.206 },
  },
  van: {
    body: { width: 1.603, bottom: 0.134, top: 1.283, back: -1.417, front: 1.441 },
    front: { x: 0.585, y: 0.213, z: 0.899, radius: 0.213 },
    back: { x: 0.585, y: 0.213, z: -0.808, radius: 0.213 },
  },
};

/** From the models' scale to metres: a sedan is about 2 m wide and 4.2 m long. Height scales with the length. */
export const MODEL_SCALE: Vec3 = { x: 1.385, y: 1.647, z: 1.647 };

/** How a kind of Vehicle drives. */
interface Handling {
  /** kg */
  mass: number;
  /** m/s */
  topSpeed: number;
  /** Forward pull from a standstill (m/s²). */
  acceleration: number;
  /** How many times harder than the others it brakes; 1 if not given. */
  brakes?: number;
}

/**
 * How much faster every Vehicle is than the speeds below, which keep their kinds' proportions: a sedan tops out at 40 m/s,
 * the fastest (the futuristic racer) at 81; it pulls away that much harder too, so as not to take longer to get there.
 */
export const SPEED_SCALE = 60 / 43;

const SPORTS: Handling = { mass: 1000, topSpeed: 32, acceleration: 9 };
/** The racers: far faster than anything on the roads, with brakes to match. */
const RACING: Handling = { mass: 850, topSpeed: 55, acceleration: 15, brakes: 1.5 };
const CAR: Handling = { mass: 1200, topSpeed: 29, acceleration: 7.5 };
const SUV: Handling = { mass: 1700, topSpeed: 27, acceleration: 6.5 };
const VAN: Handling = { mass: 2200, topSpeed: 24, acceleration: 5.5 };
const TRUCK: Handling = { mass: 4000, topSpeed: 21, acceleration: 4.5 };
const TRACTOR: Handling = { mass: 2500, topSpeed: 12, acceleration: 4 };
const KART: Handling = { mass: 300, topSpeed: 24, acceleration: 10 };

const HANDLING: Record<VehicleKind, Handling> = {
  ambulance: { ...VAN, topSpeed: 27 },
  'coupe-sports': { ...SPORTS, topSpeed: 35, acceleration: 10 },
  delivery: VAN,
  'delivery-flat': VAN,
  firetruck: TRUCK,
  'garbage-truck': { ...TRUCK, topSpeed: 18 },
  'hatchback-sports': SPORTS,
  kart: KART,
  police: { ...CAR, topSpeed: 34, acceleration: 8.5 },
  race: RACING,
  'race-future': { ...RACING, topSpeed: 58 },
  // The Speedway's own: a little heavier and slower than the open-wheeled racers.
  'race-gt': { mass: 1100, topSpeed: 52, acceleration: 14, brakes: 1.5 },
  sedan: CAR,
  'sedan-classic': CAR,
  'sedan-sports': SPORTS,
  suv: SUV,
  'suv-luxury': { ...SUV, topSpeed: 30 },
  // Armoured: heavier than a van, but quick enough to keep up with a chase.
  'swat-van': { mass: 3500, topSpeed: 27, acceleration: 6 },
  // Heavier than a civilian jeep, and slower to pull away.
  'army-jeep': { ...SUV, mass: 2400, acceleration: 6 },
  'army-truck': { ...TRUCK, mass: 6000 },
  // Very heavy: it shoves cars aside; slow (15 m/s at most).
  tank: { mass: 20000, topSpeed: 11, acceleration: 3 },
  taxi: CAR,
  tractor: TRACTOR,
  'tractor-police': TRACTOR,
  'tractor-shovel': { ...TRACTOR, mass: 3500, topSpeed: 10 },
  truck: VAN,
  'truck-flat': VAN,
  van: VAN,
};

export const VEHICLE_KINDS = Object.keys(MODELS) as VehicleKind[];

/** How far the suspension reaches at rest (m), and how much a parked Vehicle's weight compresses it. */
const SUSPENSION_REST_LENGTH = 0.3;
export const SUSPENSION_STIFFNESS = 30;
const PARKED_COMPRESSION = 9.81 / (4 * SUSPENSION_STIFFNESS);

/** A kind of Vehicle in metres, relative to its chassis' centre; it faces -Z when its heading is 0. */
export interface VehicleType extends Handling {
  kind: VehicleKind;
  /** How much wearing down it takes (its Health, see GLOSSARY.md); Infinity for the Tank, which nothing wears down. */
  health: number;
  /** The chassis: a box round the body. */
  halfWidth: number;
  halfHeight: number;
  halfLength: number;
  /** The chassis' centre above the ground, parked. */
  rideHeight: number;
  /** Where each wheel's suspension starts (above where the wheel's centre rests), its radius; front wheels steer. */
  wheels: { x: number; y: number; z: number; radius: number; front: boolean }[];
  suspensionRestLength: number;
  /** Where the model's own origin (between its wheels, on the ground) sits relative to the chassis' centre. */
  modelOrigin: Vec3;
  /** How its Horn sounds: high (a car's) or low (a big Vehicle's). */
  horn: HornTone;
  /** It has Beacons (flashing lights and a Siren) its driver can switch on and off. */
  beacons: boolean;
  /** How its Siren sounds, if it has Beacons: a slow wail (an ambulance's) or a quick yelp (a police car's). */
  siren: SirenTone;
}

/** The two sounds of a Siren: a slow wail, or a quick yelp. */
export type SirenTone = 'wail' | 'yelp';

/** The two sounds of a Horn: a car's, higher; a truck's, van's or tractor's, lower. */
export type HornTone = 'high' | 'low';
/** The big Vehicles, whose Horns sound low; every other kind's sounds high. */
const LOW_HORNS: readonly VehicleKind[] = [
  'truck',
  'garbage-truck',
  'delivery',
  'delivery-flat',
  'firetruck',
  'ambulance',
  'swat-van',
  'army-truck',
  'tank',
  'tractor',
  'tractor-police',
  'tractor-shovel',
];

/**
 * A Vehicle's Health: a car's; a van's or a truck's (the SWAT's van and the army's truck too) twice as much; the Tank's
 * none to wear down.
 */
export const VEHICLE_HEALTHS = { car: 100, big: 200 };
const BIG: readonly VehicleKind[] = [
  'ambulance',
  'delivery',
  'delivery-flat',
  'firetruck',
  'garbage-truck',
  'truck',
  'truck-flat',
  'van',
  'swat-van',
  'army-truck',
];

/** The kinds with Beacons, each with its Siren: their models have lights to flash (materials beacon-red, beacon-blue). */
const WITH_BEACONS: Partial<Record<VehicleKind, SirenTone>> = { ambulance: 'wail', police: 'yelp', 'swat-van': 'yelp' };

function vehicleTypeOf(kind: VehicleKind): VehicleType {
  const { body, front, back } = MODELS[kind];
  const s = MODEL_SCALE;
  const bottom = body.bottom * s.y;
  const top = body.top * s.y;
  const rideHeight = (bottom + top) / 2;
  /** The body's middle along its length, at the model's scale (the nose is at +Z there). */
  const middle = (body.back + body.front) / 2;
  // Turned round: the model's nose (+Z) becomes the Vehicle's front (-Z).
  const wheel = (measure: WheelMeasure, isFront: boolean) =>
    [1, -1].map((side) => ({
      x: side * measure.x * s.x,
      y: measure.y * s.y - rideHeight + SUSPENSION_REST_LENGTH - PARKED_COMPRESSION,
      z: -(measure.z - middle) * s.z,
      radius: measure.radius * s.y,
      front: isFront,
    }));
  return {
    kind,
    health: kind === 'tank' ? Infinity : BIG.includes(kind) ? VEHICLE_HEALTHS.big : VEHICLE_HEALTHS.car,
    ...HANDLING[kind],
    topSpeed: HANDLING[kind].topSpeed * SPEED_SCALE,
    acceleration: HANDLING[kind].acceleration * SPEED_SCALE,
    halfWidth: (body.width / 2) * s.x,
    halfHeight: (top - bottom) / 2,
    halfLength: ((body.front - body.back) / 2) * s.z,
    rideHeight,
    wheels: [...wheel(front, true), ...wheel(back, false)],
    suspensionRestLength: SUSPENSION_REST_LENGTH,
    modelOrigin: { x: 0, y: -rideHeight, z: middle * s.z },
    horn: LOW_HORNS.includes(kind) ? 'low' : 'high',
    beacons: kind in WITH_BEACONS,
    siren: WITH_BEACONS[kind] ?? 'wail',
  };
}

export const VEHICLE_TYPES = Object.fromEntries(VEHICLE_KINDS.map((kind) => [kind, vehicleTypeOf(kind)])) as Record<
  VehicleKind,
  VehicleType
>;
