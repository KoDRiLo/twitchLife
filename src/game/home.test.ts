import { angleBetween } from './angles';
import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, tileKindAt } from './district';
import { oceanStrip as oceanStripDefinition } from './districts/oceanStrip';
import { createGame, NO_INPUT } from './game';
import { HOME, homeParts } from './home';
import { GARAGE_DOOR } from './garageDoor';
import { EAST, hold, NORTH, SOUTH, startingIn, tilePoint, travel, walking, WEST, where, driving } from './testing';

const city = buildCity(coralBay);
const oceanStrip = city.districts.find(({ name }) => name === 'Ocean Strip')!;
const [home] = city.homes;
const { house, garage } = home!;
const [west, split, east] = [house.center.x - house.halfExtents.x, garage.center.x - garage.halfExtents.x, garage.center.x + garage.halfExtents.x];
const [north, south] = [house.center.z - house.halfExtents.z, house.center.z + house.halfExtents.z];
const inside = ({ x, z }: { x: number; z: number }, box: typeof house) =>
  Math.abs(x - box.center.x) < box.halfExtents.x - HOME.wall && Math.abs(z - box.center.z) < box.halfExtents.z - HOME.wall;
/** Ocean Strip's tile units of a point. */
const toTiles = ({ x, z }: { x: number; z: number }) => ({
  col: (x - tilePoint(oceanStrip, 0, 0).x) / oceanStrip.grid.tileSize,
  row: (z - tilePoint(oceanStrip, 0, 0).z) / oceanStrip.grid.tileSize,
});
const startingAt = (point: { x: number; z: number }) => createGame(buildCity(startingIn(coralBay, oceanStripDefinition, toTiles(point))));

