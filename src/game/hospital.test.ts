import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, CONCRETE_FENCE, PARK_FENCE, tileAt, type CityDefinition, type DistrictDefinition, type Doorway, type LandmarkDefinition } from './district';
import { coralHeights as coralHeightsDefinition } from './districts/coralHeights';
import { PALM_KINDS } from './fixtures';
import type { Vec3 } from './geometry';
import { createGame, NO_INPUT } from './game';
import { HOSPITAL, hospitalParts, type HospitalStorey } from './hospital';
import { driving, EAST, hold, NORTH, SOUTH, startingIn, tilePoint, travel, walking, WEST, where } from './testing';
import { VEHICLE_TYPES } from './vehicleTypes';

const city = buildCity(coralBay);
const coralHeights = city.districts.find(({ name }) => name === 'Coral Heights')!;
const { kinds, tileSize } = coralHeights.grid;
const [hospital] = city.hospitals;
const [fence] = coralHeightsDefinition.concreteFences!;
const grounds = {
  west: tilePoint(coralHeights, fence!.from.col, 0).x,
  east: tilePoint(coralHeights, fence!.to.col, 0).x,
  north: tilePoint(coralHeights, 0, fence!.from.row).z,
  south: tilePoint(coralHeights, 0, fence!.to.row).z,
};
const inGrounds = ({ x, z }: { x: number; z: number }) => x > grounds.west && x < grounds.east && z > grounds.north && z < grounds.south;
const kindAt = (point: { x: number; z: number }) => {
  const { row, col } = tileAt(coralHeights, point);
  return kinds[row]?.[col];
};
/** How far (m) a shade tree's crown spreads from its trunk, at scale 1. */
const CROWN_REACH = 5.2;
const toTiles = ({ x, z }: { x: number; z: number }) => ({
  col: (x - tilePoint(coralHeights, 0, 0).x) / tileSize,
  row: (z - tilePoint(coralHeights, 0, 0).z) / tileSize,
});

