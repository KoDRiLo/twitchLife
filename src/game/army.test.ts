import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { BLAST, blastDamage } from './blast';
import { coralBay } from './coralBay';
import { buildCity, type GroundPoint } from './district';
import { buildWorld, createGame, NO_INPUT, type GameEvent } from './game';
import type { Vec3 } from './geometry';
import { STEP_SECONDS, type Firearm, type Look } from './model';
import { createOfficers, SOLDIER_RIFLE, SOLDIERS, soldierAccuracy, SWAT_PISTOL } from './officers';
import type { Onlooker } from './pedestrians';
import { PISTOL_DAMAGE } from './firearms';
import { ARMY_TRUCK, createPolice, TANK, type Quarry } from './police';
import { nearestLane, pointAlong, type RoadGraph } from './roads';
import { createTankGuns, TANK_GUN } from './tankGun';
import { flatLayout, hold } from './testing';
import { createVehicleBody } from './vehicle';
import { VEHICLE_TYPES } from './vehicleTypes';

const city = buildCity(coralBay);
const ground = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z);
const STEPS_PER_SECOND = Math.round(1 / STEP_SECONDS);
/** Somewhere in the middle of the City, roads all round (a building there: the road nearest it, for the Player). */
const MIDTOWN = { x: 63, z: -170 };

beforeAll(() => RAPIER.init());

/** The longest straight road lane. */
const longest = (graph: RoadGraph) =>
  graph.lanes.filter((lane) => lane.junction === undefined).reduce((best, lane) => (lane.length > best.length ? lane : best));

/** The look from `from` towards `to`. */
const lookAt = (from: GroundPoint, to: GroundPoint): Look => ({ yaw: Math.atan2(-(to.x - from.x), -(to.z - from.z)), pitch: 0 });

const ofType = <T extends GameEvent['type']>(events: GameEvent[], type: T) =>
  events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

/**
 * A world of the City with the police (the army with them) in it, their officers and the Tanks' guns, and a way to run it
 * on, the Player on foot at `quarry` (as `onlooker` sees), the Pursuit hunting them (or, `held`, standing where it is,
 * braked): what they did, the Damage their shots did, and where the Tanks' shells burst.
 */
function setUp(random?: () => number) {
  const world = buildWorld(city);
  const police = createPolice(world, city);
  /** The Firearms that fell from those knocked down. */
  const dropped: { weapon: Firearm; at: Vec3; rounds: number }[] = [];
  const officers = createOfficers(world, { ...(random && { random }), disarmed: (weapon, at, rounds) => dropped.push({ weapon, at, rounds }) });
  const guns = createTankGuns(world);
  const events: GameEvent[] = [];
  const hurts: { tick: number; damage: number }[] = [];
  const bursts: { tick: number; at: Vec3 }[] = [];
  let tick = 0;
  const run = (level: number, quarry: Quarry, onlooker: Onlooker, seconds: number, each?: () => boolean | void, held = false) => {
    for (let i = 0; i < seconds * STEPS_PER_SECOND; i++) {
      tick++;
      if (held) for (const body of police.bodies()) body.step({ throttle: 0, steer: 0, handbrake: true });
      else police.step(level, quarry, onlooker, { vehicles: [], people: [] }, officers.waiting, officers.spent);
      const chest = { ...quarry.position, y: quarry.position.y + 1.3 };
      const emit = (event: GameEvent) => events.push(event);
      officers.step(level, { ...quarry, chest, fast: false }, onlooker, police.cars(), [], (damage) => hurts.push({ tick, damage }), tick, emit);
      guns.step(police.tanks(), { chest }, (at) => bursts.push({ tick, at }), tick, emit);
      world.step();
      if (each?.()) return;
    }
  };
  const trucks = () => police.snapshot().filter(({ kind }) => kind === 'army-truck');
  const tanks = () => police.snapshot().filter(({ kind }) => kind === 'tank');
  const soldiers = () => officers.snapshot().filter(({ force }) => force === 'army');
  return { world, police, officers, run, events, hurts, bursts, trucks, tanks, soldiers, dropped, now: () => tick };
}

const onlookerAt = (feet: GroundPoint, look: Look = { yaw: 0, pitch: 0 }): Onlooker => ({ feet: { x: feet.x, y: 0.2, z: feet.z }, look });

/** The Player on foot on the road in the middle of the City, the police coming for them. */
function inMidtown() {
  const up = setUp();
  const onlooker = onlookerAt(nearestLane(up.police.graph, MIDTOWN)!.point);
  const quarry: Quarry = { position: onlooker.feet };
  return { ...up, onlooker, quarry };
}

