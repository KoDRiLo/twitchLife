import RAPIER from '@dimforge/rapier3d-compat';
import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, tileAt, tileKindAt, type CityLayout } from './district';
import { oceanStrip as oceanStripDefinition } from './districts/oceanStrip';
import { palmGrove as palmGroveDefinition } from './districts/palmGrove';
import { createGame, NO_INPUT, type Game, type PedestrianSnapshot } from './game';
import { GRAVITY, STEP_SECONDS } from './model';
import { createPedestrians, FLEEING, PEDESTRIAN_SHAPE, PEDESTRIANS, sidewalkGraph } from './pedestrians';
import { PLAYER_SHAPE } from './player';
import { hold, startingIn } from './testing';

const city = buildCity(coralBay);
const graph = sidewalkGraph(city);
const ground = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** A game with the Player on the sidewalk at Ocean Strip's north-west corner, at `minutes` past midnight. */
async function onOceanStrip(minutes = 12 * 60, at = { col: 2.5, row: 2.5 }) {
  const game = await createGame(buildCity(startingIn(coralBay, oceanStripDefinition, at)));
  game.setTimeOfDay(minutes);
  game.freezeTimeOfDay(true);
  return game;
}

const near = (game: Game) => {
  const { player, pedestrians } = game.snapshot();
  return pedestrians.filter(({ position }) => ground(position, player.position) <= PEDESTRIANS.radius);
};

/**
 * The road tiles Pedestrians may cross on: those on the straight line between two corners joined over the road (a
 * crossing), as "district row,col".
 */
function crossingTiles(layout: CityLayout) {
  const tiles = new Set<string>();
  const key = (point: { x: number; z: number }) => {
    const district = layout.districts.findIndex((d) => d.grid.kinds[tileAt(d, point).row]?.[tileAt(d, point).col] !== undefined);
    const { row, col } = tileAt(layout.districts[district]!, point);
    return `${district} ${row},${col}`;
  };
  for (const node of graph) {
    for (const { node: other, crossing } of node.next) {
      if (!crossing) continue;
      const to = graph[other]!.position;
      for (let t = 0; t <= 1; t += 0.02) {
        tiles.add(key({ x: node.position.x + (to.x - node.position.x) * t, z: node.position.z + (to.z - node.position.z) * t }));
      }
    }
  }
  return { tiles, key };
}

