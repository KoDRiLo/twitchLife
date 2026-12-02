import { describe, expect, it } from 'vitest';
import { createGame, type DistrictDefinition, type InputFrame } from './game';

const flatPlaza: DistrictDefinition = {
  size: 40,
  playerSpawn: { x: 0, y: 5, z: 0 },
};

const noInput: InputFrame = {};

function stepFor(game: Awaited<ReturnType<typeof createGame>>, seconds: number) {
  const ticks = Math.round(seconds * 60);
  for (let i = 0; i < ticks; i++) game.step(noInput);
}

describe('Game core', () => {
  it('Player created above the ground falls and ends up standing on it', async () => {
    const game = await createGame(flatPlaza);

    stepFor(game, 3);

    const { player } = game.snapshot();
    expect(player.onGround).toBe(true);
    expect(player.position.y).toBeCloseTo(0, 1);
    expect(player.position.x).toBeCloseTo(0, 5);
    expect(player.position.z).toBeCloseTo(0, 5);
  });

  it('is deterministic: identical inputs give identical snapshots', async () => {
    const a = await createGame(flatPlaza);
    const b = await createGame(flatPlaza);

    for (let i = 0; i < 37; i++) {
      a.step(noInput);
      b.step(noInput);
      expect(a.snapshot()).toEqual(b.snapshot());
    }
    expect(a.snapshot().tick).toBe(37);
  });

  it('reports landing as a single event, and draining clears it', async () => {
    const game = await createGame(flatPlaza);

    stepFor(game, 3);

    expect(game.drainEvents().map((e) => e.type)).toEqual(['player-landed']);
    stepFor(game, 1);
    expect(game.drainEvents()).toEqual([]);
  });
});