/** A Vehicle of the Pursuit of `kind` standing on the City's longest straight road, 20 m along it; a point `metres` on from it. */
function onTheRoad(kind: 'army-truck' | 'tank', random?: () => number) {
  const up = setUp(random);
  const lane = longest(up.police.graph);
  up.police.place(lane.id, 20, 0, kind);
  // The world's queries know of its solids once it has stepped.
  up.world.step();
  const [vehicle] = up.police.bodies();
  /** A point on the road `metres` along the lane from it. */
  const along = (metres: number): Vec3 => ({ ...pointAlong(lane, 20 + metres).point, y: 0.2 });
  /** Runs it on, the Pursuit held where it stands, the Player standing at `feet` looking at it. */
  const stand = (level: number, feet: Vec3, seconds: number) =>
    up.run(level, { position: feet }, { feet, look: lookAt(feet, vehicle!.position()) }, seconds, undefined, true);
  return { ...up, lane, vehicle: vehicle!, along, stand };
}

describe('The army', () => {
  it('from five stars an army truck comes, lets out four Soldiers, and a Tank from 120 to 150 m off; neither at four', () => {
    const five = inMidtown();
    let tankFirstAt: number | undefined;
    five.run(5, five.quarry, five.onlooker, 120, () => {
      const [tank] = five.tanks();
      if (tank && tankFirstAt === undefined) tankFirstAt = ground(tank.position, five.onlooker.feet);
      return five.soldiers().length === SOLDIERS.perTruck;
    });
    expect(five.soldiers()).toHaveLength(SOLDIERS.perTruck);
    expect(five.trucks()).toHaveLength(ARMY_TRUCK.trucks);
    expect(five.tanks()).toHaveLength(TANK.tanks);
    expect(tankFirstAt).toBeGreaterThanOrEqual(TANK.nearest);
    expect(tankFirstAt).toBeLessThanOrEqual(TANK.radius);
    // The army's have no Beacons; no one gets out of the Tank.
    expect([...five.trucks(), ...five.tanks()].every(({ beacons }) => !beacons)).toBe(true);
    expect(five.police.cars().some(({ id }) => id === five.tanks()[0]!.id)).toBe(false);

    const four = inMidtown();
    let seen = false;
    four.run(4, four.quarry, four.onlooker, 60, () => {
      seen ||= four.trucks().length > 0 || four.tanks().length > 0 || four.soldiers().length > 0;
    });
    expect(seen).toBe(false);
  });

  it('a Tank drives no faster than 15 m/s', () => {
    const up = inMidtown();
    let fastest = 0;
    up.run(5, up.quarry, up.onlooker, 30, () => {
      for (const { speed } of up.tanks()) fastest = Math.max(fastest, Math.abs(speed));
    });
    expect(up.tanks()).toHaveLength(1);
    expect(fastest).toBeGreaterThan(5);
    expect(fastest).toBeLessThanOrEqual(TANK.speed + 0.5);
  });

  it('a Soldier’s rounds hit as often as the SWAT’s shots near, 40 in 100 at 50 m, and each takes 17', () => {
    expect(soldierAccuracy(10, false)).toBeCloseTo(SWAT_PISTOL.near);
    expect(soldierAccuracy(50, false)).toBeCloseTo(0.4);
    expect(soldierAccuracy(10, true)).toBeCloseTo(0.45);
    expect(SOLDIER_RIFLE.damage).toBe(17);
    expect(PISTOL_DAMAGE * SOLDIERS.armour).toBe(17);
  });

  it('seeing the Player 10 m off, each Soldier fires a burst of three rounds every 1.5 s, each hit taking 17', () => {
    const { stand, along, events, hurts, soldiers } = onTheRoad('army-truck', () => 0);
    // Behind the truck, where they get out of it: nothing between them and the Player.
    stand(5, along(-17), 8);
    expect(soldiers()).toHaveLength(SOLDIERS.perTruck);
    const shots = ofType(events, 'officer-shot');
    expect(shots.every(({ hit }) => hit)).toBe(true);
    expect(hurts).toHaveLength(shots.length);
    expect(hurts.every(({ damage }) => damage === 17)).toBe(true);
    const shooters = [...new Set(shots.map(({ officer }) => officer))];
    expect(shooters.length).toBeGreaterThanOrEqual(2);
    for (const officer of shooters) {
      const ticks = shots.filter((shot) => shot.officer === officer).map(({ tick }) => tick);
      // Bursts: rounds `gap` apart, bursts `every` apart.
      const bursts: number[][] = [];
      for (const tick of ticks) {
        const last = bursts.at(-1);
        if (last && (tick - last.at(-1)!) * STEP_SECONDS < SOLDIER_RIFLE.every / 2) last.push(tick);
        else bursts.push([tick]);
      }
      expect(bursts.length).toBeGreaterThanOrEqual(3);
      // The last may be cut short by the end of the run.
      for (const burst of bursts.slice(0, -1)) expect(burst).toHaveLength(SOLDIER_RIFLE.burst);
      for (const burst of bursts) {
        const gaps = burst.slice(1).map((tick, i) => (tick - burst[i]!) * STEP_SECONDS);
        for (const gap of gaps) expect(gap).toBeCloseTo(SOLDIER_RIFLE.gap, 1);
      }
      const starts = bursts.map(([first]) => first!);
      for (let i = 1; i < starts.length; i++) expect((starts[i]! - starts[i - 1]!) * STEP_SECONDS).toBeCloseTo(SOLDIER_RIFLE.every, 1);
    }
  });

  it('a shot from the Player’s Pistol takes 17 from a Soldier: five knock them down; Ramming knocks one down at once', () => {
    const up = onTheRoad('army-truck');
    up.stand(5, up.along(-17), 0.2);
    const [first, second] = up.soldiers();
    const shoot = (id: number) => up.officers.damage(id, { damage: PISTOL_DAMAGE, push: { x: 0, y: 0, z: 0 } }, up.now(), (event) => up.events.push(event));
    const down = (id: number) => ofType(up.events, 'officer-knocked-down').some(({ officer }) => officer === id);
    for (let i = 0; i < 4; i++) shoot(first!.id);
    expect(down(first!.id)).toBe(false);
    shoot(first!.id);
    expect(down(first!.id)).toBe(true);
    const position = up.vehicle.position();
    up.officers.damage(second!.id, { damage: Infinity, push: { x: 6, y: 0, z: 0 }, byVehicle: true, from: position }, up.now(), (event) => up.events.push(event));
    expect(down(second!.id)).toBe(true);
  });

  it('a Soldier knocked down lets their Rifle fall where they stood, with 30 rounds in it', () => {
    const up = onTheRoad('army-truck');
    up.stand(5, up.along(-17), 0.2);
    const [soldier] = up.soldiers();
    up.officers.damage(soldier!.id, { damage: Infinity, push: { x: 0, y: 0, z: 0 } }, up.now(), () => {});
    expect(up.dropped).toHaveLength(1);
    expect(up.dropped[0]).toMatchObject({ weapon: 'rifle', rounds: 30 });
    expect(ground(up.dropped[0]!.at, soldier!.position)).toBeLessThan(0.01);
  });

  it('once all four Soldiers are knocked down their truck drives off for good, and the next comes 30 s after, none sooner', () => {
    const up = inMidtown();
    up.run(5, up.quarry, up.onlooker, 120, () => up.soldiers().length === SOLDIERS.perTruck);
    expect(up.soldiers()).toHaveLength(SOLDIERS.perTruck);
    const [first] = up.trucks();
    for (const { id } of up.soldiers()) up.officers.damage(id, { damage: Infinity, push: { x: 0, y: 0, z: 0 } }, up.now(), (event) => up.events.push(event));
    const downAt = up.now();
    let next: number | undefined;
    let firstBack = false;
    up.run(5, up.quarry, up.onlooker, ARMY_TRUCK.again + 20, () => {
      const trucks = up.trucks();
      if (trucks.find(({ id }) => id === first!.id && !up.police.cars().find((car) => car.id === id)?.leaving)) firstBack = true;
      if (trucks.some(({ id }) => id !== first!.id)) next = up.now();
      return next !== undefined;
    });
    expect(firstBack).toBe(false);
    expect(next).toBeDefined();
    const after = (next! - downAt) * STEP_SECONDS;
    expect(after).toBeGreaterThanOrEqual(ARMY_TRUCK.again);
    expect(after).toBeLessThan(ARMY_TRUCK.again + 5);
  });

  it('a Tank seeing the Player 100 m off turns its turret to them and fires once every 6 s; its shell bursts at the first thing it touches', () => {
    // The Player 100 m north of the Tank, which faces east; a car standing broadside in the way, 50 m on.
    const range = gunRange(Math.PI / 2, { x: 0, y: 0, z: -50 });
    range.run({ x: 0, y: 0, z: -100 }, 20);
    expect(range.guns.turret(1)).toBeCloseTo(-Math.PI / 2, 1);
    const fired = ofType(range.events, 'tank-fired');
    expect(fired.length).toBeGreaterThanOrEqual(3);
    const gaps = fired.slice(1).map(({ tick }, i) => (tick - fired[i]!.tick) * STEP_SECONDS);
    for (const gap of gaps) expect(gap).toBeCloseTo(TANK_GUN.every, 1);
    // Each shell burst against the car in its way, about 50 m on at 80 m/s.
    expect(range.bursts).toHaveLength(fired.length);
    for (const { at, tick } of range.bursts) {
      expect(range.car!.distanceTo(at)).toBeLessThan(0.5);
      const shot = fired.filter((one) => one.tick <= tick).at(-1)!;
      expect((tick - shot.tick) * STEP_SECONDS).toBeCloseTo(ground(shot.from, at) / TANK_GUN.speed, 1);
    }
    expect(range.guns.shells()).toEqual([]);
  });

  it('with nothing in the way its shell bursts where the Player was; it never fires at a Player 120 m off or further', () => {
    const range = gunRange(0);
    range.run({ x: 0, y: 0, z: -100 }, 3);
    const [shot] = ofType(range.events, 'tank-fired');
    expect(shot).toBeDefined();
    expect(range.bursts.length).toBeGreaterThan(0);
    const { at } = range.bursts[0]!;
    expect(ground(at, { x: 0, z: -100 })).toBeLessThan(0.5);
    // Their chest, where it was fired at.
    expect(at.y).toBeCloseTo(1.3, 1);

    const far = gunRange(0);
    far.run({ x: 0, y: 0, z: -(TANK_GUN.range + 1) }, 10);
    expect(ofType(far.events, 'tank-fired')).toEqual([]);
  });
});

