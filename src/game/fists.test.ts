import { describe, expect, it } from 'vitest';
import { createGame, NO_INPUT, type Game, type GameEvent } from './game';
import type { Vec3 } from './geometry';
import { flatLayout, hold } from './testing';

/** The Player starts at the origin looking towards -Z; this Dummy stands right in front of them. */
const IN_FRONT: Vec3 = { x: 0, y: 0, z: -1.2 };
const BEHIND: Vec3 = { x: 0, y: 0, z: 1.2 };
const FAR_AHEAD: Vec3 = { x: 0, y: 0, z: -4 };

const punch = (game: Game, then = 0.2) => {
  game.step({ ...NO_INPUT, attack: true });
  hold(game, NO_INPUT, then);
};

async function arena(options: { dummies?: Vec3[]; parking?: Vec3 } = {}) {
  const game = await createGame(
    flatLayout({ size: 60, dummies: options.dummies ?? [], parking: options.parking ?? { x: 20, y: 0, z: 20 } }),
  );
  hold(game, NO_INPUT, 0.5);
  game.drainEvents();
  return game;
}

const punches = (events: GameEvent[]) =>
  events.flatMap((event) => (event.type === 'punch' ? [event] : []));
const hits = (events: GameEvent[]) =>
  events.flatMap((event) => (event.type === 'target-hit' ? [event] : []));

/** Punches the first Dummy until it is down; returns how many punches it took. */
function knockDown(game: Game) {
  for (let count = 1; count <= 20; count++) {
    punch(game, 0.25);
    if (game.snapshot().dummies[0]!.state === 'down') return count;
  }
  throw new Error('the Dummy never went down');
}