describe('The Home', () => {
  it("stands in Ocean Strip's top row of blocks, where the low block was, and over the road that ran east of it", () => {
    expect(city.homes).toHaveLength(1);
    expect(west).toBeCloseTo(tilePoint(oceanStrip, 29, 0).x);
    expect(east).toBeCloseTo(tilePoint(oceanStrip, 33, 0).x);
    expect(north).toBeCloseTo(tilePoint(oceanStrip, 0, 3).z);
    expect(south).toBeCloseTo(tilePoint(oceanStrip, 0, 5).z);
    // No road left there, between it and the next block east: the pavement runs on round it.
    for (let row = 2; row <= 5; row++) {
      for (const col of [32, 33]) {
        const { x, z } = tilePoint(oceanStrip, col + 0.5, row + 0.5);
        expect(tileKindAt(city, { x, z })).toBe('sidewalk');
      }
    }
    // Nothing of the old block's buildings stands there.
    const within = ({ x, z }: { x: number; z: number }) => x > west && x < east && z > north && z < south;
    expect(city.solids.filter(({ kind, box }) => kind === 'building' && within(box.center))).toEqual([]);
  });

  it('is a two-storey house with a one-storey garage at its east end', () => {
    const height = (box: typeof house) => 2 * box.halfExtents.y;
    expect(height(house)).toBeCloseTo(2 * HOME.storey + HOME.roof);
    expect(height(garage)).toBeCloseTo(HOME.storey + HOME.roof);
    expect(east - split).toBeCloseTo(HOME.garageWidth);
    expect(split - west).toBeGreaterThan(15);
  });

  it('the Player starts in front of its door, their back to it, looking out over the road', async () => {
    const game = await createGame(city);
    hold(game, NO_INPUT, 0.5);
    const { player, look } = game.snapshot();
    const { position, facing } = player;
    const door = (home!.door.from + home!.door.to) / 2;
    expect(Math.abs(position.x - door)).toBeLessThan(0.5);
    expect(position.z - south).toBeGreaterThan(1);
    // By the curb: far enough from the house for the camera behind them to be out in the street, not in the doorway.
    expect(position.z - south).toBeGreaterThan(5.2);
    expect(position.z - south).toBeLessThan(6);
    expect(Math.abs(angleBetween(facing, SOUTH))).toBeLessThan(0.01);
    expect(Math.abs(angleBetween(look.yaw, SOUTH))).toBeLessThan(0.01);
  });

  it('the Player walks in through its open front door, and on through the doorway into the garage', async () => {
    const game = await createGame(city);
    hold(game, NO_INPUT, 0.5);
    travel(game, NORTH, walking, ({ z }) => z < south - 3, 3);
    expect(inside(where(game), house)).toBe(true);
    // Across the house to the doorway into the garage, and through it.
    const doorway = (home!.innerDoor.from + home!.innerDoor.to) / 2;
    travel(game, SOUTH, walking, ({ z }) => z > doorway, 2);
    travel(game, EAST, walking, ({ x }) => x > split + 1.5, 6);
    expect(inside(where(game), garage)).toBe(true);
  });

  it('its walls are solid: walking at the front wall beside the door, the Player stays outside', async () => {
    const game = await startingAt({ x: home!.door.to + 2, z: south + 2 });
    hold(game, NO_INPUT, 0.5);
    travel(game, NORTH, { ...walking, jump: true }, () => false, 3);
    expect(where(game).z).toBeGreaterThan(south);
  });

  it('the Player climbs the stairs along its north wall to the upper floor', async () => {
    const [bottom] = home!.stairs;
    const stairsMiddle = bottom!.center.z;
    const game = await startingAt({ x: bottom!.center.x - bottom!.halfExtents.x - 1, z: stairsMiddle });
    hold(game, NO_INPUT, 0.5);
    travel(game, EAST, walking, ({ x }) => x > bottom!.center.x + bottom!.halfExtents.x + 1.5, 6);
    const { x, y, z } = where(game);
    expect(y).toBeCloseTo(home!.upstairs, 1);
    expect(inside({ x, z }, house)).toBe(true);
    // Upstairs, they walk about the floor, and the railing keeps them from the stairwell.
    travel(game, SOUTH, walking, ({ z }) => z > stairsMiddle + 3, 2);
    travel(game, WEST, walking, () => false, 2);
    expect(where(game).y).toBeCloseTo(home!.upstairs, 1);
  });

  it('a handrail runs up the stairs along their open side: low down, below the upper floor, walking south, the Player stays on them', async () => {
    const [bottom] = home!.stairs;
    const game = await startingAt({ x: bottom!.center.x - bottom!.halfExtents.x - 1, z: bottom!.center.z });
    hold(game, NO_INPUT, 0.5);
    const foot = bottom!.center.x - bottom!.halfExtents.x;
    travel(game, EAST, walking, ({ x }) => x > foot + 0.9, 6);
    const climbed = where(game).y;
    expect(climbed - home!.floor).toBeGreaterThan(0.4);
    travel(game, SOUTH, walking, () => false, 1.5);
    expect(where(game).y).toBeGreaterThan(climbed - 0.4);
  });

  it('the handrail stands inside the stairwell, clear of the upper floor and of the railing round it', () => {
    const { handrail, floors, railing } = homeParts(home!);
    // Within `gap` of each other, or into each other when `gap` is less than nothing.
    const near = (a: (typeof handrail)[number], b: (typeof handrail)[number], gap: number) =>
      (['x', 'y', 'z'] as const).every((axis) => Math.abs(a.center[axis] - b.center[axis]) < a.halfExtents[axis] + b.halfExtents[axis] + gap);
    for (const piece of handrail) {
      expect(piece.center.z + piece.halfExtents.z).toBeLessThan(home!.stairwell.south);
      // Its top step's piece ends where the landing begins: it may touch the floor there, but not run into it.
      for (const floor of floors) expect(near(piece, floor, -1e-6)).toBe(false);
      for (const rail of railing) expect(near(piece, rail, 0.05)).toBe(false);
    }
  });

  it('the Player’s own sedan waits in the garage, facing out, and drives out through the open garage door onto the street', async () => {
    const game = await startingAt({ x: split + 1.2, z: garage.center.z });
    hold(game, NO_INPUT, 1);
    const car = game.snapshot().vehicles.find(({ id }) => id === 'home-car')!;
    expect(car.kind).toBe('sedan-classic');
    expect(inside(car.position, garage)).toBe(true);
    expect(Math.abs(Math.cos(car.heading) - Math.cos(SOUTH))).toBeLessThan(0.01);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1.5);
    expect(game.snapshot().player.vehicle).toBe('home-car');
    hold(game, driving, 3);
    const { position, flipped } = game.snapshot().vehicles.find(({ id }) => id === 'home-car')!;
    expect(position.z).toBeGreaterThan(south + 4);
    expect(flipped).toBe(false);
  });
});

