import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, tileKindAt } from './district';
import { oceanStrip as oceanStripDefinition } from './districts/oceanStrip';
import { angleBetween } from './angles';
import { FIXTURE_SHAPES } from './fixtures';
import { createGame, NO_INPUT, PICKUP, STEP_SECONDS, type Game, type GameEvent, type PedestrianSnapshot } from './game';
import type { Vec3 } from './geometry';
import { EAST, flatLayout, hold, startingIn, travel, walking } from './testing';
import { CRIME_POINTS, createWanted, TOP_WANTED_LEVEL, WANTED, wantedLevelOf } from './wanted';

const changes = (events: GameEvent[]) => events.filter((event) => event.type === 'wanted-level-changed');

/** `wanted` stepped unseen (or `seen`) for `seconds`, collecting its events. */
function pass(wanted: ReturnType<typeof createWanted>, seconds: number, seen = false) {
  const events: GameEvent[] = [];
  for (let tick = 0; tick < Math.round(seconds / STEP_SECONDS); tick++) wanted.step(seen, tick, (event) => events.push(event));
  return events;
}

describe('Wanted Level', () => {
  it('Crime points make the stars: 1 for the first, 16, 32, 64, 128 and 256 for the sixth, the last', () => {
    expect(WANTED.stars).toEqual([1, 16, 32, 64, 128, 256]);
    expect(TOP_WANTED_LEVEL).toBe(6);
    expect([0, 1, 15, 16, 31, 32, 63, 64, 127, 128, 255, 256, 1000].map(wantedLevelOf)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
  });

  it('a hit on a Pedestrian is 1 point, knocking one down 3; on those who hunt the Player 5 and 10, blowing up their Vehicle 20, stealing one 16', () => {
    expect(CRIME_POINTS).toEqual({ pedestrian: { hit: 1, 'knocked-down': 3 }, hunter: { hit: 5, 'knocked-down': 10, 'blown-up': 20, stolen: 16 } });
    const wanted = createWanted();
    const events: GameEvent[] = [];
    const emit = (event: GameEvent) => events.push(event);
    wanted.crime('pedestrian', 'hit', 1, emit);
    expect([wanted.level(), wanted.points()]).toEqual([1, 1]);
    wanted.crime('pedestrian', 'knocked-down', 2, emit);
    wanted.crime('hunter', 'hit', 3, emit);
    wanted.crime('hunter', 'knocked-down', 4, emit);
    expect([wanted.level(), wanted.points()]).toEqual([2, 19]);
    wanted.crime('hunter', 'blown-up', 5, emit);
    expect([wanted.level(), wanted.points()]).toEqual([3, 39]);
    expect(changes(events)).toEqual([
      { type: 'wanted-level-changed', tick: 1, from: 0, to: 1, cause: 'crime' },
      { type: 'wanted-level-changed', tick: 4, from: 1, to: 2, cause: 'crime' },
      { type: 'wanted-level-changed', tick: 5, from: 2, to: 3, cause: 'crime' },
    ]);
  });

  it('at six stars Crimes add nothing more', () => {
    const wanted = createWanted();
    wanted.set(5);
    for (let i = 0; i < 20; i++) wanted.crime('hunter', 'knocked-down', i, () => {});
    expect([wanted.level(), wanted.points()]).toEqual([6, 256]);
  });

  it('with no police seeing the Player, a star falls away after 25 s, down to the fewest points of the one below', () => {
    const wanted = createWanted();
    wanted.set(3);
    wanted.crime('pedestrian', 'knocked-down', 0, () => {});
    expect(wanted.points()).toBe(35);
    expect(changes(pass(wanted, WANTED.fallAwaySeconds - 0.1))).toEqual([]);
    const fell = changes(pass(wanted, 0.2));
    expect(fell).toMatchObject([{ from: 3, to: 2, cause: 'fell-away' }]);
    expect(wanted.points()).toBe(16);
    // Then the next one, 25 s on; the last leaves nothing.
    pass(wanted, 25);
    expect([wanted.level(), wanted.points()]).toEqual([1, 1]);
    pass(wanted, 25);
    expect([wanted.level(), wanted.points()]).toEqual([0, 0]);
  });

  it('while the police see the Player, nothing falls away; it starts counting again once they do not', () => {
    const wanted = createWanted();
    wanted.set(2);
    pass(wanted, 20);
    pass(wanted, 60, true);
    pass(wanted, 20);
    expect(wanted.level()).toBe(2);
    pass(wanted, 5.1);
    expect(wanted.level()).toBe(1);
  });

  it('a Crime starts the count again', () => {
    const wanted = createWanted();
    wanted.set(2);
    pass(wanted, 20);
    wanted.crime('pedestrian', 'hit', 0, () => {});
    pass(wanted, 20);
    expect(wanted.level()).toBe(2);
  });

  it('nothing falls away from six stars', () => {
    const wanted = createWanted();
    wanted.set(6);
    pass(wanted, 300);
    expect(wanted.level()).toBe(6);
  });

  it('a Star Pickup takes one star off; it takes none at none, nor at six', () => {
    const wanted = createWanted();
    const events: GameEvent[] = [];
    wanted.set(3);
    expect(wanted.starOff(7, (event) => events.push(event))).toBe(true);
    expect([wanted.level(), wanted.points()]).toEqual([2, 16]);
    expect(changes(events)).toEqual([{ type: 'wanted-level-changed', tick: 7, from: 3, to: 2, cause: 'star-pickup' }]);
    wanted.set(1);
    expect(wanted.starOff(8, () => {})).toBe(true);
    expect([wanted.level(), wanted.points()]).toEqual([0, 0]);
    expect(wanted.starOff(9, () => {})).toBe(false);
    wanted.set(6);
    expect(wanted.starOff(10, () => {})).toBe(false);
    expect(wanted.level()).toBe(6);
  });
});

/** Flat ground, the Player at the origin looking north; a Target Dummy and a Star Pickup ahead, a sedan behind. */
async function flatGround() {
  const game = await createGame(
    flatLayout({ size: 120, dummies: [{ x: 0, y: 0, z: -6 }], pickups: [{ at: { x: 20, y: 0, z: 0 }, pickup: 'star' }], parking: { x: 0, y: 0, z: 4 } }),
  );
  hold(game, NO_INPUT, 0.5);
  game.drainEvents();
  return game;
}

describe('Wanted Level in the game', () => {
  it('shooting a Target Dummy, into the air, or taking a parked Vehicle is no Crime', async () => {
    const game = await flatGround();
    game.step({ ...NO_INPUT, selectWeapon: 'pistol' });
    // At the Dummy's chest ahead, three times, then up at the sky.
    for (let i = 0; i < 3; i++) {
      for (let settle = 0; settle < 3; settle++) {
        const { player, look } = game.snapshot();
        const from = player.aimFrom;
        const pitch = Math.atan2(1 - from.y, Math.hypot(from.x, -6 - from.z));
        game.step({ ...NO_INPUT, aim: true, look: { yaw: Math.atan2(from.x, 6 + from.z) - look.yaw, pitch: pitch - look.pitch } });
      }
      game.step({ ...NO_INPUT, aim: true, attack: true });
      hold(game, { ...NO_INPUT, aim: true }, 0.4);
    }
    game.step({ ...NO_INPUT, aim: true, look: { yaw: 0, pitch: 0.6 } });
    game.step({ ...NO_INPUT, aim: true, attack: true });
    hold(game, NO_INPUT, 0.4);
    // Into the sedan behind.
    game.placePlayer({ x: 1.5, y: 0, z: 4 });
    hold(game, NO_INPUT, 0.3);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1.5);
    const events = game.drainEvents();
    expect(events.some((event) => event.type === 'target-hit')).toBe(true);
    expect(game.snapshot().player.vehicle).toBe('parking');
    expect(changes(events)).toEqual([]);
    expect(game.snapshot().player).toMatchObject({ wantedLevel: 0, crimePoints: 0 });
  });

  it('unseen, the stars fall away one by one, a star each 25 s', async () => {
    const game = await flatGround();
    game.setWantedLevel(2);
    expect(game.snapshot().player).toMatchObject({ wantedLevel: 2, crimePoints: 16 });
    hold(game, NO_INPUT, 24.5);
    expect(game.snapshot().player.wantedLevel).toBe(2);
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player).toMatchObject({ wantedLevel: 1, crimePoints: 1 });
    hold(game, NO_INPUT, 25);
    expect(game.snapshot().player.wantedLevel).toBe(0);
    expect(changes(game.drainEvents()).map(({ to, cause }) => [to, cause])).toEqual([
      [1, 'fell-away'],
      [0, 'fell-away'],
    ]);
  });

  it('a Star Pickup takes a star off and is gone 3 minutes; with no stars, or six, the Player leaves it lying there', async () => {
    const walkOver = async (stars: number) => {
      const game = await flatGround();
      game.setWantedLevel(stars);
      travel(game, EAST, walking, (at) => at.x > 22, 5);
      return game;
    };
    const game = await walkOver(3);
    const [star] = game.snapshot().pickups;
    expect(game.snapshot().player).toMatchObject({ wantedLevel: 2, crimePoints: 16 });
    expect(star).toMatchObject({ kind: 'star', available: false });
    expect(star!.respawnIn).toBeGreaterThan(PICKUP.starRespawnSeconds - 5);
    expect(PICKUP.starRespawnSeconds).toBe(180);
    expect(changes(game.drainEvents())).toMatchObject([{ from: 3, to: 2, cause: 'star-pickup' }]);
    for (const stars of [0, 6]) {
      const untouched = await walkOver(stars);
      expect(untouched.snapshot().pickups[0]!.available, `at ${stars} stars`).toBe(true);
      expect(untouched.snapshot().player.wantedLevel).toBe(stars);
    }
  });

  it('Death clears the Wanted Level', async () => {
    const game = await flatGround();
    game.setWantedLevel(4);
    game.placePlayer({ x: 0, y: 40, z: 10 });
    hold(game, NO_INPUT, 4);
    const events = game.drainEvents();
    expect(events.some((event) => event.type === 'player-died')).toBe(true);
    expect(game.snapshot().player).toMatchObject({ wantedLevel: 0, crimePoints: 0 });
    expect(changes(events)).toMatchObject([{ from: 4, to: 0, cause: 'death' }]);
  });
});

