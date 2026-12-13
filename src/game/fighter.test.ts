import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { createAirStrike, FIGHTER } from './airStrike';
import { coralBay } from './coralBay';
import { buildCity, buildDistrict, type DistrictDefinition } from './district';
import { createGame, NO_INPUT, type GameEvent } from './game';
import { groundDistance, type Vec3 } from './geometry';
import { STEP_SECONDS } from './model';
import { flatLayout, hold } from './testing';

beforeAll(() => RAPIER.init());

const STEPS_PER_SECOND = Math.round(1 / STEP_SECONDS);

const ofType = <T extends GameEvent['type']>(events: GameEvent[], type: T) =>
  events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

/** A flat ground, the Player at its middle wearing Armor (taken from a Pickup there), a Star Pickup 4 m east of them. */
async function wearingArmor() {
  const game = await createGame(
    flatLayout({
      size: 120,
      start: { x: 0, y: 0, z: 0 },
      pickups: [
        { at: { x: 0, y: 0, z: 0 }, pickup: 'armor' },
        { at: { x: 4, y: 0, z: 0 }, pickup: 'star' },
      ],
    }),
  );
  hold(game, NO_INPUT, 0.5);
  return game;
}

describe('Six stars', () => {
  it('bring the Fighter: 8 s of warning, then its missile, a second after its launch, kills the Player where they stand, full Health and Armor and all', async () => {
    const game = await wearingArmor();
    expect(game.snapshot().player).toMatchObject({ health: 100, armor: 100 });
    game.drainEvents();
    game.setWantedLevel(6);

    hold(game, NO_INPUT, FIGHTER.warning - 0.1);
    let events = game.drainEvents();
    expect(ofType(events, 'fighter-warning')).toMatchObject([{ seconds: FIGHTER.warning }]);
    expect(ofType(events, 'missile-launched')).toEqual([]);
    expect(game.snapshot().strike?.warning).toBeCloseTo(0.1, 1);
    expect(game.snapshot().player).toMatchObject({ health: 100, armor: 100, dead: false, wantedLevel: 6 });

    hold(game, NO_INPUT, 0.2);
    expect(ofType(game.drainEvents(), 'missile-launched')).toHaveLength(1);
    expect(game.snapshot().strike?.missile).toBeDefined();
    hold(game, NO_INPUT, FIGHTER.flight - 0.2);
    expect(game.snapshot().player.dead).toBe(false);

    hold(game, NO_INPUT, 0.2);
    events = game.drainEvents();
    const { position, ...player } = game.snapshot().player;
    expect(player).toMatchObject({ dead: true, health: 0, armor: 0, wantedLevel: 0 });
    expect(ofType(events, 'player-died')).toMatchObject([{ cause: 'missile' }]);
    const [struck] = ofType(events, 'missile-struck');
    expect(groundDistance(struck!.at, position)).toBeLessThan(0.5);
    expect(ofType(events, 'blast')).toHaveLength(1);
  });

  it('nothing saves the Player during the warning: a Star Pickup does nothing at six stars and stays where it lies, and no star falls away', async () => {
    const game = await wearingArmor();
    game.setWantedLevel(6);
    game.step(NO_INPUT);
    const star = game.snapshot().pickups.find(({ kind }) => kind === 'star')!;
    game.placePlayer(star.position);
    hold(game, NO_INPUT, FIGHTER.warning - 1);
    expect(game.snapshot().player.wantedLevel).toBe(6);
    expect(game.snapshot().pickups.find(({ kind }) => kind === 'star')).toMatchObject({ available: true });
    hold(game, NO_INPUT, 1 + FIGHTER.flight + 0.2);
    expect(game.snapshot().player.dead).toBe(true);
  });

  it('in the Parking Garage, under its decks, the missile kills the Player all the same', async () => {
    const city = buildCity(coralBay);
    const garage = city.parkingGarages[0]!;
    const game = await createGame(city);
    game.placePlayer({ x: (garage.west + garage.east) / 2, y: garage.levels[0]! + 0.2, z: (garage.north + garage.south) / 2 });
    hold(game, NO_INPUT, 0.5);
    const { position } = game.snapshot().player;
    expect(position.y).toBeLessThan(garage.levels[1]! - 1);
    game.drainEvents();
    game.setWantedLevel(6);
    hold(game, NO_INPUT, FIGHTER.warning + FIGHTER.flight + 0.2);
    expect(ofType(game.drainEvents(), 'player-died')).toMatchObject([{ cause: 'missile' }]);
  });

  it('once the Player has drowned during the warning there is no missile; they Respawn with no Wanted Level, and no Fighter comes for them', async () => {
    const seaside: DistrictDefinition = {
      name: 'Seaside',
      tileSize: 4,
      rows: ['---ss~WW', '---ss~WW', '---ss~WW'],
      landmarks: [
        { name: 'start', kind: 'player-start', at: { col: 3.5, row: 1.5 } },
        { name: 'parking', kind: 'vehicle-parking', vehicle: 'sedan-sports', at: { col: 0.5, row: 1.5 } },
        { name: 'first-aid', kind: 'player-respawn', facing: 'west', at: { col: 1.5, row: 0.5 } },
      ],
    };
    const game = await createGame(buildDistrict(seaside));
    hold(game, NO_INPUT, 0.3);
    game.step({ ...NO_INPUT, look: { yaw: -Math.PI / 2, pitch: 0 } });
    const walkEast = { ...NO_INPUT, move: { x: 0, z: 1 } };
    for (let tick = 0; tick < 400 && game.snapshot().player.movement !== 'drowning'; tick++) game.step(walkEast);
    expect(game.snapshot().player.movement).toBe('drowning');
    game.drainEvents();
    game.setWantedLevel(6);

    hold(game, NO_INPUT, FIGHTER.warning + FIGHTER.flight + FIGHTER.gone + 1);
    const events = game.drainEvents();
    expect(ofType(events, 'fighter-warning')).toHaveLength(1);
    expect(ofType(events, 'player-died')).toMatchObject([{ cause: 'drowning' }]);
    expect(ofType(events, 'missile-launched')).toEqual([]);
    expect(ofType(events, 'blast')).toEqual([]);
    expect(game.snapshot().player).toMatchObject({ dead: false, wantedLevel: 0 });
    expect(game.snapshot().strike).toBeUndefined();
  });
});

