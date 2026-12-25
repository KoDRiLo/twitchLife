import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity } from './district';
import { oceanStrip } from './districts/oceanStrip';
import { BLAST, blastDamage, createGame, NO_INPUT, STEP_SECONDS, VEHICLE_HEALTH, type Game, type GameEvent, type InputFrame, type VehicleKind } from './game';
import type { Vec3 } from './geometry';
import { driving, flatLayout, hold, startingIn } from './testing';

const step = (game: Game, input: Partial<InputFrame> = {}) => game.step({ ...NO_INPUT, ...input });

/** Turns the look so the crosshair sits on `point`, aiming (the aim starts over the Player's shoulder). */
function aimAt(game: Game, point: Vec3) {
  for (let i = 0; i < 3; i++) {
    const { player, look } = game.snapshot();
    const from = player.aimFrom;
    const dx = point.x - from.x;
    const dz = point.z - from.z;
    const yaw = Math.atan2(-dx, -dz);
    const pitch = Math.atan2(point.y - from.y, Math.hypot(dx, dz));
    step(game, { aim: true, look: { yaw: yaw - look.yaw, pitch: pitch - look.pitch } });
  }
}

/** Pulls the trigger, aiming, until a shot is fired (waiting out a Reload); the events meanwhile. */
function shootOnce(game: Game) {
  const events: GameEvent[] = [];
  for (let tries = 0; tries < 200; tries++) {
    step(game, { aim: true, attack: true });
    const now = game.drainEvents();
    events.push(...now);
    step(game, { aim: true });
    events.push(...game.drainEvents());
    if (now.some(({ type }) => type === 'shot')) return events;
  }
  throw new Error('no shot');
}

const typesOf = (events: GameEvent[]) => events.map(({ type }) => type);
const ofType = <T extends GameEvent['type']>(events: GameEvent[], type: T) =>
  events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

/** Steps on with no input for up to `seconds`, or until `until` (the events so far) says so; all the events meanwhile. */
function waitFor(game: Game, seconds: number, until: (events: GameEvent[]) => boolean = () => false) {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds && !until(events); t += STEP_SECONDS) {
    game.step(NO_INPUT);
    events.push(...game.drainEvents());
  }
  return events;
}

/**
 * Flat ground, the Player at the origin with the Pistol in hand (and what lies at their feet: `given`), and a Vehicle of
 * `kind` parked `ahead` metres north of them, side on; the sports car of every test ground far off.
 */
async function range(kind: VehicleKind, ahead = 12, given: { pickup: 'pistol' | 'smg' | 'shotgun' | 'armor'; count?: number }[] = []) {
  const game = await createGame(
    flatLayout({
      size: 160,
      parking: { x: 70, y: 0, z: 70 },
      vehicles: [{ at: { x: 0, y: 0, z: -ahead }, vehicle: kind, heading: Math.PI / 2 }],
      pickups: given.flatMap(({ pickup, count = 1 }) => Array.from({ length: count }, () => ({ at: { x: 0, y: 0, z: 0 }, pickup }))),
    }),
  );
  hold(game, NO_INPUT, 0.5);
  step(game, { selectWeapon: 'pistol' });
  game.drainEvents();
  return game;
}

/** The Vehicle parked ahead in `range` (the sports car is the first). */
const target = (game: Game) => game.snapshot().vehicles[1]!;
const middleOf = (game: Game) => target(game).position;

