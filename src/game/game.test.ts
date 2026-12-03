import { describe, expect, it } from 'vitest';
import { createGame, NO_INPUT, STEP_SECONDS, type DistrictDefinition } from './game';

const flatTestDistrict: DistrictDefinition = {
  size: 40,
  playerSpawn: { x: 0, y: 5, z: 0 },
  boxes: [],
};

function stepFor(game: Awaited<ReturnType<typeof createGame>>, seconds: number) {
  const ticks = Math.round(seconds / STEP_SECONDS);
  for (let i = 0; i < ticks; i++) game.step(NO_INPUT);
}

describe('Game core', () => {
  it('Player created above the ground falls and ends up standing on it', async () => {
    const game = await createGame(flatTestDistrict);

    stepFor(game, 3);

    const { player } = game.snapshot();
    expect(player.onGround).toBe(true);
    expect(player.position.y).toBeCloseTo(0, 1);
    expect(player.position.x).toBeCloseTo(0, 5);
    expect(player.position.z).toBeCloseTo(0, 5);
  });

  it('is deterministic: identical inputs give identical snapshots', async () => {
    const a = await createGame(flatTestDistrict);
    const b = await createGame(flatTestDistrict);

    for (let i = 0; i < 37; i++) {
      a.step(NO_INPUT);
      b.step(NO_INPUT);
      expect(a.snapshot()).toEqual(b.snapshot());
    }
    expect(a.snapshot().tick).toBe(37);
  });

  it('reports landing as a single event, and draining clears it', async () => {
    const game = await createGame(flatTestDistrict);

    stepFor(game, 3);

    expect(game.drainEvents().map((e) => e.type)).toEqual(['player-landed']);
    stepFor(game, 1);
    expect(game.drainEvents()).toEqual([]);
  });
});
