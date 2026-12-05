import { describe, expect, it } from 'vitest';
import type { PropSpot } from './testing';
import { createGame, NO_INPUT, PROP_SHAPES, VEHICLE_TYPES, type Game, type GameEvent, type InputFrame } from './game';
import type { Vec3 } from './geometry';
import { flatLayout, hold } from './testing';

const hydrant = PROP_SHAPES.hydrant;
const HYDRANT_RADIUS = hydrant.form === 'cylinder' ? hydrant.radius : 0;

/** The Player starts at the origin looking towards -Z. */
const IN_FRONT: Vec3 = { x: 0, y: 0, z: -1.1 };
/** Far down the road ahead of the Vehicle (parked at the origin, facing -Z). */
const DOWN_THE_ROAD: Vec3 = { x: 0, y: 0, z: -22 };

const step = (game: Game, input: Partial<InputFrame> = {}) => game.step({ ...NO_INPUT, ...input });
const types = (events: GameEvent[]) => events.map((event) => event.type);

async function street(options: {
  props?: PropSpot[];
  dummies?: Vec3[];
  byTheVehicle?: boolean;
  parking?: Vec3;
}) {
  const game = await createGame(
    flatLayout({
      size: 120,
      start: options.byTheVehicle ? { x: -3, y: 0, z: 0 } : { x: 0, y: 0, z: 0 },
      parking: options.parking ?? (options.byTheVehicle ? { x: 0, y: 0, z: 0 } : { x: 40, y: 0, z: 40 }),
      props: options.props ?? [],
      dummies: options.dummies ?? [],
    }),
  );
  hold(game, NO_INPUT, 1);
  game.drainEvents();
  return game;
}

/** Punches until the first Prop is destroyed; returns the number of punches. */
function punchDown(game: Game) {
  for (let count = 1; count <= 20; count++) {
    step(game, { attack: true });
    hold(game, NO_INPUT, 0.3);
    if (game.snapshot().props[0]!.state === 'destroyed') return count;
  }
  throw new Error('the Prop never broke');
}

/** Gets in the Vehicle and drives straight ahead, at most at `topSpeed`, for `seconds`. */
function driveAhead(game: Game, seconds: number, topSpeed = Infinity) {
  step(game, { interact: true });
  hold(game, NO_INPUT, 1);
  expect(game.snapshot().player.mode).toBe('in-vehicle');
  for (let i = 0; i < seconds * 60; i++) {
    step(game, { move: { x: 0, z: game.snapshot().vehicles[0]!.speed < topSpeed ? 1 : 0 } });
  }
}

