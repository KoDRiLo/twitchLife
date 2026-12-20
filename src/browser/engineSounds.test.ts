import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { VEHICLE_TYPES, type VehicleKind } from '../game/vehicleTypes';
import { createRevs } from './engineRevs';
import { gearboxOf, REVVING_ENGINES } from './engineSounds';

const engines = Object.entries(REVVING_ENGINES) as [VehicleKind, NonNullable<(typeof REVVING_ENGINES)[VehicleKind]>][];

describe('the engines that rev through their gears', () => {
  it.each(engines)("the %s's has its recording", (_, { clip }) => {
    expect(existsSync(`public/sounds/${clip}.ogg`)).toBe(true);
  });

  it.each(engines)('the %s changes up through every gear on its way to its top speed, and is not quite flat out there', (kind, engine) => {
    const revsAt = createRevs(gearboxOf(kind, engine));
    const { topSpeed } = VEHICLE_TYPES[kind];
    let changes = 0;
    let last = 0;
    for (let i = 0; i <= 200; i++) {
      const { revs } = revsAt((topSpeed * i) / 200, i / 10);
      if (revs < last) changes++;
      last = revs;
    }
    expect(changes).toBe(engine.gears.length - 1);
    expect(last).toBeGreaterThan(0.85);
    expect(last).toBeLessThan(1);
  });
});
