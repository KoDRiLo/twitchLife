import { describe, expect, it } from 'vitest';
import { createGame, NO_INPUT, type Game, type InputFrame } from './game';
import type { Box, Vec3 } from './geometry';
import { flatLayout, hold } from './testing';

const PARKING: Vec3 = { x: 3, y: 0, z: 0 };
const press = (game: Game, input: Partial<InputFrame>) => {
  game.step({ ...NO_INPUT, ...input });
  game.step(NO_INPUT);
};
const drive = (input: Partial<InputFrame>): InputFrame => ({ ...NO_INPUT, ...input });
const W = drive({ move: { x: 0, z: 1 } });

async function gameNearParking(options: { parking?: Vec3; solids?: Box[] } = {}) {
  const game = await createGame(flatLayout({ size: 200, parking: options.parking ?? PARKING, solids: options.solids }));
  hold(game, NO_INPUT, 1); // Player and Vehicle settle
  return game;
}

async function gameInVehicle(options: { solids?: Box[] } = {}) {
  const game = await gameNearParking(options);
  press(game, { interact: true });
  hold(game, NO_INPUT, 1);
  expect(game.snapshot().player.mode).toBe('in-vehicle');
  return game;
}

const distance = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);

/** Holds `input` for `seconds` and returns how far the Vehicle turned (radians, left positive), even past half a turn. */
function turning(game: Game, input: InputFrame, seconds: number) {
  let turned = 0;
  let heading = game.snapshot().vehicles[0]!.heading;
  for (let t = 0; t < seconds; t += 0.05) {
    hold(game, input, 0.05);
    const next = game.snapshot().vehicles[0]!.heading;
    turned += Math.atan2(Math.sin(next - heading), Math.cos(next - heading));
    heading = next;
  }
  return turned;
}

