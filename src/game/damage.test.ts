import { describe, expect, it } from 'vitest';
import type { DistrictLayout } from './district';
import { createGame, NO_INPUT, STEP_SECONDS, type Game, type GameEvent } from './game';
import { driving, flatLayout, hold, NORTH, travel, walking } from './testing';

/** Flat ground, the Player standing on a block `height` m tall that ends 2 m north of them. */
const blockLayout = (height: number) =>
  flatLayout({
    start: { x: 0, y: height, z: 0 },
    solids: [{ center: { x: 0, y: height / 2, z: 0 }, halfExtents: { x: 4, y: height / 2, z: 2 } }],
  });

/** A game on `layout`, the Player settled where they start. */
async function onABlock(height: number, layout: DistrictLayout = blockLayout(height)) {
  const game = await createGame(layout);
  hold(game, NO_INPUT, 0.5);
  game.drainEvents();
  return game;
}

/** Walks the Player north off their block and lets them land. */
function walkOff(game: Game) {
  travel(game, NORTH, walking, ({ z }) => z < -3, 3);
  hold(game, NO_INPUT, 2.5);
}

const damages = (events: GameEvent[]) =>
  events.filter((event): event is Extract<GameEvent, { type: 'player-damaged' }> => event.type === 'player-damaged');

describe('Damage', () => {
  it('a drop of 4 m or less does the Player no harm', async () => {
    const game = await onABlock(4);
    walkOff(game);
    expect(game.snapshot().player.health).toBe(100);
    expect(damages(game.drainEvents())).toEqual([]);
  });

  it('a longer drop takes 15 of Health for every metre past 4 m: 30 from 6 m', async () => {
    const game = await onABlock(6);
    walkOff(game);
    // About: they step down a little over the block's edge before they fall.
    expect(Math.abs(game.snapshot().player.health - 70)).toBeLessThan(4);
    const [damage] = damages(game.drainEvents());
    expect(damage).toMatchObject({ type: 'player-damaged', cause: 'fall' });
  });

  it('a drop into deep water does no harm by itself: Drowning is what does', async () => {
    const layout = blockLayout(15);
    // Deep water north of the block: its surface 1 m up, so the ground there is out of the Player's depth.
    layout.water.push({ center: { x: 0, y: 0.5, z: -20 }, halfExtents: { x: 20, y: 0.5, z: 18 } });
    layout.waterLevel = 1;
    const game = await onABlock(15, layout);
    walkOff(game);
    const events = game.drainEvents();
    expect(events.map(({ type }) => type)).toContain('player-drowning');
    expect(damages(events).filter(({ cause }) => cause === 'fall')).toEqual([]);
  });

  it('a long enough drop is Death; after it the Player Respawns at the nearest player-respawn Landmark, with full Health', async () => {
    const layout = blockLayout(15);
    layout.landmarks.push(
      { name: 'far', kind: 'player-respawn', position: { x: 30, y: 0, z: 30 }, heading: 0 },
      { name: 'near', kind: 'player-respawn', position: { x: -10, y: 0, z: -20 }, heading: Math.PI / 2 },
    );
    const game = await onABlock(15, layout);
    walkOff(game);

    const events = game.drainEvents();
    expect(events.filter(({ type }) => type === 'player-died')).toMatchObject([{ cause: 'fall' }]);
    expect(game.snapshot().player).toMatchObject({ health: 0, dead: true });

    hold(game, NO_INPUT, 3);
    expect(game.drainEvents().filter(({ type }) => type === 'respawn')).toMatchObject([{ subject: 'player', landmark: 'near' }]);
    const { position, health, dead, facing } = game.snapshot().player;
    expect({ health, dead }).toEqual({ health: 100, dead: false });
    expect(position.x).toBeCloseTo(-10, 1);
    expect(position.z).toBeCloseTo(-20, 1);
    expect(facing).toBeCloseTo(Math.PI / 2, 1);
  });

  it('dead, the Player does nothing whatever the controls say', async () => {
    const game = await onABlock(15);
    walkOff(game);
    expect(game.snapshot().player.dead).toBe(true);
    const before = game.snapshot().player.position;
    hold(game, { ...walking, jump: true, attack: true }, 1);
    expect(game.snapshot().player.position).toEqual(before);
  });

  it('Death takes the Pistol: after it the Player has only their Fists, and cannot pick the Pistol', async () => {
    const game = await onABlock(15);
    game.step({ ...NO_INPUT, selectWeapon: 'pistol' });
    expect(game.snapshot().player).toMatchObject({ weapon: 'pistol', weapons: ['fists', 'pistol'] });
    walkOff(game);
    hold(game, NO_INPUT, 3);
    expect(game.snapshot().player).toMatchObject({ dead: false, weapon: 'fists', weapons: ['fists'] });

    game.step({ ...NO_INPUT, selectWeapon: 'pistol' });
    expect(game.snapshot().player.weapon).toBe('fists');
    game.step({ ...NO_INPUT, cycleWeapon: 1 });
    expect(game.snapshot().player.weapon).toBe('fists');
    game.step({ ...NO_INPUT, cycleWeapon: -1 });
    expect(game.snapshot().player.weapon).toBe('fists');
  });
});

