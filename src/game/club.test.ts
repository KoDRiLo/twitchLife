import { describe, expect, it } from 'vitest';
import { CLUB } from './club';
import { coralBay } from './coralBay';
import { buildCity } from './district';
import { oceanStrip as oceanStripDefinition } from './districts/oceanStrip';
import { createGame, NO_INPUT } from './game';
import { sidewalkGraph } from './pedestrians';
import { hold, NORTH, startingIn, tilePoint, travel, walking, WEST, where } from './testing';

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
    expect(west).toBeCloseTo(tilePoint(oceanStrip, 35, 0).x);
    expect(east).toBeCloseTo(tilePoint(oceanStrip, 37, 0).x);
    expect(north).toBeCloseTo(tilePoint(oceanStrip, 0, 3).z);
    expect(south).toBeCloseTo(tilePoint(oceanStrip, 0, 5).z);
    const within = ({ x, z }: { x: number; z: number }) => x > west && x < east && z > north && z < south;
    expect(city.solids.filter(({ kind, box }) => kind === 'building' && within(box.center))).toEqual([]);
    expect(city.landmarks.some(({ name, kind }) => name === 'club' && kind === 'place')).toBe(true);
  });

  it('the Player walks in through its door, across the dance floor and up onto the stage', async () => {
    const game = await startingAt(doorstep);
    hold(game, NO_INPUT, 0.5);
    travel(game, NORTH, walking, ({ z }) => z < danceFloor.north + 0.3, 4);
    expect(inside(where(game))).toBe(true);
    const onDanceFloor = where(game);
    expect(onDanceFloor.x).toBeGreaterThan(danceFloor.west);
    expect(onDanceFloor.x).toBeLessThan(danceFloor.east);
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
    travel(game, NORTH, walking, ({ z }) => z < south - 5, 3);
    travel(game, WEST, walking, () => false, 3);
    const counter = club!.props.find(({ kind }) => kind === 'bar')!.box;
    expect(where(game).x).toBeGreaterThan(counter.center.x + counter.halfExtents.x);
    // Outside, walking at its east wall, they stop at it.
    const outside = await startingAt({ x: east + 2, z: (north + south) / 2 });
    hold(outside, NO_INPUT, 0.5);
    travel(outside, WEST, walking, () => false, 2);
    expect(where(outside).x).toBeGreaterThan(east);
  });

  it("Pedestrians' ways keep out of the Home and the Club", () => {
    const buildings = [...city.homes.flatMap(({ house, garage }) => [house, garage]), ...city.clubs.map(({ building }) => building)];
    const nodes = sidewalkGraph(city).filter(({ position: { x, z } }) =>
      buildings.some(({ center: c, halfExtents: h }) => Math.abs(x - c.x) < h.x && Math.abs(z - c.z) < h.z),
    );
    expect(nodes).toEqual([]);
  });
});