describe("The Home's garage door", () => {
  const doorway = (home!.garageDoor.from + home!.garageDoor.to) / 2;
  const open = (game: Awaited<ReturnType<typeof createGame>>) => game.snapshot().garageDoors[0]!;

  it('is shut while the Player is farther from it than it opens from', async () => {
    const game = await startingAt({ x: doorway, z: south + GARAGE_DOOR.reach + 6 });
    hold(game, NO_INPUT, 0.5);
    expect(open(game)).toBe(0);
    // Up towards it, but no nearer than it opens from: it stays shut.
    travel(game, NORTH, walking, ({ z }) => z < south + GARAGE_DOOR.reach + 0.5, 3);
    expect(open(game)).toBe(0);
  });

  it('opens as the Player comes near, lets them walk in, and shuts once they walk away', async () => {
    const game = await startingAt({ x: doorway, z: south + GARAGE_DOOR.reach + 6 });
    hold(game, NO_INPUT, 0.5);
    travel(game, NORTH, walking, ({ z }) => z < south + 2, 4);
    hold(game, NO_INPUT, GARAGE_DOOR.seconds + 0.2);
    expect(open(game)).toBe(1);
    travel(game, NORTH, walking, ({ z }) => z < south - 2, 2);
    expect(inside(where(game), garage)).toBe(true);
    // Back out and away down the street: it rolls down behind them.
    travel(game, SOUTH, walking, ({ z }) => z > south + GARAGE_DOOR.reach + 4, 4);
    hold(game, NO_INPUT, GARAGE_DOOR.seconds + 0.2);
    expect(open(game)).toBe(0);
  });

  it('shut, it keeps the Player out of the garage', async () => {
    const game = await startingAt({ x: doorway, z: south + 1 });
    // Away from it, it shuts; put right at it again, it has barely begun to open, and they bump into it.
    game.placePlayer({ x: doorway, y: home!.floor, z: south + GARAGE_DOOR.reach + 5 });
    hold(game, NO_INPUT, GARAGE_DOOR.seconds + 0.5);
    expect(open(game)).toBe(0);
    game.placePlayer({ x: doorway, y: home!.floor, z: south + 0.6 });
    travel(game, NORTH, walking, () => false, 0.3);
    expect(where(game).z).toBeGreaterThan(south - HOME.wall / 2);
  });
});

