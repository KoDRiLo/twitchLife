import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { inArea } from './designs';
import { buildCity, tileKindAt } from './district';
import { createLapCounter, LAPS } from './laps';
import { alongTrack, BARRIER, besideTrack, GRID, onTrack, speedwayBuildingSolids, speedwayFootprint, trackPoint } from './speedway';

const city = buildCity(coralBay);
const speedway = city.speedway!;
const { track } = speedway;
const WATER = ['deep-water', 'shallow-water', 'rocks'];

const groundDistance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('The Speedway', () => {
  it('is on Flamingo Key: a track about a kilometre and a half round, closed on itself, all of its width ashore', () => {
    const key = city.districts.find(({ name }) => name === 'Flamingo Key')!;
    expect(inArea({ west: key.centre.x - key.width / 2, east: key.centre.x + key.width / 2, north: key.centre.z - key.depth / 2, south: key.centre.z + key.depth / 2 }, trackPoint(track, 0))).toBe(true);
    expect(track.length).toBeGreaterThan(1300);
    expect(track.length).toBeLessThan(1700);
    track.points.forEach((point, i) => {
      const next = track.points[(i + 1) % track.points.length]!;
      expect(groundDistance(point, next)).toBeLessThan(track.step * 1.05);
      // It never bends abruptly.
      expect(point.dx * next.dx + point.dz * next.dz).toBeGreaterThan(0.98);
      for (const left of [-track.width / 2, 0, track.width / 2]) {
        expect(WATER).not.toContain(tileKindAt(city, besideTrack(track, i * track.step, left)));
      }
    });
  });

  it('finds where on the track a point is, and leads back to it', () => {
    for (const [along, left] of [[3, 2], [400, -6], [track.length - 1, 5]] as const) {
      const at = onTrack(track, besideTrack(track, along, left));
      expect(Math.abs(alongTrack(track, along, at.along))).toBeLessThan(0.6);
      expect(at.left).toBeCloseTo(left, 0);
    }
  });

  it('has nothing solid on the track: the Barriers stand off it on both sides, and what goes over it is over 5 m up', () => {
    const half = track.width / 2;
    for (const side of [1, -1]) expect(speedway.barriers.filter((barrier) => Math.sign(onTrack(track, barrier).left) === side).length).toBeGreaterThan(100);
    for (const barrier of speedway.barriers) expect(Math.abs(onTrack(track, barrier).left)).toBeGreaterThan(half + 1.5);
    expect(speedway.barriers.some(({ tyres }) => tyres)).toBe(true);
    // Of the buildings only the two that go over it reach onto the track, and those high up; the slopes of the footbridge's stairs stand clear of it.
    const over = ['start-gantry', 'footbridge'];
    const inTheWay = speedway.buildings.flatMap((building) => {
      if (!over.includes(building.design)) return [speedwayFootprint(building)];
      return speedwayBuildingSolids(building).flatMap(({ box: { center: c, halfExtents: h }, rotation }) => (rotation || c.y - h.y > 5 ? [] : [{ west: c.x - h.x, east: c.x + h.x, north: c.z - h.z, south: c.z + h.z }]));
    });
    for (let along = 0; along < track.length; along += 3) {
      for (const left of [-half, -half / 2, 0, half / 2, half]) {
        expect(inTheWay.filter((area) => inArea(area, besideTrack(track, along, left))), `${along} m along`).toEqual([]);
      }
    }
    // The Barriers are too high to drive over.
    expect(BARRIER.height).toBeGreaterThan(0.8);
  });

  it('has a grid of six places behind the line, turn about left and right of the middle, on the straight', () => {
    expect(speedway.grid).toHaveLength(GRID.places);
    speedway.grid.forEach((box, i) => {
      expect(alongTrack(track, 0, box.along)).toBeCloseTo(-GRID.first - i * GRID.apart);
      expect(Math.sign(box.left)).toBe(i % 2 === 0 ? 1 : -1);
      expect(trackPoint(track, box.along).bend).toBe(0);
    });
  });

  it('has grandstands, a pit building, a gantry over the line, and none of its buildings through another', () => {
    const count = (design: string) => speedway.buildings.filter((each) => each.design === design).length;
    expect([count('grandstand'), count('pit-building'), count('start-gantry'), count('footbridge'), count('big-screen')]).toEqual([5, 1, 1, 1, 2]);
    const gantry = speedway.buildings.find(({ design }) => design === 'start-gantry')!;
    expect(Math.abs(alongTrack(track, 0, onTrack(track, gantry.centre).along))).toBeLessThan(8);
    // The ones over the track, or built to be walked under, by their solids; the others by the ground they take up.
    speedway.buildings.forEach((a, i) => {
      for (const b of speedway.buildings.slice(i + 1)) {
        const [p, q] = [speedwayFootprint(a), speedwayFootprint(b)];
        if (p.west >= q.east || q.west >= p.east || p.north >= q.south || q.north >= p.south) continue;
        for (const { box: s } of speedwayBuildingSolids(a)) {
          for (const { box: t } of speedwayBuildingSolids(b)) {
            const apart = (['x', 'y', 'z'] as const).some((axis) => Math.abs(s.center[axis] - t.center[axis]) >= s.halfExtents[axis] + t.halfExtents[axis] - 0.01);
            expect(apart, `${a.design} and ${b.design}`).toBe(true);
          }
        }
      }
    });
  });
});

describe('A lap', () => {
  /** Goes from `from` to `to` along the track (m) at 30 m/s, `left` of its middle; the laps it did. */
  const go = (counter: ReturnType<typeof createLapCounter>, clock: { now: number }, from: number, to: number, left = 0) => {
    const laps: number[] = [];
    const speed = 30 * Math.sign(to - from);
    for (let along = from; speed > 0 ? along < to : along > to; along += speed / 60) {
      clock.now += 1 / 60;
      const lap = counter.step(besideTrack(track, along, left), clock.now);
      if (lap) laps.push(lap.time);
    }
    return laps;
  };

  it('counts round the whole track, from line to line, and is timed', () => {
    const counter = createLapCounter(track);
    const laps = go(counter, { now: 0 }, -20, 2 * track.length + 10);
    expect(laps).toHaveLength(2);
    for (const lap of laps) expect(lap).toBeCloseTo(track.length / 30, 0);
    expect(counter.laps()).toBe(2);
    expect(counter.progress()).toBeGreaterThan(2 * track.length);
  });

  it('does not count when a part of the track is cut, until its Player goes back to where they left it; nor backwards', () => {
    const counter = createLapCounter(track);
    const clock = { now: 0 };
    const gate = track.length / LAPS.gates;
    go(counter, clock, -10, 2.5 * gate);
    // Over the infield, past two gates.
    expect(go(counter, clock, 4.5 * gate, track.length + 10)).toHaveLength(0);
    expect(counter.missed()).toBe(true);
    expect(counter.laps()).toBe(0);
    // Back to the first one missed, and on round.
    expect(go(counter, clock, 2.6 * gate, track.length + 10)).toHaveLength(1);
    expect(counter.missed()).toBe(false);

    const backwards = createLapCounter(track);
    expect(go(backwards, { now: 0 }, 10, -track.length - 10)).toHaveLength(0);
    expect(backwards.laps()).toBe(0);
  });
});
