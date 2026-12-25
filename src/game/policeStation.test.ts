import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity } from './district';
import { coralHeights as coralHeightsDefinition } from './districts/coralHeights';
import { createGame, NO_INPUT, type Game } from './game';
import type { Box, Vec3 } from './geometry';
import { sidewalkGraph } from './pedestrians';
import { CELLS, policeStationParts, type PoliceStationStorey } from './policeStation';
import { driving, EAST, hold, NORTH, SOUTH, startingIn, tilePoint, travel, walking, WEST, where } from './testing';

const city = buildCity(coralBay);
const coralHeights = city.districts.find(({ name }) => name === 'Coral Heights')!;
const [station] = city.policeStations;
const { grounds, building, gate, driveway } = station!;
const front = building.center.z - building.halfExtents.z;
/** Coral Heights' tile units of a point. */
const toTiles = ({ x, z }: { x: number; z: number }) => ({
  col: (x - tilePoint(coralHeights, 0, 0).x) / coralHeights.grid.tileSize,
  row: (z - tilePoint(coralHeights, 0, 0).z) / coralHeights.grid.tileSize,
});
async function startingAt(point: { x: number; z: number }) {
  const game = await createGame(buildCity(startingIn(coralBay, coralHeightsDefinition, toTiles(point))));
  hold(game, NO_INPUT, 0.5);
  return game;
}
const inGrounds = ({ x, z }: { x: number; z: number }) => x > grounds.west && x < grounds.east && z > grounds.north && z < grounds.south;

describe('The Police Station', () => {
  it('stands on the whole block in Coral Heights between columns 8–14 and rows 32–38, where the towers were', () => {
    expect(city.policeStations).toHaveLength(1);
    expect(grounds.west).toBeCloseTo(tilePoint(coralHeights, 8, 0).x);
    expect(grounds.east).toBeCloseTo(tilePoint(coralHeights, 14, 0).x);
    expect(grounds.north).toBeCloseTo(tilePoint(coralHeights, 0, 32).z);
    expect(grounds.south).toBeCloseTo(tilePoint(coralHeights, 0, 38).z);
    expect(city.solids.filter(({ kind, box }) => kind === 'building' && inGrounds(box.center))).toEqual([]);
    // Two storeys.
    expect(2 * building.halfExtents.y).toBeGreaterThan(6);
  });

  it('is a place on the Map Screen, «Поліція», with two police cars parked in its yard', () => {
    const place = city.landmarks.find(({ name }) => name === 'police-station')!;
    expect(place).toMatchObject({ kind: 'place', label: 'Поліція' });
    const cars = city.landmarks.filter(({ kind, vehicle, position }) => kind === 'vehicle-parking' && vehicle === 'police' && inGrounds(position));
    expect(cars).toHaveLength(2);
    for (const { position } of cars) expect(position.z).toBeLessThan(front);
  });

  it('its Metal Fence runs right round its grounds, but for the driveway and the gate in its north side', () => {
    const fence = city.solids.filter(
      ({ kind, box: { center: c } }) =>
        kind === 'metal-fence' && c.x > grounds.west - 0.2 && c.x < grounds.east + 0.2 && c.z > grounds.north - 0.2 && c.z < grounds.south + 0.2,
    );
    const length = fence.reduce((sum, { box: { halfExtents: h } }) => sum + 2 * Math.max(h.x, h.z), 0);
    const openings = driveway.to - driveway.from + (gate.to - gate.from);
    expect(length).toBeGreaterThan(4 * 36 - openings - 1);
    expect(length).toBeLessThan(4 * 36 - openings + 1);
  });

  it('the Player outside stops at the fence', async () => {
    const game = await startingAt({ x: grounds.west - 3, z: (grounds.north + grounds.south) / 2 });
    travel(game, EAST, walking, () => false, 2);
    expect(where(game).x).toBeLessThan(grounds.west);
  });

  it('through the gate they walk up the path, onto the porch, in at the main entrance and on into the lobby', async () => {
    const game = await startingAt({ x: (gate.from + gate.to) / 2, z: grounds.north - 3 });
    travel(game, SOUTH, walking, ({ z }) => z > front + 2, 8);
    expect(where(game).z).toBeGreaterThan(front + 2);
    expect(roomsAt(where(game))).toEqual(['lobby']);
  });

  it('through the driveway they walk into the yard', async () => {
    const game = await startingAt({ x: (driveway.from + driveway.to) / 2, z: grounds.north - 3 });
    travel(game, SOUTH, walking, ({ z }) => z > grounds.north + 3, 3);
    expect(inGrounds(where(game))).toBe(true);
  });

  it('the Player drives a police car out of the yard through the driveway onto the road', async () => {
    const car = city.landmarks.find(({ name }) => name === 'police-car-1')!;
    const game: Game = await startingAt({ x: car.position.x - 1.8, z: car.position.z });
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 2);
    expect(game.snapshot().player).toMatchObject({ mode: 'in-vehicle', vehicle: 'police-car-1' });
    travel(game, NORTH, driving, ({ z }) => z < grounds.north - 4, 8);
    expect(where(game).z).toBeLessThan(grounds.north - 4);
  });

  it("Pedestrians' ways keep out of its grounds", () => {
    expect(sidewalkGraph(city).filter(({ position }) => inGrounds(position))).toEqual([]);
  });
});

