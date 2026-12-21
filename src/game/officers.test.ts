import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { BUSTED, createArrest } from './busted';
import { PAST_PEOPLE } from './collisionGroups';
import { coralBay } from './coralBay';
import { buildCity, playerRespawn, type GroundPoint } from './district';
import { oceanStrip } from './districts/oceanStrip';
import { buildWorld, createGame, NO_INPUT, type Game, type GameEvent, type InputFrame } from './game';
import { distance, unit, type Vec3 } from './geometry';
import { STEP_SECONDS, type Firearm, type Look } from './model';
import { createOfficers, OFFICER_PISTOL, officerAccuracy, OFFICERS } from './officers';
import { PEDESTRIAN_HEALTH } from './pedestrians';
import { PISTOL_DAMAGE } from './firearms';
import { createPolice } from './police';
import { pointAlong, type RoadGraph } from './roads';
import { createPickups, DROPPED } from './pickups';
import { flatLayout, hold, startingIn } from './testing';

const city = buildCity(coralBay);
const ground = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z);
const STEPS_PER_SECOND = Math.round(1 / STEP_SECONDS);

beforeAll(() => RAPIER.init());

/** The longest straight road lane. */
const longest = (graph: RoadGraph) =>
  graph.lanes.filter((lane) => lane.junction === undefined).reduce((best, lane) => (lane.length > best.length ? lane : best));

/** The look from `from` towards `to`. */
const lookAt = (from: GroundPoint, to: GroundPoint): Look => ({ yaw: Math.atan2(-(to.x - from.x), -(to.z - from.z)), pitch: 0 });

const ofType = <T extends GameEvent['type']>(events: GameEvent[], type: T) =>
  events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

/**
 * A police car standing on a road (by default the City's longest straight one, 20 m along it), its Police Officers, and
 * a way to run them on with the Player standing at `feet` (the car held where it stands): what they did, and the
 * Damage they did.
 */
function setUp(random?: () => number, at?: { lane: number; along: number }) {
  const world = buildWorld(city);
  const police = createPolice(world, city);
  /** The Firearms that fell from those knocked down. */
  const dropped: { weapon: Firearm; at: Vec3; rounds: number }[] = [];
  const officers = createOfficers(world, { ...(random && { random }), disarmed: (weapon, at, rounds) => dropped.push({ weapon, at, rounds }) });
  const lane = at ? police.graph.lanes[at.lane]! : longest(police.graph);
  const start = at?.along ?? 20;
  police.place(lane.id, start);
  // The world's queries know of its solids once it has stepped.
  world.step();
  const [car] = police.bodies();
  /** A point on the road `metres` along the lane from the car (back towards it, negative). */
  const along = (metres: number): Vec3 => ({ ...pointAlong(lane, start + metres).point, y: 0.2 });
  const events: GameEvent[] = [];
  const hurts: { tick: number; damage: number }[] = [];
  let tick = 0;
  const run = (
    level: number,
    feet: Vec3,
    seconds: number,
    { look, fast = false, each }: { look?: Look; fast?: boolean; each?: () => boolean | void } = {},
  ) => {
    for (let i = 0; i < seconds * STEPS_PER_SECOND; i++) {
      tick++;
      for (const body of police.bodies()) body.step({ throttle: 0, steer: 0, handbrake: true });
      const onlooker = { feet, look: look ?? lookAt(feet, car!.position()) };
      officers.step(
        level,
        { position: feet, chest: { ...feet, y: feet.y + 1.3 }, fast },
        onlooker,
        police.cars(),
        [],
        (damage) => hurts.push({ tick, damage }),
        tick,
        (event) => events.push(event),
      );
      world.step();
      if (each?.()) return;
    }
  };
  return { world, police, officers, car: car!, along, run, events, hurts, dropped, now: () => tick };
}