describe("The Home's rooms", () => {
  const { furniture } = home!;
  const onFloor = (y: number) => furniture.filter(({ box }) => Math.abs(box.center.y - box.halfExtents.y - y) < 0.05).map(({ kind }) => kind);
  /** Where a piece stands, in metres from the house's north-west corner. */
  const placed = (kind: string) => furniture.filter((piece) => piece.kind === kind).map(({ box }) => ({ x: box.center.x - west, z: box.center.z - north }));

  it('downstairs: a bathroom, a dressing room with a laundry basket, and a hall with two sofas round a low table, plants in pots', () => {
    expect(onFloor(home!.floor).sort()).toEqual(
      ['coffee-table', 'laundry-basket', 'plant', 'plant', 'shower', 'sink', 'sofa', 'sofa', 'toilet', 'wardrobe'].sort(),
    );
  });

  it('upstairs: a hall with a bar and a billiard table, a bedroom with a double bed and a nightstand, one with a single bed and a wardrobe', () => {
    expect(onFloor(home!.upstairs).sort()).toEqual(
      [
        'arcade', 'arcade', 'bar', 'bar-shelf', 'bar-stool', 'bar-stool', 'bar-stool', 'billiards', 'coffee-table', 'cue-rack', 'desk',
        'desk-chair', 'double-bed', 'nightstand', 'plant', 'plant', 'plant', 'single-bed', 'sofa', 'tv-stand', 'wardrobe',
      ].sort(),
    );
    // The two beds in rooms of their own, along the front, apart.
    const [double] = placed('double-bed');
    const [single] = placed('single-bed');
    expect(double!.z).toBeGreaterThan(8);
    expect(single!.z).toBeGreaterThan(8);
    expect(Math.abs(double!.x - single!.x)).toBeGreaterThan(4);
    // The desk and its chair in the second bedroom, with the single bed.
    for (const kind of ['desk', 'desk-chair']) {
      const [{ x, z }] = placed(kind) as [{ x: number; z: number }];
      expect(z, kind).toBeGreaterThan(7.8);
      expect(x, kind).toBeGreaterThan(6.9);
      expect(x, kind).toBeLessThan(13.2);
    }
  });

  it('upstairs, a full-size billiard table, a rack for the cues on the wall beside it, room all round it to play', () => {
    const table = furniture.find(({ kind }) => kind === 'billiards')!.box;
    const rack = furniture.find(({ kind }) => kind === 'cue-rack')!.box;
    const [long, short] = [table.halfExtents.x, table.halfExtents.z].sort((a, b) => b - a).map((half) => 2 * half);
    expect(long).toBeGreaterThanOrEqual(2.9);
    expect(short).toBeGreaterThanOrEqual(1.6);
    const gap = (axis: 'x' | 'z') => Math.max(0, Math.abs(table.center[axis] - rack.center[axis]) - table.halfExtents[axis] - rack.halfExtents[axis]);
    expect(Math.hypot(gap('x'), gap('z'))).toBeLessThan(2);
    // A cue's length clear of everything round it, but where its rack stands.
    const others = [...furniture.filter(({ kind }) => kind !== 'billiards' && kind !== 'cue-rack').map(({ box }) => box), ...home!.partitions.flatMap(({ pieces }) => pieces)];
    const reach = 1.2;
    for (const other of others.filter(({ center, halfExtents }) => center.y - halfExtents.y > home!.upstairs - 0.05)) {
      const near = (['x', 'z'] as const).every((axis) => Math.abs(other.center[axis] - table.center[axis]) < other.halfExtents[axis] + table.halfExtents[axis] + reach);
      expect(near, `${other.center.x - west}, ${other.center.z - north}`).toBe(false);
    }
  });

  it('every piece of furniture stands inside the house, clear of every other and of the walls between the rooms', () => {
    const solids = [...furniture.map(({ box }) => box), ...home!.partitions.flatMap(({ pieces }) => pieces)];
    const overlap = (a: (typeof solids)[number], b: (typeof solids)[number]) =>
      (['x', 'y', 'z'] as const).every((axis) => Math.abs(a.center[axis] - b.center[axis]) < a.halfExtents[axis] + b.halfExtents[axis] - 1e-6);
    for (const { kind, box } of furniture) {
      expect(inside(box.center, house), kind).toBe(true);
      for (const other of solids) if (other !== box) expect(overlap(box, other), kind).toBe(false);
    }
  });

  it("each storey's rooms floor the whole inside of the house, none over another, but for the stairwell upstairs", () => {
    const { wall } = HOME;
    const within = { west: west + wall, east: split - wall, north: north + wall, south: south - wall };
    type Area = typeof within;
    const size = ({ west: w, east: e, north: n, south: s }: Area) => Math.max(0, e - w) * Math.max(0, s - n);
    const common = (a: Area, b: Area) => ({ west: Math.max(a.west, b.west), east: Math.min(a.east, b.east), north: Math.max(a.north, b.north), south: Math.min(a.south, b.south) });
    for (const storey of [0, 1] as const) {
      const areas = home!.rooms.filter((room) => room.storey === storey).flatMap(({ areas }) => areas);
      for (const area of areas) expect(size(common(area, within))).toBeCloseTo(size(area));
      areas.forEach((a, i) => areas.slice(i + 1).forEach((b) => expect(size(common(a, b))).toBeCloseTo(0)));
      const open = storey === 1 ? size(common(home!.stairwell, within)) : 0;
      expect(areas.reduce((sum, area) => sum + size(area), 0)).toBeCloseTo(size(within) - open);
      if (storey === 1) for (const area of areas) expect(size(common(area, home!.stairwell))).toBeCloseTo(0);
    }
  });

  it('each piece of furniture stands in a room on its storey: the fittings in the bathroom, the beds in the bedrooms', () => {
    const roomOf = ({ box }: (typeof furniture)[number]) => {
      const storey = Math.abs(box.center.y - box.halfExtents.y - home!.floor) < 0.05 ? 0 : 1;
      const { x, z } = box.center;
      return home!.rooms.filter((room) => room.storey === storey && room.areas.some((a) => x > a.west && x < a.east && z > a.north && z < a.south)).map(({ name }) => name);
    };
    for (const piece of furniture) expect(roomOf(piece), piece.kind).toHaveLength(1);
    const expected: Record<string, string> = {
      shower: 'bathroom', toilet: 'bathroom', sink: 'bathroom', 'laundry-basket': 'dressing-room', billiards: 'upstairs-hall',
      bar: 'upstairs-hall', 'tv-stand': 'upstairs-hall', 'double-bed': 'first-bedroom', nightstand: 'first-bedroom',
      'single-bed': 'second-bedroom', desk: 'second-bedroom', 'desk-chair': 'second-bedroom',
    };
    for (const piece of furniture.filter(({ kind }) => kind in expected)) expect(roomOf(piece), piece.kind).toEqual([expected[piece.kind]]);
  });

  it('the Player walks from the hall through its doorway into the bathroom', async () => {
    const bathroom = home!.partitions.find(({ name }) => name === 'bathroom-front')!;
    const [doorway] = bathroom.doors;
    const middle = (doorway!.from + doorway!.to) / 2;
    const game = await startingAt({ x: middle, z: north + 6.5 });
    hold(game, NO_INPUT, 0.5);
    travel(game, NORTH, walking, ({ z }) => z < north + 3, 3);
    expect(where(game).z).toBeLessThan(north + 3);
  });

  it('upstairs, the Player walks from the top of the stairs through the hall into the second bedroom', async () => {
    const [bottom] = home!.stairs;
    const bedrooms = home!.partitions.find(({ name }) => name === 'bedrooms-back')!;
    const [, doorway] = bedrooms.doors;
    const middle = (doorway!.from + doorway!.to) / 2;
    const game = await startingAt({ x: bottom!.center.x - bottom!.halfExtents.x - 1, z: bottom!.center.z });
    hold(game, NO_INPUT, 0.5);
    travel(game, EAST, walking, ({ x }) => x > west + 13.5, 6);
    travel(game, SOUTH, walking, ({ z }) => z > north + 6.5, 4);
    travel(game, WEST, walking, ({ x }) => x < middle, 4);
    travel(game, SOUTH, walking, ({ z }) => z > north + 9.5, 3);
    const { y, z } = where(game);
    expect(y).toBeCloseTo(home!.upstairs, 1);
    expect(z).toBeGreaterThan(north + 9.5);
  });
});
