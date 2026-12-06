import { describe, expect, it } from 'vitest';
import { CLUB } from './club';
import { coralBay } from './coralBay';
import { buildCity } from './district';
import { oceanStrip as oceanStripDefinition } from './districts/oceanStrip';
import { createGame, NO_INPUT } from './game';
import { sidewalkGraph } from './pedestrians';
import { hold, NORTH, SOUTH, startingIn, tilePoint, travel, walking, WEST, where } from './testing';

const city = buildCity(coralBay);
const oceanStrip = city.districts.find(({ name }) => name === 'Ocean Strip')!;
const [club] = city.clubs;
const { building, stage, danceFloor } = club!;
const [west, east] = [building.center.x - building.halfExtents.x, building.center.x + building.halfExtents.x];
const [north, south] = [building.center.z - building.halfExtents.z, building.center.z + building.halfExtents.z];
const inside = ({ x, z }: { x: number; z: number }) => x > west + CLUB.wall && x < east - CLUB.wall && z > north + CLUB.wall && z < south - CLUB.wall;
/** Ocean Strip's tile units of a point. */
const toTiles = ({ x, z }: { x: number; z: number }) => ({
  col: (x - tilePoint(oceanStrip, 0, 0).x) / oceanStrip.grid.tileSize,
  row: (z - tilePoint(oceanStrip, 0, 0).z) / oceanStrip.grid.tileSize,
});
const startingAt = (point: { x: number; z: number }) => createGame(buildCity(startingIn(coralBay, oceanStripDefinition, toTiles(point))));
/** Just outside the door, on the sidewalk. */
const doorstep = { x: (club!.door.from + club!.door.to) / 2, z: south + 2 };

describe('The Club', () => {
  it("stands in Ocean Strip beside the Home, where the block's tall buildings were, and nothing of them is left", () => {
    expect(city.clubs).toHaveLength(1);
    expect(west).toBeCloseTo(tilePoint(oceanStrip, 34, 0).x);
    expect(east).toBeCloseTo(tilePoint(oceanStrip, 38, 0).x);
    expect(north).toBeCloseTo(tilePoint(oceanStrip, 0, 2).z);
    expect(south).toBeCloseTo(tilePoint(oceanStrip, 0, 5).z);
    const within = ({ x, z }: { x: number; z: number }) => x > west && x < east && z > north && z < south;
    expect(city.solids.filter(({ kind, box }) => kind === 'building' && within(box.center))).toEqual([]);
    expect(city.landmarks.some(({ name, kind }) => name === 'club' && kind === 'place')).toBe(true);
  });

  it('the Player walks in through its door, down the corridor past the cloakroom, across the dance floor and up onto the stage', async () => {
    const game = await startingAt(doorstep);
    hold(game, NO_INPUT, 0.5);
    travel(game, NORTH, walking, ({ z }) => z < club!.corridor.south - 1, 2);
    const inCorridor = where(game);
    expect(inCorridor.x).toBeGreaterThan(club!.corridor.west);
    expect(inCorridor.x).toBeLessThan(club!.corridor.east);
    travel(game, NORTH, walking, ({ z }) => z < danceFloor.z, 4);
    expect(inside(where(game))).toBe(true);
    expect(Math.hypot(where(game).x - danceFloor.x, where(game).z - danceFloor.z)).toBeLessThan(danceFloor.radius);
    // On, up the stage's low edge, to the DJ's booth: they stand on the stage there.
    travel(game, NORTH, walking, () => false, 1);
    const stageTop = stage.center.y + stage.halfExtents.y;
    expect(where(game).y).toBeCloseTo(stageTop, 1);
    expect(where(game).z).toBeLessThan(stage.center.z + stage.halfExtents.z);
  });

  it('its walls and its bar stop the Player', async () => {
    // Walking west across the room, they stop at the bar's stools.
    const game = await startingAt(doorstep);
    hold(game, NO_INPUT, 0.5);
    travel(game, NORTH, walking, ({ z }) => z < north + 3.9, 6);
    travel(game, WEST, walking, () => false, 4);
    const counter = club!.props.find(({ kind }) => kind === 'bar')!.box;
    expect(where(game).x).toBeGreaterThan(counter.center.x + counter.halfExtents.x);
    // Outside, walking at its east wall, they stop at it.
    const outside = await startingAt({ x: east + 2, z: (north + south) / 2 });
    hold(outside, NO_INPUT, 0.5);
    travel(outside, WEST, walking, () => false, 2);
    expect(where(outside).x).toBeGreaterThan(east);
  });

  it('the Player climbs the stairs along the east wall to the gallery, and walks into a karaoke room', async () => {
    const [bottom] = club!.stairs;
    const game = await startingAt({ x: bottom!.center.x, z: bottom!.center.z - bottom!.halfExtents.z - 1 });
    hold(game, NO_INPUT, 0.5);
    travel(game, SOUTH, walking, ({ z }) => z > club!.gallery + 0.6, 6);
    expect(where(game).y).toBeCloseTo(club!.upstairs, 1);
    const room = club!.karaoke[3]!;
    travel(game, WEST, walking, ({ x }) => x < (room.west + room.east) / 2, 3);
    travel(game, SOUTH, walking, ({ z }) => z > room.north + 1, 3);
    const { x, y, z } = where(game);
    expect(y).toBeCloseTo(club!.upstairs, 1);
    expect(x).toBeGreaterThan(room.west);
    expect(x).toBeLessThan(room.east);
    expect(z).toBeGreaterThan(room.north);
  });

  it('upstairs four karaoke rooms, each with its screen, two microphones and sofas; downstairs a cloakroom with coats', () => {
    const upstairs = club!.props.filter(({ box }) => box.center.y - box.halfExtents.y > club!.upstairs - 0.05);
    for (const room of club!.karaoke) {
      const kinds = upstairs
        .filter(({ box: { center: c } }) => c.x > room.west && c.x < room.east && c.z > room.north && c.z < room.south)
        .map(({ kind }) => kind);
      expect(kinds.filter((kind) => kind === 'karaoke-screen')).toHaveLength(1);
      expect(kinds.filter((kind) => kind === 'mic-stand')).toHaveLength(2);
      expect(kinds.filter((kind) => kind === 'sofa')).toHaveLength(2);
    }
    const { cloakroom } = club!;
    const racks = club!.props.filter(({ kind, box: { center: c } }) => kind === 'coat-rack' && c.x > cloakroom.west && c.x < cloakroom.east && c.z > cloakroom.north);
    expect(racks.length).toBeGreaterThan(0);
    expect(club!.props.some(({ kind }) => kind === 'cloak-counter')).toBe(true);
  });

  it("Pedestrians' ways keep out of the Home and the Club", () => {
    const buildings = [...city.homes.flatMap(({ house, garage }) => [house, garage]), ...city.clubs.map(({ building }) => building)];
    const nodes = sidewalkGraph(city).filter(({ position: { x, z } }) =>
      buildings.some(({ center: c, halfExtents: h }) => Math.abs(x - c.x) < h.x && Math.abs(z - c.z) < h.z),
    );
    expect(nodes).toEqual([]);
  });
});