describe('Vehicle', () => {
  it('stands parked on its Landmark, facing north (-Z)', async () => {
    const vehicle = (await gameNearParking()).snapshot().vehicles[0]!;
    expect(vehicle.position.x).toBeCloseTo(PARKING.x, 1);
    expect(vehicle.position.z).toBeCloseTo(PARKING.z, 1);
    expect(vehicle.heading).toBeCloseTo(0, 2);
    expect(vehicle.occupied).toBe(false);
  });

  it('tells when the Player is close enough to Enter it', async () => {
    expect((await gameNearParking()).snapshot().player.canEnterVehicle).toBe(true);
    expect((await gameNearParking({ parking: { x: 20, y: 0, z: 0 } })).snapshot().player.canEnterVehicle).toBe(false);
  });

  it('F next to the Vehicle: the Player Enters it', async () => {
    const game = await gameNearParking();
    game.drainEvents();

    press(game, { interact: true });
    expect(game.snapshot().player.mode).toBe('entering');
    hold(game, NO_INPUT, 1);

    const { player, vehicles } = game.snapshot();
    const vehicle = vehicles[0]!;
    expect(player.mode).toBe('in-vehicle');
    expect(vehicle.occupied).toBe(true);
    expect(game.drainEvents().map((event) => event.type)).toContain('vehicle-entered');
  });

  it('F away from the Vehicle does nothing', async () => {
    const game = await gameNearParking({ parking: { x: 20, y: 0, z: 0 } });

    press(game, { interact: true });
    hold(game, NO_INPUT, 1);

    expect(game.snapshot().player.mode).toBe('on-foot');
    expect(game.snapshot().vehicles[0]!.occupied).toBe(false);
  });

  it('W drives the Vehicle forward, and the Player rides along', async () => {
    const game = await gameInVehicle();

    hold(game, W, 2);

    const { vehicles, player } = game.snapshot();
    const vehicle = vehicles[0]!;
    expect(vehicle.position.z).toBeLessThan(PARKING.z - 5);
    expect(Math.abs(vehicle.position.x - PARKING.x)).toBeLessThan(1);
    expect(vehicle.speed).toBeGreaterThan(3);
    expect(distance(player.position, vehicle.position)).toBeLessThan(1.5);
  });

  it('A steers left, D steers right', async () => {
    const left = await gameInVehicle();
    const right = await gameInVehicle();

    expect(turning(left, drive({ move: { x: -1, z: 1 } }), 2)).toBeGreaterThan(0.3);
    expect(turning(right, drive({ move: { x: 1, z: 1 } }), 2)).toBeLessThan(-0.3);
  });

  it('S brakes, then reverses', async () => {
    const game = await gameInVehicle();
    hold(game, W, 2);
    const fast = game.snapshot().vehicles[0]!.speed;

    hold(game, drive({ move: { x: 0, z: -1 } }), 0.5);
    // A proper brake: much harder than the reverse gear's pull (about 8 m/s² or more).
    expect(game.snapshot().vehicles[0]!.speed).toBeLessThan(fast - 4);

    hold(game, drive({ move: { x: 0, z: -1 } }), 3);
    expect(game.snapshot().vehicles[0]!.speed).toBeLessThan(-1);
  });

  it('the handbrake lets the rear slide out for a sharper turn', async () => {
    const grip = await gameInVehicle();
    const slide = await gameInVehicle();
    for (const game of [grip, slide]) hold(game, W, 2.5);

    const gripped = turning(grip, drive({ move: { x: -1, z: 1 } }), 0.8);
    const slid = turning(slide, drive({ move: { x: -1, z: 1 }, handbrake: true }), 0.8);

    expect(slid).toBeGreaterThan(gripped + 0.1);
  });

  it('cannot drive through a wall', async () => {
    const wall: Box = { center: { x: PARKING.x, y: 2, z: -20.5 }, halfExtents: { x: 10, y: 2, z: 0.5 } };
    const game = await gameInVehicle({ solids: [wall] });

    hold(game, W, 5);

    expect(game.snapshot().vehicles[0]!.position.z).toBeGreaterThan(-20);
  });

  it('F inside: the Player Exits on the ground beside the driver door (left)', async () => {
    const game = await gameInVehicle();
    game.drainEvents();

    press(game, { interact: true });
    hold(game, NO_INPUT, 1);

    const { player, vehicles } = game.snapshot();
    const vehicle = vehicles[0]!;
    expect(player.mode).toBe('on-foot');
    expect(player.onGround).toBe(true);
    expect(vehicle.occupied).toBe(false);
    expect(player.position.x).toBeLessThan(vehicle.position.x - 0.8); // heading 0: left is -X
    expect(distance(player.position, vehicle.position)).toBeLessThan(2.5);
    expect(game.drainEvents().map((event) => event.type)).toContain('vehicle-exited');
  });

  it('F at speed: the Vehicle brakes to a stop and the Player Exits on the ground beside it', async () => {
    const game = await gameInVehicle();
    hold(game, W, 3);
    expect(game.snapshot().vehicles[0]!.speed).toBeGreaterThan(10);

    press(game, { interact: true });
    hold(game, NO_INPUT, 3);

    const { player, vehicles } = game.snapshot();
    const vehicle = vehicles[0]!;
    expect(player.mode).toBe('on-foot');
    expect(player.onGround).toBe(true);
    expect(Math.abs(vehicle.speed)).toBeLessThan(0.5);
    expect(distance(player.position, vehicle.position)).toBeLessThan(2.5);
  });

  it('with the driver door against a wall, the Player Exits on the other side', async () => {
    const leftWall: Box = { center: { x: PARKING.x - 1.6, y: 1.5, z: 0 }, halfExtents: { x: 0.3, y: 1.5, z: 5 } };
    const game = await gameInVehicle({ solids: [leftWall] });

    press(game, { interact: true });
    hold(game, NO_INPUT, 1);

    const { player, vehicles } = game.snapshot();
    const vehicle = vehicles[0]!;
    expect(player.mode).toBe('on-foot');
    expect(player.position.x).toBeGreaterThan(vehicle.position.x + 0.8);
  });

  it('with both doors against walls, the Player stays in', async () => {
    const walls: Box[] = [-1.6, 1.6].map((dx) => ({
      center: { x: PARKING.x + dx, y: 1.5, z: 0 },
      halfExtents: { x: 0.3, y: 1.5, z: 5 },
    }));
    const game = await gameInVehicle({ solids: walls });

    press(game, { interact: true });
    hold(game, NO_INPUT, 1);

    expect(game.snapshot().player.mode).toBe('in-vehicle');
  });

  it('while driving, the look turns back behind the Vehicle a second after the mouse stops', async () => {
    const game = await gameInVehicle();

    game.step(drive({ look: { yaw: 1.2, pitch: 0 } }));
    hold(game, NO_INPUT, 0.5);
    expect(game.snapshot().look.yaw).toBeGreaterThan(0.9); // not yet

    hold(game, NO_INPUT, 2);
    expect(game.snapshot().look.yaw).toBeCloseTo(game.snapshot().vehicles[0]!.heading, 1);
  });

  it('while driving, a look up or down also levels out a second after the mouse stops', async () => {
    const game = await gameInVehicle();
    const level = game.snapshot().look.pitch;

    game.step(drive({ look: { yaw: 0, pitch: -0.8 } }));
    hold(game, NO_INPUT, 3);

    expect(game.snapshot().look.pitch).toBeCloseTo(level, 1);
    expect(level).toBeLessThan(0); // the chase view looks slightly down at the road
  });
});