describe('Police Officers', () => {
  it('hit 70 in 100 shots within 10 m, fewer and fewer further off, 20 at 30 m; half as many at a Player going fast', () => {
    expect(officerAccuracy(0, false)).toBeCloseTo(0.7);
    expect(officerAccuracy(10, false)).toBeCloseTo(0.7);
    expect(officerAccuracy(20, false)).toBeCloseTo(0.45);
    expect(officerAccuracy(30, false)).toBeCloseTo(0.2);
    expect(officerAccuracy(10, true)).toBeCloseTo(0.35);
    expect(officerAccuracy(30, true)).toBeCloseTo(0.1);
    expect(OFFICER_PISTOL.damage).toBe(PISTOL_DAMAGE / 2);
  });

  it('two get out by the doors of a police car standing near the Player; none of one further than 25 m off', () => {
    const near = setUp();
    near.run(2, near.along(12), 1 / 60);
    const out = near.officers.snapshot();
    expect(out).toHaveLength(2);
    for (const officer of out) expect(near.car.distanceTo({ ...officer.position, y: near.car.position().y })).toBeLessThan(1);
    // Neither more of them later, while those two are up.
    near.run(2, near.along(12), 3);
    expect(near.officers.snapshot()).toHaveLength(2);

    const far = setUp();
    far.run(2, far.along(OFFICERS.getOut + 5), 1);
    expect(far.officers.snapshot()).toHaveLength(0);
  });

  it('from two stars, seeing the Player 10 m off, each shoots once every 1.5 s, the first shot half a second or more after getting out; each hit takes 17', () => {
    const { run, along, events, hurts } = setUp(() => 0);
    run(2, along(12.5), 7);
    const shots = ofType(events, 'officer-shot');
    expect(shots.every(({ hit }) => hit)).toBe(true);
    expect(hurts.map(({ damage }) => damage).every((damage) => damage === 17)).toBe(true);
    expect(hurts).toHaveLength(shots.length);
    for (const officer of new Set(shots.map(({ officer }) => officer))) {
      const ticks = shots.filter((shot) => shot.officer === officer).map(({ tick }) => tick);
      expect(ticks[0]! * STEP_SECONDS).toBeGreaterThanOrEqual(OFFICER_PISTOL.reaction);
      const gaps = ticks.slice(1).map((tick, i) => (tick - ticks[i]!) * STEP_SECONDS);
      expect(gaps.length).toBeGreaterThanOrEqual(3);
      for (const gap of gaps) expect(gap).toBeCloseTo(OFFICER_PISTOL.every, 1);
    }
  });

  it('hit about as often as their accuracy has it: less often at a Player going fast', () => {
    const share = (fast: boolean) => {
      const { run, along, events } = setUp();
      run(2, along(12.5), 40, { fast });
      const shots = ofType(events, 'officer-shot');
      expect(shots.length).toBeGreaterThan(40);
      return shots.filter(({ hit }) => hit).length / shots.length;
    };
    const slow = share(false);
    const fast = share(true);
    expect(Math.abs(slow - officerAccuracy(10.5, false))).toBeLessThan(0.15);
    expect(Math.abs(fast - officerAccuracy(10.5, true))).toBeLessThan(0.15);
    expect(fast).toBeLessThan(slow);
  });

  it('a shot that misses flies by the Player, on to what is behind them, and does them no harm', () => {
    const { run, along, events, hurts } = setUp(() => 0.99);
    const feet = along(12.5);
    const chest = { ...feet, y: feet.y + 1.3 };
    run(2, feet, 5);
    const shots = ofType(events, 'officer-shot');
    expect(shots.length).toBeGreaterThan(3);
    expect(hurts).toHaveLength(0);
    for (const shot of shots) {
      expect(shot.hit).toBe(false);
      // The nearest the bullet passes the chest: by a little, never through it.
      const toChest = { x: chest.x - shot.from.x, y: chest.y - shot.from.y, z: chest.z - shot.from.z };
      const along = toChest.x * shot.direction.x + toChest.y * shot.direction.y + toChest.z * shot.direction.z;
      const passing = distance(chest, { x: shot.from.x + shot.direction.x * along, y: shot.from.y + shot.direction.y * along, z: shot.from.z + shot.direction.z * along });
      expect(passing).toBeGreaterThan(0.5);
      if (shot.impact) expect(distance(shot.from, shot.impact.point)).toBeGreaterThan(along - 1);
    }
  });

  it('never shoot at a Player they cannot see: not through a building', () => {
    // Somewhere on the roads for the car, and a spot near enough for its officers to get out, round a corner from it:
    // a building between them.
    const search = buildWorld(city);
    search.step();
    const { graph } = createPolice(search, city);
    const blocked = (from: Vec3, to: Vec3) => {
      const d = unit({ x: to.x - from.x, y: to.y - from.y, z: to.z - from.z });
      return search.castRay(new RAPIER.Ray(from, d), distance(from, to), true, undefined, PAST_PEOPLE) !== null;
    };
    const straight = graph.lanes.filter((lane) => lane.junction === undefined && lane.length > 30);
    let found: { lane: number; along: number; hidden: Vec3 } | undefined;
    for (const lane of straight) {
      for (let at = 10; at < lane.length - 10 && !found; at += 5) {
        const from = { ...pointAlong(lane, at).point, y: 1.6 };
        const hidden = graph.lanes
          .flatMap((other) => other.points)
          .find((point) => {
            const length = ground(point, from);
            return length > 14 && length < OFFICERS.getOut - 3 && blocked(from, { ...point, y: 1.5 }) && blocked({ ...from, y: 0.8 }, { ...point, y: 0.8 });
          });
        if (hidden) found = { lane: lane.id, along: at, hidden: { x: hidden.x, y: 0.2, z: hidden.z } };
      }
      if (found) break;
    }
    expect(found).toBeDefined();
    const { world, run, events, officers } = setUp(() => 0, found);
    const hidden = found!.hidden;
    const feet = { x: hidden!.x, y: 0.2, z: hidden!.z };
    const chest = { ...feet, y: 1.5 };
    let sawThem = false;
    run(2, feet, 6, {
      each: () => {
        for (const shot of ofType(events, 'officer-shot').filter(({ tick }) => tick === events.at(-1)?.tick)) {
          const d = unit({ x: chest.x - shot.from.x, y: chest.y - shot.from.y, z: chest.z - shot.from.z });
          expect(world.castRay(new RAPIER.Ray(shot.from, d), distance(shot.from, chest), true, undefined, PAST_PEOPLE)).toBeNull();
        }
        sawThem ||= officers.seesPlayer();
      },
    });
    expect(officers.snapshot().length).toBeGreaterThan(0);
    // Getting out, they could not see them: the first shot, if any, came only once they had gone round.
    const first = ofType(events, 'officer-shot')[0];
    if (first) expect(first.tick * STEP_SECONDS).toBeGreaterThan(1);
    expect(sawThem || !first).toBe(true);
  });

  it('at one star they do not shoot: they come up to the Player, and standing two seconds within 2 m of one, the Player is Busted', () => {
    const { run, along, events, officers, police } = setUp(() => 0);
    const feet = along(14);
    const arrest = createArrest();
    let bustedAt: number | undefined;
    let tick = 0;
    run(1, feet, 10, {
      each: () => {
        tick++;
        // Nowhere near the car: only the officers can catch them.
        expect(police.standingBy([feet], BUSTED.carWithin, BUSTED.carStill)).toBe(false);
        const by = officers.standingBy([feet], BUSTED.officerWithin);
        if (arrest.step(1, true, by)) bustedAt = tick;
        return bustedAt !== undefined;
      },
    });
    expect(ofType(events, 'officer-shot')).toHaveLength(0);
    expect(bustedAt).toBeDefined();
    const standing = officers.snapshot().filter(({ state }) => state === 'standing');
    expect(standing.length).toBeGreaterThan(0);
    for (const officer of standing) expect(ground(officer.position, feet)).toBeLessThan(BUSTED.officerWithin);
  });

  it('on the level over the officers (a Parking Garage storey up, a roof), the Player is never by them, though they come right under them: not Busted from below', () => {
    const { run, along, officers } = setUp(() => 0);
    const below = along(14);
    const over = { ...below, y: below.y + 4 };
    let under = false;
    run(1, over, 10, {
      each: () => {
        under ||= officers.snapshot().some(({ position }) => ground(position, over) < BUSTED.officerWithin);
        expect(officers.standingBy([over], BUSTED.officerWithin)).toBe(false);
      },
    });
    expect(under).toBe(true);
    // On their level they would be by them, sitting at the wheel there too; on the level under them, no more than over.
    expect(officers.standingBy([below], BUSTED.officerWithin)).toBe(true);
    expect(officers.standingBy([{ ...below, y: below.y + 1.2 }], BUSTED.officerWithin)).toBe(true);
    expect(officers.standingBy([{ ...below, y: below.y - 4 }], BUSTED.officerWithin)).toBe(false);
  });

  it('once the Player is over 60 m off, they run back to their car and get in, and it no longer waits for them; unseen, they are gone at once', () => {
    const watched = setUp();
    watched.run(1, watched.along(10), 3);
    expect(watched.officers.snapshot()).toHaveLength(2);
    expect(watched.officers.waiting(1)).toBe(true);
    const away = watched.along(OFFICERS.back + 15);
    let returning = false;
    watched.run(1, away, 8, {
      each: () => {
        returning ||= watched.officers.snapshot().some(({ state }) => state === 'returning');
        return watched.officers.snapshot().length === 0;
      },
    });
    expect(returning).toBe(true);
    expect(watched.officers.snapshot()).toHaveLength(0);
    expect(watched.officers.waiting(1)).toBe(false);

    const unwatched = setUp();
    unwatched.run(1, unwatched.along(10), 3);
    const far = unwatched.along(OFFICERS.back + 15);
    unwatched.run(1, far, 2 / 60, { look: lookAt(unwatched.car.position(), far) });
    expect(unwatched.officers.snapshot()).toHaveLength(0);
  });

  it('with the Wanted Level cleared they get back in, and the car drives away', () => {
    const world = buildWorld(city);
    const police = createPolice(world, city);
    const officers = createOfficers(world);
    const lane = longest(police.graph);
    police.place(lane.id, 20);
    // Off to the side of its lane, not in its way.
    const { point, direction } = pointAlong(lane, 30);
    const feet = { x: point.x - direction.z * 5, y: 0.2, z: point.z + direction.x * 5 };
    const onlooker = { feet, look: lookAt(feet, pointAlong(lane, 20).point) };
    const step = (level: number) => {
      police.step(level, { position: feet }, onlooker, { vehicles: [], people: officers.feet() }, officers.waiting);
      officers.step(level, { position: feet, chest: { ...feet, y: 1.5 }, fast: false }, onlooker, police.cars(), [], () => {}, 0, () => {});
      world.step();
    };
    for (let i = 0; i < 2 * STEPS_PER_SECOND; i++) step(1);
    expect(officers.snapshot().length).toBeGreaterThan(0);
    const parked = police.bodies()[0]!.position();
    for (let i = 0; i < 20 * STEPS_PER_SECOND && officers.snapshot().length > 0; i++) {
      step(0);
      // It waits for them where it stands.
      if (officers.snapshot().length > 0) expect(ground(police.bodies()[0]!.position(), parked)).toBeLessThan(0.3);
    }
    expect(officers.snapshot()).toHaveLength(0);
    for (let i = 0; i < 5 * STEPS_PER_SECOND; i++) step(0);
    expect(police.bodies().length === 0 || ground(police.bodies()[0]!.position(), parked) > 10).toBe(true);
  });

  it('out of a Burning police car its two jump out at once, the Player however far off; they hunt on, on foot, and never go back to it', () => {
    const world = buildWorld(city);
    const police = createPolice(world, city);
    const officers = createOfficers(world);
    const lane = longest(police.graph);
    police.place(lane.id, 20);
    const feet = { ...pointAlong(lane, 20 + OFFICERS.getOut + 15).point, y: 0.2 };
    const onlooker = { feet, look: lookAt(feet, pointAlong(lane, 20).point) };
    const body = police.bodies()[0]!;
    const doors = body.position();
    body.health.wear(Infinity, true);
    const step = () => {
      police.step(2, { position: feet }, onlooker, { vehicles: [], people: officers.feet() }, officers.waiting, officers.spent);
      officers.step(2, { position: feet, chest: { ...feet, y: 1.5 }, fast: false }, onlooker, police.cars(), [], () => {}, 0, () => {});
      // Its Health takes its course, as the game has it, while the car is there.
      if (police.bodies().includes(body)) body.health.step({ flipped: body.flipped(), sunk: false });
      world.step();
    };
    for (let i = 0; i < 0.5 * STEPS_PER_SECOND && officers.snapshot().length === 0; i++) step();
    expect(body.health.condition()).toBe('burning');
    const out = officers.snapshot();
    expect(out).toHaveLength(2);
    for (const officer of out) expect(ground(officer.position, doors)).toBeLessThan(2);
    // Past its Blast, after the Player (to within their Pistol's range, to shoot), never returning.
    let returning = false;
    for (let i = 0; i < 8 * STEPS_PER_SECOND; i++) {
      step();
      returning ||= officers.snapshot().some(({ id, state }) => out.some((o) => o.id === id) && state === 'returning');
    }
    expect(body.health.condition()).toBe('wreck');
    expect(returning).toBe(false);
    for (const { id } of out) {
      const officer = officers.snapshot().find((o) => o.id === id)!;
      expect(officer.state).not.toBe('returning');
      expect(ground(officer.position, feet)).toBeLessThan(OFFICER_PISTOL.range + 1);
    }
  });

  it('three hits from the Pistol knock one down, Ramming at once; down, they shoot no more and lie there', () => {
    const { run, along, officers, events } = setUp(() => 0.99);
    run(1, along(12), 1 / 60);
    const [first, second] = officers.snapshot();
    const blow = { damage: PISTOL_DAMAGE, push: { x: 0, y: 0, z: 3 } };
    const emitted: GameEvent[] = [];
    officers.damage(first!.id, blow, 1, (event) => emitted.push(event));
    officers.damage(first!.id, blow, 2, (event) => emitted.push(event));
    expect(PISTOL_DAMAGE * 2).toBeLessThan(PEDESTRIAN_HEALTH);
    expect(officers.snapshot().find(({ id }) => id === first!.id)!.state).toBe('reeling');
    officers.damage(first!.id, blow, 3, (event) => emitted.push(event));
    expect(emitted).toEqual([{ type: 'officer-knocked-down', tick: 3, officer: first!.id, push: blow.push }]);
    officers.damage(second!.id, { damage: Infinity, push: { x: 5, y: 0, z: 0 }, byVehicle: true }, 4, (event) => emitted.push(event));
    expect(emitted.at(-1)).toMatchObject({ type: 'officer-knocked-down', officer: second!.id });
    expect(officers.snapshot().find(({ id }) => id === second!.id)!.ragdoll).toBeDefined();
    run(2, along(12), 3);
    expect(officers.snapshot().filter(({ state }) => state === 'down').map(({ id }) => id)).toEqual([first!.id, second!.id]);
    expect(ofType(events, 'officer-shot').filter(({ officer }) => officer === first!.id || officer === second!.id)).toHaveLength(0);
  });

  it('knocked down, a Police Officer lets their Pistol fall to the ground where they stood, with 12 rounds in it; thrown by Ramming, where they were struck', () => {
    const { run, along, officers, dropped } = setUp(() => 0.99);
    run(1, along(12), 1 / 60);
    const [first, second] = officers.snapshot();
    expect(dropped).toEqual([]);
    officers.damage(first!.id, { damage: PEDESTRIAN_HEALTH, push: { x: 0, y: 0, z: 3 } }, 1, () => {});
    expect(dropped).toHaveLength(1);
    expect(dropped[0]).toMatchObject({ weapon: 'pistol', rounds: 12 });
    expect(ground(dropped[0]!.at, first!.position)).toBeLessThan(0.01);
    // On the road, its top at 0.
    expect(dropped[0]!.at.y).toBeCloseTo(0, 1);
    officers.damage(second!.id, { damage: Infinity, push: { x: 8, y: 0, z: 0 }, byVehicle: true }, 2, () => {});
    expect(dropped).toHaveLength(2);
    expect(ground(dropped[1]!.at, second!.position)).toBeLessThan(0.01);
    // Down already, nothing more falls from them.
    officers.damage(first!.id, { damage: PEDESTRIAN_HEALTH, push: { x: 0, y: 0, z: 3 } }, 3, () => {});
    expect(dropped).toHaveLength(2);
  });
});

