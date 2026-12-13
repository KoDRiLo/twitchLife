import { describe, expect, it } from 'vitest';
import {
  BRIDGE_DECK_TOP,
  buildDistrict,
  FOUNTAIN,
  MALL_HEIGHT,
  playerStart,
  SURFACE_TOP,
  vehicleParkings,
  type DistrictDefinition,
} from './district';
import { oceanStrip } from './districts/oceanStrip';
import { createGame, NO_INPUT } from './game';
import { hold } from './testing';
import { VEHICLE_KINDS } from './vehicleTypes';

/** A small valid District: road with sidewalks, one building, beach and sea on the east. */
const tiny: DistrictDefinition = {
  name: 'Tiny',
  tileSize: 4,
  rows: [
    '-----ssW', //
    '-55--ssW',
    '-55--ssW',
    '.......W',
    '-----ssW',
  ],
  landmarks: [
    { name: 'start', kind: 'player-start', at: { col: 0.5, row: 3.5 } },
    { name: 'parking', kind: 'vehicle-parking', vehicle: 'sedan-sports', at: { col: 3.5, row: 3.5 } },
  ],
};

/** Who is parked where in `layout`. */
const vehiclesIn = (layout: ReturnType<typeof buildDistrict>) =>
  vehicleParkings(layout).map(({ name, vehicle, heading }) => ({ name, vehicle, heading }));

const withRows = (rows: string[]): DistrictDefinition => ({ ...tiny, rows });
const withLandmarks = (landmarks: DistrictDefinition['landmarks']): DistrictDefinition => ({
  ...tiny,
  landmarks,
});

