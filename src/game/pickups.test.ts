import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, type Landmark } from './district';
import { AMMO, createGame, NO_INPUT, PICKUP, type Game, type GameEvent, type InputFrame, type PickupKind } from './game';
import type { Vec3 } from './geometry';
import { driving, flatLayout, hold, NORTH, SOUTH, travel, walking } from './testing';

const step = (game: Game, input: Partial<InputFrame> = {}) => game.step({ ...NO_INPUT, ...input });
/** One trigger pull, then the trigger let go long enough for the next shot (or a Reload to finish, if one starts). */
const shoot = (game: Game) => {
  step(game, { attack: true });
  hold(game, NO_INPUT, 0.2);
};
const taken = (events: GameEvent[]) => events.filter((event) => event.type === 'pickup-taken');

/** Flat ground, the Player at the origin (looking north), Pickups ahead of them; settled, the Pistol in hand. */
async function ground(pickups: { at: Vec3; pickup: PickupKind }[], options: { start?: Vec3; solids?: Parameters<typeof flatLayout>[0]['solids'] } = {}) {
  const game = await createGame(flatLayout({ size: 120, pickups, parking: { x: 0, y: 0, z: 20 }, ...options }));
  hold(game, NO_INPUT, 0.5);
  step(game, { selectWeapon: 'pistol' });
  game.drainEvents();
  return game;
}

/** Fires until the Pistol is out of Ammo, Reloading as it goes. */
function emptyThePistol(game: Game) {
  for (let i = 0; i < 40 && (game.snapshot().player.firearms.pistol.magazine > 0 || game.snapshot().player.firearms.pistol.reserve > 0); i++) {
    shoot(game);
    hold(game, NO_INPUT, game.snapshot().player.firearms.pistol.reloading === null ? 0 : 1.6);
  }
}

describe('Ammo', () => {
  it('the Pistol starts with 12 in its magazine and 12 in reserve', async () => {
    const game = await ground([]);
    expect(game.snapshot().player.firearms.pistol).toMatchObject({ magazine: 12, reserve: 12, capacity: 12 });
    expect(AMMO.start).toEqual({ magazine: 12, reserve: 12 });
  });

  it('a Reload fills the magazine from the reserve; with the reserve empty, R does nothing', async () => {
    const game = await ground([]);
    for (let i = 0; i < 5; i++) shoot(game);
    step(game, { reload: true });
    hold(game, NO_INPUT, 1.6);
    expect(game.snapshot().player.firearms.pistol).toMatchObject({ magazine: 12, reserve: 7 });
    for (let i = 0; i < 12; i++) shoot(game);
    hold(game, NO_INPUT, 1.6);
    // The automatic Reload could only move what was left.
    expect(game.snapshot().player.firearms.pistol).toMatchObject({ magazine: 7, reserve: 0 });
    shoot(game);
    game.drainEvents();
    step(game, { reload: true });
    expect(game.snapshot().player.firearms.pistol.reloading).toBeNull();
    expect(game.drainEvents().map(({ type }) => type)).not.toContain('reload-started');
  });

  it('after 24 shots it is spent and gone, the Fists left in hand; a Pistol Pickup gives it back with 12 / 12', async () => {
    const game = await ground([{ at: { x: 0, y: 0, z: -6 }, pickup: 'pistol' }]);
    emptyThePistol(game);
    expect(game.snapshot().player).toMatchObject({ weapon: 'fists', weapons: ['fists'] });
    expect(game.snapshot().player.firearms.pistol).toMatchObject({ magazine: 0, reserve: 0, reloading: null });
    // Key 2 picks nothing now, and the trigger punches: no shot, no Reload.
    step(game, { selectWeapon: 'pistol' });
    expect(game.snapshot().player.weapon).toBe('fists');
    game.drainEvents();
    step(game, { attack: true });
    hold(game, NO_INPUT, 0.5);
    const types = game.drainEvents().map(({ type }) => type);
    expect(types).toContain('punch');
    expect(types).not.toContain('shot');
    expect(types).not.toContain('reload-started');
    travel(game, NORTH, walking, ({ z }) => z < -9, 3);
    expect(game.snapshot().player).toMatchObject({ weapon: 'pistol', weapons: ['fists', 'pistol'], firearms: { pistol: { magazine: 12, reserve: 12 } } });
  });
});

