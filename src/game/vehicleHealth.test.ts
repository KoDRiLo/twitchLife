import { describe, expect, it } from 'vitest';
import { STEP_SECONDS } from './model';
import { createVehicleHealth, crashWear, VEHICLE_HEALTH, type HealthChange } from './vehicleHealth';
import { VEHICLE_HEALTHS, VEHICLE_TYPES } from './vehicleTypes';

const level = { flipped: false, sunk: false };

/** Steps `health` for `seconds` as the Vehicle is (`state`): what became of it, step by step, with when (s). */
function run(health: ReturnType<typeof createVehicleHealth>, seconds: number, state = level) {
  const changes: { change: HealthChange; at: number }[] = [];
  for (let step = 1; step <= Math.round(seconds / STEP_SECONDS); step++) {
    const change = health.step(state);
    if (change) changes.push({ change, at: step * STEP_SECONDS });
  }
  return changes;
}

describe("A Vehicle's Health", () => {
  it('a car has 100; a van or a truck, the SWAT van and the army truck twice that; the Tank none to wear down', () => {
    expect(VEHICLE_HEALTHS).toEqual({ car: 100, big: 200 });
    expect(VEHICLE_TYPES.sedan.health).toBe(100);
    expect(VEHICLE_TYPES.police.health).toBe(100);
    expect(VEHICLE_TYPES.van.health).toBe(200);
    expect(VEHICLE_TYPES['swat-van'].health).toBe(200);
    expect(VEHICLE_TYPES['army-truck'].health).toBe(200);
    expect(VEHICLE_TYPES['garbage-truck'].health).toBe(200);
    expect(VEHICLE_TYPES.tank.health).toBe(Infinity);
  });

  it('Smoking white from half of it, black from a quarter, Burning at none, and blowing up 5 s later a Wreck', () => {
    const health = createVehicleHealth(100);
    expect(health.condition()).toBe('whole');
    health.wear(49, false);
    expect(health.condition()).toBe('whole');
    health.wear(1, false);
    expect(health.condition()).toBe('smoking');
    health.wear(25, false);
    expect(health.condition()).toBe('smoking-black');
    expect(health.left()).toBeCloseTo(0.25);
    expect(run(health, 1)).toEqual([]);
    health.wear(40, true);
    expect(health.left()).toBe(0);
    const changes = run(health, 6);
    expect(changes.map(({ change }) => change)).toEqual(['caught-fire', 'blew-up']);
    expect(changes[1]!.at - changes[0]!.at).toBeCloseTo(VEHICLE_HEALTH.burning, 1);
    expect(health.condition()).toBe('wreck');
    expect(health.byPlayer()).toBe(true);
  });

  it('Burning, nothing more wears it down, nor changes who set it Burning', () => {
    const health = createVehicleHealth(100);
    health.wear(Infinity, true);
    run(health, 0.5);
    expect(health.condition()).toBe('burning');
    health.wear(30, false);
    expect(health.byPlayer()).toBe(true);
  });

  it('who harmed it last set it Burning', () => {
    const health = createVehicleHealth(100);
    health.wear(60, true);
    health.wear(60, false);
    run(health, 0.5);
    expect(health.byPlayer()).toBe(false);
  });

  it('on its side or roof 5 s it is Burning, whatever its Health; righted sooner, it is not', () => {
    const health = createVehicleHealth(100);
    expect(run(health, 4.9, { flipped: true, sunk: false })).toEqual([]);
    expect(run(health, 1, level)).toEqual([]);
    expect(run(health, 4.9, { flipped: true, sunk: false })).toEqual([]);
    const changes = run(health, 0.2, { flipped: true, sunk: false });
    expect(changes.map(({ change }) => change)).toEqual(['caught-fire']);
    expect(health.left()).toBe(1);
    expect(health.condition()).toBe('burning');
    // Nobody harmed it: no one set it Burning.
    expect(health.byPlayer()).toBe(false);
  });

  it('Burning in deep water, its fire goes out and it never blows up; worn to nothing there, it never catches fire', () => {
    const doused = createVehicleHealth(100);
    doused.wear(Infinity, true);
    run(doused, 1);
    expect(run(doused, 10, { flipped: false, sunk: true }).map(({ change }) => change)).toEqual(['went-out']);
    expect(doused.condition()).not.toBe('burning');
    expect(run(doused, 10)).toEqual([]);

    const sunk = createVehicleHealth(100);
    sunk.wear(Infinity, false);
    expect(run(sunk, 10, { flipped: true, sunk: true })).toEqual([]);
  });

  it("the Tank's: nothing wears it down, nor sets it Burning, on its roof or not", () => {
    const health = createVehicleHealth(Infinity);
    health.wear(Infinity, true);
    expect(run(health, 12, { flipped: true, sunk: false })).toEqual([]);
    expect(health.condition()).toBe('whole');
    expect(health.left()).toBe(1);
  });

  it('back whole at its Respawn', () => {
    const health = createVehicleHealth(100);
    health.wear(Infinity, true);
    run(health, 6);
    expect(health.condition()).toBe('wreck');
    health.restore();
    expect([health.condition(), health.left(), health.byPlayer()]).toEqual(['whole', 1, false]);
  });

  it('a crash wears it down from a speed change past 20 m/s, 2.4 of Health for each m/s', () => {
    expect(crashWear(20)).toBe(0);
    expect(crashWear(10)).toBe(0);
    expect(crashWear(35)).toBeCloseTo(36);
  });
});
