import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, CONCRETE_FENCE, HOSPITAL_HEIGHTS, tileAt, type CityDefinition, type DistrictDefinition, type Doorway } from './district';
import { coralHeights as coralHeightsDefinition } from './districts/coralHeights';
import { PALM_KINDS } from './fixtures';
import { createGame, NO_INPUT } from './game';
import { driving, hold, startingIn, tilePoint, travel, walking, WEST, where } from './testing';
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
    expect(heights[0]).toBeCloseTo(HOSPITAL_HEIGHTS.tall);
    expect(heights).toContain(HOSPITAL_HEIGHTS.middle);
    expect(heights.filter((height) => height === HOSPITAL_HEIGHTS.low)).toHaveLength(2);
    // The main entrance is in the middle block, the emergency entrance in the one-storey one.
    const blockBehind = ({ at, heading }: Doorway) => {
      const inside = { x: at.x + Math.sin(heading), z: at.z + Math.cos(heading) };
      return hospital!.blocks.find(({ center: c, halfExtents: h }) => Math.abs(inside.x - c.x) < h.x && Math.abs(inside.z - c.z) < h.z)!;
    };
    expect(blockBehind(hospital!.main).halfExtents.y * 2).toBeCloseTo(HOSPITAL_HEIGHTS.middle);
    expect(blockBehind(hospital!.emergency).halfExtents.y * 2).toBeCloseTo(HOSPITAL_HEIGHTS.low);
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
