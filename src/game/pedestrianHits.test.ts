import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity } from './district';
import { oceanStrip as oceanStripDefinition } from './districts/oceanStrip';
import { createGame, NO_INPUT, PEDESTRIAN_WALKING, type Game, type GameEvent, type PedestrianSnapshot } from './game';
import { angleBetween } from './angles';
import type { Vec3 } from './geometry';
import { HIT } from './pedestrians';
import { hold, startingIn } from './testing';

/** A game on Ocean Strip's sidewalks at noon, with its Pedestrians out. */
async function withPedestrians() {
  const game = await createGame(buildCity(startingIn(coralBay, oceanStripDefinition, { col: 2.5, row: 2.5 })));
  game.setTimeOfDay(12 * 60);
  game.freezeTimeOfDay(true);
  hold(game, NO_INPUT, 1);
  return game;
}

const pedestrian = (game: Game, id: number): PedestrianSnapshot | undefined => game.snapshot().pedestrians.find((p) => p.id === id);
const ground = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const apart = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Puts the Player just in front of Pedestrian `id` (as it walks), facing it. */
function faceUp(game: Game, id: number, distance: number) {
  const { position, facing } = pedestrian(game, id)!;
  game.placePlayer({ x: position.x - Math.sin(facing) * distance, y: position.y, z: position.z - Math.cos(facing) * distance });
}

/** Turns the look on Pedestrian `id`'s chest, from where shots leave (pitch too) or from the Player's feet. */
function lookAt(game: Game, id: number) {
  const { player, look } = game.snapshot();
  const them = pedestrian(game, id)!.position;
  const from = player.aimFrom;
  const [dx, dy, dz] = [them.x - from.x, them.y + 1.2 - from.y, them.z - from.z];
  const yaw = Math.atan2(-dx, -dz);
  const pitch = Math.atan2(dy, Math.hypot(dx, dz));
  return { yaw: yaw - look.yaw, pitch: pitch - look.pitch };
}

/** Every event of `type` from now on, for `seconds` of `step`s. */
function collect(game: Game, seconds: number, step: (tick: number) => void): GameEvent[] {
  const events: GameEvent[] = [];
  game.drainEvents();
  for (let tick = 0; tick < seconds * 60; tick++) {
    step(tick);
    events.push(...game.drainEvents());
  }
  return events;
}