describe('Wearing a Vehicle down with bullets', () => {
  it('24 Pistol shots set a parked car Burning: white smoke from the 12th (half its Health gone), black from the 18th; then it blows up, a Blast at its middle, and is a Wreck', async () => {
    const game = await range('sedan');
    aimAt(game, middleOf(game));
    const conditions: string[] = [];
    let events: GameEvent[] = [];
    for (let shot = 1; shot <= 24; shot++) {
      events = shootOnce(game);
      conditions.push(target(game).condition);
    }
    expect(conditions.indexOf('smoking') + 1).toBe(12);
    expect(conditions.indexOf('smoking-black') + 1).toBe(18);
    expect(conditions.indexOf('burning') + 1).toBe(24);
    const shots = ofType(events, 'shot');
    expect(shots.at(-1)).toMatchObject({ vehicle: true });
    expect(ofType(events, 'vehicle-caught-fire')).toEqual([expect.objectContaining({ kind: 'sedan' })]);

    const middle = middleOf(game);
    const after = waitFor(game, VEHICLE_HEALTH.burning + 1, (seen) => seen.some(({ type }) => type === 'blast'));
    expect(typesOf(after).filter((type) => type === 'vehicle-blown-up' || type === 'blast')).toEqual(['vehicle-blown-up', 'blast']);
    const blast = ofType(after, 'blast')[0]!;
    expect(Math.hypot(blast.at.x - middle.x, blast.at.z - middle.z)).toBeLessThan(0.5);
    expect(blast.radius).toBe(BLAST.radius * BLAST.vehicle);
    expect(target(game).condition).toBe('wreck');
    // 12 m off, out of its reach.
    expect(game.snapshot().player.health).toBe(100);
  });

  it('a van takes twice as many: 48 Pistol shots', async () => {
    const game = await range('van', 12, [{ pickup: 'pistol' }]);
    expect(game.snapshot().player.firearms.pistol.magazine + game.snapshot().player.firearms.pistol.reserve).toBe(48);
    aimAt(game, middleOf(game));
    let shots = 0;
    while (target(game).condition !== 'burning' && shots < 60) {
      shootOnce(game);
      shots++;
    }
    expect(shots).toBe(48);
  });

  it("an SMG's magazine, or three Shotgun shells at hand, set a car Burning", async () => {
    const smg = await range('sedan', 12, [{ pickup: 'smg' }]);
    step(smg, { selectWeapon: 'smg' });
    aimAt(smg, middleOf(smg));
    let rounds = 0;
    while (target(smg).condition !== 'burning' && rounds < 40) {
      shootOnce(smg);
      rounds++;
    }
    expect(rounds).toBe(30);

    const shotgun = await range('sedan', 4, [{ pickup: 'shotgun' }]);
    step(shotgun, { selectWeapon: 'shotgun' });
    aimAt(shotgun, middleOf(shotgun));
    let shells = 0;
    while (target(shotgun).condition !== 'burning' && shells < 6) {
      shootOnce(shotgun);
      shells++;
    }
    expect(shells).toBe(3);
  });
});

describe('Wearing a Vehicle down in crashes', () => {
  /** The Player at the wheel of a sedan parked at the origin facing north, a wall across the way `wall` metres ahead. */
  async function atTheWheel(wall: number) {
    const game = await createGame(
      flatLayout({
        size: 2 * wall + 100,
        start: { x: -3, y: 0, z: 0 },
        parking: { x: 150, y: 0, z: 150 },
        vehicles: [{ at: { x: 0, y: 0, z: 0 }, vehicle: 'sedan' }],
        solids: [{ center: { x: 0, y: 2, z: -wall - 0.5 }, halfExtents: { x: 30, y: 2, z: 0.5 } }],
      }),
    );
    hold(game, NO_INPUT, 1);
    step(game, { interact: true });
    hold(game, NO_INPUT, 1.5);
    expect(game.snapshot().player.mode).toBe('in-vehicle');
    return game;
  }
  const sedan = (game: Game) => game.snapshot().vehicles[1]!;

  it('a crash into a wall flat out takes about a third of a car’s Health', async () => {
    const game = await atTheWheel(400);
    let fastest = 0;
    for (let t = 0; t < 20 && sedan(game).health === 1; t += STEP_SECONDS) {
      fastest = Math.max(fastest, sedan(game).speed);
      game.step(driving);
    }
    // As fast as a sedan goes.
    expect(fastest).toBeGreaterThan(32);
    hold(game, NO_INPUT, 1);
    const lost = 1 - sedan(game).health;
    expect(lost).toBeGreaterThan(0.28);
    expect(lost).toBeLessThan(0.4);
  });

  it('a bump into a wall at 20 m/s or less does it no harm', async () => {
    const game = await atTheWheel(60);
    for (let t = 0; t < 8; t += STEP_SECONDS) game.step({ ...driving, move: { x: 0, z: sedan(game).speed < 18 ? 1 : 0 } });
    expect(sedan(game).position.z).toBeGreaterThan(-60);
    expect(sedan(game).health).toBe(1);
  });
});

