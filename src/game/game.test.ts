import { describe, expect, it } from 'vitest';
import { createGame, NO_INPUT } from './game';
import { flatLayout, hold } from './testing';

// A little above the ground: not so high that the drop does harm.
const flatTestDistrict = flatLayout({ size: 40, start: { x: 0, y: 3, z: 0 } });

describe('Game core', () => {
  it('Player created above the ground falls and ends up standing on it', async () => {
    const game = await createGame(flatTestDistrict);

    hold(game, NO_INPUT, 3);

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

    hold(game, NO_INPUT, 3);

    expect(game.drainEvents().map((e) => e.type)).toEqual(['player-landed']);
    hold(game, NO_INPUT, 1);
    expect(game.drainEvents()).toEqual([]);
  });
});
