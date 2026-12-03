import { describe, expect, it } from 'vitest';
import { createGame, NO_INPUT, type DistrictDefinition, type Game, type InputFrame } from './game';
import { hold } from './testing';

const openGround: DistrictDefinition = {
  size: 100,
  playerSpawn: { x: 0, y: 0, z: 0 },
  boxes: [],
};

const idle = NO_INPUT;
const forward: InputFrame = { ...idle, move: { x: 0, z: 1 } };

async function standingGame(district: DistrictDefinition = openGround) {
  const game = await createGame(district);
  hold(game, idle, 0.5); // settle onto the ground
  return game;
}

describe('Player movement', () => {
  it('W moves the Player in the look direction (initially towards -Z)', async () => {
    const game = await standingGame();

    hold(game, forward, 1);

    const { position } = game.snapshot().player;
    expect(position.z).toBeLessThan(-2.5);
    expect(position.z).toBeGreaterThan(-4.5);
    expect(position.x).toBeCloseTo(0, 2);
  });

  it('moves relative to where the Player looks, not to the world axes', async () => {
    const game = await standingGame();

    game.step({ ...idle, look: { yaw: Math.PI / 2, pitch: 0 } }); // a quarter turn to the left
    hold(game, forward, 1);

    const { player, look } = game.snapshot();
    expect(look.yaw).toBeCloseTo(Math.PI / 2, 5);
    expect(player.position.x).toBeLessThan(-2.5);
    expect(player.position.z).toBeCloseTo(0, 2);
  });

  it('Shift makes the Player cover clearly more ground than walking', async () => {
    const walker = await standingGame();
    const runner = await standingGame();

    hold(walker, forward, 1);
    hold(runner, { ...forward, run: true }, 1);

    const walked = -walker.snapshot().player.position.z;
    const ran = -runner.snapshot().player.position.z;
    expect(ran).toBeGreaterThan(walked * 1.6);
    expect(runner.snapshot().player.movement).toBe('run');
    expect(walker.snapshot().player.movement).toBe('walk');
  });

  it('Space makes the Player jump and land back on the ground', async () => {
    const game = await standingGame();
    game.drainEvents();

    hold(game, { ...idle, jump: true }, 0.3);
    const midAir = game.snapshot().player;
    expect(midAir.onGround).toBe(false);
    expect(midAir.movement).toBe('airborne');
    expect(midAir.position.y).toBeGreaterThan(0.8);

    hold(game, idle, 1.5);
    expect(game.snapshot().player.onGround).toBe(true);
    expect(game.snapshot().player.position.y).toBeCloseTo(0, 1);
    expect(game.drainEvents().map((e) => e.type)).toEqual(['player-landed']);
  });

  it('cannot jump again while in the air', async () => {
    const single = await standingGame();
    const double = await standingGame();

    const peakOf = (game: Game, secondPressAt: number) => {
      let peak = 0;
      for (let tick = 0; tick < 90; tick++) {
        const pressed = tick < 5 || (tick >= secondPressAt && tick < secondPressAt + 5);
        game.step({ ...idle, jump: pressed });
        peak = Math.max(peak, game.snapshot().player.position.y);
      }
      return peak;
    };

    expect(peakOf(double, 20)).toBeCloseTo(peakOf(single, Infinity), 2);
  });

  it('walks up a low step such as a curb', async () => {
    const curbAndSidewalk: DistrictDefinition = {
      ...openGround,
      // 0.2 m high platform starting 1.5 m ahead of the Player.
      boxes: [{ center: { x: 0, y: 0.1, z: -6.5 }, halfExtents: { x: 3, y: 0.1, z: 5 } }],
    };
    const game = await standingGame(curbAndSidewalk);

    hold(game, forward, 2.5);

    const { position, onGround } = game.snapshot().player;
    expect(position.z).toBeLessThan(-3);
    expect(position.y).toBeCloseTo(0.2, 1);
    expect(onGround).toBe(true);
  });

  it('cannot walk through a wall', async () => {
    const wallAhead: DistrictDefinition = {
      ...openGround,
      // Wall face at z = -2.
      boxes: [{ center: { x: 0, y: 1.5, z: -2.5 }, halfExtents: { x: 5, y: 1.5, z: 0.5 } }],
    };
    const game = await standingGame(wallAhead);

    hold(game, { ...forward, run: true }, 2);

    const { position } = game.snapshot().player;
    expect(position.z).toBeGreaterThan(-2 + 0.3);
    expect(position.y).toBeCloseTo(0, 1);
  });

  it('turns the body smoothly towards the direction of movement and keeps it when stopping', async () => {
    const game = await standingGame();
    const strafeRight: InputFrame = { ...idle, move: { x: 1, z: 0 } };

    game.step(strafeRight);
    expect(Math.abs(game.snapshot().player.facing)).toBeLessThan(Math.PI / 4);

    hold(game, strafeRight, 1);
    expect(game.snapshot().player.facing).toBeCloseTo(-Math.PI / 2, 2); // facing +X

    hold(game, idle, 1);
    expect(game.snapshot().player.facing).toBeCloseTo(-Math.PI / 2, 2);
  });

  it('limits how far the Player can look up and down', async () => {
    const game = await standingGame();

    game.step({ ...idle, look: { yaw: 0, pitch: 5 } });
    const up = game.snapshot().look.pitch;
    game.step({ ...idle, look: { yaw: 0, pitch: -10 } });
    const down = game.snapshot().look.pitch;

    expect(up).toBeGreaterThan(0.3);
    expect(up).toBeLessThan(Math.PI / 2);
    expect(down).toBeLessThan(-0.3);
    expect(down).toBeGreaterThan(-Math.PI / 2);
  });

  it('slides along a wall when walking into it at an angle', async () => {
    const wallAhead: DistrictDefinition = {
      ...openGround,
      boxes: [{ center: { x: 0, y: 1.5, z: -2.5 }, halfExtents: { x: 20, y: 1.5, z: 0.5 } }],
    };
    const game = await standingGame(wallAhead);
    const forwardAndRight: InputFrame = { ...idle, move: { x: 1, z: 1 } };

    hold(game, forwardAndRight, 2);

    const { position } = game.snapshot().player;
    expect(position.z).toBeGreaterThan(-2 + 0.3);
    expect(position.x).toBeGreaterThan(3);
  });

  it('cannot walk up a step taller than a curb', async () => {
    const tallStep: DistrictDefinition = {
      ...openGround,
      boxes: [{ center: { x: 0, y: 0.25, z: -6.5 }, halfExtents: { x: 3, y: 0.25, z: 5 } }],
    };
    const game = await standingGame(tallStep);

    hold(game, forward, 2.5);

    const { position } = game.snapshot().player;
    expect(position.z).toBeGreaterThan(-1.5 + 0.3);
    expect(position.y).toBeCloseTo(0, 1);
  });

  it('a jump ends early when the Player bumps their head on a low ceiling', async () => {
    // Ceiling underside 2.3 m above the ground: 0.5 m above the Player's head.
    const lowCeiling: DistrictDefinition = {
      ...openGround,
      boxes: [{ center: { x: 0, y: 2.55, z: 0 }, halfExtents: { x: 5, y: 0.25, z: 5 } }],
    };
    const game = await standingGame(lowCeiling);

    hold(game, { ...idle, jump: true }, 0.35);
    const peak = game.snapshot().player.position.y;
    hold(game, idle, 0.15);

    expect(peak).toBeLessThan(0.55);
    expect(game.snapshot().player.position.y).toBeLessThan(peak - 0.05);
  });
});
