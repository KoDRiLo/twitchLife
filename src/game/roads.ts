import { inArea } from './militaryBase';
import type { CityLayout, DistrictLayout, GroundPoint, WorldLayout } from './district';

/**
 * Where Traffic drives (m): a road is two tiles wide, one lane each way, and a lane's middle is `laneOffset` right of
 * the road's middle. A road's lane stops `junctionReach` short of the middle of a junction (or a corner) and goes on
 * through it along a curve: turning right, tightly (`rightTurnRadius`), so as to keep clear of the block's corner;
 * turning left, wide. At a dead end it turns back on a curve `deadEndReach` beyond its last middle point. Ways
 * through a junction that cross, or come within `apart` of each other, get in each other's way.
 */
export const ROADS = { laneOffset: 3, junctionReach: 9, deadEndReach: 4, rightTurnRadius: 4.5, curvePoints: 8, apart: 3 };

/** Which way a way through a junction goes: on, left, right, or back the way it came (only at a dead end). */
export type Turn = 'straight' | 'left' | 'right' | 'back';

/** One lane Traffic drives along, one way: either along a road, or through a junction from one road's lane to another's. */
export interface RoadLane {
  id: number;
  /** Its middle line, from where it starts to where it ends, the way it is driven. */
  points: GroundPoint[];
  length: number;
  /** The lanes that go on from its end: the ways through the junction ahead, or the road's lane after one. */
  next: number[];
  /** On a way through a junction: the junction, which way it turns, and the ways through it that cross or join it. */
  junction?: number;
  turn?: Turn;
  conflicts: number[];
  /** On a Military Base, inside its fence, or leading in at its gate: the City's Traffic keeps off it. */
  restricted?: true;
}

/** Where roads meet (three or four ways), turn a corner, or end. */
export interface RoadJunction {
  id: number;
  position: GroundPoint;
  /** How many roads lead into it: 1 at a dead end, 2 at a corner. */
  ways: number;
}

export interface RoadGraph {
  lanes: RoadLane[];
  junctions: RoadJunction[];
}

/** Where on a lane a point is nearest: how far along it, how far off it, and which way the lane runs there (rad, 0 north). */
export interface LanePoint {
  lane: number;
  along: number;
  distance: number;
  heading: number;
  point: GroundPoint;
}

/** The Districts of a layout: the City's, or the one District a layout on its own is. */
const districtsOf = (layout: WorldLayout): DistrictLayout[] =>
  'districts' in layout ? (layout as CityLayout).districts : 'grid' in layout ? [layout as DistrictLayout] : [];

const key = (row: number, col: number) => `${row},${col}`;
const sub = (a: GroundPoint, b: GroundPoint) => ({ x: a.x - b.x, z: a.z - b.z });
const add = (a: GroundPoint, b: GroundPoint, k = 1) => ({ x: a.x + b.x * k, z: a.z + b.z * k });
const lengthOf = (v: GroundPoint) => Math.hypot(v.x, v.z);
const unitOf = (v: GroundPoint) => {
  const l = lengthOf(v) || 1;
  return { x: v.x / l, z: v.z / l };
};
/** Right of a heading, on the ground (north is -z, east +x). */
const rightOf = (d: GroundPoint) => ({ x: -d.z, z: d.x });
/** The heading of a direction (rad; 0 faces -z, north, and positive turns left), as the Vehicles' headings are. */
export const headingOf = (d: GroundPoint) => Math.atan2(-d.x, -d.z);

const polylineLength = (points: GroundPoint[]) =>
  points.slice(1).reduce((sum, point, i) => sum + lengthOf(sub(point, points[i]!)), 0);

/** Whether segments ab and cd cross (touching at an end does not count). */
function segmentsCross(a: GroundPoint, b: GroundPoint, c: GroundPoint, d: GroundPoint) {
  const side = (p: GroundPoint, q: GroundPoint, r: GroundPoint) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);
  const d1 = side(c, d, a);
  const d2 = side(c, d, b);
  const d3 = side(a, b, c);
  const d4 = side(a, b, d);
  const EPS = 1e-6;
  return ((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) && ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS));
}

const polylinesCross = (a: GroundPoint[], b: GroundPoint[]) =>
  a.slice(1).some((p, i) => b.slice(1).some((q, j) => segmentsCross(a[i]!, p, b[j]!, q)));

/** Points along `points` no further apart than `step`. */
function densify(points: GroundPoint[], step: number): GroundPoint[] {
  const dense: GroundPoint[] = [points[0]!];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    const n = Math.max(1, Math.ceil(lengthOf(sub(b, a)) / step));
    for (let k = 1; k <= n; k++) dense.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n });
  }
  return dense;
}

