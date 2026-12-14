import { describe, expect, it } from 'vitest';
import { buildDistrict, tileCentre, type DistrictDefinition } from './district';
import { createGame, NO_INPUT, VEHICLE_TYPES, type Game, type GameEvent } from './game';
import { rotate, type Vec3 } from './geometry';
import { flatLayout, hold } from './testing';
import { STEP_SECONDS } from './model';
import type { VehicleBody } from './vehicle';
import { createVehicleRespawn } from './vehicleRespawn';

const upright = (game: Game) => rotate(game.snapshot().vehicles[0]!.rotation, { x: 0, y: 1, z: 0 }).y > 0.9;
const respawns = (events: GameEvent[]) =>
  events.flatMap((event) => (event.type === 'respawn' ? [`${event.subject}@${event.landmark}`] : []));

/** Parked with its left wheels on the top of a thin 2 m wall at x = 50, so it tips off and lands on its side. */
const ON_THE_WALL = { x: 50 + Math.abs(VEHICLE_TYPES['sedan-sports'].wheels[0]!.x), y: 2, z: 0 };

/** The Vehicle tipped over off a wall (see ON_THE_WALL); the Player starts at `start`. */
async function tippedOver(start: Vec3) {
  const wall = { center: { x: 50, y: 1, z: 0 }, halfExtents: { x: 0.1, y: 1, z: 3 } };
  const game = await createGame(flatLayout({ size: 140, start, parking: ON_THE_WALL, solids: [wall] }));
  hold(game, NO_INPUT, 1);
  return game;
}

describe('Vehicle Respawn', () => {
  it('a Vehicle on its side catches fire and blows up; far from the Player, its Wreck Respawns whole and upright on its parking Landmark', async () => {
    const game = await tippedOver({ x: 0, y: 0, z: 0 });
    expect(game.snapshot().vehicles[0]!.flipped).toBe(true);

    // At the moment of its Respawn (on this test's knife-edge parking spot it would soon tip over again).
    let events: GameEvent[] = [];
    for (let step = 0; step < 16 * 60 && respawns(events).length === 0; step++) {
      game.step(NO_INPUT);
      events = [...events, ...game.drainEvents()];
    }

    const vehicle = game.snapshot().vehicles[0]!;
    expect(events.filter(({ type }) => type.startsWith('vehicle-')).map(({ type }) => type)).toEqual(['vehicle-caught-fire', 'vehicle-blown-up']);
    expect(respawns(events)).toEqual(['vehicle@parking']);
    expect(vehicle.flipped).toBe(false);
    expect(vehicle.condition).toBe('whole');
    expect(upright(game)).toBe(true);
    expect(vehicle.position.x).toBeCloseTo(ON_THE_WALL.x, 0);
    expect(vehicle.position.y).toBeGreaterThan(2);
  });

  it('a Vehicle on its side near the Player burns and blows up where it is, and its Wreck stays there', async () => {
    const game = await tippedOver({ x: 40, y: 0, z: 0 });
    const lying = game.snapshot().vehicles[0]!.position;

    hold(game, NO_INPUT, 14);

    const vehicle = game.snapshot().vehicles[0]!;
    expect(vehicle.condition).toBe('wreck');
    expect(Math.hypot(vehicle.position.x - lying.x, vehicle.position.z - lying.z)).toBeLessThan(2);
    expect(respawns(game.drainEvents())).toEqual([]);
  });
});

/**
 * A road strip with the sea to the north; the Vehicle is parked facing the sea. The Player Respawns at `respawn` after
 * Death.
 */
function harbour(respawn: { col: number; row: number }): DistrictDefinition {
  return {
    name: 'Harbour',
    tileSize: 6,
    rows: ['WWWWWWWWWW', 'WWWWWWWWWW', '..........', '..........', '..........'],
    landmarks: [
      { name: 'start', kind: 'player-start', at: { col: 2, row: 3.5 } },
      { name: 'parking', kind: 'vehicle-parking', vehicle: 'sedan-sports', at: { col: 1.5, row: 3.5 } },
      { name: 'clinic', kind: 'player-respawn', facing: 'south', at: respawn },
    ],
  };
}

async function driveIntoTheSea(respawn: { col: number; row: number }) {
  const game = await createGame(buildDistrict(harbour(respawn)));
  hold(game, NO_INPUT, 1);
  game.step({ ...NO_INPUT, interact: true });
  hold(game, NO_INPUT, 1);
  expect(game.snapshot().player.mode).toBe('in-vehicle');
  game.drainEvents();
  hold(game, { ...NO_INPUT, move: { x: 0, z: 1 } }, 3);
  return game;
}