/** A game on Ocean Strip's sidewalks at noon, with its Pedestrians out; `extra` Landmarks beside the Player. */
async function withPedestrians(at = { col: 2.5, row: 2.5 }, extra: Parameters<typeof startingIn>[3] = []) {
  const game = await createGame(buildCity(startingIn(coralBay, oceanStripDefinition, at, extra)));
  game.setTimeOfDay(12 * 60);
  game.freezeTimeOfDay(true);
  hold(game, NO_INPUT, 1);
  game.drainEvents();
  return game;
}

const pedestrian = (game: Game, id: number): PedestrianSnapshot | undefined => game.snapshot().pedestrians.find((p) => p.id === id);
const ground = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** Turns the look on Pedestrian `id`'s chest, from where shots leave. */
function lookAt(game: Game, id: number) {
  const { player, look } = game.snapshot();
  const them = pedestrian(game, id)!.position;
  const from = player.aimFrom;
  const [dx, dy, dz] = [them.x - from.x, them.y + 1.2 - from.y, them.z - from.z];
  return { yaw: Math.atan2(-dx, -dz) - look.yaw, pitch: Math.atan2(dy, Math.hypot(dx, dz)) - look.pitch };
}

describe('Crime', () => {
  it('a punch on a Pedestrian is a Crime: one star; knocking them down counts 3 in place of the punch that does it', async () => {
    const game = await withPedestrians();
    const id = game.snapshot().pedestrians[0]!.id;
    const { position, facing } = pedestrian(game, id)!;
    game.placePlayer({ x: position.x - Math.sin(facing) * 0.95, y: position.y, z: position.z - Math.cos(facing) * 0.95 });
    const events: GameEvent[] = [];
    for (let tick = 0; tick < 3 * 60 && pedestrian(game, id)?.state !== 'down'; tick++) {
      game.step({ ...NO_INPUT, attack: tick % 15 === 0, look: pedestrian(game, id) ? lookAt(game, id) : { yaw: 0, pitch: 0 } });
      events.push(...game.drainEvents());
      if (events.some((event) => event.type === 'pedestrian-hit') && changes(events).length === 0) throw new Error('a hit and no Crime');
    }
    const hits = events.filter((event) => event.type === 'pedestrian-hit' && event.pedestrian === id).length;
    expect(pedestrian(game, id)?.state).toBe('down');
    expect(changes(events)[0]).toMatchObject({ from: 0, to: 1, cause: 'crime' });
    // Every punch but the last left them standing: 1 each; the last knocked them down: 3.
    expect(game.snapshot().player.crimePoints).toBe(hits - 1 + 3);
  });

  it('Ramming a Pedestrian at the wheel is a Crime: 3 points for knocking them down', async () => {
    const game = await withPedestrians({ col: 3.1, row: 2.5 }, [
      { name: 'test-sedan', kind: 'vehicle-parking', vehicle: 'sedan', facing: 'east', at: { col: 3.5, row: 2.5 } },
    ]);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.vehicle).toBe('test-sedan');
    const car = () => game.snapshot().vehicles.find((vehicle) => vehicle.id === 'test-sedan')!;
    const id = [...game.snapshot().pedestrians].sort((a, b) => ground(a.position, car().position) - ground(b.position, car().position))[0]!.id;
    for (let tick = 0; tick < 12 * 60 && pedestrian(game, id)?.state !== 'down'; tick++) {
      const them = pedestrian(game, id)!;
      const { position, heading } = car();
      const turn = angleBetween(heading, Math.atan2(-(them.position.x - position.x), -(them.position.z - position.z)));
      game.step({ ...NO_INPUT, move: { x: -Math.sign(turn) * Math.min(1, Math.abs(turn) * 3), z: 1 } });
    }
    expect(pedestrian(game, id)?.state).toBe('down');
    expect(game.snapshot().player).toMatchObject({ wantedLevel: 1, crimePoints: 3 });
  });
});

