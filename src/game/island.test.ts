import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, SURFACE_TOP } from './district';
import { coralHeights as coralHeightsDefinition } from './districts/coralHeights';
import { createGame, NO_INPUT } from './game';
import { boulderPoints, FIXTURE_SHAPES, isSeaRock, SEA_ROCK_KINDS, seaRockPoints } from './fixtures';
import { groundDistance } from './geometry';
import { hillHeight, LIGHTHOUSE, ROPE_BRIDGE, ropeBridgeShape } from './island';
import { EAST, hold, NORTH, SOUTH, startingIn, tilePoint, travel, walking, where } from './testing';

const city = buildCity(coralBay);
const coralHeights = city.districts.find(({ name }) => name === 'Coral Heights')!;
const hill = city.hills.find(({ lighthouse }) => lighthouse)!;
const [bridge] = city.ropeBridges;
/** The Player starting `col` and `row` tiles into Coral Heights. */
const startingAt = (col: number, row: number) => createGame(buildCity(startingIn(coralBay, coralHeightsDefinition, { col, row })));
/** On the promenade, just west of the stairs up to the rope bridge. */
const byTheStairs = () => startingAt(26.3, 32.5);
/** The open water between the rocky shore and the island's cliffs, which the rope bridge spans. */
const shoreEdge = tilePoint(coralHeights, 44, 0).x;
const gap = { west: shoreEdge + 2, east: hill.centre.x - hill.foot - 1 };