describe('District', () => {
  it('Ocean Strip builds, and the Player starts on its player-start Landmark', async () => {
    const layout = buildDistrict(oceanStrip);
    const start = playerStart(layout);

    const game = await createGame(layout);
    hold(game, NO_INPUT, 0.5);

    const { position, onGround } = game.snapshot().player;
    expect(onGround).toBe(true);
    expect(position.x).toBeCloseTo(start.position.x, 1);
    expect(position.z).toBeCloseTo(start.position.z, 1);
    expect(position.y).toBeCloseTo(start.position.y, 1);
  });

  it('exposes the tile grid, so scenery can be placed by tile', () => {
    const { grid } = buildDistrict(tiny);
    expect(grid.columns).toBe(8);
    expect(grid.rows).toBe(5);
    expect(grid.tileSize).toBe(4);
    expect(grid.kinds[1]![1]).toBe('building');
    expect(grid.kinds[3]![0]).toBe('road');
    expect(grid.kinds[0]![7]).toBe('deep-water');
  });

  it('Ocean Strip names its places: pier, beach hotel and park', () => {
    const names = buildDistrict(oceanStrip).landmarks.map((landmark) => landmark.name);
    expect(names).toEqual(expect.arrayContaining(['pier', 'beach-hotel', 'park']));
  });

  it('rejects an unknown tile and says where it is', () => {
    expect(() => buildDistrict(withRows(['-----ssW', '-55--sXW', '-55--ssW', '.......W', '-----ssW']))).toThrow(
      /unknown tile "X" at row 1, column 6/,
    );
  });

  it('rejects rows of different lengths', () => {
    expect(() => buildDistrict(withRows(['-----ssW', '-55--ss', '-55--ssW', '.......W', '-----ssW']))).toThrow(
      /row 1 has 7 tiles, expected 8/,
    );
  });

  it('rejects a District without a required Landmark', () => {
    expect(() => buildDistrict(withLandmarks(tiny.landmarks.filter((l) => l.kind !== 'vehicle-parking')))).toThrow(
      /needs a "vehicle-parking" Landmark/,
    );
  });

  it('rejects a breakable-prop Landmark that does not say which prop stands there, and a prop on any other', () => {
    const add = (landmark: DistrictDefinition['landmarks'][number]) => withLandmarks([...tiny.landmarks, landmark]);
    const at = tiny.landmarks[0]!.at;
    expect(() => buildDistrict(add({ name: 'box', kind: 'breakable-prop', at }))).toThrow(/Landmark "box"/);
    expect(() => buildDistrict(add({ name: 'pier', kind: 'place', prop: 'crate', at }))).toThrow(/Landmark "pier"/);
    expect(buildDistrict(add({ name: 'box', kind: 'breakable-prop', prop: 'crate', at })).landmarks).toContainEqual(
      expect.objectContaining({ name: 'box', prop: 'crate' }),
    );
  });

  it('parks a named Vehicle on each vehicle-parking Landmark, facing the way it says (north if it does not)', () => {
    const add = (landmark: DistrictDefinition['landmarks'][number]) => withLandmarks([...tiny.landmarks, landmark]);
    const at = { col: 2.5, row: 3.5 };
    const layout = buildDistrict(add({ name: 'van', kind: 'vehicle-parking', vehicle: 'van', facing: 'west', at }));
    expect(vehiclesIn(layout)).toEqual([
      { name: 'parking', vehicle: 'sedan-sports', heading: 0 },
      { name: 'van', vehicle: 'van', heading: Math.PI / 2 },
    ]);
    expect(() => buildDistrict(add({ name: 'nothing', kind: 'vehicle-parking', at }))).toThrow(/Landmark "nothing"/);
    expect(() => buildDistrict(add({ name: 'pier', kind: 'place', vehicle: 'van', at }))).toThrow(/Landmark "pier"/);
    expect(() => buildDistrict(add({ name: 'pier', kind: 'place', facing: 'east', at }))).toThrow(/Landmark "pier"/);
  });

  it('rejects a Landmark outside the District, in the water or inside a building', () => {
    const at = (col: number, row: number) =>
      withLandmarks([...tiny.landmarks, { name: 'odd', kind: 'place', at: { col, row } }]);

    expect(() => buildDistrict(at(20, 1))).toThrow(/Landmark "odd" is outside the District/);
    expect(() => buildDistrict(at(7.5, 2))).toThrow(/Landmark "odd" is in the water/);
    expect(() => buildDistrict(at(1.5, 1.5))).toThrow(/Landmark "odd" is inside a building/);
  });

  it('rejects two Landmarks with the same name', () => {
    expect(() =>
      buildDistrict(withLandmarks([...tiny.landmarks, { ...tiny.landmarks[1]!, kind: 'place' }])),
    ).toThrow(/Landmark name "parking" is used twice/);
  });

  it('the Player cannot walk through a building', async () => {
    // Start on the road right below the building (columns 1-2, rows 1-2) and run north into its south face.
    const layout = buildDistrict(
      withLandmarks(tiny.landmarks.map((l) => (l.kind === 'player-start' ? { ...l, at: { col: 1.5, row: 3.5 } } : l))),
    );
    const game = await createGame(layout);
    hold(game, NO_INPUT, 0.3);
    const startZ = game.snapshot().player.position.z;

    hold(game, { ...NO_INPUT, move: { x: 0, z: 1 }, run: true }, 2);

    const buildingSouthFace = -layout.depth / 2 + 3 * tiny.tileSize;
    const { z } = game.snapshot().player.position;
    expect(z).toBeLessThan(startZ - 1); // it did run north
    expect(z).toBeGreaterThan(buildingSouthFace);
    expect(z).toBeLessThan(buildingSouthFace + 0.6); // stopped right at the wall
  });

  it('the Player can wade into shallow water and walk back out onto the beach', async () => {
    const shore: DistrictDefinition = {
      ...tiny,
      rows: ['---ss~~W', '---ss~~W', '---ss~~W'],
      landmarks: [
        { name: 'start', kind: 'player-start', at: { col: 4.5, row: 1.5 } },
        { name: 'parking', kind: 'vehicle-parking', vehicle: 'sedan-sports', at: { col: 0.5, row: 1.5 } },
      ],
    };
    const layout = buildDistrict(shore);
    const game = await createGame(layout);
    hold(game, NO_INPUT, 0.3);
    const beachX = game.snapshot().player.position.x;

    // Yaw -90° looks east (+X), towards the sea.
    game.step({ ...NO_INPUT, look: { yaw: -Math.PI / 2, pitch: 0 } });
    hold(game, { ...NO_INPUT, move: { x: 0, z: 1 } }, 1.5);
    const wading = game.snapshot().player.position;
    expect(wading.x).toBeGreaterThan(beachX + 3);
    expect(wading.y).toBeLessThan(0);

    hold(game, { ...NO_INPUT, move: { x: 0, z: -1 } }, 2.5);
    const back = game.snapshot().player.position;
    expect(back.x).toBeLessThan(beachX);
    expect(back.y).toBeCloseTo(0, 1);
  });

  it('rejects a second player-start Landmark', () => {
    expect(() =>
      buildDistrict(withLandmarks([...tiny.landmarks, { name: 'start-2', kind: 'player-start', at: { col: 0.5, row: 4.5 } }])),
    ).toThrow(/has more than one "player-start" Landmark/);
  });

  it('A to K are towers of 10 to 20 storeys, and * is a fountain standing on the plaza', () => {
    const layout = buildDistrict(withRows(['-----ssW', '-AK--ssW', '-oo*-ssW', '.......W', '-----ssW']));
    const heights = layout.solids.filter(({ kind }) => kind === 'building').map(({ box }) => box.halfExtents.y * 2);
    expect(heights).toEqual([40, 80]);
    expect(layout.grid.kinds[2]).toEqual(['sidewalk', 'plaza', 'plaza', 'fountain', 'sidewalk', 'beach', 'beach', 'deep-water']);
    // Its basin sunk into the plaza, in a kerb, with a sculpture in the middle.
    const [basin] = layout.fountains;
    expect(basin!.center.y - basin!.halfExtents.y).toBeCloseTo(SURFACE_TOP.plaza - FOUNTAIN.depth);
    expect(layout.solids.filter(({ kind }) => kind === 'fountain').length).toBe(4);
    expect(layout.solids.some(({ kind }) => kind === 'fountain-sculpture')).toBe(true);
  });

  it('f is a Field at road level, q a concrete quay; w, c and k are a warehouse and stacks of containers', () => {
    const layout = buildDistrict(withRows(['-----ssW', '-wck-ssW', 'fffqqssW', '.......W', '-----ssW']));
    expect(layout.grid.kinds[2]!.slice(0, 5)).toEqual(['field', 'field', 'field', 'quay', 'quay']);
    expect(SURFACE_TOP.field).toBe(SURFACE_TOP.road);
    const heightOf = (kind: string) =>
      layout.solids.filter((solid) => solid.kind === kind).map(({ box }) => box.halfExtents.y * 2);
    expect(heightOf('warehouse')).toEqual([7]);
    const [two, three] = heightOf('containers');
    expect(two).toBeCloseTo(5.2);
    expect(three).toBeCloseTo(7.8);
  });

  it('y is a harbour crane: four solid legs at the corners of its tile, room to drive between them', () => {
    const layout = buildDistrict(withRows(['-----ssW', '-55--ssW', '-55qyssW', '.......W', '-----ssW']));
    expect(layout.grid.kinds[2]![4]).toBe('crane');
    const legs = layout.solids.filter(({ kind }) => kind === 'crane');
    expect(legs).toHaveLength(4);
    const xs = legs.map(({ box }) => box.center.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(tiny.tileSize * 0.6);
  });

  it('h and n are houses of one and two storeys, with a yard of park between them', () => {
    const layout = buildDistrict(withRows(['-----ssW', '-hpn-ssW', '-55--ssW', '.......W', '-----ssW']));
    const houses = layout.solids.filter(({ kind }) => kind === 'house').map(({ box }) => box.halfExtents.y * 2);
    expect(houses).toEqual([3.5, 7]);
  });

  it("the Bridge's deck stands about 4 m over the river, and ramps lead up to it", () => {
    const layout = buildDistrict({
      ...tiny,
      rows: ['--..----', '-p//-ssW', 'WW##WWWW', '-p//-ssW', '........'],
      landmarks: [
        { name: 'start', kind: 'player-start', at: { col: 0.5, row: 4.5 } },
        { name: 'parking', kind: 'vehicle-parking', vehicle: 'sedan-sports', at: { col: 5.5, row: 4.5 } },
      ],
    });
    const top = ({ box }: { box: { center: { y: number }; halfExtents: { y: number } } }) => box.center.y + box.halfExtents.y;
    const deck = layout.solids.filter(({ kind, rotation }) => kind === 'bridge-road' && !rotation);
    expect(deck.map(top)).toEqual([BRIDGE_DECK_TOP, BRIDGE_DECK_TOP]);
    expect(BRIDGE_DECK_TOP - layout.waterLevel).toBeCloseTo(4, 0);
    expect(layout.solids.filter(({ kind, rotation }) => kind === 'bridge-road' && rotation)).toHaveLength(4);
    expect(layout.grid.kinds[2]![2]).toBe('bridge-road');
  });

  it('rejects a ramp that leads to no deck, and a Landmark on the Bridge', () => {
    expect(() => buildDistrict(withRows(['-----ssW', '-55--ssW', '-55--ssW', '..//...W', '-----ssW']))).toThrow(
      /the ramp at row 3, column 2 must lead up to the Bridge's deck/,
    );
    const onBridge = { name: 'odd', kind: 'place' as const, at: { col: 4.5, row: 2.5 } };
    const bridged = ['-----ssW', '-55-/ssW', 'WWWW#WWW', '..../..W', '-----ssW'];
    expect(() => buildDistrict({ ...tiny, rows: bridged, landmarks: [...tiny.landmarks, onBridge] })).toThrow(/Landmark "odd" is on the Bridge/);
  });

  it('a low wooden fence stands where the promenade meets the beach, with an opening on every other tile', async () => {
    const seafront: DistrictDefinition = {
      name: 'Seafront',
      tileSize: 4,
      rows: ['-.=ssW', '-.=ssW', '-.=ssW'],
      landmarks: [
        { name: 'start', kind: 'player-start', at: { col: 2.5, row: 0.5 } },
        { name: 'parking', kind: 'vehicle-parking', vehicle: 'sedan-sports', at: { col: 1.5, row: 1.5 } },
      ],
    };
    const layout = buildDistrict(seafront);
    const fence = layout.solids.filter(({ kind }) => kind === 'fence');
    const promenadeEdge = -layout.width / 2 + 3 * seafront.tileSize;
    for (const { box } of fence) {
      expect(box.center.x).toBeCloseTo(promenadeEdge, 0);
      expect(box.center.y - box.halfExtents.y).toBeCloseTo(SURFACE_TOP.promenade);
      expect(box.halfExtents.y * 2).toBeLessThan(1);
    }
    // Rows 0 and 2 are fenced all along; row 1 has an opening in the middle.
    const fenced = (z: number) => fence.some(({ box }) => Math.abs(z - box.center.z) <= box.halfExtents.z);
    const rowMiddle = (row: number) => -layout.depth / 2 + (row + 0.5) * seafront.tileSize;
    expect([0, 1, 2].map((row) => fenced(rowMiddle(row)))).toEqual([true, false, true]);

    // Walking east from the promenade: the fence holds the Player in row 0, the opening lets them through in row 1.
    const walkEastFrom = async (row: number) => {
      const start = { name: 'start', kind: 'player-start' as const, at: { col: 2.5, row } };
      const game = await createGame(buildDistrict({ ...seafront, landmarks: [start, ...seafront.landmarks.slice(1)] }));
      hold(game, NO_INPUT, 0.3);
      game.step({ ...NO_INPUT, look: { yaw: -Math.PI / 2, pitch: 0 } });
      hold(game, { ...NO_INPUT, move: { x: 0, z: 1 } }, 1.5);
      return game.snapshot().player.position.x;
    };
    expect(await walkEastFrom(0.5)).toBeLessThan(promenadeEdge);
    expect(await walkEastFrom(1.5)).toBeGreaterThan(promenadeEdge);
  });

  it('rejects a non-positive tile size and an empty tile grid', () => {
    expect(() => buildDistrict({ ...tiny, tileSize: 0 })).toThrow(/tile size must be positive/);
    expect(() => buildDistrict(withRows([]))).toThrow(/has no tiles/);
    expect(() => buildDistrict(withRows(['']))).toThrow(/has no tiles/);
  });

  it('the Player cannot leave the District over its edge', async () => {
    const layout = buildDistrict(tiny);
    const game = await createGame(layout);
    hold(game, NO_INPUT, 0.3);

    // Start is on the west edge; turn to face west (+90° yaw looks towards -X) and run.
    game.step({ ...NO_INPUT, look: { yaw: Math.PI / 2, pitch: 0 } });
    hold(game, { ...NO_INPUT, move: { x: 0, z: 1 }, run: true }, 3);

    expect(game.snapshot().player.position.x).toBeGreaterThan(-layout.width / 2);
  });

  it('an M tile is part of the Mall, MALL_HEIGHT tall, and an L tile is parking lot at road level', () => {
    const layout = buildDistrict(withRows(['-----ssW', '-MM--ssW', '-MM--ssW', '..LL...W', '-----ssW']));
    const malls = layout.solids.filter(({ kind }) => kind === 'mall');
    expect(malls.length).toBeGreaterThan(0);
    for (const { box } of malls) expect(box.center.y + box.halfExtents.y).toBe(MALL_HEIGHT);
    expect(layout.solids.some(({ kind }) => kind === 'building')).toBe(false);
    expect(layout.grid.kinds[1]![1]).toBe('building'); // nothing stands or grows on it
    expect(layout.grid.kinds[3]![2]).toBe('parking-lot');
    expect(SURFACE_TOP['parking-lot']).toBe(SURFACE_TOP.road);
  });

  it('Ocean Strip has a Mall, with every kind of Vehicle parked on the parking lot in front of it, but the Player’s own sedan and the army’s', () => {
    const layout = buildDistrict(oceanStrip);
    expect(layout.landmarks.map(({ name }) => name)).toEqual(expect.arrayContaining(['mall', 'mall-parking']));
    expect(layout.solids.some(({ kind }) => kind === 'mall')).toBe(true);

    const tileKindAt = ({ x, z }: { x: number; z: number }) =>
      layout.grid.kinds[Math.floor((z + layout.depth / 2) / layout.grid.tileSize)]![
        Math.floor((x + layout.width / 2) / layout.grid.tileSize)
      ];
    const onTheLot = vehicleParkings(layout).filter(({ position }) => tileKindAt(position) === 'parking-lot');
    const theArmys = new Set<string>(['army-truck', 'tank']);
    expect(new Set(onTheLot.map(({ vehicle }) => vehicle))).toEqual(new Set(VEHICLE_KINDS.filter((kind) => kind !== 'sedan-classic' && !theArmys.has(kind))));
  });

  it('every Vehicle in Ocean Strip stays parked where it stands: none overlaps another or a Fixture', async () => {
    const layout = buildDistrict(oceanStrip);
    const game = await createGame(layout);
    hold(game, NO_INPUT, 1.5);

    const parkings = new Map(vehicleParkings(layout).map((parking) => [parking.name, parking]));
    for (const vehicle of game.snapshot().vehicles) {
      const parking = parkings.get(vehicle.id)!;
      expect(vehicle.flipped, vehicle.id).toBe(false);
      const moved = Math.hypot(vehicle.position.x - parking.position.x, vehicle.position.z - parking.position.z);
      expect(moved, vehicle.id).toBeLessThan(0.3);
    }
  });

  it('a place Landmark may carry a label to show on the Map Screen; no other Landmark may', () => {
    const labelled = buildDistrict(
      withLandmarks([
        ...tiny.landmarks,
        { name: 'corner', kind: 'place', label: 'Ріг вулиці', at: { col: 0.5, row: 0.5 } },
        { name: 'plain', kind: 'place', at: { col: 1.5, row: 0.5 } },
      ]),
    );
    const label = (name: string) => labelled.landmarks.find((landmark) => landmark.name === name)?.label;
    expect(label('corner')).toBe('Ріг вулиці');
    expect(label('plain')).toBeUndefined();

    expect(() =>
      buildDistrict(
        withLandmarks(
          tiny.landmarks.map((landmark) => (landmark.kind === 'vehicle-parking' ? { ...landmark, label: 'Стоянка' } : landmark)),
        ),
      ),
    ).toThrow(/Landmark "parking": only place Landmarks carry a label/);
  });

  it('Ocean Strip labels its places for the Map Screen', () => {
    const labels = Object.fromEntries(
      buildDistrict(oceanStrip)
        .landmarks.filter(({ kind }) => kind === 'place')
        .map(({ name, label }) => [name, label]),
    );
    expect(labels).toEqual({
      home: 'Дім',
      club: 'Клуб «Фламінго»',
      pharmacy: 'Аптека',
      'gun-shop': 'Магазин зброї',
      pier: 'Пірс',
      'beach-hotel': 'Пляжний готель',
      park: 'Парк',
      mall: 'Coral Bay Mall',
      'mall-parking': 'Стоянка ТЦ',
    });
  });
});

describe('Quaysides', () => {
  /** A quay along deep water on the east, a beach between them in the last row. */
  const quay = withRows(['-----qqW', '-55--qqW', '-55--qqW', '.......W', '-----qqW', '-----qqW', '-----ssW']);

  it("where a quay meets open water, its edge is a quayside, with bollards along it just in from the edge", () => {
    const layout = buildDistrict(quay);
    const east = layout.centre.x + layout.width / 2 - tiny.tileSize;
    const sides = layout.quaysides.filter(({ out }) => out.x === 1);
    expect(sides).toHaveLength(2);
    for (const side of sides) {
      expect(side.from.x).toBeCloseTo(east);
      expect(side.top).toBeCloseTo(SURFACE_TOP.quay);
    }
    const bollards = layout.solids.filter(({ kind }) => kind === 'bollard');
    expect(bollards.length).toBeGreaterThanOrEqual(2);
    for (const { box } of bollards) {
      expect(east - box.center.x).toBeGreaterThan(0.3);
      expect(east - box.center.x).toBeLessThan(1);
      expect(box.center.y - box.halfExtents.y).toBeCloseTo(SURFACE_TOP.quay);
    }
  });

  it('a quay beside a beach or a pier has no quayside there, and no bollard stands at a pier or by a crane', () => {
    const layout = buildDistrict(withRows(['-----qqW', '-55--qPW', '-55--qyW', '.......W', '-----qqW', '-----qqW', '-----ssW']));
    // Only along the water: not against the beach in the last row, nor against the pier.
    for (const side of layout.quaysides) expect(side.out.z).toBe(0);
    const legs = layout.solids.filter(({ kind }) => kind === 'crane').map(({ box }) => box.center);
    const pier = { x: layout.centre.x - layout.width / 2 + 6.5 * tiny.tileSize, z: layout.centre.z - layout.depth / 2 + 1.5 * tiny.tileSize };
    for (const { box } of layout.solids.filter(({ kind }) => kind === 'bollard')) {
      for (const leg of legs) expect(Math.hypot(box.center.x - leg.x, box.center.z - leg.z)).toBeGreaterThan(2);
      expect(Math.abs(box.center.z - pier.z)).toBeGreaterThan(tiny.tileSize / 2 + 2);
    }
  });
});
