import { describe, expect, it } from 'vitest';
import { createRevs } from './engineRevs';

const GEARBOX = { gears: [10, 20, 40], idle: 0.2 };

/** Drives at each of `speeds`, a tenth of a second apart. */
const drive = (speeds: number[]) => {
  const follow = createRevs(GEARBOX);
  return speeds.map((speed, i) => follow(speed, i / 10));
};

describe('an engine revving', () => {
  it('idles at a standstill, not pulling', () => {
    expect(drive([0, 0, 0]).at(-1)).toEqual({ revs: 0.2, pulling: false });
  });

  it('revs up through a gear and drops as it changes up', () => {
    const [low, high, changed] = drive([5, 9.5, 10.5]).map(({ revs }) => revs) as [number, number, number];
    expect(high).toBeGreaterThan(low);
    expect(changed).toBeLessThan(high);
  });

  it('does not hunt between two gears at a steady speed near the change', () => {
    const revs = drive([9.8, 9.5, 9.8, 9.5, 9.8]).map((moment) => moment.revs);
    expect(Math.max(...revs)).toBeLessThan(0.6);
  });

  it('is back in its lowest gear once it has stopped', () => {
    expect(drive([39, 0, 5]).at(-1)!.revs).toBe(0.5);
  });

  it('pulls while it gets faster or holds its speed, not while it slows down', () => {
    expect(drive([5, 6]).at(-1)!.pulling).toBe(true);
    expect(drive([15, 15]).at(-1)!.pulling).toBe(true);
    expect(drive([15, 14]).at(-1)!.pulling).toBe(false);
  });

  it('never revs past its highest, and revs in reverse too', () => {
    expect(drive([60]).at(-1)!.revs).toBe(1);
    expect(drive([-5]).at(-1)!.revs).toBe(0.5);
  });
});