describe('A Blast and the Vehicles about it', () => {
  it('sets one within 4 m of it Burning at once; wears one further off down the less the further, none past 7 m; never the Tank', async () => {
    const game = await createGame(
      flatLayout({
        size: 160,
        parking: { x: 70, y: 0, z: 70 },
        vehicles: [
          // Side on to the Blast at the origin, their near sides 2 m, 5.5 m and 8 m off it.
          { at: { x: 0, y: 0, z: -2 - 1 }, vehicle: 'sedan', heading: Math.PI / 2 },
          { at: { x: 5.5 + 1, y: 0, z: 0 }, vehicle: 'sedan' },
          { at: { x: 0, y: 0, z: 8 + 1 }, vehicle: 'sedan', heading: Math.PI / 2 },
          { at: { x: -6, y: 0, z: 0 }, vehicle: 'tank' },
        ],
        start: { x: 40, y: 0, z: 40 },
      }),
    );
    hold(game, NO_INPUT, 1);
    game.blastAt({ x: 0, y: 0.3, z: 0 });
    step(game);
    const [, near, further, far, tank] = game.snapshot().vehicles;
    expect(near!.condition).toBe('burning');
    expect(1 - further!.health).toBeGreaterThan(0.1);
    expect(1 - further!.health).toBeLessThan(0.4);
    expect(far!.health).toBe(1);
    expect(tank).toMatchObject({ condition: 'whole', health: 1 });
  });

  it('a Vehicle blowing up sets the one parked beside it Burning, which blows up in turn', async () => {
    const game = await createGame(
      flatLayout({
        size: 160,
        parking: { x: 70, y: 0, z: 70 },
        vehicles: [
          { at: { x: 0, y: 0, z: -20 }, vehicle: 'sedan' },
          { at: { x: 3, y: 0, z: -20 }, vehicle: 'sedan' },
        ],
      }),
    );
    hold(game, NO_INPUT, 0.5);
    game.drainEvents();
    expect(game.wearVehicle({ x: 0, y: 0.5, z: -20 }, Infinity)).toBe('sedan');
    const events = waitFor(game, 2 * VEHICLE_HEALTH.burning + 1);
    const told = events.flatMap((event) => (event.type === 'vehicle-caught-fire' || event.type === 'vehicle-blown-up' ? [event] : []));
    expect(typesOf(told)).toEqual(['vehicle-caught-fire', 'vehicle-blown-up', 'vehicle-caught-fire', 'vehicle-blown-up']);
    // The first where it was parked; the second shoved off by its Blast, but no further than a few metres.
    expect(told.map(({ at }) => Math.round(at.x))).toEqual([0, 0, 3, expect.any(Number)]);
    expect(told[3]!.at.x).toBeGreaterThan(3);
    expect(told[3]!.at.x).toBeLessThan(12);
    expect(game.snapshot().vehicles.slice(1).map(({ condition }) => condition)).toEqual(['wreck', 'wreck']);
  });
});

