import { describe, expect, it } from 'vitest';
import { createGame, FIREARMS, NO_INPUT, PICKUP, STEP_SECONDS, type Game, type GameEvent, type InputFrame, type PickupKind } from './game';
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

/** A range: flat ground, the Player at the origin with the Pistol in hand (or what lies at their feet: `given`). */
async function range(options: { dummies?: Vec3[]; solids?: Box[]; parking?: Vec3; given?: PickupKind } = {}) {
  const game = await createGame(
    flatLayout({
      size: 80,
      dummies: options.dummies ?? [],
      solids: options.solids ?? [],
      parking: options.parking ?? { x: 30, y: 0, z: 30 },
      ...(options.given && { pickups: [{ at: { x: 0, y: 0, z: 0 }, pickup: options.given }] }),
    }),
  );
  hold(game, NO_INPUT, 0.5);
  step(game, { selectWeapon: options.given && options.given !== 'pistol' ? options.given as never : 'pistol' });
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
  it('the Player starts with the Fists and the Pistol only: keys 3 to 5 pick nothing until the Shotgun, SMG and Rifle are taken', async () => {
    const game = await range();
    expect(game.snapshot().player.weapons).toEqual(['fists', 'pistol']);
    for (const weapon of ['shotgun', 'smg', 'rifle'] as const) {
      step(game, { selectWeapon: weapon });
      expect(game.snapshot().player.weapon).toBe('pistol');
    }
    const armed = await range({ given: 'rifle' });
    expect(armed.snapshot().player.weapons).toEqual(['fists', 'pistol', 'rifle']);
    step(armed, { cycleWeapon: 1 });
    expect(armed.snapshot().player.weapon).toBe('fists');
    step(armed, { cycleWeapon: -1 });
    expect(armed.snapshot().player.weapon).toBe('rifle');
    step(armed, { cycleWeapon: -1 });
    expect(armed.snapshot().player.weapon).toBe('pistol');
  });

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
    expect(game.snapshot().player.firearms.pistol.reloading).toBeGreaterThanOrEqual(0);

    shoot(game, aim);
    expect(ofType(game.drainEvents(), 'shot')).toEqual([]);

    hold(game, NO_INPUT, 1.5);
    const { pistol } = game.snapshot().player.firearms;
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
    expect(game.snapshot().player.firearms.pistol.reloading).not.toBeNull();
    step(game, { selectWeapon: 'fists' });
    step(game, { selectWeapon: 'pistol' });
    hold(game, NO_INPUT, 2);

    expect(game.snapshot().player.firearms.pistol).toMatchObject({ magazine: 10, reloading: null });
    expect(game.drainEvents().map((event) => event.type)).toEqual(['reload-started']);
  });

  it('an empty magazine whose Reload was cancelled reloads when the trigger is pulled', async () => {
    const game = await range();
    for (let i = 0; i < 12; i++) shoot(game, aim);
    step(game, { selectWeapon: 'fists' });
    step(game, { selectWeapon: 'pistol' });
    expect(game.snapshot().player.firearms.pistol).toMatchObject({ magazine: 0, reloading: null });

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
    expect(game.snapshot().player.firearms.pistol.reloading).toBeNull();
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

describe('Shotgun, SMG and Rifle', () => {
  it('taken from its Pickup, a Firearm comes loaded and in hand: the Shotgun 6 / 6, the SMG and the Rifle 30 / 30', async () => {
    for (const [given, loaded] of [
      ['shotgun', { magazine: 6, reserve: 6 }],
      ['smg', { magazine: 30, reserve: 30 }],
      ['rifle', { magazine: 30, reserve: 30 }],
    ] as const) {
      const game = await range({ given });
      expect(PICKUP.rounds[given]).toBe(loaded.magazine + loaded.reserve);
      expect(game.snapshot().player.weapon).toBe(given);
      expect(game.snapshot().player.firearms[given]).toMatchObject({ ...loaded, capacity: loaded.magazine, reloading: null });
    }
  });

  it('the SMG and the Rifle fire on for as long as the trigger is held; the Pistol and the Shotgun once a pull', async () => {
    const fired = async (given: PickupKind, seconds: number) => {
      const game = await range({ given });
      hold(game, { ...NO_INPUT, attack: true, aim: true }, seconds);
      return ofType(game.drainEvents(), 'shot').filter(({ pellet }) => !pellet).length;
    };
    // A shot every 0.08 s from the SMG, every 0.12 s from the Rifle (as near as the steps come to that).
    const shots = (interval: number) => Math.ceil(1 / STEP_SECONDS / Math.ceil(interval / STEP_SECONDS));
    expect(await fired('smg', 1)).toBe(shots(FIREARMS.smg.interval));
    expect(await fired('smg', 1)).toBe(12);
    expect(await fired('rifle', 1)).toBe(shots(FIREARMS.rifle.interval));
    expect(await fired('pistol', 1)).toBe(1);
    expect(await fired('shotgun', 1)).toBe(1);
  });

  it('held, the SMG empties its 30 rounds in under 2.5 s and reloads by itself, then fires on', async () => {
    const game = await range({ given: 'smg' });
    hold(game, { ...NO_INPUT, attack: true }, 2.45);
    expect(ofType(game.drainEvents(), 'shot')).toHaveLength(30);
    expect(game.snapshot().player.firearms.smg).toMatchObject({ magazine: 0, reserve: 30 });
    hold(game, { ...NO_INPUT, attack: true }, FIREARMS.smg.reload + 0.5);
    const events = game.drainEvents();
    expect(ofType(events, 'reload-finished')).toMatchObject([{ weapon: 'smg' }]);
    expect(ofType(events, 'shot').length).toBeGreaterThan(0);
  });

  it('held to its last round, the SMG is gone and the Fists are in hand: the trigger still held throws no punch, the next pull does', async () => {
    const game = await range({ given: 'smg' });
    hold(game, { ...NO_INPUT, attack: true, aim: true }, 2.5 + FIREARMS.smg.reload + 2.5);
    const events = game.drainEvents();
    expect(ofType(events, 'shot')).toHaveLength(60);
    expect(ofType(events, 'punch')).toEqual([]);
    expect(game.snapshot().player).toMatchObject({ weapon: 'fists', weapons: ['fists', 'pistol'], aiming: false, combat: { state: 'none' } });
    // Key 4 picks nothing now.
    step(game, { selectWeapon: 'smg' });
    expect(game.snapshot().player.weapon).toBe('fists');
    step(game, { attack: true });
    expect(game.snapshot().player.combat.state).toBe('punching');
  });

  it('a Shotgun blast is 8 pellets; those that hit a Dummy 4 m ahead are one blow, of all of them; two such blasts knock it down', async () => {
    const near: Vec3 = { x: 0, y: 0, z: -4 };
    const game = await range({ given: 'shotgun', dummies: [near] });
    aimAt(game, chest(near));
    shoot(game, aim);
    let events = game.drainEvents();
    const pellets = ofType(events, 'shot');
    expect(pellets.map(({ pellet }) => pellet)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(pellets.every(({ weapon }) => weapon === 'shotgun')).toBe(true);
    expect(pellets.filter(({ target }) => target === 'dummy-1').length).toBeGreaterThanOrEqual(6);
    expect(ofType(events, 'target-hit')).toMatchObject([{ target: 'dummy-1', weapon: 'shotgun' }]);
    expect(game.snapshot().dummies[0]!.state).toBe('standing');
    hold(game, { ...NO_INPUT, ...aim }, FIREARMS.shotgun.interval);
    shoot(game, aim);
    events = game.drainEvents();
    expect(ofType(events, 'dummy-knocked-down')).toHaveLength(1);
  });

  it('the Shotgun reaches 40 m: a Dummy 50 m off is out of its reach', async () => {
    const far: Vec3 = { x: 0, y: 0, z: -50 };
    const game = await range({ given: 'shotgun', dummies: [far] });
    aimAt(game, chest(far));
    shoot(game, aim);
    const pellets = ofType(game.drainEvents(), 'shot');
    expect(pellets).toHaveLength(8);
    expect(pellets.some(({ target }) => target !== undefined)).toBe(false);
  });

  it('the Rifle hits harder than the Pistol; aimed, its rounds go nearly dead on, the SMG’s a little looser', async () => {
    expect(FIREARMS.rifle.damage).toBeGreaterThan(FIREARMS.pistol.damage);
    const wall: Box = { center: { x: 0, y: 2, z: -30 }, halfExtents: { x: 20, y: 6, z: 0.2 } };
    const spread = async (given: PickupKind) => {
      const game = await range({ given, solids: [wall] });
      hold(game, { ...NO_INPUT, aim: true, attack: true }, 1);
      const xs = ofType(game.drainEvents(), 'shot').map((shot) => shot.impact!.point.x);
      return Math.max(...xs) - Math.min(...xs);
    };
    const rifle = await spread('rifle');
    const smg = await spread('smg');
    expect(rifle).toBeLessThan(0.6);
    expect(smg).toBeGreaterThan(rifle);
  });

  it('Death takes the Shotgun, SMG and Rifle too, with their Ammo', async () => {
    const game = await createGame(
      flatLayout({
        size: 80,
        start: { x: 0, y: 40, z: 0 },
        solids: [{ center: { x: 0, y: 20, z: 0 }, halfExtents: { x: 2, y: 20, z: 2 } }],
        pickups: [
          { at: { x: 0, y: 40, z: 0 }, pickup: 'shotgun' },
          { at: { x: 0, y: 40, z: 0 }, pickup: 'smg' },
          { at: { x: 0, y: 40, z: 0 }, pickup: 'rifle' },
        ],
      }),
    );
    hold(game, NO_INPUT, 0.5);
    expect(game.snapshot().player.weapons).toEqual(['fists', 'pistol', 'shotgun', 'smg', 'rifle']);
    // Off the tower's edge, to Death.
    hold(game, { ...NO_INPUT, move: { x: 0, z: 1 }, run: true }, 1);
    hold(game, NO_INPUT, 6);
    const { player } = game.snapshot();
    expect(player.weapons).toEqual(['fists']);
    for (const kind of ['pistol', 'shotgun', 'smg', 'rifle'] as const) expect(player.firearms[kind]).toMatchObject({ magazine: 0, reserve: 0 });
  });
});