describe('The hospital in Coral Heights', () => {
  it('stands in its grounds at the west end of the road from the plaza, the drive going in off that road', () => {
    expect(hospital).toBeDefined();
    for (const block of hospital!.blocks) expect(inGrounds(block.center)).toBe(true);
    // The road from the plaza runs west, straight into the drive through the gate.
    const plaza = coralHeightsDefinition.terraces![0]!;
    const roadRow = hospital!.passage.center.z;
    // Up to the steps round the plaza's terrace.
    for (let x = grounds.east - tileSize / 2; x < tilePoint(coralHeights, plaza.from.col - 1, 0).x; x += tileSize) {
      expect(kindAt({ x, z: roadRow }), `at x ${x}`).toBe('road');
    }
  });

  it('is built of blocks: a tall one, a lower one with the main entrance, and the one-storey emergency department', () => {
    const heights = hospital!.blocks.map(({ halfExtents }) => halfExtents.y * 2);
    expect(heights[0]).toBeCloseTo(HOSPITAL.heights.tall);
    expect(heights).toContain(HOSPITAL.heights.middle);
    expect(heights.filter((height) => height === HOSPITAL.heights.low)).toHaveLength(2);
    // The main entrance is in the middle block, the emergency entrance in the one-storey one.
    const blockBehind = ({ at, heading }: Doorway) => {
      const inside = { x: at.x + Math.sin(heading), z: at.z + Math.cos(heading) };
      return hospital!.blocks.find(({ center: c, halfExtents: h }) => Math.abs(inside.x - c.x) < h.x && Math.abs(inside.z - c.z) < h.z)!;
    };
    expect(blockBehind(hospital!.main).halfExtents.y * 2).toBeCloseTo(HOSPITAL.heights.middle);
    expect(blockBehind(hospital!.emergency).halfExtents.y * 2).toBeCloseTo(HOSPITAL.heights.low);
  });

  it('is closed in by a concrete fence too high to jump, open only where the path and the drive go in and out', () => {
    const panels = city.solids.filter(({ kind }) => kind === 'concrete-fence');
    expect(panels.length).toBeGreaterThan(4);
    for (const { box } of panels) expect(box.halfExtents.y * 2).toBeCloseTo(CONCRETE_FENCE.height);
    const fenced = panels.reduce((sum, { box }) => sum + 2 * Math.max(box.halfExtents.x, box.halfExtents.z), 0);
    const round = 2 * (grounds.east - grounds.west + grounds.south - grounds.north);
    // Three openings (the path, the drive in and the drive out), each two tiles wide (less the corners the north and south runs overlap).
    expect(round - fenced).toBeGreaterThan(5.5 * tileSize);
    expect(round - fenced).toBeLessThan(6.5 * tileSize);
  });

  it('has its main entrance at the end of the path from the street; the drive runs right through the emergency department, past its entrance, under a roof an ambulance fits under', () => {
    const { main, emergency, passage } = hospital!;
    const out = ({ at, heading }: typeof main, metres: number) => ({ x: at.x - Math.sin(heading) * metres, z: at.z - Math.cos(heading) * metres });
    expect(kindAt(out(main, 1))).toBe('plaza');
    // The emergency entrance opens onto the passage.
    const door = out(emergency, 1);
    expect(Math.abs(door.x - passage.center.x)).toBeLessThan(passage.halfExtents.x);
    expect(Math.abs(door.z - passage.center.z)).toBeLessThan(passage.halfExtents.z);
    expect(kindAt(door)).toBe('road');
    const ambulance = VEHICLE_TYPES.ambulance;
    expect(passage.halfExtents.y * 2).toBeGreaterThan(ambulance.rideHeight + ambulance.halfHeight + 0.5);
    // Its roof over it.
    const roof = city.solids.find(
      ({ kind, box }) => kind === 'hospital-canopy' && Math.abs(box.center.x - passage.center.x) < 0.01 && Math.abs(box.center.z - passage.center.z) < 0.01,
    );
    expect(roof!.box.center.y - roof!.box.halfExtents.y).toBeCloseTo(passage.center.y + passage.halfExtents.y);
  });

  it('an ambulance drives in off the street, right through the emergency department and out the other side', async () => {
    const { passage } = hospital!;
    const at = toTiles({ x: grounds.east + 6, z: passage.center.z - 2.5 });
    const definition = startingIn(coralBay, coralHeightsDefinition, { col: at.col, row: at.row + 0.45 }, [
      { name: 'test-ambulance', kind: 'vehicle-parking', vehicle: 'ambulance', facing: 'west', at },
    ]);
    const game = await createGame(buildCity(definition));
    hold(game, NO_INPUT, 1);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.vehicle).toBe('test-ambulance');
    const beyond = passage.center.x - passage.halfExtents.x - 3;
    let lowest = Infinity;
    travel(game, WEST, driving, ({ x }) => x < beyond, 20, ({ y }) => {
      lowest = Math.min(lowest, y);
    });
    expect(where(game).x).toBeLessThan(beyond);
    expect(game.snapshot().vehicles.find(({ id }) => id === 'test-ambulance')!.flipped).toBe(false);
  });

  it('has a small car park inside its grounds, an ambulance parked there', () => {
    const parked = coralHeights.landmarks.filter(({ kind, position }) => kind === 'vehicle-parking' && inGrounds(position));
    expect(parked.map(({ vehicle }) => vehicle)).toContain('ambulance');
    for (const { position } of parked) expect(kindAt(position)).toBe('parking-lot');
  });

  it('has its car park marked out right across, a row of seven bays, each Vehicle parked there in one of them', () => {
    const bays = coralHeights.parkingBays.filter(({ position }) => inGrounds(position));
    expect(bays).toHaveLength(7);
    for (const { position, heading } of bays) {
      expect(kindAt(position)).toBe('parking-lot');
      expect(heading).toBe(Math.PI);
    }
    const parked = coralHeights.landmarks.filter(({ kind, position }) => kind === 'vehicle-parking' && inGrounds(position));
    for (const { position, heading } of parked) {
      const bay = bays.find((bay) => Math.hypot(bay.position.x - position.x, bay.position.z - position.z) < 0.3);
      expect(bay?.heading).toBe(heading);
    }
  });

  it('the Player Respawns after Death just outside its main entrance, on open ground, facing away from the doors', () => {
    const spots = city.landmarks.filter(({ kind }) => kind === 'player-respawn');
    expect(spots.map(({ name }) => name)).toEqual(['heights-hospital-entrance']);
    const [spot] = spots;
    const { at, heading } = hospital!.main;
    const out = { x: -Math.sin(heading), z: -Math.cos(heading) };
    const ahead = (spot!.position.x - at.x) * out.x + (spot!.position.z - at.z) * out.z;
    const aside = Math.abs((spot!.position.x - at.x) * out.z - (spot!.position.z - at.z) * out.x);
    expect(ahead).toBeGreaterThan(1);
    expect(ahead).toBeLessThan(4);
    expect(aside).toBeLessThan(0.5);
    expect(spot!.heading).toBeCloseTo(heading);
    expect(kindAt(spot!.position)).toBe('plaza');
    // Nothing solid where they stand, at any height a Player takes up.
    const inside = city.solids.filter(
      ({ box: { center: c, halfExtents: h } }) =>
        Math.abs(spot!.position.x - c.x) < h.x + 0.4 && Math.abs(spot!.position.z - c.z) < h.z + 0.4 && c.y - h.y < spot!.position.y + 1.8 && c.y + h.y > spot!.position.y + 0.05,
    );
    expect(inside).toEqual([]);
  });

  it('has big shade trees on its lawns, their crowns clear of its walls, and no palms anywhere round it', () => {
    const inside = city.fixtures.filter(({ position }) => inGrounds(position));
    const trees = inside.filter(({ kind }) => kind === 'shade-tree');
    expect(trees.length).toBeGreaterThan(8);
    for (const { position, scale } of trees) {
      expect(kindAt(position)).toBe('park');
      for (const { center: c, halfExtents: h } of hospital!.blocks) {
        const gap = Math.hypot(Math.max(0, Math.abs(position.x - c.x) - h.x), Math.max(0, Math.abs(position.z - c.z) - h.z));
        expect(gap, `tree at ${position.x}, ${position.z}`).toBeGreaterThan(CROWN_REACH * scale);
      }
    }
    const palms = city.fixtures.filter(({ kind }) => (PALM_KINDS as readonly string[]).includes(kind));
    const round = palms.filter(({ position: { x, z } }) => x > grounds.west - 20 && x < grounds.east + 20 && z > grounds.north - 20 && z < grounds.south + 20);
    expect(round).toEqual([]);
  });

  it('has every lawn railed in, low enough to jump, wherever it meets a path, a road or the car park, and no railing where the concrete fence runs', () => {
    const rails = city.solids.filter(({ kind, box }) => kind === 'park-fence' && inGrounds(box.center)).map(({ box }) => box);
    for (const { halfExtents } of rails) expect(halfExtents.y * 2).toBeCloseTo(PARK_FENCE.height);
    let edges = 0;
    for (let row = fence!.from.row; row < fence!.to.row; row++)
      for (let col = fence!.from.col; col < fence!.to.col; col++) {
        if (kinds[row]![col] !== 'park') continue;
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
          const [r, c] = [row + dr, col + dc];
          const outside = r < fence!.from.row || r >= fence!.to.row || c < fence!.from.col || c >= fence!.to.col;
          const open = !outside && ['road', 'plaza', 'sidewalk', 'parking-lot'].includes(kinds[r]![c]!);
          if (open) edges++;
          // The middle of the edge, 4 cm into the lawn.
          const middle = tilePoint(coralHeights, col + 0.5 + dc / 2, row + 0.5 + dr / 2);
          const at = { x: middle.x - dc * 0.04, z: middle.z - dr * 0.04 };
          const railed = rails.some(({ center: b, halfExtents: h }) => Math.abs(at.x - b.x) < h.x && Math.abs(at.z - b.z) < h.z);
          expect(railed, `row ${row}, column ${col}, towards ${dr} ${dc}`).toBe(open);
        }
      }
    expect(rails).toHaveLength(edges);
  });

  it('the Player walks in from the street along the path, up to its main entrance', async () => {
    const { main } = hospital!;
    const game = await createGame(buildCity(startingIn(coralBay, coralHeightsDefinition, toTiles({ x: grounds.east + 4, z: main.at.z }))));
    hold(game, NO_INPUT, 1);
    travel(game, WEST, { ...walking, run: false }, ({ x }) => x < main.at.x + 1.5, 8);
    expect(where(game).x).toBeLessThan(main.at.x + 1.5);
  });

  it('but not through the fence, walking and jumping at it', async () => {
    // Off the street, in line with the lawn north of the path.
    const game = await createGame(buildCity(startingIn(coralBay, coralHeightsDefinition, toTiles({ x: grounds.east + 4, z: hospital!.main.at.z - 2.5 * tileSize }))));
    hold(game, NO_INPUT, 1);
    let furthest = Infinity;
    travel(game, WEST, { ...walking, jump: true }, () => false, 4, ({ x }) => {
      furthest = Math.min(furthest, x);
    });
    expect(furthest).toBeGreaterThan(grounds.east - 0.1);
  });

  it("a hospital's entrances must be on its walls facing open ground, its passage road between two blocks", () => {
    const withHospital = (change: Partial<NonNullable<DistrictDefinition['hospitals']>[number]>): CityDefinition => ({
      ...coralBay,
      districts: coralBay.districts.map((entry) =>
        entry.district === coralHeightsDefinition
          ? { ...entry, district: { ...coralHeightsDefinition, hospitals: [{ ...coralHeightsDefinition.hospitals![0]!, ...change }] } }
          : entry,
      ),
    });
    expect(() => buildCity(withHospital({}))).not.toThrow();
    expect(() => buildCity(withHospital({ emergency: { at: { col: 6.5, row: 18.5 }, facing: 'south' } }))).toThrow(/emergency entrance/);
    expect(() => buildCity(withHospital({ main: { at: { col: 9, row: 15 }, facing: 'east' } }))).toThrow(/main entrance/);
    expect(() => buildCity(withHospital({ passage: { from: { col: 4, row: 17 }, to: { col: 9, row: 20 } } }))).toThrow(/passage/);
    expect(() => buildCity(withHospital({ passage: { from: { col: 2, row: 18 }, to: { col: 9, row: 20 } } }))).toThrow(/passage/);
  });
});

