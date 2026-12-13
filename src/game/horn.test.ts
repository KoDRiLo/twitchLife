import RAPIER from '@dimforge/rapier3d-compat';
import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, type GroundPoint } from './district';
import { buildWorld, createGame, NO_INPUT, STEP_SECONDS, type GameEvent, type VehicleKind } from './game';
import type { Onlooker } from './pedestrians';
import { pointAlong } from './roads';
import { flatLayout, hold } from './testing';
import { createTraffic, DRIVING, HONKING, TRAFFIC } from './traffic';
import { VEHICLE_KINDS, VEHICLE_TYPES } from './vehicleTypes';

const STEPS_PER_SECOND = Math.round(1 / STEP_SECONDS);

describe('the Horn', () => {
  it('the Player sounds their Vehicle’s Horn holding Shift in the driver’s seat; on foot Shift is running, not the Horn', async () => {
    const game = await createGame(flatLayout({ size: 200, parking: { x: 3, y: 0, z: 0 } }));
    hold(game, NO_INPUT, 1);
    // On foot: Shift (run, and the Horn's key) sounds no Horn.
    hold(game, { ...NO_INPUT, run: true, horn: true }, 0.5);
    expect(game.snapshot().vehicles.every(({ horn }) => !horn)).toBe(true);

    game.placePlayer({ x: 1.5, y: 0, z: 0 });
    hold(game, NO_INPUT, 0.5);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.mode).toBe('in-vehicle');
    hold(game, { ...NO_INPUT, run: true, horn: true }, 0.2);
    const [vehicle] = game.snapshot().vehicles;
    expect(vehicle!.occupied).toBe(true);
    expect(vehicle!.horn).toBe(true);
    // Let go, it stops.
    game.step(NO_INPUT);
    expect(game.snapshot().vehicles[0]!.horn).toBe(false);
  });

  it('sounds low on the big Vehicles and high on every other kind', () => {
    const low: VehicleKind[] = ['truck', 'garbage-truck', 'delivery', 'delivery-flat', 'firetruck', 'ambulance', 'swat-van', 'army-truck', 'tank', 'tractor', 'tractor-police', 'tractor-shovel'];
    for (const kind of VEHICLE_KINDS) expect(VEHICLE_TYPES[kind].horn, kind).toBe(low.includes(kind) ? 'low' : 'high');
    for (const kind of ['sedan', 'sedan-sports', 'hatchback-sports', 'suv', 'suv-luxury', 'taxi', 'race', 'race-future', 'kart-oobi'] as const) {
      expect(VEHICLE_TYPES[kind].horn, kind).toBe('high');
    }
  });

  it('a Driver kept waiting sounds the Horn in short blasts until the way is clear, then stops and drives on', async () => {
    await RAPIER.init();
    const city = buildCity(coralBay);
    const world = buildWorld(city);
    const traffic = createTraffic(world, city, { appear: false });
    const lane = traffic.graph.lanes.filter((l) => l.junction === undefined).reduce((a, b) => (b.length > a.length ? b : a));
    traffic.place('truck', lane.id, 5, DRIVING.slowSpeed);
    const person = pointAlong(lane, 45).point;
    const onlooker: Onlooker = { feet: { x: person.x + 30, y: 0.2, z: person.z }, look: { yaw: 0, pitch: 0 } };
    const events: GameEvent[] = [];
    const run = (seconds: number, people: GroundPoint[], each?: () => void) => {
      for (let i = 0; i < seconds * STEPS_PER_SECOND; i++) {
        traffic.step(onlooker, 12 * 60, { vehicles: [], people: people.map(({ x, z }) => ({ x, y: 0.2, z })) }, i, (e) => events.push(e));
        world.step();
        each?.();
      }
    };
    // Stopping, then waiting: no Horn for the first two seconds of the wait; then blasts of it, on and off.
    const horn: boolean[] = [];
    run(12, [person], () => horn.push(traffic.snapshot()[0]!.horn));
    const firstBlast = horn.indexOf(true);
    expect(firstBlast).toBeGreaterThan(TRAFFIC.horn * STEPS_PER_SECOND);
    const after = horn.slice(firstBlast);
    const blasts = after.filter((on, i) => on && !after[i - 1]).length;
    expect(blasts).toBeGreaterThanOrEqual(Math.floor((after.length * STEP_SECONDS) / HONKING.every));
    expect(after.filter(Boolean).length).toBeLessThan(after.length / 2);
    // The way clear, the Horn stops and it drives on.
    run(3, []);
    const [truck] = traffic.snapshot();
    expect(truck!.horn).toBe(false);
    expect(truck!.speed).toBeGreaterThan(2);
  });
});