describe('Star Pickups in the City', () => {
  const city = buildCity(coralBay);
  const stars = city.landmarks.filter(({ kind, pickup }) => kind === 'pickup' && pickup === 'star');
  const districtOf = ({ position: p }: { position: Vec3 }) =>
    city.districts.find(({ centre, width, depth }) => Math.abs(p.x - centre.x) < width / 2 && Math.abs(p.z - centre.z) < depth / 2)?.name;

  it('one lies in each District', () => {
    expect(stars.map(districtOf).sort()).toEqual(city.districts.map(({ name }) => name).sort());
    expect(city.districts).toHaveLength(6);
  });

  it('none lies on a road, nor by a trunk or a rock', () => {
    for (const star of stars) {
      expect(tileKindAt(city, star.position), star.name).not.toBe('road');
      for (const fixture of city.fixtures) {
        if (fixture.kind === 'street-lamp') continue;
        const clear = FIXTURE_SHAPES[fixture.kind].radius * fixture.scale + 0.8;
        expect(ground(fixture.position, star.position), `${star.name} by a ${fixture.kind}`).toBeGreaterThan(clear);
      }
    }
  });

  it('the one on the Lighthouse Island lies on its top, round the lighthouse from the Rope Bridge', () => {
    const star = stars.find(({ name }) => name === 'lighthouse-star')!;
    const lighthouse = city.landmarks.find(({ name }) => name === 'lighthouse')!;
    expect(star.position.y).toBeGreaterThan(5);
    expect(star.position.x).toBeGreaterThan(lighthouse.position.x + 3);
  });
});
