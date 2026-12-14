import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, buildDistrict, type DistrictDefinition, type DistrictLayout } from './district';
import { oceanStrip as oceanStripDefinition } from './districts/oceanStrip';
import { createGame, NO_INPUT, PICKUP, PLAYER_MAX_ARMOR, type GameEvent } from './game';
import type { Box } from './geometry';
import { sidewalkGraph } from './pedestrians';
import { SHOP, TOWN_BUILDINGS, type TownBuildingDesign } from './townBuildings';
import { hold, SOUTH, startingIn, tilePoint, travel, walking, WEST, where } from './testing';

const city = buildCity(coralBay);
const oceanStrip = city.districts.find(({ name }) => name === 'Ocean Strip')!;
const coralHeights = city.districts.find(({ name }) => name === 'Coral Heights')!;
const towns = city.townBuildings;
const pharmacy = towns.find(({ design }) => design === 'pharmacy')!;
const gunShop = towns.find(({ design }) => design === 'gun-shop')!;
const landmark = (name: string) => city.landmarks.find((candidate) => candidate.name === name)!;
const within = ({ center: c, halfExtents: h }: Box, { x, z }: { x: number; z: number }, margin = 0) =>
  Math.abs(x - c.x) < h.x + margin && Math.abs(z - c.z) < h.z + margin;
/** `district`'s tile units of a point (Ocean Strip's if none is given). */
const toTiles = ({ x, z }: { x: number; z: number }, district: DistrictLayout = oceanStrip) => ({
  col: (x - tilePoint(district, 0, 0).x) / district.grid.tileSize,
  row: (z - tilePoint(district, 0, 0).z) / district.grid.tileSize,
});
const inDistrict = (district: DistrictLayout, { x, z }: { x: number; z: number }) =>
  Math.abs(x - district.centre.x) < district.width / 2 && Math.abs(z - district.centre.z) < district.depth / 2;
/** The towers of Coral Heights' designs. */
const TOWERS: ReadonlySet<TownBuildingDesign> = new Set(['glass-tower', 'deco-tower', 'condo-tower', 'hotel-tower', 'bank-tower', 'tv-tower']);
const startingAt = (point: { x: number; z: number }) => createGame(buildCity(startingIn(coralBay, oceanStripDefinition, toTiles(point))));
const taken = (events: GameEvent[]) => events.filter((event) => event.type === 'pickup-taken');

describe('Town Buildings', () => {
  it("stand in the middle of Ocean Strip's blocks and Coral Heights' (towers there), a sidewalk all round each, where their plain buildings were; none of those is left", () => {
    expect(towns).toHaveLength(13 + 26);
    for (const [district, count] of [[oceanStrip, 13], [coralHeights, 26]] as const) {
      const here = towns.filter(({ building }) => inDistrict(district, building.center));
      expect(here, district.name).toHaveLength(count);
      expect(city.solids.filter(({ kind, box }) => kind === 'building' && inDistrict(district, box.center)), district.name).toEqual([]);
      for (const { building, design } of here) {
        expect(TOWERS.has(design), design).toBe(district === coralHeights);
        expect(building.halfExtents.y * 2).toBeCloseTo(TOWN_BUILDINGS[design].height);
        // A tile of sidewalk out from the middle of each of its sides.
        const { col, row } = toTiles(building.center, district);
        const reach = building.halfExtents.x / district.grid.tileSize + 0.5;
        for (const [dc, dr] of [[reach, 0], [-reach, 0], [0, reach], [0, -reach]] as const) {
          expect(district.grid.kinds[Math.floor(row + dr)]![Math.floor(col + dc)], design).toBe('sidewalk');
        }
      }
    }
    expect(new Set(towns.map(({ design }) => design))).toEqual(new Set(Object.keys(TOWN_BUILDINGS)));
  });

  it('are solid: walking at one, the Player stops at its wall', async () => {
    const apartments = towns.find(({ design }) => design === 'apartments')!.building;
    const east = apartments.center.x + apartments.halfExtents.x;
    const game = await startingAt({ x: east + 2.5, z: apartments.center.z });
    hold(game, NO_INPUT, 0.5);
    travel(game, WEST, walking, () => false, 2);
    expect(where(game).x).toBeGreaterThan(east);
    expect(where(game).x).toBeLessThan(east + 0.6);
  });

  it("Pedestrians' ways keep out of them", () => {
    const nodes = sidewalkGraph(city).filter(({ position }) => towns.some(({ building }) => within(building, position)));
    expect(nodes).toEqual([]);
  });

  it('a Town Building stands on as many whole tiles of open ground as its design takes, turned the way it faces', () => {
    const block: DistrictDefinition = {
      name: 'Block',
      tileSize: 6,
      rows: ['......', '.----.', '.----.', '.----.', '.----.', '......'],
      townBuildings: [{ design: 'apartments', from: { col: 2, row: 2 }, to: { col: 4, row: 4 }, facing: 'west' }],
      landmarks: [
        { name: 'start', kind: 'player-start', at: { col: 1.5, row: 1.5 } },
        { name: 'parking', kind: 'vehicle-parking', vehicle: 'sedan-sports', at: { col: 0.5, row: 0.5 } },
      ],
    };
    expect(buildDistrict(block).townBuildings).toHaveLength(1);
    const tooWide = { ...block, townBuildings: [{ ...block.townBuildings![0]!, to: { col: 5, row: 4 } }] };
    expect(() => buildDistrict(tooWide)).toThrow(/Town Building 0 \(apartments\) must stand on 12 × 12 m/);
    const onTheRoad = { ...block, townBuildings: [{ ...block.townBuildings![0]!, from: { col: 0, row: 2 }, to: { col: 2, row: 4 } }] };
    expect(() => buildDistrict(onTheRoad)).toThrow(/must stand on open ground, off the road/);
  });
});