/** Whether two ways come within `apart` of each other anywhere: two Vehicles on them could meet. */
const polylinesNear = (a: GroundPoint[], b: GroundPoint[], apart: number) => {
  const [da, db] = [densify(a, 0.5), densify(b, 0.5)];
  return da.some((p) => db.some((q) => lengthOf(sub(p, q)) < apart));
};

/** A cubic curve from `p` (leaving along `d1`) to `q` (arriving along `d2`), its handles `h1` and `h2` long. */
function curve(p: GroundPoint, d1: GroundPoint, q: GroundPoint, d2: GroundPoint, h1: number, h2: number): GroundPoint[] {
  const c1 = add(p, d1, h1);
  const c2 = add(q, d2, -h2);
  const points: GroundPoint[] = [];
  for (let i = 0; i <= ROADS.curvePoints; i++) {
    const t = i / ROADS.curvePoints;
    const u = 1 - t;
    points.push({
      x: u * u * u * p.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * q.x,
      z: u * u * u * p.z + 3 * u * u * t * c1.z + 3 * u * t * t * c2.z + t * t * t * q.z,
    });
  }
  return points;
}

/**
 * A turn from `p` (heading `d1`) to `q` (heading `d2`, square to it): straight on to where the two lines meet, round
 * a curve `radius` from it each way, and straight on to `q`.
 */
function corner(p: GroundPoint, d1: GroundPoint, q: GroundPoint, d2: GroundPoint, radius: number): GroundPoint[] {
  // Where the lines meet: p + d1·t, with t how far along d1 q lies.
  const t = (q.x - p.x) * d1.x + (q.z - p.z) * d1.z;
  const meet = add(p, d1, t);
  const r = Math.max(0.5, Math.min(radius, t, lengthOf(sub(q, meet))));
  const [a, b] = [add(meet, d1, -r), add(meet, d2, r)];
  const points: GroundPoint[] = [p];
  for (let i = 0; i <= ROADS.curvePoints; i++) {
    const k = i / ROADS.curvePoints;
    const u = 1 - k;
    points.push({ x: u * u * a.x + 2 * u * k * meet.x + k * k * b.x, z: u * u * a.z + 2 * u * k * meet.z + k * k * b.z });
  }
  points.push(q);
  // No two points the same: drop the straight ends where the curve takes up the whole way.
  return points.filter((point, i) => i === 0 || lengthOf(sub(point, points[i - 1]!)) > 1e-6);
}

/**
 * The lanes Traffic drives along, from the City's road tiles (roads and the Bridges' roadways), all of them joined into
 * one network: the middle of every road runs along the tile edges between its two tiles, and its lanes keep right of
 * it, through the Checkpoints into the docks too. Left out: the roads inside grounds closed in by a concrete fence (a
 * Hospital's drive); of what is left, only the biggest joined-up part is kept.
 */