describe('The Player and a Burning Vehicle', () => {
  /** The Player at the wheel of a sedan parked at the origin, with Armor (taken from a Pickup where they start). */
  async function inTheCar() {
    const game = await createGame(
      flatLayout({
        size: 200,
        start: { x: -3, y: 0, z: 0 },
        parking: { x: 90, y: 0, z: 90 },
        vehicles: [{ at: { x: 0, y: 0, z: 0 }, vehicle: 'sedan' }],
        pickups: [{ at: { x: -3, y: 0, z: 0 }, pickup: 'armor' }],
      }),
    );
    hold(game, NO_INPUT, 1);
    step(game, { interact: true });
    hold(game, NO_INPUT, 1.5);
    expect(game.snapshot().player).toMatchObject({ mode: 'in-vehicle', armor: 100 });
    game.drainEvents();
    return game;
  }

  it('can still be driven; still in it when it blows up, the Player dies, whatever their Health and Armor', async () => {
    const game = await inTheCar();
    game.wearVehicle({ x: 0, y: 0.5, z: 0 }, Infinity);
    hold(game, driving, 2);
    expect(game.snapshot().vehicles[1]).toMatchObject({ condition: 'burning' });
    expect(game.snapshot().vehicles[1]!.speed).toBeGreaterThan(5);
    const events = waitFor(game, VEHICLE_HEALTH.burning, (seen) => seen.some(({ type }) => type === 'player-died'));
    expect(ofType(events, 'player-died')).toEqual([expect.objectContaining({ cause: 'blown-up' })]);
  });

  it('out of it in time and a few metres off, the Player takes only the Damage of its Blast there', async () => {
    const game = await inTheCar();
    game.wearVehicle({ x: 0, y: 0.5, z: 0 }, Infinity);
    step(game, { interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.mode).toBe('on-foot');
    // Walk off west, away from it, for a moment.
    hold(game, { ...NO_INPUT, move: { x: -1, z: 0 } }, 1);
    const events = waitFor(game, VEHICLE_HEALTH.burning, (seen) => seen.some(({ type }) => type === 'blast'));
    const blast = ofType(events, 'blast')[0]!;
    const feet = game.snapshot().player.position;
    expect(game.snapshot().player.dead).toBe(false);
    const metres = Math.hypot(feet.x - blast.at.x, feet.z - blast.at.z);
    expect(metres).toBeGreaterThan(2);
    expect(metres).toBeLessThan(BLAST.radius * BLAST.vehicle);
    const damage = ofType(events, 'player-damaged');
    expect(damage).toHaveLength(1);
    expect(damage[0]!.cause).toBe('blast');
    expect((damage[0]!.absorbed ?? 0) + damage[0]!.amount).toBeCloseTo(blastDamage(metres, BLAST.vehicle), 0);
  });

  it('blown up with it, they stay wanted no more: neither a police car they set Burning that blows up while they are dead, nor one after their Respawn, brings a star back', async () => {
    const game = await createGame(
      flatLayout({
        size: 200,
        start: { x: -3, y: 0, z: 0 },
        parking: { x: 90, y: 0, z: 90 },
        vehicles: [
          { at: { x: 0, y: 0, z: 0 }, vehicle: 'police' },
          { at: { x: 3, y: 0, z: 0 }, vehicle: 'police' },
          { at: { x: 40, y: 0, z: 0 }, vehicle: 'police' },
        ],
      }),
    );
    hold(game, NO_INPUT, 0.5);
    step(game, { interact: true });
    hold(game, NO_INPUT, 1.5);
    expect(game.snapshot().player.mode).toBe('in-vehicle');
    game.setWantedLevel(1);
    game.drainEvents();
    game.wearVehicle({ x: 0, y: 0.5, z: 0 }, Infinity);
    const before = waitFor(game, 1.5);
    // Two of the three seconds of Death after the first; the one beside it, set Burning by its Blast, only after them.
    game.wearVehicle({ x: 40, y: 0.5, z: 0 }, Infinity);
    const events = [...before, ...waitFor(game, 2 * VEHICLE_HEALTH.burning + 1)];
    const told = typesOf(events.filter((event) => event.type === 'player-died' || event.type === 'vehicle-blown-up' || (event.type === 'respawn' && event.subject === 'player')));
    expect(told).toEqual(['vehicle-blown-up', 'player-died', 'vehicle-blown-up', 'respawn', 'vehicle-blown-up']);
    const died = events.findIndex(({ type }) => type === 'player-died');
    expect(ofType(events.slice(died), 'wanted-level-changed')).toMatchObject([{ to: 0, cause: 'death' }]);
    expect(game.snapshot().player).toMatchObject({ dead: false, wantedLevel: 0, crimePoints: 0 });
  });

  it('nobody gets into a Wreck', async () => {
    const game = await inTheCar();
    game.wearVehicle({ x: 0, y: 0.5, z: 0 }, Infinity);
    step(game, { interact: true });
    hold(game, NO_INPUT, 1);
    // Out and well away (but not so far that it Respawns), then back beside it once it has blown up.
    game.placePlayer({ x: -20, y: 0, z: 0 });
    waitFor(game, VEHICLE_HEALTH.burning + 1);
    expect(game.snapshot().vehicles[1]!.condition).toBe('wreck');
    const wreck = game.snapshot().vehicles[1]!.position;
    game.placePlayer({ x: wreck.x - 2.4, y: 0, z: wreck.z });
    hold(game, NO_INPUT, 0.5);
    expect(game.snapshot().player.canEnterVehicle).toBe(false);
    step(game, { interact: true });
    hold(game, NO_INPUT, 1.5);
    expect(game.snapshot().player.mode).toBe('on-foot');
  });
});

describe("A Vehicle's Blast", () => {
  it("is half as big again as a shell's: it reaches the Player 9 m off, and sets Burning the car whose bodywork is 5 m off; a shell's there does neither", async () => {
    /** Two sedans parked side by side, 6 m apart, 9 m north of the Player. */
    const twoCars = async () => {
      const game = await createGame(
        flatLayout({
          size: 160,
          parking: { x: 70, y: 0, z: 70 },
          vehicles: [
            { at: { x: 0, y: 0, z: -9 }, vehicle: 'sedan' },
            { at: { x: 6, y: 0, z: -9 }, vehicle: 'sedan' },
          ],
        }),
      );
      hold(game, NO_INPUT, 0.5);
      game.drainEvents();
      return game;
    };
    const conditions = (game: Game) => game.snapshot().vehicles.slice(1).map(({ condition }) => condition);
    expect(BLAST.vehicle).toBe(1.5);

    const game = await twoCars();
    game.wearVehicle(game.snapshot().vehicles[1]!.position, Infinity);
    const events = waitFor(game, VEHICLE_HEALTH.burning + 1, (seen) => seen.some(({ type }) => type === 'blast'));
    const blast = ofType(events, 'blast')[0]!;
    expect(blast.radius).toBe(10.5);
    const feet = game.snapshot().player.position;
    const metres = Math.hypot(feet.x - blast.at.x, feet.z - blast.at.z);
    expect(metres).toBeGreaterThan(BLAST.radius + 1);
    const damage = ofType(events, 'player-damaged');
    expect(damage).toHaveLength(1);
    expect(damage[0]!.amount).toBeCloseTo(blastDamage(metres, BLAST.vehicle), 0);
    step(game);
    expect(conditions(game)).toEqual(['wreck', 'burning']);

    // A shell bursting where that Blast was: the Player untouched, the other car worn down only a little.
    const shelled = await twoCars();
    shelled.blastAt(blast.at);
    step(shelled);
    expect(shelled.snapshot().player.health).toBe(100);
    expect(conditions(shelled)).toEqual(['burning', 'whole']);
  });
});

describe('Crime', () => {
  it('blowing up a police car the Player set Burning is a Crime; a car of their own setting Burning, or one a Tank shell set Burning, no Crime', async () => {
    const game = await range('police');
    aimAt(game, middleOf(game));
    for (let shot = 0; shot < 24; shot++) shootOnce(game);
    expect(target(game).condition).toBe('burning');
    expect(game.snapshot().player.crimePoints).toBe(0);
    waitFor(game, VEHICLE_HEALTH.burning + 0.5);
    expect(target(game).condition).toBe('wreck');
    expect(game.snapshot().player.crimePoints).toBe(20);

    const sedan = await range('sedan');
    aimAt(sedan, middleOf(sedan));
    for (let shot = 0; shot < 24; shot++) shootOnce(sedan);
    waitFor(sedan, VEHICLE_HEALTH.burning + 0.5);
    expect(target(sedan).condition).toBe('wreck');
    expect(sedan.snapshot().player.crimePoints).toBe(0);

    const shelled = await range('police');
    shelled.blastAt({ ...middleOf(shelled), y: 0.2 });
    waitFor(shelled, VEHICLE_HEALTH.burning + 0.5);
    expect(target(shelled).condition).toBe('wreck');
    expect(shelled.snapshot().player.crimePoints).toBe(0);
  });

  it("the Blast of a car the Player set Burning sets the police car beside it Burning, their doing: that one's Blast is their Crime; begun by a Tank's shell, no one's", async () => {
    /** A sedan and a police car parked side by side, 3 m apart, the Player 20 m off. */
    const sideBySide = async () => {
      const game = await createGame(
        flatLayout({
          size: 160,
          parking: { x: 70, y: 0, z: 70 },
          vehicles: [
            { at: { x: 0, y: 0, z: -20 }, vehicle: 'sedan' },
            { at: { x: 3, y: 0, z: -20 }, vehicle: 'police' },
          ],
        }),
      );
      hold(game, NO_INPUT, 0.5);
      game.drainEvents();
      return game;
    };
    const blownUp = (game: Game) => ofType(waitFor(game, 2 * VEHICLE_HEALTH.burning + 1), 'vehicle-blown-up').map(({ kind }) => kind);

    const game = await sideBySide();
    game.wearVehicle({ x: 0, y: 0.5, z: -20 }, Infinity);
    expect(blownUp(game)).toEqual(['sedan', 'police']);
    expect(game.snapshot().player.crimePoints).toBe(20);

    // A shell bursting by the sedan, the police car further off than BLAST.burning.
    const shelled = await sideBySide();
    shelled.blastAt({ x: -2.5, y: 0.3, z: -20 });
    step(shelled);
    expect(shelled.snapshot().vehicles.slice(1).map(({ condition }) => condition)).toEqual(['burning', 'whole']);
    expect(blownUp(shelled)).toEqual(['sedan', 'police']);
    expect(shelled.snapshot().player.crimePoints).toBe(0);
  });

  it('whoever the Blast of a Vehicle the Player set Burning knocks down is their Crime: a police car blown up by its two, 20 for it and 10 for each knocked down', async () => {
    const at = { col: 25, row: 7 };
    const game = await createGame(buildCity(startingIn(coralBay, oceanStrip, at, [{ name: 'test-armor', kind: 'pickup', pickup: 'armor', at }])));
    hold(game, NO_INPUT, 1);
    game.setWantedLevel(2);
    // A police car comes and stops by the Player; its two get out.
    waitFor(game, 90, () => game.snapshot().officers.length === 2);
    const crew = game.snapshot().officers;
    expect(crew).toHaveLength(2);
    const middle = (crew[0]!.position.x + crew[1]!.position.x) / 2;
    const car = [...game.snapshot().police].sort((a, b) => Math.abs(a.position.x - middle) - Math.abs(b.position.x - middle))[0]!;
    expect(game.wearVehicle(car.position, Infinity)).toBe('police');
    // Stranded, they shoot from where they stand, by it, till it blows up.
    let before = game.snapshot();
    let events: GameEvent[] = [];
    for (let t = 0; t < VEHICLE_HEALTH.burning + 1 && !events.some(({ type }) => type === 'blast'); t += STEP_SECONDS) {
      before = game.snapshot();
      game.step(NO_INPUT);
      events = game.drainEvents();
    }
    const blast = ofType(events, 'blast')[0]!;
    expect(blast).toBeDefined();
    const near = before.officers.filter(({ state, position }) => state !== 'down' && Math.hypot(position.x - blast.at.x, position.z - blast.at.z) < BLAST.radius * BLAST.vehicle - 1);
    expect(near.length).toBeGreaterThan(0);
    const knocked = ofType(events, 'officer-knocked-down').map(({ officer }) => officer);
    for (const { id } of near) expect(knocked).toContain(id);
    expect(game.snapshot().player.dead).toBe(false);
    expect(game.snapshot().player.crimePoints - before.player.crimePoints).toBe(20 + 10 * knocked.length);
  });
});