describe('Pedestrians', () => {
  it('walk the sidewalks: every sidewalk tile is a corner they can walk on from, and crossings join blocks over the road', () => {
    expect(graph.length).toBeGreaterThan(500);
    expect(graph.every(({ next }) => next.length > 0)).toBe(true);
    expect(graph.some(({ next }) => next.some(({ crossing }) => crossing))).toBe(true);
    for (const node of graph) expect(tileKindAt(city, node.position)).toBe('sidewalk');
  });

  it('a dozen or so walk about the Player by day, half as many at night', async () => {
    const day = await onOceanStrip(12 * 60);
    hold(day, NO_INPUT, 2);
    expect(near(day).length).toBe(PEDESTRIANS.day);
    expect(PEDESTRIANS.day).toBeGreaterThanOrEqual(12);
    expect(PEDESTRIANS.day).toBeLessThanOrEqual(16);

    const night = await onOceanStrip(23 * 60);
    hold(night, NO_INPUT, 2);
    expect(near(night).length).toBe(PEDESTRIANS.night);
    expect(PEDESTRIANS.night).toBe(PEDESTRIANS.day / 2);
  });

  it('appear out of the Player\'s way, never near them, and go when the Player leaves them far behind', async () => {
    const game = await onOceanStrip();
    const seen = new Set<number>();
    for (let step = 0; step < 600; step++) {
      game.step({ ...NO_INPUT, look: { yaw: step % 120 === 0 ? 0.8 : 0, pitch: 0 } });
      const { player, pedestrians } = game.snapshot();
      for (const { id, position } of pedestrians) {
        if (seen.has(id)) continue;
        seen.add(id);
        expect(ground(position, player.position), `Pedestrian ${id}`).toBeGreaterThanOrEqual(PEDESTRIANS.nearest - 1);
      }
    }
    const before = game.snapshot().pedestrians.map(({ id }) => id);
    expect(before.length).toBeGreaterThan(0);
    // Far off, in Coral Heights: everyone from before is gone, and new ones walk there.
    const heights = city.districts.find(({ name }) => name === 'Coral Heights')!;
    const there = graph.find(({ position }) => ground(position, heights.centre) < 30)!.position;
    game.placePlayer(there);
    hold(game, NO_INPUT, 1);
    const after = game.snapshot().pedestrians;
    expect(after.some(({ id }) => before.includes(id))).toBe(false);
    expect(after.length).toBe(PEDESTRIANS.day);
  });

  it('keep to the sidewalks a whole minute: on the road only where they cross it at a junction, never in water or a building', async () => {
    const game = await onOceanStrip(12 * 60, { col: 22.5, row: 9 });
    const { tiles, key } = crossingTiles(city);
    let crossed = 0;
    for (let step = 0; step < 60 * 60; step++) {
      game.step(NO_INPUT);
      if (step % 10 !== 0) continue;
      for (const { id, position } of game.snapshot().pedestrians) {
        const kind = tileKindAt(city, position);
        if (kind === 'road') {
          crossed++;
          expect(tiles.has(key(position)), `Pedestrian ${id} on the road at ${position.x.toFixed(1)}, ${position.z.toFixed(1)}`).toBe(true);
        } else {
          expect(kind, `Pedestrian ${id} at ${position.x.toFixed(1)}, ${position.z.toFixed(1)}`).toBe('sidewalk');
        }
        // On the ground, not sunk into it nor floating over it.
        expect(position.y).toBeGreaterThan(-0.1);
        expect(position.y).toBeLessThan(0.5);
      }
    }
    expect(crossed).toBeGreaterThan(0);
  });

  it('are solid: they never walk through each other', async () => {
    const game = await onOceanStrip(12 * 60, { col: 22.5, row: 9 });
    let closest = Infinity;
    for (let step = 0; step < 40 * 60; step++) {
      game.step(NO_INPUT);
      const pedestrians = game.snapshot().pedestrians;
      for (let i = 0; i < pedestrians.length; i++) {
        for (let j = i + 1; j < pedestrians.length; j++) closest = Math.min(closest, ground(pedestrians[i]!.position, pedestrians[j]!.position));
      }
    }
    expect(closest).toBeGreaterThan(PEDESTRIAN_SHAPE.radius * 2 - 0.05);
  });

  it('never appear on top of each other, even where there are few corners to appear on', async () => {
    const rows = ['........', '-----ssW', '.......W', '-----ssW', '........'];
    const tiny = buildCity({
      name: 'Tiny',
      districts: [
        {
          district: {
            name: 'South',
            tileSize: 4,
            rows,
            landmarks: [
              { name: 'start', kind: 'player-start', at: { col: 0.5, row: 2.5 } },
              { name: 'parking', kind: 'vehicle-parking', vehicle: 'sedan-sports', at: { col: 3.5, row: 2.5 } },
            ],
          },
          centre: { x: 0, z: 0 },
        },
        { district: { name: 'North', tileSize: 4, rows, landmarks: [] }, centre: { x: 0, z: -20 } },
      ],
    });
    const game = await createGame(tiny);
    // Up north, so the corners down south are far enough off to appear on.
    hold(game, { ...NO_INPUT, move: { x: 0, z: 1 }, run: true }, 4);
    const pedestrians = game.snapshot().pedestrians;
    expect(pedestrians.length).toBeGreaterThan(1);
    for (let i = 0; i < pedestrians.length; i++) {
      for (let j = i + 1; j < pedestrians.length; j++) {
        expect(ground(pedestrians[i]!.position, pedestrians[j]!.position)).toBeGreaterThan(PEDESTRIAN_SHAPE.radius * 2 - 0.05);
      }
    }
  });

  it('the Player walking straight at a Pedestrian stops against them', async () => {
    const game = await onOceanStrip();
    hold(game, NO_INPUT, 1);
    const someone = (): PedestrianSnapshot => game.snapshot().pedestrians[0]!;
    const { id, position } = someone();
    // Just behind them, walking after them faster than they walk.
    game.placePlayer({ x: position.x + 1.5, y: position.y, z: position.z });
    let closest = Infinity;
    for (let step = 0; step < 120; step++) {
      const { player } = game.snapshot();
      const them = game.snapshot().pedestrians.find((p) => p.id === id)!;
      const yaw = Math.atan2(-(them.position.x - player.position.x), -(them.position.z - player.position.z));
      game.step({ ...NO_INPUT, move: { x: 0, z: 1 }, run: true, look: { yaw: yaw - game.snapshot().look.yaw, pitch: 0 } });
      closest = Math.min(closest, ground(game.snapshot().player.position, game.snapshot().pedestrians.find((p) => p.id === id)!.position));
    }
    expect(closest).toBeGreaterThan(PLAYER_SHAPE.radius + PEDESTRIAN_SHAPE.radius - 0.05);
  });

  it('there are none about the Player far from any sidewalk: on the beach at the north end of Palm Grove', async () => {
    const grove = city.districts.find(({ name }) => name === 'Palm Grove')!;
    const beach = { col: 29.5, row: 0.5 };
    const spot = { x: grove.centre.x - grove.width / 2 + beach.col * grove.grid.tileSize, z: grove.centre.z - grove.depth / 2 + beach.row * grove.grid.tileSize };
    expect(tileKindAt(city, spot)).toBe('beach');
    expect(graph.every(({ position }) => ground(position, spot) > PEDESTRIANS.radius)).toBe(true);
    const game = await createGame(buildCity(startingIn(coralBay, palmGroveDefinition, beach)));
    hold(game, NO_INPUT, 2);
    expect(game.snapshot().pedestrians).toEqual([]);
  });
});