describe('Hits on Pedestrians', () => {
  it('a Combo of Fists knocks a Pedestrian down, who reels from each punch before', async () => {
    const game = await withPedestrians();
    const id = game.snapshot().pedestrians[0]!.id;
    faceUp(game, id, 0.95);
    const states: string[] = [];
    const events = collect(game, 3, (tick) => {
      // A punch every 0.25 s (pressed for one step, then released), looking at them.
      game.step({ ...NO_INPUT, attack: tick % 15 === 0, look: pedestrian(game, id) ? lookAt(game, id) : { yaw: 0, pitch: 0 } });
      const state = pedestrian(game, id)?.state;
      if (state && states.at(-1) !== state) states.push(state);
    });
    const hits = events.filter((event) => event.type === 'pedestrian-hit' && event.pedestrian === id);
    const down = events.filter((event) => event.type === 'pedestrian-knocked-down' && event.pedestrian === id);
    expect(hits.length).toBeGreaterThanOrEqual(3);
    expect(hits.length).toBeLessThanOrEqual(6);
    expect(down).toHaveLength(1);
    expect(states).toContain('reeling');
    expect(states.at(-1)).toBe('down');
  });

  it('one Pistol shot does not knock a Pedestrian down; three do', async () => {
    const game = await withPedestrians();
    const id = game.snapshot().pedestrians[0]!.id;
    faceUp(game, id, 4);
    // Aim (held), and fire at them: once, then twice more.
    const shoot = (shots: number) =>
      collect(game, shots * 0.4, (tick) => {
        game.step({ ...NO_INPUT, selectWeapon: 'pistol', aim: true, attack: tick % 24 === 12, look: lookAt(game, id) });
      });
    const first = shoot(1);
    expect(first.filter((event) => event.type === 'pedestrian-hit' && event.pedestrian === id)).toHaveLength(1);
    expect(pedestrian(game, id)!.state).not.toBe('down');
    const more = shoot(2);
    expect(more.filter((event) => event.type === 'pedestrian-hit')).toHaveLength(2);
    expect(more.filter((event) => event.type === 'pedestrian-knocked-down' && event.pedestrian === id)).toHaveLength(1);
    expect(pedestrian(game, id)!.state).toBe('down');
    // Felled where it stood: not thrown, as Ramming throws one.
    expect(pedestrian(game, id)!.ragdoll).toBeUndefined();
  });

  it('knocked down, a Pedestrian lies still and takes no more hits, then is gone, and another comes in its stead', async () => {
    const game = await withPedestrians();
    const id = game.snapshot().pedestrians[0]!.id;
    const count = game.snapshot().pedestrians.length;
    faceUp(game, id, 4);
    collect(game, 1.4, (tick) => game.step({ ...NO_INPUT, selectWeapon: 'pistol', aim: true, attack: tick % 24 === 12, look: lookAt(game, id) }));
    expect(pedestrian(game, id)!.state).toBe('down');
    const lying = pedestrian(game, id)!.position;

    // Shot again where it lies: the bullet does not stop on it.
    const again = collect(game, 0.5, (tick) => game.step({ ...NO_INPUT, aim: true, attack: tick === 6, look: lookAt(game, id) }));
    expect(again.some((event) => event.type === 'pedestrian-hit')).toBe(false);
    expect(ground(pedestrian(game, id)!.position, lying)).toBeLessThan(0.05);

    // Watched, it lies its while; then it is gone, and the count is made up again.
    hold(game, NO_INPUT, HIT.lies - 1);
    expect(pedestrian(game, id)?.state).toBe('down');
    hold(game, NO_INPUT, 2);
    expect(pedestrian(game, id)).toBeUndefined();
    expect(game.snapshot().pedestrians.length).toBe(count);
  });

  it('left behind out of sight, a Pedestrian knocked down is gone before its while is up', async () => {
    const game = await withPedestrians();
    const id = game.snapshot().pedestrians[0]!.id;
    faceUp(game, id, 4);
    collect(game, 1.4, (tick) => game.step({ ...NO_INPUT, selectWeapon: 'pistol', aim: true, attack: tick % 24 === 12, look: lookAt(game, id) }));
    expect(pedestrian(game, id)!.state).toBe('down');
    // The Player turns away and walks off.
    const away = pedestrian(game, id)!.position;
    const { player } = game.snapshot();
    game.placePlayer({ x: away.x + (player.position.x - away.x) * 8, y: player.position.y, z: away.z + (player.position.z - away.z) * 8 });
    hold(game, { ...NO_INPUT, look: { yaw: 0, pitch: 0 } }, 0.5);
    const { look } = game.snapshot();
    game.step({ ...NO_INPUT, look: { yaw: Math.atan2(-(game.snapshot().player.position.x - away.x), -(game.snapshot().player.position.z - away.z)) - look.yaw, pitch: 0 } });
    hold(game, NO_INPUT, 1);
    expect(pedestrian(game, id)).toBeUndefined();
  });

  /**
   * In a sedan parked beside the Player on Ocean Strip, driven at the nearest Pedestrian (steering for them each step),
   * at full throttle or kept under `slow` m/s, the handbrake pulled once they are down; returns the events, how close
   * the sedan's middle came to them, and where they stood when knocked down, with the sedan's heading and speed then.
   */
  async function driveAt(slow?: number) {
    const game = await createGame(
      buildCity(
        startingIn(coralBay, oceanStripDefinition, { col: 3.1, row: 2.5 }, [
          { name: 'test-sedan', kind: 'vehicle-parking', vehicle: 'sedan', facing: 'east', at: { col: 3.5, row: 2.5 } },
        ]),
      ),
    );
    game.setTimeOfDay(12 * 60);
    game.freezeTimeOfDay(true);
    hold(game, NO_INPUT, 1);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.vehicle).toBe('test-sedan');
    const car = () => game.snapshot().vehicles.find((vehicle) => vehicle.id === 'test-sedan')!;
    // The nearest one walking.
    const id = [...game.snapshot().pedestrians].sort((a, b) => ground(a.position, car().position) - ground(b.position, car().position))[0]!.id;
    let closest = Infinity;
    let fastest = 0;
    let fled = false;
    let knocked: { feet: Vec3; heading: number; speed: number } | undefined;
    const events = collect(game, 12, () => {
      const them = pedestrian(game, id);
      if (!them || them.state === 'down') return game.step({ ...NO_INPUT, handbrake: true });
      const { position, heading, speed } = car();
      const turn = angleBetween(heading, Math.atan2(-(them.position.x - position.x), -(them.position.z - position.z)));
      const throttle = slow === undefined ? 1 : speed < slow ? 0.35 : 0;
      game.step({ ...NO_INPUT, move: { x: -Math.sign(turn) * Math.min(1, Math.abs(turn) * 3), z: throttle } });
      closest = Math.min(closest, ground(car().position, pedestrian(game, id)?.position ?? position));
      fastest = Math.max(fastest, pedestrian(game, id)?.speed ?? 0);
      fled ||= pedestrian(game, id)?.state === 'fleeing';
      if (pedestrian(game, id)?.state === 'down') knocked = { feet: them.position, heading, speed };
    });
    return { game, id, events, closest, fastest, fled, knocked, car };
  }

  it('a Vehicle at speed knocks a Pedestrian down and throws it on along its way, limp, to lie where it comes to rest (Ramming)', async () => {
    const { game, id, events, knocked } = await driveAt();
    expect(events.some((event) => event.type === 'pedestrian-knocked-down' && event.pedestrian === id)).toBe(true);
    const them = pedestrian(game, id)!;
    expect(them.state).toBe('down');
    expect(them.ragdoll).toBeDefined();
    // Metres on along the way the Vehicle went, from where it stood.
    const { feet, heading } = knocked!;
    const hips = them.ragdoll!.pelvis.position;
    expect((hips.x - feet.x) * -Math.sin(heading) + (hips.z - feet.z) * -Math.cos(heading)).toBeGreaterThan(2);
    // Lying on the ground, and still.
    expect(hips.y - feet.y).toBeLessThan(0.5);
    hold(game, NO_INPUT, 0.5);
    expect(apart(pedestrian(game, id)!.ragdoll!.pelvis.position, hips)).toBeLessThan(0.01);
  });

  it('a Vehicle driven over a body lying still goes over it unhindered, and does not move it', async () => {
    const { game, id, car } = await driveAt();
    const hips = pedestrian(game, id)!.ragdoll!.pelvis.position;
    // Back off a few metres, then drive at it, slowly, and on over it.
    hold(game, { ...NO_INPUT, move: { x: 0, z: -1 } }, 1.5);
    hold(game, { ...NO_INPUT, handbrake: true }, 1);
    let nearest = Infinity;
    let slowest = Infinity;
    for (let step = 0; step < 6 * 60; step++) {
      const { position, heading, speed } = car();
      const away = ground(position, hips);
      if (away < nearest) nearest = away;
      else if (away > nearest + 3) break;
      const turn = nearest < 3 ? 0 : angleBetween(heading, Math.atan2(-(hips.x - position.x), -(hips.z - position.z)));
      game.step({ ...NO_INPUT, move: { x: -Math.sign(turn) * Math.min(1, Math.abs(turn) * 3), z: speed < 5 ? 0.35 : 0 } });
      if (away < 3) slowest = Math.min(slowest, car().speed);
    }
    expect(nearest).toBeLessThan(0.8);
    expect(slowest).toBeGreaterThan(3);
    expect(apart(pedestrian(game, id)!.ragdoll!.pelvis.position, hips)).toBeLessThan(0.01);
  });

  it('a Vehicle too slow to ram pushes a Pedestrian aside, and does not knock it down; it runs off', async () => {
    const { game, id, events, fastest, fled } = await driveAt(2.5);
    expect(fled).toBe(true);
    expect(events.some((event) => event.type === 'pedestrian-knocked-down')).toBe(false);
    expect(pedestrian(game, id)!.state).not.toBe('down');
    // Pushed: for a moment it went faster than it walks.
    expect(fastest).toBeGreaterThan(PEDESTRIAN_WALKING.speed + 0.5);
  });
});