describe('The Pharmacy', () => {
  const { shop } = pharmacy;
  const pack = landmark('pharmacy-health-pack');
  /** Out on the sidewalk before its door. */
  const doorstep = { x: shop!.door.at.x, z: shop!.door.at.z - 2 };

  it("stands across the road from the Home, its door looking at the Home's; its Health Pack in the middle of its room; its place by the door", () => {
    expect(pharmacy.facing).toBe('north');
    const { house } = city.homes[0]!;
    expect(shop!.door.at.x).toBeGreaterThan(house.center.x - house.halfExtents.x);
    expect(shop!.door.at.x).toBeLessThan(house.center.x + house.halfExtents.x);
    const across = shop!.door.at.z - (house.center.z + house.halfExtents.z);
    expect(across).toBeGreaterThan(12);
    expect(across).toBeLessThan(30);
    expect(pack.pickup).toBe('health-pack');
    expect(within(shop!.room, pack.position, -1.5)).toBe(true);
    expect(pack.position.y).toBeCloseTo(shop!.room.center.y - shop!.room.halfExtents.y);
    const place = landmark('pharmacy');
    expect(place).toMatchObject({ kind: 'place', label: 'Аптека' });
    expect(Math.hypot(place.position.x - shop!.door.at.x, place.position.z - shop!.door.at.z)).toBeLessThan(3);
    expect(shop!.props.filter(({ kind }) => kind === 'counter')).toHaveLength(1);
    expect(shop!.props.filter(({ kind }) => kind === 'shelves').length).toBeGreaterThan(1);
  });

  it('the Player, hurt, walks in through its open door, takes the Health Pack, and stops at the counter', async () => {
    const game = await startingAt(doorstep);
    hold(game, NO_INPUT, 0.3);
    // A drop of 9 m onto the sidewalk (about 75 of Damage).
    game.placePlayer({ x: doorstep.x, y: 9, z: doorstep.z });
    hold(game, NO_INPUT, 2);
    const hurt = game.snapshot().player.health;
    expect(hurt).toBeLessThan(50);
    game.drainEvents();
    travel(game, SOUTH, walking, ({ z }) => z > pack.position.z + 0.5, 4);
    expect(within(shop!.room, where(game))).toBe(true);
    expect(game.snapshot().player.health).toBeCloseTo(hurt + PICKUP.health, 5);
    expect(taken(game.drainEvents())).toMatchObject([{ pickup: 'pharmacy-health-pack', kind: 'health-pack' }]);
    travel(game, SOUTH, walking, () => false, 2);
    const counter = shop!.props.find(({ kind }) => kind === 'counter')!.box;
    expect(where(game).z).toBeLessThan(counter.center.z - counter.halfExtents.z);
  });

  it('its walls stop the Player but at the doorway: walking along its front outside, they stay out', async () => {
    const game = await startingAt({ x: shop!.door.at.x + 4, z: shop!.door.at.z - 0.6 });
    hold(game, NO_INPUT, 0.3);
    travel(game, SOUTH, walking, () => false, 1.5);
    expect(where(game).z).toBeLessThan(shop!.door.at.z);
  });
});

