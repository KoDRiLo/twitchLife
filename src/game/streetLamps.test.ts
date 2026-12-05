import { describe, expect, it } from 'vitest';
import { createGame, NO_INPUT, type Game, type GameEvent, type InputFrame } from './game';
import type { Vec3 } from './geometry';
import { flatLayout, hold } from './testing';

/** Far down the road ahead of the Vehicle (parked at the origin, facing -Z). */
const DOWN_THE_ROAD: Vec3 = { x: 0, y: 0, z: -22 };
const step = (game: Game, input: Partial<InputFrame> = {}) => game.step({ ...NO_INPUT, ...input });
const knockedDown = (events: GameEvent[]) => events.filter((event) => event.type === 'street-lamp-knocked-down');

/** A street with one street lamp at `lamp`; the Player at the origin, or beside the Vehicle parked there. */
async function street(lamp: Vec3, byTheVehicle = false) {
  const game = await createGame(
    flatLayout({
      size: 120,
      start: byTheVehicle ? { x: -3, y: 0, z: 0 } : { x: 0, y: 0, z: 0 },
      parking: byTheVehicle ? { x: 0, y: 0, z: 0 } : { x: 40, y: 0, z: 40 },
      fixtures: [{ kind: 'street-lamp', position: lamp, yaw: 0, tilt: 0, scale: 1 }],
    }),
  );
  hold(game, NO_INPUT, 1);
  game.drainEvents();
  return game;
}

/** Gets in the Vehicle and drives straight ahead, at most at `topSpeed`, for `seconds`. */
function driveAhead(game: Game, seconds: number, topSpeed = Infinity) {
  step(game, { interact: true });
  hold(game, NO_INPUT, 1);
  expect(game.snapshot().player.mode).toBe('in-vehicle');
  for (let i = 0; i < seconds * 60; i++) step(game, { move: { x: 0, z: game.snapshot().vehicles[0]!.speed < topSpeed ? 1 : 0 } });
}

describe('Street lamps', () => {
  it('the Vehicle at speed knocks one down and drives on', async () => {
    const game = await street(DOWN_THE_ROAD, true);
    driveAhead(game, 4.5);
    const events = knockedDown(game.drainEvents());
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ position: DOWN_THE_ROAD });
    expect(game.snapshot().vehicles[0]!.position.z).toBeLessThan(DOWN_THE_ROAD.z - 5);
  });

  it('the Vehicle crawling into one just bumps it, and stops against it', async () => {
    const game = await street(DOWN_THE_ROAD, true);
    driveAhead(game, 12, 2);
    expect(knockedDown(game.drainEvents())).toHaveLength(0);
    expect(game.snapshot().vehicles[0]!.position.z).toBeGreaterThan(DOWN_THE_ROAD.z);
  });

  it('Fists do nothing to one: it stays, and the Player cannot walk through it', async () => {
    const game = await street({ x: 0, y: 0, z: -1.1 });
    for (let i = 0; i < 25; i++) {
      step(game, { attack: true });
      hold(game, NO_INPUT, 0.3);
    }
    expect(knockedDown(game.drainEvents())).toHaveLength(0);
    hold(game, { ...NO_INPUT, move: { x: 0, z: 1 } }, 1);
    expect(game.snapshot().player.position.z).toBeGreaterThan(-1.1);
  });

  it('nor does the Pistol', async () => {
    const game = await street({ x: 0, y: 0, z: -6 });
    step(game, { selectWeapon: 'pistol', look: { yaw: 0.08, pitch: -0.05 } });
    for (let i = 0; i < 12; i++) {
      step(game, { aim: true, attack: true });
      hold(game, { ...NO_INPUT, aim: true }, 0.25);
    }
    const events = game.drainEvents();
    expect(events.some((event) => event.type === 'shot' && event.impact && Math.abs(event.impact.point.z + 6) < 0.3)).toBe(true);
    expect(knockedDown(events)).toHaveLength(0);
  });

  it('one knocked down stands again on its spot some 10 s later, once the way is clear', async () => {
    const game = await street(DOWN_THE_ROAD, true);
    driveAhead(game, 4.5);
    expect(knockedDown(game.drainEvents())).toHaveLength(1);
    hold(game, NO_INPUT, 11);
    expect(game.drainEvents()).toContainEqual(expect.objectContaining({ type: 'respawn', subject: 'street-lamp' }));
  });
});