describe('Breakable Props', () => {
  it('stand on their Landmarks, intact', async () => {
    const game = await street({ props: [{ at: IN_FRONT, prop: 'crate' }] });
    expect(game.snapshot().props).toMatchObject([{ id: 'prop-1', prop: 'crate', state: 'intact' }]);
  });

  it('enough punches destroy a crate', async () => {
    const game = await street({ props: [{ at: IN_FRONT, prop: 'crate' }] });

    expect(punchDown(game)).toBeGreaterThan(1);

    expect(game.drainEvents()).toContainEqual(expect.objectContaining({ type: 'prop-destroyed', prop: 'prop-1' }));
  });

  it('enough shots destroy a hydrant', async () => {
    const game = await street({ props: [{ at: { x: 0, y: 0, z: -6 }, prop: 'hydrant' }] });
    step(game, { selectWeapon: 'pistol', look: { yaw: 0.08, pitch: -0.2 } }); // crosshair on the hydrant

    for (let i = 0; i < 6 && game.snapshot().props[0]!.state === 'intact'; i++) {
      step(game, { aim: true, attack: true });
      hold(game, { ...NO_INPUT, aim: true }, 0.25);
    }

    expect(game.snapshot().props[0]!.state).toBe('destroyed');
    expect(types(game.drainEvents())).toContain('prop-destroyed');
  });

  it('a destroyed Prop no longer blocks the way', async () => {
    const game = await street({ props: [{ at: IN_FRONT, prop: 'crate' }] });
    punchDown(game);

    hold(game, { ...NO_INPUT, move: { x: 0, z: 1 } }, 1);

    expect(game.snapshot().player.position.z).toBeLessThan(IN_FRONT.z - 1);
  });

  it('a lamp post stands up to Fists: punch it all you like, it stays', async () => {
    const game = await street({ props: [{ at: IN_FRONT, prop: 'lamp-post' }] });
    for (let i = 0; i < 25; i++) {
      step(game, { attack: true });
      hold(game, NO_INPUT, 0.3);
    }
    expect(game.snapshot().props[0]!.state).toBe('intact');
    expect(types(game.drainEvents())).not.toContain('prop-destroyed');
  });

  it('and to the Pistol: a whole clip into it, and it stays', async () => {
    const game = await street({ props: [{ at: { x: 0, y: 0, z: -6 }, prop: 'lamp-post' }] });
    step(game, { selectWeapon: 'pistol', look: { yaw: 0.08, pitch: -0.05 } }); // crosshair on the post
    for (let i = 0; i < 12; i++) {
      step(game, { aim: true, attack: true });
      hold(game, { ...NO_INPUT, aim: true }, 0.25);
    }
    expect(game.snapshot().props[0]!.state).toBe('intact');
    const events = game.drainEvents();
    // The shots hit it, for all that.
    expect(events.some((event) => event.type === 'shot' && event.target === 'prop-1')).toBe(true);
    expect(types(events)).not.toContain('prop-destroyed');
  });

  it('the Vehicle at speed smashes through a lamp post and keeps going', async () => {
    const game = await street({ byTheVehicle: true, props: [{ at: DOWN_THE_ROAD, prop: 'lamp-post' }] });

    driveAhead(game, 4.5);

    expect(game.snapshot().props[0]!.state).toBe('destroyed');
    expect(game.snapshot().vehicles[0]!.position.z).toBeLessThan(DOWN_THE_ROAD.z - 5);
    expect(types(game.drainEvents())).toContain('prop-destroyed');
  });

  it('the Vehicle at speed knocks a Target Dummy down', async () => {
    const game = await street({ byTheVehicle: true, dummies: [DOWN_THE_ROAD] });

    driveAhead(game, 4.5);

    expect(game.snapshot().dummies[0]!.state).toBe('down');
  });

  it('the Vehicle at speed passes a hydrant half a metre to its side without touching it', async () => {
    const beside = { x: VEHICLE_TYPES['sedan-sports'].halfWidth + 0.5 + HYDRANT_RADIUS, y: 0, z: -22 };
    const game = await street({ byTheVehicle: true, props: [{ at: beside, prop: 'hydrant' }] });

    driveAhead(game, 4.5);

    expect(game.snapshot().vehicles[0]!.position.z).toBeLessThan(beside.z - 5);
    expect(game.snapshot().props[0]!.state).toBe('intact');
  });

  it('the Vehicle crawling into a crate just bumps it', async () => {
    const game = await street({ byTheVehicle: true, props: [{ at: { x: 0, y: 0, z: -5 }, prop: 'crate' }] });

    driveAhead(game, 4, 2);

    expect(game.snapshot().props[0]!.state).toBe('intact');
    expect(game.snapshot().vehicles[0]!.position.z).toBeGreaterThan(-5);
  });

  it('a destroyed Prop Respawns on its spot about 10 s later', async () => {
    const game = await street({ props: [{ at: IN_FRONT, prop: 'crate' }] });
    punchDown(game);

    hold(game, NO_INPUT, 9);
    expect(game.snapshot().props[0]!.state).toBe('destroyed');
    hold(game, NO_INPUT, 1.5);
    expect(game.snapshot().props[0]).toMatchObject({ state: 'intact', position: IN_FRONT });
  });

  it('a destroyed Prop does not Respawn while the Vehicle stands on its spot', async () => {
    // The Vehicle is parked behind the Player, facing the Prop's spot ahead.
    const game = await street({ props: [{ at: IN_FRONT, prop: 'crate' }], parking: { x: 0, y: 0, z: 5.5 } });
    punchDown(game);
    hold(game, { ...NO_INPUT, move: { x: 0, z: -1 } }, 0.6); // back up to the Vehicle
    step(game, { interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.mode).toBe('in-vehicle');
    // Drive slowly onto the spot, then stop there.
    for (let i = 0; i < 600 && game.snapshot().vehicles[0]!.position.z > IN_FRONT.z; i++) {
      step(game, { move: { x: 0, z: game.snapshot().vehicles[0]!.speed < 2 ? 1 : 0 } });
    }
    for (let i = 0; i < 300 && game.snapshot().vehicles[0]!.speed > 0.2; i++) step(game, { move: { x: 0, z: -1 } });
    expect(Math.abs(game.snapshot().vehicles[0]!.position.z - IN_FRONT.z)).toBeLessThan(1.5);

    hold(game, NO_INPUT, 12);

    expect(game.snapshot().props[0]!.state).toBe('destroyed');
  });

  it('a destroyed Prop does not Respawn while the Player stands on its spot', async () => {
    const game = await street({ props: [{ at: IN_FRONT, prop: 'crate' }] });
    punchDown(game);
    hold(game, { ...NO_INPUT, move: { x: 0, z: 1 } }, 0.35); // onto the spot

    hold(game, NO_INPUT, 11);
    expect(game.snapshot().props[0]!.state).toBe('destroyed');

    hold(game, { ...NO_INPUT, move: { x: 0, z: -1 } }, 1); // step off
    hold(game, NO_INPUT, 0.5);
    expect(game.snapshot().props[0]!.state).toBe('intact');
    expect(game.drainEvents()).toContainEqual(
      expect.objectContaining({ type: 'respawn', subject: 'breakable-prop', landmark: 'prop-1' }),
    );
  });
});
