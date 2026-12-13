import { describe, expect, it } from 'vitest';
import { createGame, NO_INPUT, type Game } from './game';
import { flatLayout, hold } from './testing';
import { VEHICLE_KINDS, VEHICLE_TYPES } from './vehicleTypes';

/** The Player gets into the Vehicle parked at `x` (the one they stand beside). */
function getIn(game: Game, x: number) {
  game.placePlayer({ x: x - 1.8, y: 0, z: 0 });
  hold(game, NO_INPUT, 0.5);
  game.step({ ...NO_INPUT, interact: true });
  hold(game, NO_INPUT, 1);
  expect(game.snapshot().player.mode).toBe('in-vehicle');
}

const ambulance = (game: Game) => game.snapshot().vehicles.find(({ kind }) => kind === 'ambulance')!;

describe('Beacons', () => {
  it('only the ambulance, the police car and the SWAT van have them: the ambulance’s Siren wails, the police’s yelp', () => {
    for (const kind of VEHICLE_KINDS) expect(VEHICLE_TYPES[kind].beacons, kind).toBe(kind === 'ambulance' || kind === 'police' || kind === 'swat-van');
    expect(VEHICLE_TYPES.ambulance.siren).toBe('wail');
    expect(VEHICLE_TYPES.police.siren).toBe('yelp');
    expect(VEHICLE_TYPES['swat-van'].siren).toBe('yelp');
  });

  it('the Player in the ambulance’s driver’s seat switches them on with a press of Q and off with the next; they stay on after getting out', async () => {
    const game = await createGame(flatLayout({ size: 200, vehicles: [{ at: { x: 10, y: 0, z: 0 }, vehicle: 'ambulance' }] }));
    hold(game, NO_INPUT, 1);
    // On foot the switch does nothing.
    hold(game, { ...NO_INPUT, beacons: true }, 0.2);
    hold(game, NO_INPUT, 0.2);
    expect(ambulance(game).beacons).toBe(false);

    getIn(game, 10);
    // Held down, it switches once.
    hold(game, { ...NO_INPUT, beacons: true }, 0.5);
    expect(ambulance(game).beacons).toBe(true);
    hold(game, NO_INPUT, 0.2);
    expect(ambulance(game).beacons).toBe(true);
    game.step({ ...NO_INPUT, beacons: true });
    expect(ambulance(game).beacons).toBe(false);
    hold(game, NO_INPUT, 0.2);

    game.step({ ...NO_INPUT, beacons: true });
    hold(game, NO_INPUT, 0.2);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 2);
    expect(game.snapshot().player.mode).toBe('on-foot');
    expect(ambulance(game).beacons).toBe(true);
  });

  it('the police car’s driver switches its Beacons the same way', async () => {
    const game = await createGame(flatLayout({ size: 200, vehicles: [{ at: { x: 10, y: 0, z: 0 }, vehicle: 'police' }] }));
    hold(game, NO_INPUT, 1);
    getIn(game, 10);
    game.step({ ...NO_INPUT, beacons: true });
    expect(game.snapshot().vehicles.find(({ kind }) => kind === 'police')!.beacons).toBe(true);
  });

  it('a Vehicle without them does not switch any on', async () => {
    const game = await createGame(flatLayout({ size: 200, parking: { x: 3, y: 0, z: 0 } }));
    hold(game, NO_INPUT, 1);
    getIn(game, 3);
    hold(game, { ...NO_INPUT, beacons: true }, 0.2);
    expect(game.snapshot().vehicles.every(({ beacons }) => !beacons)).toBe(true);
  });
});
