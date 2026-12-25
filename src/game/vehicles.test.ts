import { describe, expect, it } from 'vitest';
import { createGame, NO_INPUT, VEHICLE_KINDS, VEHICLE_TYPES, type Game, type InputFrame, type VehicleKind } from './game';
import { groundDistance, rotate } from './geometry';
import { flatLayout, hold } from './testing';

const W: InputFrame = { ...NO_INPUT, move: { x: 0, z: 1 } };
const press = (game: Game, input: Partial<InputFrame>) => {
  game.step({ ...NO_INPUT, ...input });
  game.step(NO_INPUT);
};
const vehicleNamed = (game: Game, id: string) => game.snapshot().vehicles.find((vehicle) => vehicle.id === id)!;

/** The Player stands at the origin; a Vehicle of `kind` is parked 3 m to the east of them, facing north. */
async function besideA(kind: VehicleKind) {
  const game = await createGame(
    flatLayout({
      size: 400,
      parking: { x: -150, y: 0, z: 150 },
      vehicles: [{ at: { x: 3, y: 0, z: 0 }, vehicle: kind }],
    }),
  );
  hold(game, NO_INPUT, 1.5); // everything settles
  return game;
}

describe('Several Vehicles', () => {
  it('F Enters the nearest Vehicle, and only that one drives', async () => {
    const game = await createGame(
      flatLayout({
        size: 200,
        parking: { x: 8, y: 0, z: 0 },
        vehicles: [{ at: { x: -3.5, y: 0, z: 0 }, vehicle: 'taxi' }],
      }),
    );
    hold(game, NO_INPUT, 1);

    press(game, { interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.mode).toBe('in-vehicle');
    expect(game.snapshot().player.vehicle).toBe('parking-2');

    hold(game, W, 2);

    const taxi = vehicleNamed(game, 'parking-2');
    const sportsCar = vehicleNamed(game, 'parking');
    expect(taxi.kind).toBe('taxi');
    expect(taxi.occupied).toBe(true);
    expect(taxi.position.z).toBeLessThan(-5);
    expect(sportsCar.occupied).toBe(false);
    expect(groundDistance(sportsCar.position, { x: 8, y: 0, z: 0 })).toBeLessThan(0.3);
  });

  it('a Vehicle long parked, rammed by another, is shoved away and stays on its wheels', async () => {
    // The Player between the taxi and the sports car 3.5 m to the north of it, the sports car parked dead ahead.
    const game = await createGame(
      flatLayout({
        size: 200,
        parking: { x: -3.5, y: 0, z: -12 },
        vehicles: [{ at: { x: -3.5, y: 0, z: 0 }, vehicle: 'taxi' }],
      }),
    );
    hold(game, NO_INPUT, 5); // long enough for both to come to rest for good
    const parked = vehicleNamed(game, 'parking').position;

    press(game, { interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.vehicle).toBe('parking-2');
    hold(game, W, 3);
    hold(game, NO_INPUT, 3);

    const sportsCar = vehicleNamed(game, 'parking');
    expect(sportsCar.position.z).toBeLessThan(parked.z - 1);
    expect(sportsCar.position.y).toBeCloseTo(parked.y, 1);
    expect(sportsCar.flipped).toBe(false);
  });

  it('tells which Vehicle the Player got into and out of', async () => {
    const game = await besideA('van');
    game.drainEvents();

    press(game, { interact: true });
    hold(game, NO_INPUT, 1);
    press(game, { interact: true });
    hold(game, NO_INPUT, 1);

    const events = game
      .drainEvents()
      .filter((event) => event.type === 'vehicle-entered' || event.type === 'vehicle-exited');
    expect(events).toEqual([
      expect.objectContaining({ type: 'vehicle-entered', vehicle: 'parking-2' }),
      expect.objectContaining({ type: 'vehicle-exited', vehicle: 'parking-2' }),
    ]);
    expect(game.snapshot().player.vehicle).toBeUndefined();
  });

  it('a Vehicle parked facing west stands facing west', async () => {
    const game = await createGame(
      flatLayout({ vehicles: [{ at: { x: 4, y: 0, z: 0 }, vehicle: 'suv', heading: Math.PI / 2 }] }),
    );
    hold(game, NO_INPUT, 1);

    expect(vehicleNamed(game, 'parking-2').heading).toBeCloseTo(Math.PI / 2, 1);
  });

  it.each(VEHICLE_KINDS)('a %s stands on its wheels and can be driven off', async (kind) => {
    const game = await besideA(kind);
    const parked = vehicleNamed(game, 'parking-2');
    expect(rotate(parked.rotation, { x: 0, y: 1, z: 0 }).y).toBeGreaterThan(0.99);
    expect(Math.abs(parked.speed)).toBeLessThan(0.05);

    press(game, { interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.vehicle).toBe('parking-2');
    hold(game, W, 3);

    const driven = vehicleNamed(game, 'parking-2');
    expect(driven.position.z).toBeLessThan(-8);
    expect(driven.flipped).toBe(false);
  });

  it('a garbage truck is much slower than the sports car flat out', async () => {
    const topSpeed = async (kind: VehicleKind) => {
      const game = await besideA(kind);
      press(game, { interact: true });
      hold(game, NO_INPUT, 1);
      hold(game, W, 8);
      return vehicleNamed(game, 'parking-2').speed;
    };

    expect(await topSpeed('garbage-truck')).toBeLessThan((await topSpeed('sedan-sports')) * 0.75);
  });

  it('the racers are the fastest kinds by far, the futuristic one the fastest of all; the rest keep their proportions', () => {
    const speeds = VEHICLE_KINDS.map((kind) => VEHICLE_TYPES[kind].topSpeed);
    const racers: VehicleKind[] = ['race', 'race-future', 'race-gt'];
    const onTheRoads = VEHICLE_KINDS.filter((kind) => !racers.includes(kind)).map((kind) => VEHICLE_TYPES[kind].topSpeed);
    expect(Math.max(...speeds)).toBe(VEHICLE_TYPES['race-future'].topSpeed);
    for (const kind of racers) expect(VEHICLE_TYPES[kind].topSpeed).toBeGreaterThan(Math.max(...onTheRoads) * 1.4);
    expect(VEHICLE_TYPES.sedan.topSpeed).toBeCloseTo(40.5, 0);
    expect(VEHICLE_TYPES.sedan.topSpeed / VEHICLE_TYPES['sedan-sports'].topSpeed).toBeCloseTo(29 / 32);
  });
});