describe('Fists', () => {
  it('the Player starts with Fists', async () => {
    expect((await arena()).snapshot().player.weapon).toBe('fists');
  });

  it('three quick presses: three punches of one Combo, the third with knockback', async () => {
    const game = await arena({ dummies: [IN_FRONT] });

    punch(game);
    punch(game);
    punch(game, 0.5);

    const events = game.drainEvents();
    expect(punches(events).map((event) => event.comboStep)).toEqual([1, 2, 3]);
    expect(hits(events).map((event) => event.knockback)).toEqual([false, false, true]);
  });

  it('a pause longer than the Combo window starts a new Combo', async () => {
    const game = await arena();

    punch(game);
    punch(game, 1.2);
    punch(game, 0.5);

    expect(punches(game.drainEvents()).map((event) => event.comboStep)).toEqual([1, 2, 1]);
  });

  it('holding the button punches once', async () => {
    const game = await arena();

    hold(game, { ...NO_INPUT, attack: true }, 1.5);

    expect(punches(game.drainEvents())).toHaveLength(1);
  });

  it('a punch hits the Dummy in front of the Player', async () => {
    const game = await arena({ dummies: [IN_FRONT] });

    punch(game);

    const events = game.drainEvents();
    expect(punches(events)).toMatchObject([{ hit: true }]);
    expect(hits(events)).toMatchObject([{ target: 'dummy-1', weapon: 'fists' }]);
  });

  it('a Dummy behind the Player or out of reach is a miss', async () => {
    for (const spot of [BEHIND, FAR_AHEAD]) {
      const game = await arena({ dummies: [spot] });

      punch(game);

      const events = game.drainEvents();
      expect(punches(events)).toMatchObject([{ hit: false }]);
      expect(hits(events)).toEqual([]);
    }
  });

  it('no hits through a wall', async () => {
    const wall = { center: { x: 0, y: 1, z: -0.6 }, halfExtents: { x: 1, y: 1, z: 0.05 } };
    const game = await createGame(flatLayout({ size: 60, dummies: [{ x: 0, y: 0, z: -1.15 }], solids: [wall] }));
    hold(game, NO_INPUT, 0.5);
    game.drainEvents();

    punch(game);

    expect(punches(game.drainEvents())).toMatchObject([{ hit: false }]);
  });

  it('a hit lands on the Dummy\'s surface, facing back at the Player', async () => {
    const game = await arena({ dummies: [IN_FRONT] });

    punch(game);

    const [hit] = hits(game.drainEvents());
    // The Dummy's front is 0.3 m short of its spot (its radius); the surface faces +Z, towards the Player.
    expect(hit!.point.z).toBeCloseTo(IN_FRONT.z + 0.3, 1);
    expect(hit!.normal.z).toBeGreaterThan(0.9);
  });

  it('the Player can keep moving while punching, slower', async () => {
    const game = await arena();

    game.step({ ...NO_INPUT, attack: true, move: { x: 0, z: 1 } });
    hold(game, { ...NO_INPUT, move: { x: 0, z: 1 } }, 0.25);
    const punching = -game.snapshot().player.position.z;
    hold(game, { ...NO_INPUT, move: { x: 0, z: 1 } }, 0.25);
    const walking = -game.snapshot().player.position.z - punching;

    expect(punching).toBeGreaterThan(0.1);
    expect(punching).toBeLessThan(walking);
  });

  it('the Player punches where they look', async () => {
    const game = await arena({ dummies: [BEHIND] });

    game.step({ ...NO_INPUT, look: { yaw: Math.PI, pitch: 0 } }); // turn round
    punch(game);

    expect(hits(game.drainEvents())).toHaveLength(1);
  });

  it('enough hits knock a Dummy down; it is not hit while down', async () => {
    const game = await arena({ dummies: [IN_FRONT] });

    const count = knockDown(game);

    expect(count).toBeGreaterThan(2);
    expect(game.drainEvents().map((event) => event.type)).toContain('dummy-knocked-down');
    punch(game);
    expect(punches(game.drainEvents())).toMatchObject([{ hit: false }]);
  });

  it('a knocked-down Dummy Respawns on its spot about 10 s later', async () => {
    const game = await arena({ dummies: [IN_FRONT] });
    knockDown(game);
    hold(game, NO_INPUT, 8);
    expect(game.snapshot().dummies[0]!.state).toBe('down');
    hold(game, NO_INPUT, 3);

    expect(game.snapshot().dummies[0]!.state).toBe('standing');
    expect(game.drainEvents()).toContainEqual(
      expect.objectContaining({ type: 'respawn', subject: 'target-dummy', landmark: 'dummy-1' }),
    );
  });

  it('a Dummy does not Respawn while the Player stands on its spot', async () => {
    const game = await arena({ dummies: [IN_FRONT] });
    knockDown(game);
    hold(game, { ...NO_INPUT, move: { x: 0, z: 1 } }, 0.35); // onto the spot

    hold(game, NO_INPUT, 12);
    expect(game.snapshot().dummies[0]!.state).toBe('down');

    hold(game, { ...NO_INPUT, move: { x: 0, z: -1 } }, 1); // step off
    hold(game, NO_INPUT, 0.5);
    expect(game.snapshot().dummies[0]!.state).toBe('standing');
  });

  it('a Dummy does not Respawn while the Vehicle stands on its spot', async () => {
    // The Vehicle is parked behind the Player, facing the Dummy's spot ahead.
    const game = await arena({ dummies: [IN_FRONT], parking: { x: 0, y: 0, z: 5.5 } });
    knockDown(game);
    hold(game, { ...NO_INPUT, move: { x: 0, z: -1 } }, 0.6); // back up to the Vehicle
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.mode).toBe('in-vehicle');
    // Drive slowly onto the spot, then stop there.
    for (let step = 0; step < 600 && game.snapshot().vehicles[0]!.position.z > IN_FRONT.z; step++) {
      game.step({ ...NO_INPUT, move: { x: 0, z: game.snapshot().vehicles[0]!.speed < 2 ? 1 : 0 } });
    }
    for (let step = 0; step < 300 && game.snapshot().vehicles[0]!.speed > 0.2; step++) {
      game.step({ ...NO_INPUT, move: { x: 0, z: -1 } });
    }
    const vehicle = game.snapshot().vehicles[0]!;
    expect(Math.abs(vehicle.position.z - IN_FRONT.z)).toBeLessThan(1.5);

    hold(game, NO_INPUT, 12);

    expect(game.snapshot().dummies[0]!.state).toBe('down');
  });

  it('no punches In vehicle', async () => {
    const game = await arena({ parking: { x: 3, y: 0, z: 0 } });
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.mode).toBe('in-vehicle');
    game.drainEvents();

    punch(game);

    expect(punches(game.drainEvents())).toEqual([]);
    expect(game.snapshot().player.combat.comboStep).toBe(0);
  });
});