/** Turns the look to `yaw` and `pitch` (absolute). */
const lookTo = (game: Game, yaw: number, pitch: number) => {
  const { look } = game.snapshot();
  return { yaw: yaw - look.yaw, pitch: pitch - look.pitch };
};

/** Fires the Pistol once into the air, from where the Player stands. */
function shootUp(game: Game) {
  game.step({ ...NO_INPUT, selectWeapon: 'pistol', look: lookTo(game, 0, 1.2) });
  game.step({ ...NO_INPUT, attack: true, look: { yaw: 0, pitch: 0 } });
  game.step(NO_INPUT);
}

describe('Fleeing', () => {
  it('a shot into the air sends running from the Player everyone within reach of it, and no one further off', async () => {
    const game = await onOceanStrip(12 * 60, { col: 22.5, row: 9 });
    // Long enough for them to have walked in close.
    hold(game, NO_INPUT, 30);
    const from = game.snapshot().player.position;
    const before = new Map(game.snapshot().pedestrians.map(({ id, position }) => [id, ground(position, from)]));
    shootUp(game);
    const after = game.snapshot().pedestrians;
    const near = after.filter(({ id }) => before.get(id)! <= FLEEING.shot - 0.5);
    const far = after.filter(({ id }) => before.get(id)! >= FLEEING.shot + 0.5);
    expect(near.length).toBeGreaterThan(0);
    expect(far.length).toBeGreaterThan(0);
    for (const { id, state } of near) expect(state, `Pedestrian ${id}`).toBe('fleeing');
    for (const { id, state } of far) expect(state, `Pedestrian ${id}`).not.toBe('fleeing');
  });

  it('those Fleeing run from the Player along the sidewalks, crossing only at junctions, never stuck, then walk again once far enough off', async () => {
    const game = await onOceanStrip(12 * 60, { col: 22.5, row: 9 });
    hold(game, NO_INPUT, 30);
    shootUp(game);
    const player = game.snapshot().player.position;
    const runners = new Map(
      game.snapshot().pedestrians.filter(({ state }) => state === 'fleeing').map(({ id, position }) => [id, ground(position, player)]),
    );
    expect(runners.size).toBeGreaterThan(0);
    const { tiles, key } = crossingTiles(city);
    const calmed = new Map<number, number>();
    const trail = new Map<number, { x: number; z: number }[]>();
    for (let step = 0; step < 30 * 60; step++) {
      game.step(NO_INPUT);
      for (const { id, position, state, speed } of game.snapshot().pedestrians) {
        if (!runners.has(id) || calmed.has(id)) continue;
        if (state !== 'fleeing') {
          calmed.set(id, ground(position, player));
          continue;
        }
        if (step % 10 === 0) {
          const kind = tileKindAt(city, position);
          if (kind === 'road') expect(tiles.has(key(position)), `Pedestrian ${id} on the road`).toBe(true);
          else expect(kind, `Pedestrian ${id}`).toBe('sidewalk');
          trail.set(id, [...(trail.get(id) ?? []), position]);
        }
        // Running, not walking.
        if (step > 30) expect(speed, `Pedestrian ${id} at step ${step}`).toBeGreaterThan(0.2);
      }
    }
    // Each got away and calmed down there, further than it started: it ran from the Player, not at them.
    for (const [id, start] of runners) {
      const end = calmed.get(id);
      expect(end, `Pedestrian ${id} still running`).toBeDefined();
      expect(end!).toBeGreaterThanOrEqual(FLEEING.safe - 0.5);
      expect(end!).toBeGreaterThan(start);
      // Never held up for long: every 2 s it got somewhere.
      const points = trail.get(id) ?? [];
      for (let i = 12; i < points.length; i += 12) expect(ground(points[i]!, points[i - 12]!), `Pedestrian ${id} stuck`).toBeGreaterThan(2);
    }
    // And they walk on at a walk.
    hold(game, NO_INPUT, 1);
    for (const { id, state } of game.snapshot().pedestrians) if (runners.has(id)) expect(state).not.toBe('fleeing');
  });

  it('a punch a Pedestrian stands up to sends it running, and those close by too', async () => {
    const game = await onOceanStrip(12 * 60, { col: 22.5, row: 9 });
    hold(game, NO_INPUT, 30);
    const them = game.snapshot().pedestrians[0]!;
    game.placePlayer({ x: them.position.x - Math.sin(them.facing) * 0.95, y: them.position.y, z: them.position.z - Math.cos(them.facing) * 0.95 });
    game.step({ ...NO_INPUT, look: lookTo(game, them.facing + Math.PI, 0) });
    const struckAt = game.snapshot().pedestrians.find(({ id }) => id === them.id)!.position;
    const close = game.snapshot().pedestrians.filter(({ id, position }) => id !== them.id && ground(position, struckAt) <= FLEEING.hit - 1);
    const player = game.snapshot().player.position;
    const away = game.snapshot().pedestrians.filter(
      ({ position }) => ground(position, struckAt) > FLEEING.hit + 1 && ground(position, player) > FLEEING.shot,
    );
    game.drainEvents();
    game.step({ ...NO_INPUT, attack: true });
    hold(game, NO_INPUT, 0.3);
    expect(game.drainEvents().some((event) => event.type === 'pedestrian-hit' && event.pedestrian === them.id)).toBe(true);
    // Reeling first, then off.
    hold(game, NO_INPUT, 0.5);
    const now = (id: number) => game.snapshot().pedestrians.find((p) => p.id === id)!.state;
    expect(now(them.id)).toBe('fleeing');
    for (const { id } of close) expect(now(id), `Pedestrian ${id}`).toBe('fleeing');
    for (const { id } of away) expect(now(id), `Pedestrian ${id}`).not.toBe('fleeing');
  });

  it('a Vehicle at speed on the sidewalk sends running those within reach of it; on the road, no one', async () => {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
    world.timestep = STEP_SECONDS;
    // Flat ground, level with the sidewalks.
    world.createCollider(RAPIER.ColliderDesc.cuboid(5000, 1, 5000).setTranslation(0, 0.15 - 1, 0));
    const pedestrians = createPedestrians(world, city);
    const strip = city.districts.find(({ name }) => name === 'Ocean Strip')!;
    const feet = { x: strip.centre.x - strip.width / 2 + 22.5 * 6, y: 0.15, z: strip.centre.z - strip.depth / 2 + 9 * 6 };
    // The Player drives the Vehicle: they are where it is.
    const run = (seconds: number, speeding: { x: number; y: number; z: number }[] = []) => {
      for (let step = 0; step < seconds * 60; step++) {
        pedestrians.step({ feet: speeding[0] ?? feet, look: { yaw: 0, pitch: 0 } }, 12 * 60, { speeding });
        world.step();
      }
    };
    run(2);
    const someone = pedestrians.snapshot()[0]!;
    /** A point `metres` from them where the tile is `kind`. */
    const beside = (kind: string, metres: number) => {
      for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * Math.PI * 2;
        const point = { x: someone.position.x + Math.cos(angle) * metres, y: 0.6, z: someone.position.z + Math.sin(angle) * metres };
        if (tileKindAt(city, point) === kind) return point;
      }
      throw new Error(`no ${kind} ${metres} m from Pedestrian ${someone.id}`);
    };
    const road = beside('road', 4);
    run(STEP_SECONDS, [road]);
    expect(pedestrians.snapshot().filter(({ state }) => state === 'fleeing')).toEqual([]);
    const sidewalk = beside('sidewalk', 3);
    run(STEP_SECONDS, [sidewalk]);
    const state = (id: number) => pedestrians.snapshot().find((p) => p.id === id)!.state;
    expect(state(someone.id)).toBe('fleeing');
    for (const { id, position } of pedestrians.snapshot()) {
      if (ground(position, sidewalk) > FLEEING.vehicle + 1.5) expect(state(id), `Pedestrian ${id}`).not.toBe('fleeing');
    }
  });
});