describe('Pickups', () => {
  it('walking into a Pistol Pickup adds 24 to the reserve; it is gone until its Respawn', async () => {
    const game = await ground([{ at: { x: 0, y: 0, z: -6 }, pickup: 'pistol' }]);
    travel(game, NORTH, walking, ({ z }) => z < -9, 3);
    expect(game.snapshot().player.firearms.pistol).toMatchObject({ magazine: 12, reserve: 12 + PICKUP.rounds.pistol });
    expect(taken(game.drainEvents())).toMatchObject([{ pickup: 'pickup-1', kind: 'pistol' }]);
    const [pickup] = game.snapshot().pickups;
    expect(pickup).toMatchObject({ available: false });
    expect(pickup!.respawnIn).toBeGreaterThan(PICKUP.respawnSeconds - 5);
    // Back over it: nothing to take.
    travel(game, SOUTH, walking, ({ z }) => z > -3, 3);
    expect(taken(game.drainEvents())).toEqual([]);
  });

  it('a taken Pickup comes back after 5 minutes, not before', async () => {
    const game = await ground([{ at: { x: 0, y: 0, z: -6 }, pickup: 'pistol' }]);
    travel(game, NORTH, walking, ({ z }) => z < -9, 3);
    const left = game.snapshot().pickups[0]!.respawnIn;
    expect(PICKUP.respawnSeconds).toBe(300);
    hold(game, NO_INPUT, left - 1);
    expect(game.snapshot().pickups[0]!.available).toBe(false);
    game.drainEvents();
    hold(game, NO_INPUT, 1.1);
    expect(game.snapshot().pickups[0]!.available).toBe(true);
    expect(game.drainEvents()).toContainEqual(expect.objectContaining({ type: 'respawn', subject: 'pickup', landmark: 'pickup-1' }));
  });

  it('after Death only the Fists are left; a Pistol Pickup gives the Pistol back with 12 / 12', async () => {
    // A tall block to fall off, to Death; the Hospital-less ground has them Respawn where they started.
    const game = await ground([{ at: { x: 0, y: 0, z: -6 }, pickup: 'pistol' }], {
      start: { x: 30, y: 40, z: 0 },
      solids: [{ center: { x: 30, y: 20, z: 0 }, halfExtents: { x: 2, y: 20, z: 2 } }],
    });
    travel(game, NORTH, walking, ({ z }) => z < -4, 3);
    hold(game, NO_INPUT, 6);
    const { player } = game.snapshot();
    expect(player.weapons).toEqual(['fists']);
    expect(player.weapon).toBe('fists');
    game.placePlayer({ x: 0, y: 0, z: 0 });
    hold(game, NO_INPUT, 0.3);
    travel(game, NORTH, walking, ({ z }) => z < -9, 3);
    expect(game.snapshot().player.weapons).toEqual(['fists', 'pistol']);
    expect(game.snapshot().player.firearms.pistol).toMatchObject({ magazine: 12, reserve: 12 });
  });

  it('in a Vehicle the Player takes no Pickup, even driving through it', async () => {
    const game = await createGame(flatLayout({ size: 160, parking: { x: 0, y: 0, z: -3 }, pickups: [{ at: { x: 0, y: 0, z: -20 }, pickup: 'pistol' }] }));
    hold(game, NO_INPUT, 0.5);
    step(game, { interact: true });
    hold(game, NO_INPUT, 2);
    expect(game.snapshot().player.mode).toBe('in-vehicle');
    travel(game, NORTH, driving, ({ z }) => z < -30, 6);
    expect(taken(game.drainEvents())).toEqual([]);
    expect(game.snapshot().pickups[0]!.available).toBe(true);
  });

  it('a Health Pack gives 50 Health back, up to 100; at full Health it is not taken', async () => {
    // A block 9 m tall to drop off (about 75 of Damage), a Health Pack at its foot to the north, another further on.
    const game = await ground(
      [
        { at: { x: 0, y: 0, z: -6 }, pickup: 'health-pack' },
        { at: { x: 0, y: 0, z: -14 }, pickup: 'health-pack' },
        { at: { x: 0, y: 0, z: -22 }, pickup: 'health-pack' },
      ],
      { start: { x: 0, y: 9, z: 0 }, solids: [{ center: { x: 0, y: 4.5, z: 0 }, halfExtents: { x: 4, y: 4.5, z: 2 } }] },
    );
    travel(game, NORTH, walking, ({ z }) => z < -2.5, 3);
    hold(game, NO_INPUT, 2);
    const hurt = game.snapshot().player.health;
    expect(hurt).toBeLessThan(50);
    travel(game, NORTH, walking, ({ z }) => z < -10, 3);
    expect(game.snapshot().player.health).toBeCloseTo(hurt + PICKUP.health, 5);
    travel(game, NORTH, walking, ({ z }) => z < -18, 3);
    expect(game.snapshot().player.health).toBe(100);
    game.drainEvents();
    travel(game, NORTH, walking, ({ z }) => z < -26, 3);
    expect(taken(game.drainEvents())).toEqual([]);
    expect(game.snapshot().pickups.map(({ available }) => available)).toEqual([false, false, true]);
  });
});

