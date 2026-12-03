import { describe, expect, it } from 'vitest';
import { createGame, NO_INPUT, type Game, type GameEvent, type InputFrame } from './game';
import type { Box, Vec3 } from './geometry';
import { flatLayout, hold } from './testing';

/** The Player starts at the origin looking towards -Z. */
const AHEAD: Vec3 = { x: 0, y: 0, z: -8 };
const aim: Partial<InputFrame> = { aim: true };

const step = (game: Game, input: Partial<InputFrame> = {}) => game.step({ ...NO_INPUT, ...input });
/** One trigger pull, then the trigger is let go for a moment. */
function shoot(game: Game, input: Partial<InputFrame> = {}) {
  step(game, { ...input, attack: true });
  hold(game, { ...NO_INPUT, ...input }, 0.25);
}

async function range(options: { dummies?: Vec3[]; solids?: Box[]; parking?: Vec3 } = {}) {
  const game = await createGame(
    flatLayout({
      size: 80,
      dummies: options.dummies ?? [],
      solids: options.solids ?? [],
      parking: options.parking ?? { x: 30, y: 0, z: 30 },
    }),
  );
  hold(game, NO_INPUT, 0.5);
  step(game, { selectWeapon: 'pistol' });
  game.drainEvents();
  return game;
}

/** Turns the look so the crosshair sits on `point` (the aim starts over the Player's shoulder). */
function aimAt(game: Game, point: Vec3) {
  for (let i = 0; i < 3; i++) {
    const { player, look } = game.snapshot();
    const from = player.aimFrom;
    const dx = point.x - from.x;
    const dz = point.z - from.z;
    const yaw = Math.atan2(-dx, -dz);
    const pitch = Math.atan2(point.y - from.y, Math.hypot(dx, dz));
    step(game, { ...aim, look: { yaw: yaw - look.yaw, pitch: pitch - look.pitch } });
  }
}
/** A Dummy's chest, for aiming at. */
const chest = (spot: Vec3): Vec3 => ({ ...spot, y: spot.y + 1 });

const ofType = <T extends GameEvent['type']>(events: GameEvent[], type: T) =>
  events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

describe('Weapon switching', () => {
  it('keys 1 and 2 pick Fists and Pistol', async () => {
    const game = await range();
    expect(game.snapshot().player.weapon).toBe('pistol');
    step(game, { selectWeapon: 'fists' });
    expect(game.snapshot().player.weapon).toBe('fists');
  });

  it('the mouse wheel cycles through the Weapons', async () => {
    const game = await range();
    step(game, { cycleWeapon: 1 });
    expect(game.snapshot().player.weapon).toBe('fists');
    step(game, { cycleWeapon: -1 });
    expect(game.snapshot().player.weapon).toBe('pistol');
  });

  it('with Fists, the attack punches; with the Pistol it shoots', async () => {
    const game = await range();
    shoot(game);
    step(game, { selectWeapon: 'fists' });
    shoot(game);
    expect(game.drainEvents().map((event) => event.type)).toEqual(['shot', 'punch']);
  });
});