/** A wall across the way north, `distance` m ahead of the sports car parked at the origin facing north. */
const wallAhead = (distance: number) => ({ center: { x: 0, y: 2, z: -distance - 0.5 }, halfExtents: { x: 30, y: 2, z: 0.5 } });

/** The Player in the sports car parked facing north at the origin, on wide flat ground. */
async function atTheWheel(options: Parameters<typeof flatLayout>[0] = {}) {
  const game = await createGame(flatLayout({ size: 400, start: { x: -3, y: 0, z: 0 }, parking: { x: 0, y: 0, z: 0 }, ...options }));
  hold(game, NO_INPUT, 1);
  game.step({ ...NO_INPUT, interact: true });
  hold(game, NO_INPUT, 1.5);
  expect(game.snapshot().player.mode).toBe('in-vehicle');
  game.drainEvents();
  return game;
}

/** Drives north flat out (or up to `topSpeed`) for `seconds`, or until the Player dies. */
function driveNorth(game: Game, seconds: number, topSpeed = Infinity) {
  for (let t = 0; t < seconds && !game.snapshot().player.dead; t += STEP_SECONDS) {
    const speed = game.snapshot().vehicles[0]!.speed;
    game.step({ ...driving, move: { x: 0, z: speed < topSpeed ? 1 : 0 } });
  }
}

describe('Damage at the wheel', () => {
  it('a bump into a wall at 20 m/s or less does the driver no harm', async () => {
    const game = await atTheWheel({ solids: [wallAhead(60)] });
    driveNorth(game, 8, 18);
    expect(game.snapshot().vehicles[0]!.position.z).toBeGreaterThan(-60);
    expect(damages(game.drainEvents())).toEqual([]);
    expect(game.snapshot().player.health).toBe(100);
  });

  it('a crash into a wall flat out takes the speed lost past 20 m/s: 1 of Health for each m/s', async () => {
    const game = await atTheWheel({ solids: [wallAhead(120)] });
    let fastest = 0;
    for (let t = 0; t < 10 && damages(game.drainEvents()).length === 0; t += STEP_SECONDS) {
      fastest = Math.max(fastest, game.snapshot().vehicles[0]!.speed);
      game.step({ ...driving });
    }
    expect(fastest).toBeGreaterThan(30);
    const lost = 100 - game.snapshot().player.health;
    // At least the speed it had past 20 m/s; less than that past 20 m/s if it bounced straight back as fast.
    expect(lost).toBeGreaterThan(fastest - 20 - 3);
    expect(lost).toBeLessThan(2 * fastest - 20);
  });

  it('ramming a Target Dummy or a Breakable Prop at speed does the driver no harm', async () => {
    const game = await atTheWheel({
      dummies: [{ x: 0, y: 0, z: -60 }],
      props: [{ at: { x: 0.5, y: 0, z: -80 }, prop: 'crate' }],
    });
    driveNorth(game, 5);
    expect(game.snapshot().vehicles[0]!.position.z).toBeLessThan(-90);
    expect(damages(game.drainEvents())).toEqual([]);
  });

  it('Death at the wheel: crashed till it burns, the Vehicle blows up with the Player in it; its Wreck stays where it was, the Player Respawns away from it', async () => {
    const game = await atTheWheel({ solids: [wallAhead(120)] });
    // Crash, back up a long way, crash again, until the crashes have worn the Vehicle down to nothing (they have hurt
    // the Player less: they live on); then stay in it, Burning.
    for (let crash = 0; crash < 10 && game.snapshot().vehicles[0]!.condition !== 'burning'; crash++) {
      driveNorth(game, 8);
      if (game.snapshot().vehicles[0]!.condition === 'burning') break;
      hold(game, { ...driving, move: { x: 0, z: -1 } }, 12);
    }
    expect(game.snapshot().player.dead).toBe(false);
    let events: GameEvent[] = [];
    for (let t = 0; t < 6 && !game.snapshot().player.dead; t += STEP_SECONDS) {
      game.step(NO_INPUT);
      events = [...events, ...game.drainEvents()];
    }
    expect(events.filter(({ type }) => type === 'player-died')).toEqual([{ type: 'player-died', tick: game.snapshot().tick, cause: 'blown-up' }]);
    const wreck = game.snapshot().vehicles[0]!.position;
    hold(game, NO_INPUT, 3.5);
    const { player, vehicles } = game.snapshot();
    expect(player).toMatchObject({ dead: false, mode: 'on-foot', health: 100 });
    expect(player.vehicle).toBeUndefined();
    expect(vehicles[0]).toMatchObject({ occupied: false, condition: 'wreck' });
    expect(Math.hypot(vehicles[0]!.position.x - wreck.x, vehicles[0]!.position.z - wreck.z)).toBeLessThan(1);
    // Where they started: this ground has no player-respawn Landmark.
    expect(Math.hypot(player.position.x + 3, player.position.z)).toBeLessThan(0.5);
  });
});
