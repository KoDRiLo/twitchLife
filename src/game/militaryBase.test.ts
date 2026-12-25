import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, DistrictError, tileKindAt, type LandmarkDefinition } from './district';
import { fortHeron } from './districts/fortHeron';
import { createGame, GARRISON, NO_INPUT, PLAYER_TANK_GUN, type Game, type GameEvent } from './game';
import type { Vec3 } from './geometry';
import { inArea } from './designs';
import { baseBuildingSolids, baseFootprint } from './militaryBase';
import { buildRoadGraph } from './roads';
import { driving, flatLayout, hold, startingIn, walking } from './testing';

const city = buildCity(coralBay);
const base = city.militaryBases[0]!;
const flat = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);

/** The game in Coral Bay with the Player starting at `at` on Fort Heron (tiles), with these Landmarks besides. */
const atTheFort = (at: LandmarkDefinition['at'], landmarks: LandmarkDefinition[] = []) => createGame(buildCity(startingIn(coralBay, fortHeron, at, landmarks)));
const soldiers = (game: Game) => game.snapshot().officers.filter(({ force }) => force === 'army');
const ofType = <T extends GameEvent['type']>(events: GameEvent[], type: T) => events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);
/** Turns the Player's look to `yaw` and `pitch`. */
const lookAt = (game: Game, yaw: number, pitch = 0) => {
  const { look } = game.snapshot();
  return { yaw: yaw - look.yaw, pitch: pitch - look.pitch };
};

describe('The Great Bridge', () => {
  it('carries the road from the docks to Fort Heron, 8 m up in the middle, under two pylons whose legs keep off it', async () => {
    const game = await atTheFort({ col: 58.2, row: 19 }, [{ name: 'test-car', kind: 'vehicle-parking', vehicle: 'sedan', facing: 'east', at: { col: 58.2, row: 19.4 } }]);
    game.setTrafficAppearing(false);
    hold(game, NO_INPUT, 0.5);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.vehicle).toBe('test-car');
    const car = () => game.snapshot().vehicles.find(({ id }) => id === 'test-car')!;
    let highest = 0;
    // Straight on over it, its nose kept to the east.
    for (let tick = 0; tick < 60 * 30 && car().position.x < -64; tick++) {
      const off = car().heading + Math.PI / 2;
      game.step({ ...driving, move: { x: Math.max(-1, Math.min(1, off * 4)), z: 1 } });
      highest = Math.max(highest, car().position.y);
    }
    expect(car().position.x).toBeGreaterThan(-64.5);
    expect(highest).toBeGreaterThan(8.3);
    expect(city.pylons.filter(({ z }) => z > 0)).toHaveLength(2);
    for (const { box } of city.solids.filter(({ kind }) => kind === 'pylon')) {
      expect(tileKindAt(city, box.center)).toBe('deep-water');
    }
  });
});

describe('The Military Base', () => {
  it('has barracks, hangars, a headquarters, a control tower and jets inside its fence, none through another', () => {
    const count = (design: string) => base.buildings.filter((each) => each.design === design).length;
    expect([count('barracks'), count('hangar'), count('headquarters'), count('control-tower'), count('jet')]).toEqual([6, 4, 1, 1, 3]);
    const boxes = base.buildings.map((building) => ({ building, boxes: baseBuildingSolids(building) }));
    for (const [index, { building, boxes: own }] of boxes.entries()) {
      const { west, east, north, south } = baseFootprint(building);
      for (const { center, halfExtents: h } of own) {
        expect(center.x - h.x).toBeGreaterThanOrEqual(west - 0.01);
        expect(center.x + h.x).toBeLessThanOrEqual(east + 0.01);
        expect(center.z - h.z).toBeGreaterThanOrEqual(north - 0.01);
        expect(center.z + h.z).toBeLessThanOrEqual(south + 0.01);
      }
      for (const { building: other, boxes: theirs } of boxes.slice(index + 1)) {
        const overlap = own.some((a) =>
          theirs.some((b) => (['x', 'y', 'z'] as const).every((axis) => Math.abs(a.center[axis] - b.center[axis]) < a.halfExtents[axis] + b.halfExtents[axis] - 0.01)),
        );
        expect(overlap, `${building.design} and ${other.design}`).toBe(false);
      }
    }
  });

  it('must stand on open ground, off the road', () => {
    const wrong = (at: { col: number; row: number }) => ({
      ...coralBay,
      districts: coralBay.districts.map((placed) =>
        placed.district === fortHeron ? { ...placed, district: { ...fortHeron, militaryBase: { ...fortHeron.militaryBase!, buildings: [{ design: 'barracks' as const, at, facing: 'south' as const }] } } } : placed,
      ),
    });
    expect(() => buildCity(wrong({ col: 20, row: 18.5 }))).toThrow(DistrictError);
    expect(() => buildCity(wrong({ col: 1, row: 1 }))).toThrow(DistrictError);
  });

  it("has a tank, army trucks and jeeps, each on ground clear of the buildings' solids", () => {
    const parked = city.landmarks.filter(({ kind, position }) => kind === 'vehicle-parking' && inArea(base.area, position));
    expect(new Set(parked.map(({ vehicle }) => vehicle))).toEqual(new Set(['tank', 'army-truck', 'army-jeep']));
    const solids = base.buildings.flatMap(baseBuildingSolids).filter(({ center, halfExtents }) => center.y - halfExtents.y < 3);
    for (const { name, position } of parked) {
      for (const { center, halfExtents: h } of solids) expect(Math.abs(position.x - center.x) < h.x + 1 && Math.abs(position.z - center.z) < h.z + 1, name).toBe(false);
    }
  });

  it("the City's Traffic keeps off its roads: no lane of theirs outside leads only into it", () => {
    const { lanes } = buildRoadGraph(city);
    const inside = lanes.filter(({ restricted }) => restricted);
    expect(inside.length).toBeGreaterThan(20);
    for (const lane of lanes.filter(({ restricted, junction }) => !restricted && junction === undefined)) {
      const ways = lane.next.filter((id) => !lanes[id]!.restricted);
      if (lane.next.length > 0) expect(ways.length, `lane ${lane.id}`).toBeGreaterThan(0);
    }
  });
});