/**
 * A Tank standing braked on flat ground at the middle, its nose `heading` (0: north), its gun ready, and maybe a car
 * standing broadside at `car`; a way to run it on, the Player standing at `player`: what it did, and where its shells burst.
 */
function gunRange(heading: number, carAt?: Vec3) {
  const world = buildWorld(flatLayout({ size: 400, start: { x: 0, y: 0, z: 150 } }));
  const tank = createVehicleBody(world, VEHICLE_TYPES.tank, { x: 0, y: 0, z: 0 }, heading);
  const car = carAt && createVehicleBody(world, VEHICLE_TYPES.police, carAt, Math.PI / 2);
  const guns = createTankGuns(world);
  const events: GameEvent[] = [];
  const bursts: { tick: number; at: Vec3 }[] = [];
  let tick = 0;
  const run = (player: Vec3, seconds: number) => {
    for (let i = 0; i < seconds * STEPS_PER_SECOND; i++) {
      tick++;
      for (const body of car ? [tank, car] : [tank]) body.step({ throttle: 0, steer: 0, handbrake: true });
      const target = { chest: { ...player, y: player.y + 1.3 } };
      guns.step([{ id: 1, body: tank, leaving: false }], target, (at) => bursts.push({ tick, at }), tick, (event) => events.push(event));
      world.step();
    }
  };
  return { world, tank, car, guns, events, bursts, run };
}