describe('The lighthouse island', () => {
  it('stands out at sea north of the river, off the rocky shore, its sides cliffs, the lighthouse on its top', () => {
    const river = tilePoint(coralHeights, 0, 44).z;
    expect(hill.centre.z).toBeLessThan(river);
    expect(gap.east - gap.west).toBeGreaterThan(20);
    // Cliffs: it rises from the seabed to its top far more steeply than anyone can climb.
    expect((hill.height - hill.base) / (hill.foot - hill.top)).toBeGreaterThan(2);
    expect(city.landmarks.find(({ label }) => label === 'Маяк')).toBeDefined();
  });

  it("palms grow on the island's top, but not on the way from the rope bridge to the lighthouse", () => {
    const palms = city.fixtures.filter(
      ({ kind, position }) => kind.endsWith('palm') && groundDistance(position, { ...hill.centre, y: 0 }) < hill.foot,
    );
    expect(palms.length).toBeGreaterThan(3);
    for (const { position } of palms) {
      expect(position.y).toBeCloseTo(hillHeight(hill, position)!, 1);
      expect(position.y).toBeCloseTo(hill.height, 0);
      const onTheWay = position.x > bridge!.to.x - 2 && position.x < hill.centre.x && Math.abs(position.z - hill.centre.z) < 3;
      expect(onTheWay).toBe(false);
    }
  });

  it('boulders lie at the foot of its cliffs, out of the water', () => {
    const boulders = city.fixtures.filter(({ kind, position }) => {
      const r = groundDistance(position, { ...hill.centre, y: 0 });
      return kind === 'boulder' && r > hill.top && r < hill.foot + 4;
    });
    expect(boulders.length).toBeGreaterThan(8);
  });

  it('Sea Rocks of every kind rise out of the deep water all round it, off its foot', () => {
    const rocks = city.fixtures.filter(({ kind }) => isSeaRock(kind));
    expect(rocks.length).toBeGreaterThanOrEqual(8);
    expect(new Set(rocks.map(({ kind }) => kind))).toEqual(new Set(SEA_ROCK_KINDS));
    const quarters = new Set<number>();
    for (const rock of rocks) {
      const { position } = rock;
      const r = groundDistance(position, { ...hill.centre, y: 0 });
      expect(r).toBeGreaterThan(hill.foot);
      expect(r).toBeLessThan(hill.foot + 20);
      // Standing on the seabed, their tops well out of the water.
      expect(position.y).toBeLessThan(hill.base);
      expect(position.y + FIXTURE_SHAPES[rock.kind].height * rock.scale).toBeGreaterThan(city.waterLevel + 0.5);
      quarters.add(Math.floor(((Math.atan2(position.z - hill.centre.z, position.x - hill.centre.x) + Math.PI) / (Math.PI * 2)) * 4) % 4);
    }
    expect(quarters.size).toBe(4);
  });

  it('no Sea Rock stands in the way of the rope bridge or in another', () => {
    const rocks = city.fixtures.filter(({ kind }) => isSeaRock(kind));
    const reaches = rocks.map((rock) => ({
      rock,
      reach: Math.max(...seaRockPoints({ ...rock, kind: rock.kind as (typeof SEA_ROCK_KINDS)[number] }).map(({ x, z }) => Math.hypot(x, z))),
    }));
    for (const { rock, reach } of reaches) {
      // Not under the bridge's span: between the shore and the island, close to its line.
      const underTheBridge = rock.position.x > bridge!.from.x && rock.position.x < bridge!.to.x && Math.abs(rock.position.z - bridge!.from.z) < reach + 1;
      expect(underTheBridge).toBe(false);
      for (const other of reaches) {
        if (other.rock === rock) continue;
        expect(groundDistance(rock.position, other.rock.position)).toBeGreaterThan(Math.min(reach, other.reach));
      }
    }
  });

  it('from the promenade the Player climbs the stairs, crosses the rope bridge and walks to the lighthouse', async () => {
    const game = await byTheStairs();
    hold(game, NO_INPUT, 1);
    let lowestOverWater = Infinity;
    let drowned = false;
    travel(game, EAST, walking, ({ x }) => x > hill.centre.x, 30, (at) => {
      if (at.x > gap.west && at.x < gap.east) lowestOverWater = Math.min(lowestOverWater, at.y);
      drowned ||= game.snapshot().player.movement === 'drowning';
    });

    expect(drowned).toBe(false);
    expect(lowestOverWater).toBeGreaterThan(3);
    // On the island's top, stopped by the lighthouse's wall.
    expect(where(game).y).toBeCloseTo(hill.height, 0);
    const fromLighthouse = groundDistance(where(game), { ...hill.centre, y: 0 });
    expect(fromLighthouse).toBeGreaterThan(LIGHTHOUSE.radius);
    expect(fromLighthouse).toBeLessThan(LIGHTHOUSE.radius + 1);
  });

  it("the rope bridge reaches the island's top at its edge: nowhere does its deck sink into the hill", () => {
    const { plank } = ropeBridgeShape(bridge!);
    let deepest = 0;
    for (let i = 0; i <= 400; i++) {
      for (const side of [-ROPE_BRIDGE.width / 2, 0, ROPE_BRIDGE.width / 2]) {
        const point = plank(i / 400, side);
        deepest = Math.max(deepest, (hillHeight(hill, point) ?? -Infinity) - point.y);
      }
    }
    expect(deepest).toBeLessThan(0.02);
  });

  it("the rope bridge's nets keep the Player from stepping off its sides", async () => {
    const game = await byTheStairs();
    hold(game, NO_INPUT, 1);
    const middle = (gap.west + gap.east) / 2;
    travel(game, EAST, walking, ({ x }) => x > middle, 20);
    const across = where(game).z;
    for (const yaw of [NORTH, SOUTH]) {
      travel(game, yaw, walking, () => false, 2);
      expect(where(game).y).toBeGreaterThan(3);
      expect(Math.abs(where(game).z - across)).toBeLessThan(1);
    }
  });

  it('falling off its cliffs into the sea, the Player Drowns, and Respawns at the Hospital', async () => {
    const col = (hill.centre.x - tilePoint(coralHeights, 0, 0).x) / coralHeights.grid.tileSize;
    const row = (hill.centre.z - 8 - tilePoint(coralHeights, 0, 0).z) / coralHeights.grid.tileSize;
    const game = await startingAt(col, row);
    hold(game, NO_INPUT, 1);
    expect(where(game).y).toBeCloseTo(hill.height, 0);
    travel(game, NORTH, walking, () => game.snapshot().player.movement === 'drowning', 15);
    expect(game.snapshot().player.movement).toBe('drowning');
    // The fall into the sea did them no harm: Drowning does.
    expect(game.drainEvents().filter((event) => event.type === 'player-damaged' && event.cause === 'fall')).toEqual([]);
    hold(game, NO_INPUT, 10);
    const respawn = game.drainEvents().find(({ type }) => type === 'respawn');
    expect(respawn).toMatchObject({ subject: 'player', landmark: 'heights-hospital-entrance' });
  });
});