describe('A Burning Vehicle', () => {
  it('its Driver jumps out of a Traffic car set Burning, by its door, a Pedestrian Fleeing from it; all those near it flee it too, and get away', async () => {
    const game = await onOceanStrip(12 * 60, { col: 22.5, row: 9 });
    hold(game, NO_INPUT, 20);
    const { player, traffic } = game.snapshot();
    const car = [...traffic].sort((a, b) => ground(a.position, player.position) - ground(b.position, player.position))[0]!;
    expect(car).toBeDefined();
    const before = new Set(game.snapshot().pedestrians.map(({ id }) => id));
    expect(game.wearVehicle(car.position, Infinity)).toBe(car.kind);
    hold(game, NO_INPUT, 2 * STEP_SECONDS);
    const now = game.snapshot();
    const burning = now.traffic.find(({ id }) => id === car.id)!;
    expect(burning.condition).toBe('burning');
    const [driver, ...others] = now.pedestrians.filter(({ id }) => !before.has(id));
    expect(others).toEqual([]);
    expect(driver).toBeDefined();
    expect(ground(driver!.position, burning.position)).toBeLessThan(3);
    expect(driver!.state).toBe('fleeing');
    const near = now.pedestrians.filter(({ position, state }) => state !== 'down' && ground(position, burning.position) < FLEEING.fire - 0.5);
    for (const { id, state } of near) expect(state, `Pedestrian ${id}`).toBe('fleeing');
    // Before it blows up, the Driver has got well away.
    hold(game, NO_INPUT, 4);
    const fled = game.snapshot().pedestrians.find(({ id }) => id === driver!.id);
    expect(fled && ground(fled.position, burning.position)).toBeGreaterThan(10);
  });
});