/** A flat ground, the Player at its middle wearing Armor (taken from a Pickup there), a Vehicle parked 20 m south. */
async function wearingArmor() {
  const game = await createGame(
    flatLayout({
      size: 120,
      start: { x: 0, y: 1, z: 0 },
      solids: [{ center: { x: 0, y: 0.5, z: 0 }, halfExtents: { x: 4, y: 0.5, z: 2 } }],
      pickups: [{ at: { x: 0, y: 1, z: 0 }, pickup: 'armor' }],
      parking: { x: 0, y: 0, z: 20 },
    }),
  );
  hold(game, NO_INPUT, 0.5);
  return game;
}

describe('A Tank', () => {
  it('the Player’s bullets and Ramming do nothing to it: no one is hit, no Crime done, and rammed flat out it hardly moves', async () => {
    // The Player beside the sports car, a Tank parked broadside 40 m north of it.
    const game = await createGame(
      flatLayout({ size: 400, start: { x: -3, y: 0, z: 0 }, parking: { x: 0, y: 0, z: 0 }, vehicles: [{ at: { x: 0, y: 0, z: -40 }, vehicle: 'tank', heading: Math.PI / 2 }] }),
    );
    hold(game, NO_INPUT, 1);
    const tankOf = () => game.snapshot().vehicles.find(({ kind }) => kind === 'tank')!;
    const before = tankOf().position;
    // Five Pistol shots at its hull.
    game.step({ ...NO_INPUT, selectWeapon: 'pistol' });
    for (let shot = 0; shot < 5; shot++) {
      for (let i = 0; i < 3; i++) {
        const { player, look } = game.snapshot();
        const from = player.aimFrom;
        const dx = before.x - from.x;
        const dz = before.z - from.z;
        const pitch = Math.atan2(before.y - from.y, Math.hypot(dx, dz));
        game.step({ ...NO_INPUT, aim: true, look: { yaw: Math.atan2(-dx, -dz) - look.yaw, pitch: pitch - look.pitch } });
      }
      game.step({ ...NO_INPUT, aim: true, attack: true });
      hold(game, { ...NO_INPUT, aim: true }, 0.6);
    }
    const shots = ofType(game.drainEvents(), 'shot');
    expect(shots).toHaveLength(5);
    for (const shot of shots) {
      expect(shot.impact).toBeDefined();
      expect(shot).not.toHaveProperty('officer');
      expect(shot).not.toHaveProperty('pedestrian');
      expect(shot).not.toHaveProperty('target');
    }
    expect(game.snapshot().player).toMatchObject({ crimePoints: 0, wantedLevel: 0 });
    expect(ground(tankOf().position, before)).toBeLessThan(0.05);

    // Into the sports car, and flat out into it.
    game.step({ ...NO_INPUT, selectWeapon: 'fists' });
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1.5);
    expect(game.snapshot().player.mode).toBe('in-vehicle');
    let fastest = 0;
    for (let t = 0; t < 6; t += STEP_SECONDS) {
      fastest = Math.max(fastest, game.snapshot().vehicles.find(({ kind }) => kind !== 'tank')!.speed);
      game.step({ ...NO_INPUT, move: { x: 0, z: 1 } });
    }
    expect(fastest).toBeGreaterThan(15);
    expect(ground(tankOf().position, before)).toBeLessThan(0.5);
    expect(tankOf().flipped).toBe(false);
  });
});

