import { describe, expect, it } from 'vitest';
import { createGame, FALLEN_LAMP, FIXTURE_SHAPES, NO_INPUT, STEP_SECONDS, type FallenLampSnapshot, type Game, type GameEvent, type InputFrame } from './game';
import { rotate, type Vec3 } from './geometry';
import { flatLayout, hold } from './testing';

/** Far down the road ahead of the Vehicle (parked at the origin, facing -Z). */
const DOWN_THE_ROAD: Vec3 = { x: 0, y: 0, z: -22 };
const step = (game: Game, input: Partial<InputFrame> = {}) => game.step({ ...NO_INPUT, ...input });
const knockedDown = (events: GameEvent[]) => events.filter((event) => event.type === 'street-lamp-knocked-down');
const smashed = (events: GameEvent[]) => events.filter((event) => event.type === 'street-lamp-globe-smashed');
/** Where a fallen lamp's pole points from its foot (a unit vector), and the middle of it. */
const along = ({ rotation }: FallenLampSnapshot) => rotate(rotation, { x: 0, y: 1, z: 0 });
const middleOf = (lamp: FallenLampSnapshot) => {
  const way = along(lamp);
  const half = FIXTURE_SHAPES['street-lamp'].height / 2;
  return { x: lamp.foot.x + way.x * half, y: lamp.foot.y + way.y * half, z: lamp.foot.z + way.z * half };
};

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

  it('one knocked down falls, loose, and comes to lie on the ground a little way on along the way the Vehicle went', async () => {
    const game = await street(DOWN_THE_ROAD, true);
    driveAhead(game, 4.5);
    hold(game, NO_INPUT, 2);
    const [lamp] = game.snapshot().fallenLamps;
    expect(lamp).toMatchObject({ id: 'street-lamp-1' });
    // Lying level, on the ground.
    expect(Math.abs(along(lamp!).y)).toBeLessThan(0.15);
    const middle = middleOf(lamp!);
    expect(middle.y).toBeLessThan(0.3);
    // Knocked on ahead (north), not far.
    expect(middle.z).toBeLessThan(DOWN_THE_ROAD.z);
    expect(Math.hypot(middle.x - DOWN_THE_ROAD.x, middle.z - DOWN_THE_ROAD.z)).toBeLessThan(10);
  });

  it('its globe smashes on the first thing it strikes, and the pieces fall to the ground under it', async () => {
    const game = await street(DOWN_THE_ROAD, true);
    driveAhead(game, 4.5);
    const events = game.drainEvents();
    expect(smashed(events)).toEqual([expect.objectContaining({ lamp: 'street-lamp-1', ground: expect.closeTo(0, 2) })]);
    expect(game.snapshot().fallenLamps[0]!.globe).toBe(false);
  });

  it('it is gone a while later, before the lamp stands again on its spot', async () => {
    const game = await street(DOWN_THE_ROAD, true);
    driveAhead(game, 4.5);
    const [knock] = knockedDown(game.drainEvents());
    const since = () => (game.snapshot().tick - knock!.tick) * STEP_SECONDS;
    hold(game, NO_INPUT, FALLEN_LAMP.lies - since() - 0.2);
    expect(game.snapshot().fallenLamps).toHaveLength(1);
    hold(game, NO_INPUT, 0.4);
    expect(game.snapshot().fallenLamps).toHaveLength(0);
    expect(game.drainEvents()).not.toContainEqual(expect.objectContaining({ type: 'respawn' }));
  });

  it('one knocked down stands again on its spot some 10 s later, once the way is clear', async () => {
    const game = await street(DOWN_THE_ROAD, true);
    driveAhead(game, 4.5);
    expect(knockedDown(game.drainEvents())).toHaveLength(1);
    hold(game, NO_INPUT, 11);
    expect(game.drainEvents()).toContainEqual(expect.objectContaining({ type: 'respawn', subject: 'street-lamp' }));
  });
});