describe('The garrison', () => {
  it('stands guard and walks its beats while the Player is near, and lets them go about in the base; from afar there is none', async () => {
    const game = await atTheFort({ col: 37, row: 13 });
    const before = game.snapshot();
    hold(game, NO_INPUT, 0.2);
    expect(soldiers(game)).toHaveLength(base.sentries.length);
    const posts = new Map(soldiers(game).map(({ id, position }) => [id, position]));
    hold(game, NO_INPUT, 20);
    const after = soldiers(game);
    const moved = after.filter(({ id, position }) => flat(posts.get(id)!, position) > 3);
    expect(moved.length).toBe(base.sentries.filter(({ beat }) => beat.length > 1).length);
    expect(after.some(({ state }) => state === 'patrolling')).toBe(true);
    expect(after.every(({ state }) => state === 'patrolling' || state === 'standing')).toBe(true);
    expect(game.snapshot().player.health).toBe(before.player.health);
    expect(game.snapshot().player.wantedLevel).toBe(0);

    const home = await createGame(city);
    hold(home, NO_INPUT, 1);
    expect(soldiers(home)).toHaveLength(0);
  });

  it('a hit on one of them alarms them all: they shoot, until the Player is wanted no more; then they go back', async () => {
    // Just behind one of those drawn up on the parade ground.
    const game = await atTheFort({ col: 36, row: 14.65 });
    hold(game, { ...NO_INPUT, move: { x: 0, z: 1 } }, 0.3);
    game.drainEvents();
    for (let i = 0; i < 6 && game.snapshot().player.wantedLevel === 0; i++) {
      game.step({ ...NO_INPUT, attack: true });
      hold(game, NO_INPUT, 0.3);
    }
    expect(game.snapshot().player.wantedLevel).toBeGreaterThan(0);
    // Their rifles unslung first.
    const away = { ...NO_INPUT, move: { x: 0, z: -1 }, run: true };
    hold(game, away, 1);
    expect(ofType(game.drainEvents(), 'officer-shot')).toHaveLength(0);
    hold(game, away, 2.5);
    // All of them after the Player, but any knocked down.
    expect(new Set(soldiers(game).map(({ state }) => state))).not.toContain('patrolling');
    expect(ofType(game.drainEvents(), 'officer-shot').length).toBeGreaterThan(0);
    // No more than a few at a time: the Player has a chance.
    expect(soldiers(game).filter(({ state }) => state === 'aiming').length).toBeLessThanOrEqual(GARRISON.shooting);
    expect(game.snapshot().player.dead).toBe(false);

    game.setWantedLevel(0);
    hold(game, NO_INPUT, 2);
    game.drainEvents();
    hold(game, NO_INPUT, 5);
    expect(ofType(game.drainEvents(), 'officer-shot')).toHaveLength(0);
    expect(soldiers(game).filter(({ state }) => state !== 'down').every(({ state }) => state === 'patrolling' || state === 'standing')).toBe(true);
  });

  it('does not join a hunt that is none of theirs', async () => {
    const game = await atTheFort({ col: 37, row: 13 });
    hold(game, NO_INPUT, 0.2);
    const garrison = new Set(soldiers(game).map(({ id }) => id));
    expect(garrison.size).toBe(base.sentries.length);
    game.setWantedLevel(2);
    hold(game, NO_INPUT, 5);
    expect(soldiers(game).filter(({ id }) => garrison.has(id)).every(({ state }) => state === 'patrolling' || state === 'standing')).toBe(true);
  });

  it("taking one of the base's Vehicles is a Crime of two stars, and alarms them", async () => {
    const game = await atTheFort({ col: 38.5, row: 21.7 });
    hold(game, NO_INPUT, 0.5);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.vehicle).toMatch(/^fort-(jeep|truck)/);
    expect(game.snapshot().player).toMatchObject({ wantedLevel: 2, crimePoints: 16 });
    hold(game, NO_INPUT, 1.5);
    expect(soldiers(game).some(({ state }) => state === 'aiming' || state === 'running')).toBe(true);
    expect(game.snapshot().player.dead).toBe(false);
  });

  it('one knocked down is replaced after a while, once all is calm and the Player does not see it', async () => {
    const game = await atTheFort({ col: 37, row: 13 });
    hold(game, NO_INPUT, 0.2);
    const { x, y, z } = soldiers(game)[4]!.position;
    game.blastAt({ x, y, z });
    hold(game, NO_INPUT, 1);
    const standing = () => soldiers(game).filter(({ state }) => state !== 'down').length;
    expect(standing()).toBeLessThan(base.sentries.length);
    game.setWantedLevel(0);
    game.placePlayer({ x: base.area.west + 250, y: 0.1, z: 252 });
    hold(game, NO_INPUT, GARRISON.relief / 2);
    expect(standing()).toBeLessThan(base.sentries.length);
    game.setWantedLevel(0);
    hold(game, { ...NO_INPUT, look: lookAt(game, -Math.PI / 2) }, 1 / 60);
    hold(game, NO_INPUT, GARRISON.relief / 2 + 10);
    expect(standing()).toBe(base.sentries.length);
  });
});

