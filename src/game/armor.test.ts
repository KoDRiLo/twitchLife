import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, buildDistrict, type DistrictDefinition } from './district';
import { sufferDamage } from './damage';
import { createGame, NO_INPUT, PICKUP, PLAYER_MAX_ARMOR, type Game, type GameEvent } from './game';
import { flatLayout, hold, NORTH, travel, walking } from './testing';

const taken = (events: GameEvent[]) => events.filter((event) => event.type === 'pickup-taken');

/** Flat ground, Armor Pickups ahead (north) of the Player, at 4 and 10 m; or the Player on a block `height` m tall, Armor at its foot. */
async function ground(height = 0) {
  const game = await createGame(
    flatLayout({
      size: 120,
      start: { x: 0, y: height, z: 0 },
      solids: height > 0 ? [{ center: { x: 0, y: height / 2, z: 0 }, halfExtents: { x: 4, y: height / 2, z: 2 } }] : [],
      pickups: height > 0 ? [{ at: { x: 0, y: height, z: 0 }, pickup: 'armor' }] : [
        { at: { x: 0, y: 0, z: -4 }, pickup: 'armor' },
        { at: { x: 0, y: 0, z: -10 }, pickup: 'armor' },
      ],
      parking: { x: 0, y: 0, z: 20 },
    }),
  );
  hold(game, NO_INPUT, 0.5);
  return game;
}

describe('Armor', () => {
  it('the Player starts without Armor', async () => {
    const game = await ground();
    expect(game.snapshot().player.armor).toBe(0);
  });

  it('an Armor Pickup gives 100 of Armor and is gone for 5 minutes; with Armor at 100 the next is not taken', async () => {
    const game = await ground();
    game.drainEvents();
    travel(game, NORTH, walking, ({ z }) => z < -6, 3);
    expect(game.snapshot().player.armor).toBe(PLAYER_MAX_ARMOR);
    expect(taken(game.drainEvents())).toMatchObject([{ kind: 'armor' }]);
    travel(game, NORTH, walking, ({ z }) => z < -13, 3);
    expect(taken(game.drainEvents())).toEqual([]);
    const [first, second] = game.snapshot().pickups;
    expect(first).toMatchObject({ available: false });
    expect(first!.respawnIn).toBeGreaterThan(PICKUP.respawnSeconds - 5);
    expect(second).toMatchObject({ available: true });
  });

  it('Damage from a fall or a crash comes off Armor first, the rest off Health; Drowning takes Health only', () => {
    expect(sufferDamage(30, 'fall', { armor: 100, health: 100 })).toMatchObject({ armor: 70, health: 100 });
    expect(sufferDamage(30, 'fall', { armor: 10, health: 100 })).toMatchObject({ armor: 0, health: 80 });
    expect(sufferDamage(30, 'crash', { armor: 10, health: 100 })).toMatchObject({ armor: 0, health: 80 });
    expect(sufferDamage(20, 'drowning', { armor: 100, health: 100 })).toMatchObject({ armor: 100, health: 80 });
  });

  it('wearing Armor, the Player drops 6 m and their Armor takes it all (about 30), their Health none', async () => {
    const game = await ground(6);
    expect(game.snapshot().player.armor).toBe(100);
    travel(game, NORTH, walking, ({ z }) => z < -3, 3);
    hold(game, NO_INPUT, 2.5);
    const { armor, health } = game.snapshot().player;
    expect(health).toBe(100);
    expect(Math.abs(armor - 70)).toBeLessThan(4);
    const damaged = game.drainEvents().filter((event) => event.type === 'player-damaged');
    expect(damaged).toMatchObject([{ cause: 'fall', amount: 0 }]);
  });

  it('wearing Armor, Drowning still takes Health, and Death takes the Armor: the Player Respawns without it', async () => {
    const seaside: DistrictDefinition = {
      name: 'Seaside',
      tileSize: 4,
      rows: ['---ss~WW', '---ss~WW', '---ss~WW'],
      landmarks: [
        { name: 'start', kind: 'player-start', at: { col: 3.5, row: 1.5 } },
        { name: 'vest', kind: 'pickup', pickup: 'armor', at: { col: 3.5, row: 1.5 } },
        { name: 'parking', kind: 'vehicle-parking', vehicle: 'sedan-sports', at: { col: 0.5, row: 1.5 } },
        { name: 'first-aid', kind: 'player-respawn', facing: 'west', at: { col: 1.5, row: 0.5 } },
      ],
    };
    const game: Game = await createGame(buildDistrict(seaside));
    hold(game, NO_INPUT, 0.3);
    expect(game.snapshot().player.armor).toBe(100);
    game.step({ ...NO_INPUT, look: { yaw: -Math.PI / 2, pitch: 0 } });
    const walkEast = { ...NO_INPUT, move: { x: 0, z: 1 } };
    for (let tick = 0; tick < 400 && game.snapshot().player.movement !== 'drowning'; tick++) game.step(walkEast);
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.armor).toBe(100);
    expect(game.snapshot().player.health).toBeLessThan(100);
    hold(game, NO_INPUT, 10);
    const { armor, health, dead } = game.snapshot().player;
    expect({ armor, health, dead }).toEqual({ armor: 0, health: 100, dead: false });
  });
});

describe('Armor Pickups in the City', () => {
  it('one lies by the Police Station\'s entrance, on the path up to its doors; the others in the Gun Shop and in a hangar at Fort Heron', () => {
    const city = buildCity(coralBay);
    const armors = city.landmarks.filter(({ kind, pickup }) => kind === 'pickup' && pickup === 'armor');
    expect(armors.map(({ name }) => name).sort()).toEqual(['fort-armor', 'gun-shop-armor', 'police-armor']);
    const { position } = armors.find(({ name }) => name === 'police-armor')!;
    const { path, building } = city.policeStations[0]!;
    expect(position.x).toBeGreaterThan(path.west);
    expect(position.x).toBeLessThan(path.east);
    const front = building.center.z - building.halfExtents.z;
    expect(front - position.z).toBeGreaterThan(2);
    expect(front - position.z).toBeLessThan(8);
  });
});