/** The game in the City, the Player starting on Ocean Strip's road (with Armor at their feet, `armored`). */
async function onTheRoad(armored = false) {
  const at = { col: 25, row: 7 };
  const layout = buildCity(startingIn(coralBay, oceanStrip, at, armored ? [{ name: 'test-armor', kind: 'pickup', pickup: 'armor', at }] : []));
  const game = await createGame(layout);
  hold(game, NO_INPUT, 1);
  game.drainEvents();
  return { game, layout };
}

/** Runs the game on with `input` until `done` says so, for at most `seconds`; the events seen. */
function until(game: Game, seconds: number, done: (events: GameEvent[]) => boolean, input: InputFrame = NO_INPUT) {
  const seen: GameEvent[] = [];
  for (let t = 0; t < seconds && !done(seen); t += STEP_SECONDS) {
    game.step(input);
    seen.push(...game.drainEvents());
  }
  return seen;
}

describe('Police Officers in the game', () => {
  it('their bullets take Armor first; with none left, the sixth hit is Death, a Death like any other', async () => {
    const { game, layout } = await onTheRoad(true);
    expect(game.snapshot().player.armor).toBe(100);
    game.setWantedLevel(4);
    const seen = until(game, 90, (events) => events.some(({ type }) => type === 'player-died'));
    const bullets = ofType(seen, 'player-damaged').filter(({ cause }) => cause === 'bullet');
    // Armor took the first six hits whole, and part of the seventh (6 × 17 = 102 > 100).
    for (const hit of bullets.slice(0, 5)) expect(hit).toMatchObject({ amount: 0, absorbed: 17 });
    expect(bullets[5]).toMatchObject({ amount: 2, absorbed: 15 });
    // Then Health alone: 98 takes six more.
    const onHealth = bullets.slice(6);
    expect(onHealth).toHaveLength(6);
    expect(onHealth.slice(0, 5).every(({ amount }) => amount === 17)).toBe(true);
    expect(ofType(seen, 'player-died')).toEqual([expect.objectContaining({ cause: 'bullet' })]);
    expect(game.snapshot().player).toMatchObject({ dead: true, wantedLevel: 0 });
    const back = until(game, 4, (events) => events.some(({ type }) => type === 'respawn'));
    expect(back.find(({ type }) => type === 'respawn')).toMatchObject({ landmark: playerRespawn(layout, game.snapshot().player.position).name });
    expect(game.snapshot().player).toMatchObject({ dead: false, health: 100 });
  });

  it('their bullets never harm a Pedestrian: only the Player', async () => {
    const { game } = await onTheRoad();
    game.setWantedLevel(4);
    const seen = until(game, 60, (events) => events.some(({ type }) => type === 'player-died'));
    expect(ofType(seen, 'officer-shot').filter(({ hit }) => !hit).length).toBeGreaterThan(0);
    expect(game.snapshot().pedestrians.length).toBeGreaterThan(0);
    expect(ofType(seen, 'pedestrian-hit')).toHaveLength(0);
    expect(ofType(seen, 'pedestrian-knocked-down')).toHaveLength(0);
  });

  it('three of the Player’s Pistol shots knock one down: 5 Crime points a hit, 10 for knocking them down', async () => {
    const { game } = await onTheRoad();
    game.step({ ...NO_INPUT, selectWeapon: 'pistol' });
    game.setWantedLevel(4);
    until(game, 40, () => game.snapshot().officers.some(({ state }) => state === 'aiming'));
    const { player, officers } = game.snapshot();
    const target = officers.filter(({ state }) => state === 'aiming').sort((a, b) => ground(a.position, player.position) - ground(b.position, player.position))[0]!;
    const points = [player.crimePoints];
    const seen: GameEvent[] = [];
    for (let shot = 0; shot < 3; shot++) {
      // Aim at their chest, then fire.
      for (let i = 0; i < 3; i++) {
        const { player: now, look } = game.snapshot();
        const officer = game.snapshot().officers.find(({ id }) => id === target.id)!;
        const chest = { ...officer.position, y: officer.position.y + 1.2 };
        const dx = chest.x - now.aimFrom.x;
        const dz = chest.z - now.aimFrom.z;
        const yaw = Math.atan2(-dx, -dz);
        const pitch = Math.atan2(chest.y - now.aimFrom.y, Math.hypot(dx, dz));
        game.step({ ...NO_INPUT, aim: true, look: { yaw: yaw - look.yaw, pitch: pitch - look.pitch } });
      }
      game.step({ ...NO_INPUT, aim: true, attack: true });
      seen.push(...game.drainEvents());
      hold(game, { ...NO_INPUT, aim: true }, 0.2);
      seen.push(...game.drainEvents());
      points.push(game.snapshot().player.crimePoints);
    }
    const hits = ofType(seen, 'officer-hit').filter(({ officer }) => officer === target.id);
    expect(hits).toHaveLength(3);
    expect(ofType(seen, 'officer-knocked-down').map(({ officer }) => officer)).toEqual([target.id]);
    expect(game.snapshot().officers.find(({ id }) => id === target.id)?.state).toBe('down');
    expect(points.slice(1).map((now, i) => now - points[i]!)).toEqual([5, 5, 10]);
  });

  it('one knocked down by the Player lets their Pistol fall there: the Player walking into it takes its 12 rounds; unseen to, it lies a minute and is gone', async () => {
    const { game } = await onTheRoad();
    game.setWantedLevel(2);
    until(game, 40, () => game.snapshot().officers.some(({ state }) => state === 'aiming' || state === 'standing'));
    const [target] = game.snapshot().officers.filter(({ state }) => state !== 'down');
    const tick = game.snapshot().tick;
    // Struck down by a Blast at their feet (no Crime of the Player's: it is the same for any blow).
    game.blastAt(target!.position);
    const seen = until(game, 0.1, () => false);
    // Theirs: the Blast may knock down another beside them too.
    const fell = ofType(seen, 'weapon-dropped').find(({ at }) => ground(at, target!.position) < 0.5);
    expect(fell).toMatchObject({ weapon: 'pistol', rounds: 12 });
    const lying = game.snapshot().pickups.find(({ id }) => id === fell!.pickup);
    expect(lying).toMatchObject({ kind: 'pistol', available: true, dropped: { rounds: 12 } });
    expect(lying!.dropped!.secondsLeft).toBeLessThanOrEqual(DROPPED.seconds);
    expect(tick).toBeLessThan(game.snapshot().tick);

    const reserve = game.snapshot().player.firearms.pistol.reserve;
    game.setWantedLevel(0);
    game.placePlayer({ ...fell!.at, y: fell!.at.y + 0.1 });
    const taken = until(game, 0.5, (events) => events.some(({ type }) => type === 'pickup-taken'));
    expect(ofType(taken, 'pickup-taken')).toMatchObject([{ pickup: fell!.pickup, kind: 'pistol' }]);
    expect(game.snapshot().player.firearms.pistol.reserve).toBe(reserve + 12);
    expect(game.snapshot().pickups.some(({ id }) => id === fell!.pickup)).toBe(false);
  });
});