describe('Driving into deep water', () => {
  it('the Player Drowns and Respawns after Death On foot, the Vehicle on its parking Landmark', async () => {
    const layout = buildDistrict(harbour({ col: 8.5, row: 4.5 }));
    const parking = layout.landmarks.find((landmark) => landmark.name === 'parking')!.position;
    const game = await driveIntoTheSea({ col: 8.5, row: 4.5 });

    hold(game, NO_INPUT, 10);

    const { player, vehicles } = game.snapshot();
    const vehicle = vehicles[0]!;
    expect(player.mode).toBe('on-foot');
    expect(player.movement).not.toBe('drowning');
    expect(player.position.x).toBeCloseTo(layout.landmarks.find((l) => l.name === 'clinic')!.position.x, 0);
    expect(vehicle.occupied).toBe(false);
    expect(vehicle.position.x).toBeCloseTo(parking.x, 0);
    expect(vehicle.position.z).toBeCloseTo(parking.z, 0);
    expect(upright(game)).toBe(true);
    const events = game.drainEvents();
    expect(events.map((event) => event.type)).toContain('player-drowning');
    expect(events.map((event) => event.type)).toContain('player-died');
    expect(respawns(events).sort()).toEqual(['player@clinic', 'vehicle@parking']);
  });

  it('set Burning on the way in, its fire goes out in the water: it sinks without blowing up, and Respawns whole', async () => {
    const game = await createGame(buildDistrict(harbour({ col: 8.5, row: 4.5 })));
    hold(game, NO_INPUT, 1);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.mode).toBe('in-vehicle');
    expect(game.wearVehicle(game.snapshot().vehicles[0]!.position, Infinity)).toBe('sedan-sports');
    game.drainEvents();
    hold(game, { ...NO_INPUT, move: { x: 0, z: 1 } }, 3);

    hold(game, NO_INPUT, 10);

    const events = game.drainEvents();
    const types = events.map((event) => event.type);
    expect(types).toContain('vehicle-caught-fire');
    expect(types).not.toContain('vehicle-blown-up');
    expect(types).not.toContain('blast');
    expect(events.filter((event) => event.type === 'player-died')).toEqual([expect.objectContaining({ cause: 'drowning' })]);
    expect(respawns(events)).toContain('vehicle@parking');
    expect(game.snapshot().vehicles[0]!.condition).toBe('whole');
  });

  it('the Vehicle waits while the Player stands on its parking spot', () => {
    // A Vehicle the Player drove into the sea (only its Respawn's view of it), and the Player standing on its spot.
    const parking = { name: 'parking', kind: 'vehicle-parking' as const, position: { x: 0, y: 0, z: 0 }, heading: 0 };
    let parked = 0;
    const vehicle = {
      position: () => ({ x: 0, y: -3, z: -20 }),
      flipped: () => false,
      health: { condition: () => 'whole', restore: () => {} },
      type: VEHICLE_TYPES['sedan-sports'],
      park: () => parked++,
    } as unknown as VehicleBody;
    const respawn = createVehicleRespawn(vehicle, parking, () => true);
    respawn.driverLeftInWater();
    const events: GameEvent[] = [];
    const step = (feet: Vec3, seconds: number) => {
      for (let t = 0; t < seconds; t += STEP_SECONDS) respawn.step(0, { inVehicle: false, feet }, (event) => events.push(event));
    };

    step({ x: 0.5, y: 0, z: 0 }, 5);
    expect(parked).toBe(0);
    expect(respawns(events)).toEqual([]);

    step({ x: 10, y: 0, z: 0 }, 0.1);
    expect(parked).toBe(1);
    expect(respawns(events)).toEqual(['vehicle@parking']);
  });
});

/** The harbour with a thin wall standing in the sea; the Vehicle is parked on its edge, so it topples into deep water. */
async function toppledIntoTheSea(playerColumn: number) {
  const layout = buildDistrict({ ...harbour({ col: 9.5, row: 4.5 }), landmarks: [
    { name: 'start', kind: 'player-start', at: { col: playerColumn, row: 2.5 } },
    { name: 'parking', kind: 'vehicle-parking', vehicle: 'sedan-sports', at: { col: 0.5, row: 2.5 } },
  ] });
  const sea = tileCentre(layout, 1, 0);
  layout.solids.push({
    kind: 'building',
    box: { center: { x: sea.x, y: -0.5, z: sea.z }, halfExtents: { x: 0.1, y: 2.5, z: 2 } },
  });
  const parking = layout.landmarks.find((landmark) => landmark.kind === 'vehicle-parking')!;
  parking.position = { x: sea.x + 0.8, y: 2, z: sea.z };
  const game = await createGame(layout);
  hold(game, NO_INPUT, 2);
  expect(game.snapshot().vehicles[0]!.position.y).toBeLessThan(-1); // it went in
  return game;
}

describe('A Vehicle sunk with nobody in it', () => {
  it('Respawns once the Player is far away', async () => {
    const game = await toppledIntoTheSea(9.5);

    let events: GameEvent[] = [];
    for (let step = 0; step < 4 * 60 && respawns(events).length === 0; step++) {
      game.step(NO_INPUT);
      events = [...events, ...game.drainEvents()];
    }

    expect(respawns(events)).toEqual(['vehicle@parking']);
  });

  it('stays in the sea while the Player is near', async () => {
    const game = await toppledIntoTheSea(2.5);

    hold(game, NO_INPUT, 5);

    expect(respawns(game.drainEvents())).toEqual([]);
    expect(game.snapshot().vehicles[0]!.position.y).toBeLessThan(-1);
  });
});