/** A point of the Hospital's own frame (see HOSPITAL) in the world. */
const inside = (x: number, z: number) => ({ x: hospital!.origin.x + x, z: hospital!.origin.z + z });
/** A point of the world in the Hospital's own frame. */
const fromOrigin = ({ x, z }: { x: number; z: number }) => ({ x: x - hospital!.origin.x, z: z - hospital!.origin.z });
/** The game with the Player standing at (x, z) of the Hospital's own frame, on its floor `storey`. */
const standingAt = async (x: number, z: number, storey: HospitalStorey = 0) => {
  const game = await createGame(city);
  game.placePlayer({ ...inside(x, z), y: hospital!.floors[storey] + 0.05 });
  hold(game, NO_INPUT, 0.3);
  return game;
};
/** The rooms a point is in, stood on their floor. */
const roomsAt = ({ x, y, z }: Vec3) =>
  hospital!.rooms
    .filter(({ box: { center: c, halfExtents: h } }) => Math.abs(x - c.x) < h.x && Math.abs(z - c.z) < h.z && Math.abs(y - (c.y - h.y)) < 0.3)
    .map(({ name }) => name);

describe('Inside the Hospital', () => {
  it('the Player walks in off the plaza between the bollards, through the main entrance into the lobby, up to the reception', async () => {
    const game = await standingAt(26, 0);
    travel(game, WEST, walking, () => false, 5);
    const at = where(game);
    expect(roomsAt(at)).toEqual(['lobby']);
    expect(at.y).toBeCloseTo(hospital!.floors[0], 1);
    const reception = hospital!.props.find(({ kind }) => kind === 'reception')!.box;
    expect(at.x).toBeGreaterThan(reception.center.x + reception.halfExtents.x);
    expect(at.x).toBeLessThan(reception.center.x + reception.halfExtents.x + 1);
  });

  it('from the drive the Player walks in at the emergency entrance, through its hall into the resuscitation room', async () => {
    const game = await standingAt(0, 22);
    travel(game, NORTH, walking, (at) => roomsAt(at).includes('emergency-hall'), 4);
    expect(roomsAt(where(game))).toEqual(['emergency-hall']);
    travel(game, NORTH, walking, (at) => roomsAt(at).includes('resuscitation'), 4);
    expect(roomsAt(where(game))).toEqual(['resuscitation']);
    expect(where(game).y).toBeCloseTo(hospital!.floors[0], 1);
  });

  it('up the grand stairs in the lobby to the gallery, whose railing holds the Player there', async () => {
    const game = await standingAt(17.5, -10.5);
    travel(game, WEST, walking, ({ x }) => fromOrigin({ x, z: 0 }).x < 8, 6);
    expect(roomsAt(where(game))).toEqual(['gallery']);
    expect(where(game).y).toBeCloseTo(hospital!.floors[1], 1);
    travel(game, SOUTH, walking, ({ z }) => fromOrigin({ x: 0, z }).z > 0, 5);
    // On towards the lobby: the railing.
    travel(game, EAST, walking, () => false, 3);
    expect(roomsAt(where(game))).toEqual(['gallery']);
  });

  it('up the back stairs, round their landing, out into the corridor upstairs; and down again', async () => {
    const game = await standingAt(-18.6, -0.75);
    const x = () => fromOrigin(where(game)).x;
    const z = () => fromOrigin(where(game)).z;
    travel(game, EAST, walking, () => x() > -12, 6);
    expect(where(game).y).toBeCloseTo((hospital!.floors[0] + hospital!.floors[1]) / 2, 1);
    travel(game, SOUTH, walking, () => z() > 0.75, 2);
    travel(game, WEST, walking, () => x() < -18.2, 6);
    expect(roomsAt(where(game))).toEqual(['upper-west-corridor']);
    expect(where(game).y).toBeCloseTo(hospital!.floors[1], 1);
    travel(game, EAST, walking, () => x() > -12, 6);
    travel(game, NORTH, walking, () => z() < -0.75, 2);
    travel(game, WEST, walking, () => x() < -18.2, 6);
    expect(roomsAt(where(game))).toEqual(['west-corridor']);
  });

  it('every room on both storeys is open to the Player: nothing stands in the way of any', () => {
    /** The ground a storey takes up, in squares (m), and how wide and tall the Player is, and how high they step up. */
    const SQUARE = 0.2;
    const PLAYER = { radius: 0.36, height: 1.8, step: 0.35 };
    const solids = city.solids.filter(({ kind }) => kind === 'hospital').map(({ box }) => box);
    for (const [storey, from] of [[0, inside(19, 0)], [1, inside(7.5, -10.5)]] as const) {
      const floor = hospital!.floors[storey];
      const inTheWay = solids.filter(({ center: c, halfExtents: h }) => c.y - h.y < floor + PLAYER.height && c.y + h.y > floor + PLAYER.step);
      // Upstairs there is no floor over the lobby, and on the stairs the Player is on another storey.
      const onFloor = ({ x, z }: { x: number; z: number }) =>
        solids.some(({ center: c, halfExtents: h }) => Math.abs(c.y + h.y - floor) < 0.01 && Math.abs(x - c.x) <= h.x && Math.abs(z - c.z) <= h.z);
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
      for (const { name, storey: on, box: { center: c, halfExtents: h } } of hospital!.rooms) {
        if (on !== storey) continue;
        const inRoom = squares.filter(({ x, z }) => Math.abs(x - c.x) < h.x && Math.abs(z - c.z) < h.z);
        expect(inRoom.length * SQUARE * SQUARE, `m² of the ${name} one can walk to`).toBeGreaterThan(0.8);
      }
    }
  });

  it('its furnishings stand on its floors, none of them in a wall', () => {
    const { closed, walls } = hospitalParts(hospital!);
    const deep = 0.02;
    for (const { kind, box: { center: c, halfExtents: h } } of hospital!.props) {
      const into = [...closed, ...walls].filter(
        ({ center, halfExtents }) =>
          Math.abs(c.x - center.x) < h.x + halfExtents.x - deep && Math.abs(c.z - center.z) < h.z + halfExtents.z - deep && Math.abs(c.y - center.y) < h.y + halfExtents.y - deep,
      );
      // The surgical lights hang from the ceiling, their stem going up through it.
      if (kind !== 'surgical-lights') expect(into, `${kind} at ${JSON.stringify(fromOrigin(c))}`).toEqual([]);
    }
  });

  it.each([
    { entrance: 'main', from: [34, 0], facing: 'west', yaw: WEST, stopped: (x: number, _z: number) => x > HOSPITAL.blocks.middle.east + HOSPITAL.bollards.main.out },
    { entrance: 'emergency', from: [0, 26], facing: 'north', yaw: NORTH, stopped: (_x: number, z: number) => z > HOSPITAL.blocks.north.south + HOSPITAL.bollards.emergency.out },
  ] as const)('no Vehicle gets in: the bollards before the $entrance entrance stop a car driven at it', async ({ from: [x, z], facing, yaw, stopped }) => {
    const at = toTiles(inside(x, z));
    const beside = toTiles(inside(facing === 'west' ? x : x + 2.5, facing === 'west' ? z + 2.5 : z));
    const sedan: LandmarkDefinition = { name: 'test-sedan', kind: 'vehicle-parking', vehicle: 'sedan', facing, at };
    const game = await createGame(buildCity(startingIn(coralBay, coralHeightsDefinition, beside, [sedan])));
    hold(game, NO_INPUT, 1);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.vehicle).toBe('test-sedan');
    travel(game, yaw, driving, () => false, 5);
    const stands = fromOrigin(game.snapshot().vehicles.find(({ id }) => id === 'test-sedan')!.position);
    expect(stopped(stands.x, stands.z), JSON.stringify(stands)).toBe(true);
  });
});