describe('Pickups in the City', () => {
  const city = buildCity(coralBay);
  const pickups = city.landmarks.filter((landmark) => landmark.kind === 'pickup');
  const inDistrict = (name: string) => city.districts.find((district) => district.name === name)!;
  const within = (landmark: Landmark, name: string) => {
    const { centre, width, depth } = inDistrict(name);
    return Math.abs(landmark.position.x - centre.x) < width / 2 && Math.abs(landmark.position.z - centre.z) < depth / 2;
  };

  it('Pistol Pickups lie in the Home, on the Parking Garage\'s roof deck, and one in each other District; Health Packs by the Hospital, in the Pharmacy in a hangar at Fort Heron and in a garage at the Speedway', () => {
    const pistols = pickups.filter(({ pickup }) => pickup === 'pistol');
    expect(pistols).toHaveLength(6);
    const [home] = city.homes;
    const { house } = home!;
    expect(pistols.filter(({ position: p }) => Math.abs(p.x - house.center.x) < house.halfExtents.x && Math.abs(p.z - house.center.z) < house.halfExtents.z)).toHaveLength(1);
    const [garage] = city.parkingGarages;
    expect(pistols.filter(({ position }) => Math.abs(position.y - garage!.levels[2]!) < 0.01)).toHaveLength(1);
    for (const district of ['Coral Heights', 'Palm Grove', 'Pelican Docks', 'Flamingo Key']) {
      expect(pistols.filter((landmark) => within(landmark, district)), district).toHaveLength(1);
    }
    const packs = pickups.filter(({ pickup }) => pickup === 'health-pack');
    expect(packs.map(({ name }) => name).sort()).toEqual(['fort-health', 'heights-hospital-health-pack', 'pharmacy-health-pack', 'speedway-health']);
    const entrance = city.landmarks.find(({ kind }) => kind === 'player-respawn')!;
    const byHospital = packs.find(({ name }) => name === 'heights-hospital-health-pack')!;
    const distance = Math.hypot(byHospital.position.x - entrance.position.x, byHospital.position.z - entrance.position.z);
    expect(distance).toBeGreaterThan(PICKUP.reach + 1);
    expect(distance).toBeLessThan(8);
  });

  it('every Pickup lies clear of every solid, where the Player can walk into it', () => {
    for (const { name, position: p } of pickups) {
      const inside = city.solids.filter(({ box: { center: c, halfExtents: h } }) =>
        Math.abs(p.x - c.x) < h.x + 0.3 && Math.abs(p.z - c.z) < h.z + 0.3 && p.y + 0.05 < c.y + h.y && p.y + 1.6 > c.y - h.y,
      );
      expect(inside.map(({ kind }) => kind), name).toEqual([]);
    }
  });
});