describe('The Gun Shop', () => {
  const { shop } = gunShop;
  const vest = landmark('gun-shop-armor');
  /** Out on the sidewalk before its door. */
  const doorstep = { x: shop!.door.at.x + 2, z: shop!.door.at.z };

  it('stands west of the Home across the road, its door looking east towards it; the Armor in the middle of its room; its place by the door', () => {
    expect(gunShop.facing).toBe('east');
    const { house } = city.homes[0]!;
    expect(shop!.door.at.x).toBeLessThan(house.center.x - house.halfExtents.x);
    expect(house.center.x - house.halfExtents.x - shop!.door.at.x).toBeLessThan(30);
    expect(vest.pickup).toBe('armor');
    expect(within(shop!.room, vest.position, -1.5)).toBe(true);
    const place = landmark('gun-shop');
    expect(place).toMatchObject({ kind: 'place', label: 'Магазин зброї' });
    expect(Math.hypot(place.position.x - shop!.door.at.x, place.position.z - shop!.door.at.z)).toBeLessThan(3);
    for (const kind of ['display-case', 'gun-rack', 'mannequin'] as const) {
      expect(shop!.props.some((prop) => prop.kind === kind), kind).toBe(true);
    }
  });

  it('the Player walks in through its open door and puts on the Armor, then stops at the glass case of pistols', async () => {
    const game = await startingAt(doorstep);
    hold(game, NO_INPUT, 0.3);
    expect(game.snapshot().player.armor).toBe(0);
    game.drainEvents();
    travel(game, WEST, walking, ({ x }) => x < vest.position.x - 0.5, 4);
    expect(within(shop!.room, where(game))).toBe(true);
    expect(game.snapshot().player.armor).toBe(PLAYER_MAX_ARMOR);
    expect(taken(game.drainEvents())).toMatchObject([{ pickup: 'gun-shop-armor', kind: 'armor' }]);
    travel(game, WEST, walking, () => false, 2);
    const cases = shop!.props.filter(({ kind }) => kind === 'display-case').map(({ box }) => box);
    const across = cases.find((box) => box.halfExtents.z > box.halfExtents.x)!;
    expect(where(game).x).toBeGreaterThan(across.center.x + across.halfExtents.x);
  });

  it('a Shotgun, a Rifle and an SMG lie in a row behind the Armor, before the glass case, clear of the furniture and of one another', () => {
    const guns = (['gun-shop-shotgun', 'gun-shop-rifle', 'gun-shop-smg'] as const).map(landmark);
    expect(guns.map(({ pickup }) => pickup)).toEqual(['shotgun', 'rifle', 'smg']);
    const across = shop!.props.find(({ kind, box }) => kind === 'display-case' && box.halfExtents.z > box.halfExtents.x)!.box;
    for (const gun of guns) {
      expect(within(shop!.room, gun.position, -1), gun.name).toBe(true);
      // Between the case and the Armor, a ring's width clear of everything in the room.
      expect(gun.position.x).toBeGreaterThan(across.center.x + across.halfExtents.x + 0.6);
      expect(gun.position.x).toBeLessThan(vest.position.x);
      for (const { kind, box } of shop!.props) expect(within(box, gun.position, 0.6), `${gun.name} by ${kind}`).toBe(false);
      for (const other of [...guns, vest]) {
        if (other !== gun) expect(Math.hypot(other.position.x - gun.position.x, other.position.z - gun.position.z)).toBeGreaterThan(1.5);
      }
    }
  });

  it('walking on past the Armor to the case, the Player takes the Rifle there: loaded, in hand', async () => {
    const game = await startingAt(doorstep);
    hold(game, NO_INPUT, 0.3);
    game.drainEvents();
    travel(game, WEST, walking, () => false, 4);
    expect(taken(game.drainEvents()).map(({ pickup }) => pickup)).toEqual(['gun-shop-armor', 'gun-shop-rifle']);
    const { player } = game.snapshot();
    expect(player.weapon).toBe('rifle');
    expect(player.firearms.rifle).toMatchObject({ magazine: 30, reserve: 30 });
  });

  it('is a storey of SHOP over the ground, the building over its ceiling', () => {
    const { room } = shop!;
    expect(room.center.y + room.halfExtents.y).toBeCloseTo(gunShop.centre.y + SHOP.storey - SHOP.slab);
    const over = city.solids.filter(({ kind, box }) => kind === 'town-building' && within(box, room.center) && box.center.y > room.center.y);
    expect(over.length).toBeGreaterThan(0);
    // From the doorway, the room runs back (west) to its back wall.
    expect(room.center.x).toBeLessThan(shop!.door.at.x);
  });
});