describe('Dropped Weapons', () => {
  it('one lies a minute where it fell and is gone for good; no more than 12 lie at once, the oldest going first', async () => {
    const layout = flatLayout({ size: 60 });
    const pickups = createPickups(layout);
    const events: GameEvent[] = [];
    const give = () => true;
    pickups.drop('rifle', { x: 5, y: 0, z: 5 }, 30, 1, (event) => events.push(event));
    expect(events).toEqual([{ type: 'weapon-dropped', tick: 1, pickup: 'dropped-1', weapon: 'rifle', at: { x: 5, y: 0, z: 5 }, rounds: 30 }]);
    for (let t = 0; t < DROPPED.seconds - 1; t += STEP_SECONDS) pickups.step(2, undefined, give, () => {});
    expect(pickups.snapshot().map(({ id }) => id)).toEqual(['dropped-1']);
    for (let t = 0; t < 1.1; t += STEP_SECONDS) pickups.step(3, undefined, give, () => {});
    expect(pickups.snapshot()).toEqual([]);
    for (let i = 0; i < DROPPED.most + 2; i++) pickups.drop('pistol', { x: i, y: 0, z: 0 }, 12, 4, () => {});
    expect(pickups.snapshot().map(({ id }) => id)).toEqual(Array.from({ length: DROPPED.most }, (_, i) => `dropped-${i + 4}`));
  });

  it('the Player walking into one takes what it has; one that would give them nothing stays where it is', async () => {
    const pickups = createPickups(flatLayout({ size: 60 }));
    const given: [string, number][] = [];
    const taken: GameEvent[] = [];
    pickups.drop('rifle', { x: 5, y: 0, z: 5 }, 30, 1, () => {});
    pickups.step(2, { x: 5.3, y: 0, z: 5 }, () => false, (event) => taken.push(event));
    expect(taken).toEqual([]);
    expect(pickups.snapshot()).toHaveLength(1);
    pickups.step(3, { x: 5.3, y: 0, z: 5 }, (kind, rounds) => given.push([kind, rounds]) > 0, (event) => taken.push(event));
    expect(given).toEqual([['rifle', 30]]);
    expect(taken).toEqual([{ type: 'pickup-taken', tick: 3, pickup: 'dropped-1', kind: 'rifle' }]);
    expect(pickups.snapshot()).toEqual([]);
  });
});
