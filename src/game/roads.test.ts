import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, buildDistrict, tileKindAt, vehicleParkings, type CityLayout, type GroundPoint } from './district';
import { coralHeights } from './districts/coralHeights';
import { oceanStrip } from './districts/oceanStrip';
import { palmGrove } from './districts/palmGrove';
import { pelicanDocks } from './districts/pelicanDocks';
import { sunsetHills } from './districts/sunsetHills';
import { buildRoadGraph, nearestLane, pointAlong, ROADS, type RoadGraph } from './roads';

const city = buildCity(coralBay);
const graph = buildRoadGraph(city);
const roadLanes = graph.lanes.filter((lane) => lane.junction === undefined);

const districtNamed = (layout: CityLayout, name: string) => layout.districts.find((d) => d.name === name)!;
const inDistrict = (layout: CityLayout, name: string, { x, z }: GroundPoint) => {
  const d = districtNamed(layout, name);
  return Math.abs(x - d.centre.x) < d.width / 2 && Math.abs(z - d.centre.z) < d.depth / 2;
};

/** The lanes reachable from `start` (following `next`), or reaching it (`backwards`). */
function reachable(g: RoadGraph, start: number, backwards = false) {
  const before = g.lanes.map(() => [] as number[]);
  for (const lane of g.lanes) for (const next of lane.next) before[next]!.push(lane.id);
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length > 0) {
    const at = queue.pop()!;
    for (const next of backwards ? before[at]! : g.lanes[at]!.next) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

/** Points every few metres along every road lane. */
const samples = (g: RoadGraph, every = 2) =>
  g.lanes
    .filter((lane) => lane.junction === undefined)
    .flatMap((lane) => Array.from({ length: Math.floor(lane.length / every) + 1 }, (_, i) => ({ lane, ...pointAlong(lane, i * every) })));

describe('the road graph', () => {
  it('is built for every District on its own and for the City', () => {
    // Ocean Strip can stand alone (the Player starts there); the others only in the City.
    expect(buildRoadGraph(buildDistrict(oceanStrip)).lanes.length).toBeGreaterThan(0);
    for (const definition of [oceanStrip, coralHeights, palmGrove, pelicanDocks, sunsetHills]) {
      expect(samples(graph, 10).some(({ point }) => inDistrict(city, definition.name, point)), definition.name).toBe(true);
    }
    expect(roadLanes.length).toBeGreaterThan(100);
  });

  it('takes Traffic from any lane to any other', () => {
    expect(reachable(graph, 0).size).toBe(graph.lanes.length);
    expect(reachable(graph, 0, true).size).toBe(graph.lanes.length);
  });

  it('crosses the Bridge both ways, joining Ocean Strip to Coral Heights', () => {
    const onBridge = roadLanes.filter((lane) => lane.points.every((point) => tileKindAt(city, point) === 'bridge-road'));
    const headings = new Set(onBridge.map((lane) => Math.sign(lane.points[1]!.z - lane.points[0]!.z)));
    expect(headings).toEqual(new Set([-1, 1]));
    const strip = roadLanes.find((lane) => inDistrict(city, 'Ocean Strip', lane.points[0]!) && !onBridge.includes(lane))!;
    const heights = roadLanes.find((lane) => inDistrict(city, 'Coral Heights', lane.points[0]!) && !onBridge.includes(lane))!;
    expect(reachable(graph, strip.id).has(heights.id)).toBe(true);
    expect(reachable(graph, heights.id).has(strip.id)).toBe(true);
  });

  it('goes through every Checkpoint into the docks, both ways', () => {
    expect(city.checkpoints.length).toBeGreaterThan(0);
    const strip = roadLanes.find((lane) => inDistrict(city, 'Ocean Strip', lane.points[0]!))!;
    for (const checkpoint of city.checkpoints) {
      // The road's lanes just inside the fence, through the opening.
      const inside = roadLanes.filter((lane) => lane.points.every((p) => p.z > checkpoint.z && p.x > checkpoint.west && p.x < checkpoint.east));
      expect(new Set(inside.map((lane) => Math.sign(lane.points[1]!.z - lane.points[0]!.z)))).toEqual(new Set([-1, 1]));
      for (const lane of inside) {
        expect(reachable(graph, strip.id).has(lane.id)).toBe(true);
        expect(reachable(graph, lane.id).has(strip.id)).toBe(true);
      }
    }
  });

  it('keeps off car parks and Hospital grounds', () => {
    for (const lane of graph.lanes) {
      for (const point of lane.points) {
        expect(tileKindAt(city, point)).not.toBe('parking-lot');
        expect(city.grounds.some((g) => point.x > g.west && point.x < g.east && point.z > g.north && point.z < g.south)).toBe(false);
      }
    }
    for (const garage of city.parkingGarages) {
      for (const lane of graph.lanes) {
        for (const { x, z } of lane.points) expect(x > garage.west && x < garage.east && z > garage.north && z < garage.south).toBe(false);
      }
    }
  });

  it('keeps each lane to the right half of its road', () => {
    for (const { point, direction } of samples(graph)) {
      const right = { x: -direction.z, z: direction.x };
      const at = (k: number) => tileKindAt(city, { x: point.x + right.x * k, z: point.z + right.z * k }) ?? 'outside';
      // The road's middle is left of the lane, its kerb right of it, as far off as the lane is from the middle.
      expect(at(-ROADS.laneOffset + 0.1)).toMatch(/road/);
      expect(at(ROADS.laneOffset - 0.1)).toMatch(/road/);
      expect(at(ROADS.laneOffset + 0.1)).not.toMatch(/road/);
    }
  });

  it('lets Traffic go on, left or right at a crossroads, but not back', () => {
    const crossroads = graph.junctions.filter((junction) => junction.ways === 4);
    expect(crossroads.length).toBeGreaterThan(10);
    for (const junction of crossroads) {
      const ways = graph.lanes.filter((lane) => lane.junction === junction.id);
      const entries = new Set(ways.map((way) => `${way.points[0]!.x},${way.points[0]!.z}`));
      expect(entries.size).toBe(4);
      for (const entry of entries) {
        const turns = ways.filter((way) => `${way.points[0]!.x},${way.points[0]!.z}` === entry).map((way) => way.turn);
        expect(turns.sort()).toEqual(['left', 'right', 'straight']);
      }
      // Each way out leads onto a lane leaving the junction, never onto the lane of the road it came in on.
      for (const way of ways) {
        const exit = graph.lanes[way.next[0]!]!;
        const before = graph.lanes.find((lane) => lane.next.includes(way.id))!;
        const [a, b] = [before.points.at(-1)!, before.points[0]!];
        const [c, d] = [exit.points[0]!, exit.points.at(-1)!];
        const same = Math.abs((b.x - a.x) * (d.z - c.z) - (b.z - a.z) * (d.x - c.x)) < 1e-6 && Math.hypot(a.x - c.x, a.z - c.z) < 2 * ROADS.laneOffset + 0.1;
        expect(same).toBe(false);
      }
    }
  });

  it('marks crossing ways through a junction as in each other’s way', () => {
    const junction = graph.junctions.find((j) => j.ways === 4)!;
    const ways = graph.lanes.filter((lane) => lane.junction === junction.id);
    const straights = ways.filter((way) => way.turn === 'straight');
    // Two straight ways at right angles cross; two opposite ones do not.
    const dir = (lane: (typeof ways)[number]) => ({ x: lane.points[1]!.x - lane.points[0]!.x, z: lane.points[1]!.z - lane.points[0]!.z });
    const dot = (p: { x: number; z: number }, q: { x: number; z: number }) => p.x * q.x + p.z * q.z;
    const a = straights[0]!;
    const across = straights.find((b) => Math.abs(dot(dir(a), dir(b))) < 1e-6)!;
    const opposite = straights.find((b) => dot(dir(a), dir(b)) < 0)!;
    expect(a.conflicts).toContain(across.id);
    expect(a.conflicts).not.toContain(opposite.id);
  });

  it('has no Vehicle parked on it: Traffic’s way is clear', () => {
    for (const parking of vehicleParkings(city)) {
      // Off every lane by more than half a road's lane and a Vehicle's width.
      expect(nearestLane(graph, parking.position)!.distance, parking.name).toBeGreaterThan(ROADS.laneOffset + 1.5);
    }
  });

  it('finds the nearest lane to a point on a road, running its way', () => {
    const lane = roadLanes[Math.floor(roadLanes.length / 2)]!;
    const { point, direction } = pointAlong(lane, lane.length / 2);
    const near = nearestLane(graph, { x: point.x + direction.x * 0.5, z: point.z + direction.z * 0.5 })!;
    expect(near.lane).toBe(lane.id);
    expect(near.distance).toBeLessThan(0.01);
    expect(near.heading).toBeCloseTo(Math.atan2(-direction.x, -direction.z));
  });
});