describe("The Player's Tank", () => {
  /** The Player in a Tank facing north on open ground, a sedan 40 m east of them. */
  const inTheTank = async () => {
    const game = await createGame(
      flatLayout({
        size: 200,
        start: { x: -3.2, y: 0, z: 0 },
        parking: { x: 60, y: 0, z: 60 },
        vehicles: [{ at: { x: 0, y: 0, z: 0 }, vehicle: 'tank' }, { at: { x: 40, y: 0, z: 0 }, vehicle: 'sedan', heading: 0 }],
      }),
    );
    hold(game, NO_INPUT, 0.5);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.vehicle).toBe('parking-2');
    game.drainEvents();
    return game;
  };
  const tank = (game: Game) => game.snapshot().vehicles.find(({ kind }) => kind === 'tank')!;

  it("its turret turns after the Player's look, not at once", async () => {
    const game = await inTheTank();
    expect(tank(game).turret).toBeCloseTo(0, 2);
    game.step({ ...NO_INPUT, look: lookAt(game, -Math.PI / 2, -0.03) });
    hold(game, NO_INPUT, 0.4);
    expect(tank(game).turret).toBeLessThan(-0.4);
    expect(tank(game).turret).toBeGreaterThan(-PLAYER_TANK_GUN.turn * 0.5);
    hold(game, NO_INPUT, 2);
    expect(tank(game).turret).toBeCloseTo(-Math.PI / 2, 1);
  });

  it('attack fires its gun, once in a while: the shell bursts on what the Player aims at', async () => {
    const game = await inTheTank();
    game.step({ ...NO_INPUT, look: lookAt(game, -Math.PI / 2, -0.05) });
    hold(game, NO_INPUT, 2);
    game.drainEvents();
    game.step({ ...NO_INPUT, attack: true });
    expect(game.snapshot().player.tankGun?.reloading).toBeLessThan(0.1);
    // Pressed again at once, nothing.
    game.step(NO_INPUT);
    game.step({ ...NO_INPUT, attack: true });
    hold(game, NO_INPUT, 1);
    const events = game.drainEvents();
    const fired = ofType(events, 'tank-fired');
    expect(fired).toHaveLength(1);
    expect(fired[0]!.direction.x).toBeGreaterThan(0.95);
    const [blast] = ofType(events, 'blast');
    expect(flat(blast!.at, { x: 40, y: 0, z: 0 })).toBeLessThan(4);
    const sedan = game.snapshot().vehicles.find(({ kind }) => kind === 'sedan')!;
    expect(sedan.health).toBeLessThan(0.7);

    hold(game, NO_INPUT, PLAYER_TANK_GUN.every);
    expect(game.snapshot().player.tankGun).toEqual({ reloading: null });
    game.step({ ...NO_INPUT, attack: true });
    expect(ofType(game.drainEvents(), 'tank-fired')).toHaveLength(1);
  });

  it('inside, a Blast does the Player a quarter of what it would', async () => {
    const game = await inTheTank();
    const { x, z } = tank(game).position;
    game.blastAt({ x: x + 3, y: 0.2, z });
    const hurt = 100 - game.snapshot().player.health;
    expect(hurt).toBeGreaterThan(0);
    const other = await createGame(flatLayout({ size: 200, start: { x: 0, y: 0, z: 0 }, parking: { x: 60, y: 0, z: 60 } }));
    hold(other, NO_INPUT, 0.5);
    other.blastAt({ x: 3, y: 0.2, z: 0 });
    expect(hurt).toBeLessThan((100 - other.snapshot().player.health) / 2);
  });

  it('on foot there is no gun to aim', async () => {
    const game = await atTheFort({ col: 37, row: 13 });
    hold(game, walking, 0.2);
    expect(game.snapshot().player.tankGun).toBeUndefined();
  });
});