export function buildRoadGraph(layout: WorldLayout): RoadGraph {
  const districts = districtsOf(layout);
  if (districts.length === 0) return { lanes: [], junctions: [] };
  const size = districts[0]!.grid.tileSize;
  if (districts.some(({ grid }) => grid.tileSize !== size)) throw new Error('roads: every District must have the same tile size');
  const west = Math.min(...districts.map(({ centre, width }) => centre.x - width / 2));
  const north = Math.min(...districts.map(({ centre, depth }) => centre.z - depth / 2));

  // Every road tile of the City, on one grid.
  const road = new Set<string>();
  for (const district of districts) {
    const col0 = Math.round((district.centre.x - district.width / 2 - west) / size);
    const row0 = Math.round((district.centre.z - district.depth / 2 - north) / size);
    district.grid.kinds.forEach((line, row) =>
      line.forEach((kind, col) => {
        if (kind === 'road' || kind === 'bridge-road') road.add(key(row0 + row, col0 + col));
      }),
    );
  }
  const isRoad = (row: number, col: number) => road.has(key(row, col));

  // The middle of the roads: every tile corner with road on all four tiles round it.
  const vertexAt = (row: number, col: number): GroundPoint => ({ x: west + col * size, z: north + row * size });
  // A middle point counts as in grounds if any of the four tiles round it is: so the end of a drive, coming out
  // through the fence onto the street, is left out with the rest of it.
  const inGrounds = ({ x, z }: GroundPoint) =>
    layout.grounds.some((g) => x + size / 2 > g.west && x - size / 2 < g.east && z + size / 2 > g.north && z - size / 2 < g.south);
  const vertices = new Map<string, { row: number; col: number; position: GroundPoint; links: string[] }>();
  for (const tile of road) {
    const [row, col] = tile.split(',').map(Number) as [number, number];
    // The corner at the tile's north-west and those round it share this tile; try all four.
    for (const [r, c] of [
      [row, col],
      [row + 1, col],
      [row, col + 1],
      [row + 1, col + 1],
    ] as const) {
      if (vertices.has(key(r, c))) continue;
      if (!(isRoad(r - 1, c - 1) && isRoad(r - 1, c) && isRoad(r, c - 1) && isRoad(r, c))) continue;
      const position = vertexAt(r, c);
      if (inGrounds(position)) continue;
      vertices.set(key(r, c), { row: r, col: c, position, links: [] });
    }
  }
  for (const [id, vertex] of vertices) {
    for (const [dr, dc] of [
      [0, 1],
      [1, 0],
    ] as const) {
      const other = vertices.get(key(vertex.row + dr, vertex.col + dc));
      if (!other) continue;
      vertex.links.push(key(other.row, other.col));
      other.links.push(id);
    }
  }

  // A stub of road just off a junction, all that is left of a drive cut off (into grounds), is no road to drive.
  for (const [id, vertex] of [...vertices]) {
    if (vertex.links.length !== 1) continue;
    const other = vertices.get(vertex.links[0]!)!;
    if (other.links.length < 3) continue;
    other.links = other.links.filter((link) => link !== id);
    vertices.delete(id);
  }

  // Only the biggest joined-up part.
  const part = new Map<string, number>();
  const sizes: number[] = [];
  for (const id of vertices.keys()) {
    if (part.has(id)) continue;
    const index = sizes.length;
    const queue = [id];
    part.set(id, index);
    let count = 0;
    while (queue.length > 0) {
      const at = queue.pop()!;
      count++;
      for (const next of vertices.get(at)!.links) {
        if (part.has(next)) continue;
        part.set(next, index);
        queue.push(next);
      }
    }
    sizes.push(count);
  }
  const biggest = sizes.indexOf(Math.max(...sizes));
  for (const [id] of vertices) if (part.get(id) !== biggest) vertices.delete(id);

  // Junctions: where a road ends, turns or meets others; between them roads run straight.
  const straight = (id: string) => {
    const { row, col, links } = vertices.get(id)!;
    if (links.length !== 2) return false;
    const [a, b] = links.map((link) => vertices.get(link)!);
    return (a!.row === row && b!.row === row) || (a!.col === col && b!.col === col);
  };
  const junctions: RoadJunction[] = [];
  const junctionOf = new Map<string, number>();
  for (const [id, vertex] of vertices) {
    if (straight(id)) continue;
    junctionOf.set(id, junctions.length);
    junctions.push({ id: junctions.length, position: vertex.position, ways: vertex.links.length });
  }

  // Roads: from one junction to the next, straight; each with a lane each way.
  interface Road {
    from: number;
    to: number;
  }
  const roads: Road[] = [];
  const seen = new Set<string>();
  for (const [id] of junctionOf) {
    for (const first of vertices.get(id)!.links) {
      if (seen.has(`${id}>${first}`)) continue;
      let previous = id;
      let at = first;
      while (!junctionOf.has(at)) {
        const next = vertices.get(at)!.links.find((link) => link !== previous)!;
        previous = at;
        at = next;
      }
      seen.add(`${id}>${first}`);
      seen.add(`${at}>${previous}`);
      roads.push({ from: junctionOf.get(id)!, to: junctionOf.get(at)! });
    }
  }

  const reach = (junction: RoadJunction) => (junction.ways === 1 ? 0 : ROADS.junctionReach);
  const lanes: RoadLane[] = [];
  /** The road lanes into and out of each junction, with the way each runs. */
  const into = junctions.map(() => [] as { lane: number; direction: GroundPoint }[]);
  const outOf = junctions.map(() => [] as { lane: number; direction: GroundPoint }[]);
  for (const { from, to } of roads) {
    for (const [a, b] of [
      [junctions[from]!, junctions[to]!],
      [junctions[to]!, junctions[from]!],
    ] as const) {
      const span = sub(b.position, a.position);
      const length = lengthOf(span);
      const direction = unitOf(span);
      const offset = rightOf(direction);
      // Junctions close together share the road between them.
      let [startCut, endCut] = [reach(a), reach(b)];
      const room = length - 1;
      if (startCut + endCut > room) [startCut, endCut] = [(startCut / (startCut + endCut)) * room, (endCut / (startCut + endCut)) * room];
      const start = add(add(a.position, direction, startCut), offset, ROADS.laneOffset);
      const end = add(add(b.position, direction, -endCut), offset, ROADS.laneOffset);
      const id = lanes.length;
      lanes.push({ id, points: [start, end], length: lengthOf(sub(end, start)), next: [], conflicts: [] });
      outOf[a.id]!.push({ lane: id, direction });
      into[b.id]!.push({ lane: id, direction });
    }
  }

  // Ways through each junction: from every lane into it to every lane out of it but back the way it came (unless that
  // is the only way, at a dead end).
  for (const junction of junctions) {
    const ways: number[] = [];
    for (const entry of into[junction.id]!) {
      const exits = outOf[junction.id]!.filter(({ direction }) => direction.x * entry.direction.x + direction.z * entry.direction.z > -0.99);
      const choices = exits.length > 0 ? exits : outOf[junction.id]!;
      for (const exit of choices) {
        const p = lanes[entry.lane]!.points.at(-1)!;
        const q = lanes[exit.lane]!.points[0]!;
        const d1 = entry.direction;
        const d2 = exit.direction;
        const dot = d1.x * d2.x + d1.z * d2.z;
        const crossing = d1.x * d2.z - d1.z * d2.x;
        // Turning left, the heading turns positive (anticlockwise seen from above, north -z): cross < 0 on this grid.
        const turn: Turn = dot > 0.99 ? 'straight' : dot < -0.99 ? 'back' : crossing < 0 ? 'left' : 'right';
        const points =
          turn === 'straight'
            ? [p, q]
            : turn === 'back'
              ? curve(p, d1, q, d2, ROADS.deadEndReach * 1.33, ROADS.deadEndReach * 1.33)
              : corner(p, d1, q, d2, turn === 'right' ? ROADS.rightTurnRadius : Infinity);
        const id = lanes.length;
        lanes.push({ id, points, length: polylineLength(points), next: [exit.lane], junction: junction.id, turn, conflicts: [] });
        lanes[entry.lane]!.next.push(id);
        ways.push(id);
      }
    }
    // Ways through it that cross, pass close by or end in the same lane get in each other's way; those from the same
    // lane do not.
    for (const a of ways) {
      for (const b of ways) {
        if (a >= b) continue;
        const [la, lb] = [lanes[a]!, lanes[b]!];
        const sameEntry = la.points[0]!.x === lb.points[0]!.x && la.points[0]!.z === lb.points[0]!.z;
        if (sameEntry) continue;
        if (la.next[0] === lb.next[0] || polylinesCross(la.points, lb.points) || polylinesNear(la.points, lb.points, ROADS.apart)) {
          la.conflicts.push(b);
          lb.conflicts.push(a);
        }
      }
    }
  }
  // Through a Military Base's gate, and inside.
  for (const lane of lanes) if (layout.militaryBases.some(({ area }) => lane.points.some((point) => inArea(area, point)))) lane.restricted = true;
  return { lanes, junctions };
}