describe('A Blast', () => {
  it('takes 80 from the Player at its middle, 40 half its 7 m off, none 7 m off or further', () => {
    expect(BLAST.radius).toBe(7);
    expect(blastDamage(0)).toBe(80);
    expect(blastDamage(3.5)).toBe(40);
    expect(blastDamage(7)).toBe(0);
    expect(blastDamage(9)).toBe(0);
  });

  it('3.5 m from the Player it takes about 40, from their Armor first; 7 m off it takes nothing', async () => {
    const game = await wearingArmor();
    expect(game.snapshot().player).toMatchObject({ armor: 100, health: 100 });
    game.drainEvents();
    const feet = game.snapshot().player.position;
    game.blastAt({ x: feet.x + 3.5, y: feet.y + 1, z: feet.z });
    game.step(NO_INPUT);
    expect(game.snapshot().player.armor).toBeCloseTo(60, 0);
    expect(game.snapshot().player.health).toBe(100);
    const events = game.drainEvents();
    expect(ofType(events, 'blast')).toMatchObject([{ radius: BLAST.radius }]);
    expect(ofType(events, 'player-damaged')).toMatchObject([{ cause: 'blast' }]);

    game.blastAt({ x: feet.x - 7, y: feet.y + 1, z: feet.z });
    game.step(NO_INPUT);
    expect(game.snapshot().player.armor).toBeCloseTo(60, 0);
    expect(ofType(game.drainEvents(), 'player-damaged')).toEqual([]);
  });

  it('shoves a Vehicle near it away from it', async () => {
    const game = await wearingArmor();
    const [before] = game.snapshot().vehicles;
    game.blastAt({ x: before!.position.x, y: 0.3, z: before!.position.z - 3 });
    hold(game, NO_INPUT, 0.5);
    const [after] = game.snapshot().vehicles;
    expect(after!.position.z - before!.position.z).toBeGreaterThan(1);
  });

  it('knocks down the Pedestrians near it, which is no Crime: the Wanted Level stays as it was', async () => {
    const game = await createGame(city);
    // Long enough for Pedestrians to come about the Player.
    hold(game, NO_INPUT, 3);
    const { player, pedestrians } = game.snapshot();
    const near = pedestrians.filter(({ state }) => state !== 'down').sort((a, b) => ground(a.position, player.position) - ground(b.position, player.position));
    expect(near.length).toBeGreaterThan(0);
    const [someone] = near;
    game.drainEvents();
    game.blastAt({ x: someone!.position.x + 1, y: someone!.position.y + 0.5, z: someone!.position.z });
    game.step(NO_INPUT);
    const events = game.drainEvents();
    expect(ofType(events, 'pedestrian-knocked-down').map(({ pedestrian }) => pedestrian)).toContain(someone!.id);
    expect(game.snapshot().player).toMatchObject({ crimePoints: 0, wantedLevel: 0 });
  });
});