describe('The rocky shore', () => {
  it('north of the river, by the island, the shore is rocks strewn with boulders, the sea deep right off them', () => {
    const rows = coralHeights.grid.kinds.flatMap((kinds, row) => (kinds[42] === 'rocks' ? [row] : []));
    expect(rows.length).toBeGreaterThan(10);
    for (const row of rows) expect(coralHeights.grid.kinds[row]![44]).toBe('deep-water');
    const onRocks = city.fixtures.filter(({ kind, position }) => {
      const col = Math.floor((position.x - tilePoint(coralHeights, 0, 0).x) / coralHeights.grid.tileSize);
      return kind === 'boulder' && col >= 41 && col <= 44 && position.z > tilePoint(coralHeights, 0, rows[0]!).z;
    });
    expect(onRocks.length).toBeGreaterThan(15);
  });

  it('is thick with boulders: big ones along its edge, more further in, great ones rising out of the sea just off it', () => {
    const west = tilePoint(coralHeights, 0, 0).x;
    const { tileSize, kinds } = coralHeights.grid;
    const tilesOfRock = kinds.flat().filter((kind) => kind === 'rocks').length;
    const kindAt = ({ x, z }: { x: number; z: number }) =>
      kinds[Math.floor((z - tilePoint(coralHeights, 0, 0).z) / tileSize)]?.[Math.floor((x - west) / tileSize)];
    const boulders = coralHeights.fixtures.filter(({ kind }) => kind === 'boulder');
    const standing = boulders.filter(({ position }) => kindAt(position) === 'rocks' && position.y >= SURFACE_TOP.rocks - 0.01);
    expect(standing.length).toBeGreaterThan(tilesOfRock * 2.5);
    const outAtSea = boulders.filter(({ position }) => kindAt(position) === 'deep-water' && Math.abs(position.x - tilePoint(coralHeights, 44, 0).x) < tileSize * 1.5);
    expect(outAtSea.length).toBeGreaterThan(tilesOfRock / 6);
    // Each well out of the water.
    for (const boulder of outAtSea) expect(Math.max(...boulderPoints(boulder).map(({ y }) => y)) + boulder.position.y).toBeGreaterThan(1);
  });

  it('its floor is not flat: humps of rock break through it all over, low enough to step up onto', () => {
    const west = tilePoint(coralHeights, 0, 0).x;
    const { tileSize, kinds } = coralHeights.grid;
    const kindAt = ({ x, z }: { x: number; z: number }) =>
      kinds[Math.floor((z - tilePoint(coralHeights, 0, 0).z) / tileSize)]?.[Math.floor((x - west) / tileSize)];
    const humps = coralHeights.fixtures.filter(({ kind, position }) => kind === 'boulder' && kindAt(position) === 'rocks' && position.y < SURFACE_TOP.rocks - 0.3);
    expect(humps.length).toBeGreaterThan(kinds.flat().filter((kind) => kind === 'rocks').length * 4);
    for (const hump of humps) {
      const above = Math.max(...boulderPoints(hump).map(({ y }) => y)) + hump.position.y - SURFACE_TOP.rocks;
      expect(above).toBeGreaterThan(0);
      expect(above).toBeLessThan(0.35);
    }
  });

  it("the rope bridge's stairs come down onto the rocks, well clear of the promenade, its platform out over the water", () => {
    const { at, stairsFoot, stairsTop } = ropeBridgeShape(bridge!);
    const west = tilePoint(coralHeights, 0, 0).x;
    const kindAt = (x: number) => coralHeights.grid.kinds[32]![Math.floor((x - west) / coralHeights.grid.tileSize)];
    expect(kindAt(at(stairsFoot - 1.5, 0, 0).x)).toBe('rocks');
    expect(kindAt(at(stairsTop + ROPE_BRIDGE.platform, 0, 0).x)).toBe('deep-water');
  });
});