/** The point on `lane` `distance` along it, and the way it runs there. */
export function pointAlong(lane: RoadLane, distance: number): { point: GroundPoint; direction: GroundPoint } {
  let left = Math.max(0, distance);
  for (let i = 1; i < lane.points.length; i++) {
    const a = lane.points[i - 1]!;
    const b = lane.points[i]!;
    const step = lengthOf(sub(b, a));
    if (left <= step || i === lane.points.length - 1) {
      const t = step > 0 ? Math.min(1, left / step) : 0;
      return { point: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, direction: unitOf(sub(b, a)) };
    }
    left -= step;
  }
  const only = lane.points[0]!;
  return { point: only, direction: { x: 0, z: -1 } };
}

/** Where on `lane` `point` is nearest. */
export function nearestOnLane(lane: RoadLane, point: GroundPoint): LanePoint {
  let best: LanePoint | undefined;
  let travelled = 0;
  for (let i = 1; i < lane.points.length; i++) {
    const a = lane.points[i - 1]!;
    const b = lane.points[i]!;
    const ab = sub(b, a);
    const step = lengthOf(ab);
    const t = step > 0 ? Math.max(0, Math.min(1, ((point.x - a.x) * ab.x + (point.z - a.z) * ab.z) / (step * step))) : 0;
    const on = { x: a.x + ab.x * t, z: a.z + ab.z * t };
    const distance = lengthOf(sub(point, on));
    if (!best || distance < best.distance) {
      best = { lane: lane.id, along: travelled + step * t, distance, heading: headingOf(ab), point: on };
    }
    travelled += step;
  }
  return best!;
}

/** The road lane (not a way through a junction) nearest `point`, if there are any lanes. */
export function nearestLane(graph: RoadGraph, point: GroundPoint): LanePoint | undefined {
  let best: LanePoint | undefined;
  for (const lane of graph.lanes) {
    if (lane.junction !== undefined) continue;
    const near = nearestOnLane(lane, point);
    if (!best || near.distance < best.distance) best = near;
  }
  return best;
}