describe('The Fighter', () => {
  /**
   * An air strike at six stars on the Player at `player` (who may move), and what came of it: struck, they are dead, as
   * in the game, and wanted no more.
   */
  const striking = (player: Vec3, yaw = 0) => {
    const strike = createAirStrike();
    const events: GameEvent[] = [];
    const struck: Vec3[] = [];
    const step = (steps = 1) => {
      for (let i = 0; i < steps; i++) {
        const dead = struck.length > 0;
        strike.step(dead ? 0 : 6, dead ? undefined : player, yaw, (at) => struck.push(at), 0, (event) => events.push(event));
      }
    };
    return { strike, events, struck, step };
  };

  it('shows 2.5 s before its launch, far off ahead of where the Player looks, flies level 100 m over where they stood then, passes right over them as its missile strikes, and is gone 3 s after', () => {
    const player = { x: 10, y: 1.3, z: -20 };
    // Looking east.
    const { strike, struck, step } = striking(player, -Math.PI / 2);
    step(); // The warning begins.
    step((FIGHTER.warning - FIGHTER.shows) * STEPS_PER_SECOND - 2);
    expect(strike.snapshot()).toMatchObject({ warning: expect.any(Number) });
    expect(strike.snapshot()!.fighter).toBeUndefined();

    step(3);
    const shown = strike.snapshot()!.fighter!;
    expect(groundDistance(shown.position, player)).toBeCloseTo(FIGHTER.speed * (FIGHTER.shows + FIGHTER.flight), -1);
    expect(shown.position.y).toBeCloseTo(player.y + FIGHTER.height);
    expect(shown.position.x - player.x).toBeCloseTo(FIGHTER.speed * (FIGHTER.shows + FIGHTER.flight), -1);
    expect(shown.direction.x).toBeCloseTo(-1);
    expect(shown.direction.y).toBe(0);

    for (let i = 0; i < 10 * STEPS_PER_SECOND && struck.length === 0; i++) step();
    expect(struck).toEqual([player]);
    const over = strike.snapshot()!.fighter!;
    expect(groundDistance(over.position, player)).toBeLessThan(FIGHTER.speed * STEP_SECONDS * 1.5);

    step(FIGHTER.gone * STEPS_PER_SECOND + 2);
    expect(strike.snapshot()).toBeUndefined();
  });

  it('its missile, launched from under its belly, homes in on the Player wherever they go, and strikes them a second after', () => {
    const player = { x: 0, y: 1.3, z: 0 };
    const { strike, events, struck, step } = striking(player);
    for (let i = 0; i < 10 * STEPS_PER_SECOND && ofType(events, 'missile-launched').length === 0; i++) step();
    const [launched] = ofType(events, 'missile-launched');
    const fighter = strike.snapshot()!.fighter!.position;
    expect(launched!.from.y).toBeLessThan(fighter.y);
    expect(groundDistance(launched!.from, fighter)).toBeLessThan(0.01);

    // The Player runs east at 8 m/s; it follows them, its nose on them.
    let steps = 0;
    while (struck.length === 0 && steps < 2 * STEPS_PER_SECOND) {
      player.x += 8 * STEP_SECONDS;
      step();
      steps++;
      const missile = strike.snapshot()!.missile;
      if (!missile) continue;
      const to = { x: player.x - missile.position.x, y: player.y - missile.position.y, z: player.z - missile.position.z };
      const length = Math.hypot(to.x, to.y, to.z);
      if (length > 1) expect(missile.direction.x * to.x + missile.direction.y * to.y + missile.direction.z * to.z).toBeGreaterThan(0.99 * length);
    }
    expect(steps / STEPS_PER_SECOND).toBeCloseTo(FIGHTER.flight, 1);
    expect(struck).toHaveLength(1);
    expect(struck[0]!.x).toBeCloseTo(player.x);
    expect(strike.snapshot()!.missile).toBeUndefined();
  });
});