/** A point of the Police Station's own frame (see POLICE_STATION) in the world. */
const inside = (x: number, z: number) => ({ x: station!.origin.x + x, z: station!.origin.z + z });
/** A point of the world in the Police Station's own frame. */
const fromOrigin = ({ x, z }: { x: number; z: number }) => ({ x: x - station!.origin.x, z: z - station!.origin.z });
/** The game with the Player standing at (x, z) of the Police Station's own frame, on its floor `storey`. */
const standingAt = async (x: number, z: number, storey: PoliceStationStorey = 0) => {
  const game = await createGame(city);
  game.placePlayer({ ...inside(x, z), y: station!.floors[storey] + 0.05 });
  hold(game, NO_INPUT, 0.3);
  return game;
};
/** The rooms a point is in, stood on their floor. */
function roomsAt({ x, y, z }: Vec3) {
  return station!.rooms
    .filter(({ box: { center: c, halfExtents: h } }) => Math.abs(x - c.x) < h.x && Math.abs(z - c.z) < h.z && Math.abs(y - (c.y - h.y)) < 0.3)
    .map(({ name }) => name);
}

describe('Inside the Police Station', () => {
  it('the Player walks in from the porch through the main entrance, across the lobby up to the duty room\'s counter', async () => {
    const game = await standingAt(0, -8.5);
    travel(game, SOUTH, walking, ({ z }) => fromOrigin({ x: 0, z }).z > -3.5, 4);
    expect(roomsAt(where(game))).toEqual(['lobby']);
    travel(game, EAST, walking, () => false, 2);
    const at = where(game);
    expect(at.y).toBeCloseTo(station!.floors[0], 1);
    const counter = station!.props.find(({ kind }) => kind === 'counter')!.box;
    expect(at.x).toBeLessThan(counter.center.x - counter.halfExtents.x);
    expect(at.x).toBeGreaterThan(counter.center.x - counter.halfExtents.x - 0.5);
  });

  it('from the lobby the Player walks through into the corridor, and along it to the cells', async () => {
    const game = await standingAt(0, -3);
    travel(game, SOUTH, walking, (at) => roomsAt(at).includes('corridor'), 3);
    expect(roomsAt(where(game))).toEqual(['corridor']);
    travel(game, SOUTH, walking, () => fromOrigin(where(game)).z > 0.4, 1);
    travel(game, WEST, walking, () => fromOrigin(where(game)).x < -6, 4);
    travel(game, SOUTH, walking, (at) => roomsAt(at).includes('cells'), 3);
    expect(roomsAt(where(game))).toEqual(['cells']);
  });

  it('up the stairs at the back, round their landing, out into the corridor upstairs; and down again', async () => {
    const game = await standingAt(9.65, 0.4);
    const x = () => fromOrigin(where(game)).x;
    const z = () => fromOrigin(where(game)).z;
    travel(game, SOUTH, walking, () => z() > 5.5, 6);
    expect(where(game).y).toBeCloseTo((station!.floors[0] + station!.floors[1]) / 2, 1);
    travel(game, EAST, walking, () => x() > 11, 2);
    travel(game, NORTH, walking, () => z() < 0.4, 6);
    expect(roomsAt(where(game))).toEqual(['upper-corridor']);
    expect(where(game).y).toBeCloseTo(station!.floors[1], 1);
    travel(game, SOUTH, walking, () => z() > 5.5, 6);
    travel(game, WEST, walking, () => x() < 9.7, 2);
    travel(game, NORTH, walking, () => z() < 0.4, 6);
    expect(roomsAt(where(game))).toEqual(['corridor']);
  });

  it('upstairs, the railing at the head of the stairs keeps the Player from falling down their well', async () => {
    const game = await standingAt(9.65, 2, 1);
    travel(game, SOUTH, walking, () => false, 2);
    expect(where(game).y).toBeCloseTo(station!.floors[1], 1);
    expect(roomsAt(where(game))).toEqual(['upper-stairwell']);
  });

  it('one cell stands open: the Player walks in, and out again; the bars of the others stop them', async () => {
    const [west, east] = [-4.9 - CELLS.door, -4.9];
    const game = await standingAt((west + east) / 2, 2.6);
    travel(game, SOUTH, walking, () => fromOrigin(where(game)).z > 4.6, 3);
    expect(fromOrigin(where(game)).z).toBeGreaterThan(4.6);
    travel(game, NORTH, walking, () => fromOrigin(where(game)).z < 2.6, 3);
    expect(roomsAt(where(game))).toEqual(['cells']);
    const shut = await standingAt(-8.6, 2.6);
    travel(shut, SOUTH, walking, () => false, 3);
    expect(fromOrigin(where(shut)).z).toBeLessThan(CELLS.front);
  });

  it('every room on both storeys is open to the Player: nothing stands in the way of any', () => {
    /** The ground a storey takes up, in squares (m), and how wide and tall the Player is, and how high they step up. */
    const SQUARE = 0.2;
    const PLAYER = { radius: 0.36, height: 1.8, step: 0.35 };
    const solids = city.solids.filter(({ kind }) => kind === 'police-station').map(({ box }) => box);
    for (const [storey, from] of [[0, inside(0, -3)], [1, inside(0, -3)]] as const) {
      const floor = station!.floors[storey];
      const inTheWay = solids.filter(({ center: c, halfExtents: h }) => c.y - h.y < floor + PLAYER.height && c.y + h.y > floor + PLAYER.step);
      // Upstairs there is no floor over the stairs' well, and on the stairs the Player is on another storey. (A point on
      // the seam between two pieces of floor is on both.)
      const onFloor = ({ x, z }: { x: number; z: number }) =>
        solids.some(({ center: c, halfExtents: h }) => Math.abs(c.y + h.y - floor) < 0.01 && Math.abs(x - c.x) <= h.x + 1e-6 && Math.abs(z - c.z) <= h.z + 1e-6);
      const free = ({ x, z }: { x: number; z: number }) =>
        onFloor({ x, z }) &&
        !inTheWay.some(({ center: c, halfExtents: h }) => Math.hypot(Math.max(0, Math.abs(x - c.x) - h.x), Math.max(0, Math.abs(z - c.z) - h.z)) < PLAYER.radius);
      const key = (i: number, j: number) => `${i},${j}`;
      const reached = new Set([key(0, 0)]);
      const open: [number, number][] = [[0, 0]];
      const pointAt = (i: number, j: number) => ({ x: from.x + i * SQUARE, z: from.z + j * SQUARE });
      expect(free(from), `the start on storey ${storey}`).toBe(true);
      while (open.length > 0) {
        const [i, j] = open.pop()!;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const next = [i + di, j + dj] as [number, number];
          if (reached.has(key(...next)) || !free(pointAt(...next))) continue;
          reached.add(key(...next));
          open.push(next);
        }
      }
      const squares = [...reached].map((each) => pointAt(...(each.split(',').map(Number) as [number, number])));
      for (const { name, storey: on, box: { center: c, halfExtents: h } } of station!.rooms) {
        if (on !== storey) continue;
        const inRoom = squares.filter(({ x, z }) => Math.abs(x - c.x) < h.x && Math.abs(z - c.z) < h.z);
        expect(inRoom.length * SQUARE * SQUARE, `m² of the ${name} one can walk to`).toBeGreaterThan(0.8);
      }
    }
  });

  it('its furnishings stand on its floors, none of them in a wall, the cells\' walls and bars or another piece', () => {
    const { closed, walls, cells } = policeStationParts(station!);
    const deep = 0.02;
    const overlaps = (a: Box, b: Box) =>
      (['x', 'y', 'z'] as const).every((axis) => Math.abs(a.center[axis] - b.center[axis]) < a.halfExtents[axis] + b.halfExtents[axis] - deep);
    const props = station!.props;
    for (const [index, { kind, box }] of props.entries()) {
      const where = JSON.stringify(fromOrigin(box.center));
      expect([...closed, ...walls, ...cells].filter((solid) => overlaps(box, solid)), `${kind} at ${where}`).toEqual([]);
      const others = props.filter((other, at) => at !== index && overlaps(box, other.box)).map(({ kind }) => kind);
      expect(others, `${kind} at ${where}`).toEqual([]);
      const { y } = box.center;
      expect(station!.floors.some((floor) => Math.abs(y - box.halfExtents.y - floor) < 0.001)).toBe(true);
    }
  });
});