describe('Pistol', () => {
  it('aimed at a Dummy, a shot hits it', async () => {
    const game = await range({ dummies: [AHEAD] });

    aimAt(game, chest(AHEAD));
    shoot(game, aim);

    const events = game.drainEvents();
    expect(ofType(events, 'shot')).toMatchObject([{ target: 'dummy-1' }]);
    expect(ofType(events, 'target-hit')).toMatchObject([{ target: 'dummy-1', weapon: 'pistol' }]);
  });

  it('a wall between them takes the bullet', async () => {
    const wall: Box = { center: { x: 0, y: 1.5, z: -4 }, halfExtents: { x: 2, y: 1.5, z: 0.2 } };
    const game = await range({ dummies: [AHEAD], solids: [wall] });

    aimAt(game, chest(AHEAD));
    shoot(game, aim);

    const events = game.drainEvents();
    const [shot] = ofType(events, 'shot');
    expect(shot!.target).toBeUndefined();
    expect(shot!.impact!.point.z).toBeCloseTo(-3.8, 1);
    expect(shot!.impact!.normal.z).toBeGreaterThan(0.9);
    expect(ofType(events, 'target-hit')).toEqual([]);
  });

  it('a few hits knock a Dummy down', async () => {
    const game = await range({ dummies: [AHEAD] });

    aimAt(game, chest(AHEAD));
    for (let i = 0; i < 4; i++) shoot(game, aim);

    expect(game.snapshot().dummies[0]!.state).toBe('down');
  });

  it('aimed shots go dead centre; shots from the hip scatter', async () => {
    const wall: Box = { center: { x: 0, y: 2, z: -30 }, halfExtents: { x: 20, y: 6, z: 0.2 } };
    const spread = async (input: Partial<InputFrame>) => {
      const game = await range({ solids: [wall] });
      const points: Vec3[] = [];
      for (let i = 0; i < 6; i++) {
        shoot(game, input);
        points.push(...ofType(game.drainEvents(), 'shot').map((shot) => shot.impact!.point));
      }
      const xs = points.map((point) => point.x);
      return Math.max(...xs) - Math.min(...xs);
    };

    expect(await spread(aim)).toBeLessThan(0.01);
    expect(await spread({})).toBeGreaterThan(0.3);
  });

  it('12 shots empty the magazine; it reloads by itself, holding fire until it is full again', async () => {
    const game = await range();
    for (let i = 0; i < 12; i++) shoot(game, aim);
    expect(ofType(game.drainEvents(), 'shot')).toHaveLength(12);
    expect(game.snapshot().player.pistol.reloading).toBeGreaterThanOrEqual(0);

    shoot(game, aim);
    expect(ofType(game.drainEvents(), 'shot')).toEqual([]);

    hold(game, NO_INPUT, 1.5);
    const { pistol } = game.snapshot().player;
    expect(pistol.magazine).toBe(12);
    expect(pistol.reloading).toBeNull();
    expect(game.drainEvents().map((event) => event.type)).toContain('reload-finished');
  });

  it('R reloads a part-empty magazine; switching Weapon cancels it', async () => {
    const game = await range();
    shoot(game, aim);
    shoot(game, aim);
    game.drainEvents();

    step(game, { reload: true });
    expect(game.snapshot().player.pistol.reloading).not.toBeNull();
    step(game, { selectWeapon: 'fists' });
    step(game, { selectWeapon: 'pistol' });
    hold(game, NO_INPUT, 2);

    expect(game.snapshot().player.pistol).toMatchObject({ magazine: 10, reloading: null });
    expect(game.drainEvents().map((event) => event.type)).toEqual(['reload-started']);
  });

  it('an empty magazine whose Reload was cancelled reloads when the trigger is pulled', async () => {
    const game = await range();
    for (let i = 0; i < 12; i++) shoot(game, aim);
    step(game, { selectWeapon: 'fists' });
    step(game, { selectWeapon: 'pistol' });
    expect(game.snapshot().player.pistol).toMatchObject({ magazine: 0, reloading: null });

    shoot(game, aim);
    hold(game, NO_INPUT, 1.6);
    shoot(game, aim);

    expect(ofType(game.drainEvents(), 'shot').length).toBe(13);
  });

  it('standing with a wall at the right shoulder, the shot still flies', async () => {
    const wall: Box = { center: { x: 0.65, y: 1.5, z: 0 }, halfExtents: { x: 0.2, y: 1.5, z: 3 } };
    const game = await range({ dummies: [AHEAD], solids: [wall] });

    aimAt(game, chest(AHEAD));
    shoot(game, aim);

    expect(ofType(game.drainEvents(), 'shot')).toMatchObject([{ target: 'dummy-1' }]);
  });

  it('R with a full magazine does nothing', async () => {
    const game = await range();
    step(game, { reload: true });
    expect(game.snapshot().player.pistol.reloading).toBeNull();
  });

  it('aiming turns the Player to the look direction, and they can walk while aiming', async () => {
    const game = await range();

    step(game, { ...aim, look: { yaw: Math.PI / 2, pitch: 0 } }); // aim to the left (-X)
    expect(game.snapshot().player.facing).toBeCloseTo(Math.PI / 2, 2);
    expect(game.snapshot().player.aiming).toBe(true);
    hold(game, { ...NO_INPUT, ...aim, move: { x: 1, z: 0 } }, 1); // sidestep right (-Z) while aiming left

    const { position, facing } = game.snapshot().player;
    expect(position.z).toBeLessThan(-1);
    expect(facing).toBeCloseTo(Math.PI / 2, 2);
  });

  it('no aiming or shooting In vehicle', async () => {
    const game = await range({ parking: { x: 3, y: 0, z: 0 } });
    step(game, { interact: true });
    hold(game, NO_INPUT, 1);
    game.drainEvents();

    shoot(game, aim);

    expect(game.snapshot().player.aiming).toBe(false);
    expect(ofType(game.drainEvents(), 'shot')).toEqual([]);
  });
});
