import * as THREE from 'three';
import { MINUTES_PER_DAY, wrapDay } from '../../game/timeOfDay';
import { PALETTE } from './palette';

type Phase = keyof typeof PALETTE.sky;

/** How bright the sky's lights are in each phase: the sky's own, the sun's (the moon's, at night), and reflections. */
const BRIGHTNESS: Record<Phase, { skyLight: number; sunLight: number; reflections: number }> = {
  day: { skyLight: 1.3, sunLight: 2.6, reflections: 0.6 },
  sunset: { skyLight: 1.1, sunLight: 2.4, reflections: 0.6 },
  dawn: { skyLight: 1, sunLight: 2, reflections: 0.55 },
  night: { skyLight: 0.55, sunLight: 0.6, reflections: 0.35 },
};

/**
 * The sky's turns through the day, hour by hour, and what it looks like in between them: day 07–18, the sunset at its
 * fullest at 19:30, night 21–05, the dawn at its fullest at 06:00.
 */
const TURNS: { hour: number; phase: Phase }[] = [
  { hour: 0, phase: 'night' },
  { hour: 5, phase: 'night' },
  { hour: 6, phase: 'dawn' },
  { hour: 7, phase: 'day' },
  { hour: 18, phase: 'day' },
  { hour: 19.5, phase: 'sunset' },
  { hour: 21, phase: 'night' },
  { hour: 24, phase: 'night' },
];

/** The sun is up from 06:00 to 20:00: it rises out of the ocean in the east (+X) and sets behind the City in the west. */
const SUN = { rises: 6, sets: 20, highest: 0.85, south: 0.35 };

/**
 * The City's lights (neon, street lamps, windows) come on through the sunset, 18:00 to 21:00, and go out through the
 * dawn, 05:00 to 07:00; by day they are left just this bright.
 */
export const CITY_LIGHTS = { on: [18, 21], off: [5, 7], byDay: 0.12 } as const;

export interface Daylight {
  skyTop: THREE.Color;
  skyMiddle: THREE.Color;
  skyLow: THREE.Color;
  horizon: THREE.Color;
  sun: THREE.Color;
  fog: THREE.Color;
  sunLight: THREE.Color;
  skyLight: THREE.Color;
  groundLight: THREE.Color;
  skyLightIntensity: number;
  sunLightIntensity: number;
  reflections: number;
  /** Where the sun is (below the horizon at night). */
  sunDirection: THREE.Vector3;
  /** Where the moon is: opposite the sun. */
  moonDirection: THREE.Vector3;
  /** How much the sun shows: 0 when it is down, 1 when it is up. */
  sunUp: number;
  /** How much the moon and stars show: 1 all night. */
  night: number;
  /** How bright the City's lights are, CITY_LIGHTS.byDay up to 1. */
  cityLights: number;
}

const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Where the sun is at `hour`. */
function sunDirection(hour: number, into: THREE.Vector3) {
  const angle = ((hour - SUN.rises) / (SUN.sets - SUN.rises)) * Math.PI;
  return into.set(Math.cos(angle), Math.sin(angle) * SUN.highest, Math.sin(angle) * SUN.south).normalize();
}

/** How bright the City's lights are at `hour`. */
export function cityLights(hour: number) {
  const on = Math.max(smooth(CITY_LIGHTS.on[0], CITY_LIGHTS.on[1], hour), 1 - smooth(CITY_LIGHTS.off[0], CITY_LIGHTS.off[1], hour));
  return CITY_LIGHTS.byDay + (1 - CITY_LIGHTS.byDay) * on;
}

const COLOURS = ['skyTop', 'skyMiddle', 'skyLow', 'horizon', 'sun', 'fog', 'sunLight', 'skyLight', 'groundLight'] as const;

/** A Daylight to fill again and again (so a frame makes no garbage). */
export function createDaylight(): Daylight {
  const colours = Object.fromEntries(COLOURS.map((name) => [name, new THREE.Color()])) as Record<(typeof COLOURS)[number], THREE.Color>;
  return {
    ...colours,
    skyLightIntensity: 0,
    sunLightIntensity: 0,
    reflections: 0,
    sunDirection: new THREE.Vector3(),
    moonDirection: new THREE.Vector3(),
    sunUp: 0,
    night: 0,
    cityLights: 0,
  };
}

const from = new THREE.Color();
const to = new THREE.Color();

/** Fills `daylight` with how the sky and the City look at the Time of Day `minutes`. */
export function daylightAt(minutes: number, daylight: Daylight): Daylight {
  const hour = (wrapDay(minutes) / MINUTES_PER_DAY) * 24;
  const next = TURNS.findIndex((turn) => turn.hour > hour);
  const after = TURNS[next]!;
  const before = TURNS[next - 1]!;
  const t = smooth(0, 1, (hour - before.hour) / (after.hour - before.hour));
  for (const name of COLOURS) {
    daylight[name].copy(from.set(PALETTE.sky[before.phase][name])).lerp(to.set(PALETTE.sky[after.phase][name]), t);
  }
  const blend = (key: keyof (typeof BRIGHTNESS)[Phase]) => BRIGHTNESS[before.phase][key] + (BRIGHTNESS[after.phase][key] - BRIGHTNESS[before.phase][key]) * t;
  daylight.skyLightIntensity = blend('skyLight');
  daylight.sunLightIntensity = blend('sunLight');
  daylight.reflections = blend('reflections');

  sunDirection(hour, daylight.sunDirection);
  daylight.moonDirection.copy(daylight.sunDirection).negate();
  daylight.moonDirection.y = Math.max(daylight.moonDirection.y, -0.2);
  daylight.moonDirection.normalize();
  daylight.sunUp = smooth(-0.04, 0.06, daylight.sunDirection.y);
  daylight.night = smooth(-0.02, -0.15, daylight.sunDirection.y);
  daylight.cityLights = cityLights(hour);
  return daylight;
}
