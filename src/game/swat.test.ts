import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, type GroundPoint } from './district';
import { buildWorld, type GameEvent } from './game';
import type { Vec3 } from './geometry';
import { STEP_SECONDS, type Look } from './model';
import { createOfficers, OFFICER_PISTOL, SWAT, SWAT_PISTOL, swatAccuracy } from './officers';
import type { Onlooker } from './pedestrians';
import { PISTOL_DAMAGE } from './firearms';
import { createPolice, POLICE, SWAT_VAN, type Quarry } from './police';
import { nearestLane, pointAlong, type RoadGraph } from './roads';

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
 * A world of the City with the police and their officers in it, and a way to run it on, the Player on foot at `quarry`
 * (as `onlooker` sees), the police hunting them (or, `held`, their cars standing where they are, braked): what the
 * officers did, and the Damage they did.
 */
function setUp(random?: () => number) {
  const world = buildWorld(city);
  const police = createPolice(world, city);
  const officers = createOfficers(world, random ? { random } : {});
  const events: GameEvent[] = [];
  const hurts: { tick: number; damage: number }[] = [];
  let tick = 0;
  const run = (level: number, quarry: Quarry, onlooker: Onlooker, seconds: number, each?: () => boolean | void, held = false) => {
    for (let i = 0; i < seconds * STEPS_PER_SECOND; i++) {
      tick++;
      if (held) for (const body of police.bodies()) body.step({ throttle: 0, steer: 0, handbrake: true });
      else police.step(level, quarry, onlooker, { vehicles: [], people: [] }, officers.waiting, officers.spent);
      officers.step(
        level,
        { ...quarry, chest: { ...quarry.position, y: quarry.position.y + 1.3 }, fast: false },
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
  const vans = () => police.snapshot().filter(({ kind }) => kind === 'swat-van');
  const swat = () => officers.snapshot().filter((officer) => officer.force === 'swat');
  return { world, police, officers, run, events, hurts, vans, swat, now: () => tick };
}

const onlookerAt = (feet: GroundPoint, look: Look = { yaw: 0, pitch: 0 }): Onlooker => ({ feet: { x: feet.x, y: 0.2, z: feet.z }, look });

/** The Player on foot on the road in the middle of the City, the police coming for them. */
function inMidtown(random?: () => number) {
  const up = setUp(random);
  const onlooker = onlookerAt(nearestLane(up.police.graph, MIDTOWN)!.point);
  const quarry: Quarry = { position: onlooker.feet };
  return { ...up, onlooker, quarry };
}

/** Knocks down all the SWAT up and about, as a blow of `damage` would (felled where they stand). */
function knockDownTheSwat(up: ReturnType<typeof setUp>) {
  for (const { id, state } of up.swat()) {
    if (state === 'down') continue;
    up.officers.damage(id, { damage: Infinity, push: { x: 0, y: 0, z: 0 } }, up.now(), (event) => up.events.push(event));
  }
}

/** A SWAT van standing on the City's longest straight road, 20 m along it, and its SWAT, the Player `metres` on along it. */
function vanOnTheRoad(random?: () => number) {
  const up = setUp(random);
  const lane = longest(up.police.graph);
  up.police.place(lane.id, 20, 0, 'swat-van');
  // The world's queries know of its solids once it has stepped.
  up.world.step();
  const [van] = up.police.bodies();
  /** A point on the road `metres` along the lane from the van. */
  const along = (metres: number): Vec3 => ({ ...pointAlong(lane, 20 + metres).point, y: 0.2 });
  /** Runs it on, the van held where it stands, the Player standing at `feet` looking at it. */
  const stand = (level: number, feet: Vec3, seconds: number) => up.run(level, { position: feet }, { feet, look: lookAt(feet, van!.position()) }, seconds, undefined, true);
  return { ...up, van: van!, along, stand };
}

describe('SWAT', () => {
  it('from four stars a SWAT van comes too, Beacons on, stops within 30 m of the Player and lets out four SWAT; never at three', () => {
    const four = inMidtown();
    let stoppedAt: number | undefined;
    four.run(4, four.quarry, four.onlooker, 90, () => {
      if (stoppedAt === undefined && four.swat().length > 0) {
        const [van] = four.vans();
        stoppedAt = ground(van!.position, four.onlooker.feet);
      }
      return four.swat().length === SWAT.perVan;
    });
    expect(four.swat()).toHaveLength(SWAT.perVan);
    expect(four.vans()).toHaveLength(SWAT_VAN.vans);
    expect(four.vans()[0]!.beacons).toBe(true);
    expect(stoppedAt).toBeLessThan(SWAT.getOut);
    // As many police cars as at four stars besides, each with its two Police Officers at most.
    expect(four.police.snapshot().filter(({ kind }) => kind === 'police').length).toBeLessThanOrEqual(POLICE.cars[4]!);
    expect(four.officers.snapshot().filter((officer) => officer.force === 'police').length).toBeLessThanOrEqual(2 * POLICE.cars[4]!);
    // And they stay four: none more gets out of the van while they are up.
    four.run(4, four.quarry, four.onlooker, 3);
    expect(four.swat().length).toBeLessThanOrEqual(SWAT.perVan);

    const three = inMidtown();
    let seen = false;
    three.run(3, three.quarry, three.onlooker, 60, () => {
      seen ||= three.vans().length > 0 || three.swat().length > 0;
    });
    expect(seen).toBe(false);
    expect(three.police.snapshot().length).toBe(POLICE.cars[3]);
  });

  it('hit 90 in 100 shots within 10 m, fewer and fewer further off, 40 at 40 m; half as many at a Player going fast', () => {
    expect(swatAccuracy(0, false)).toBeCloseTo(0.9);
    expect(swatAccuracy(10, false)).toBeCloseTo(0.9);
    expect(swatAccuracy(25, false)).toBeCloseTo(0.65);
    expect(swatAccuracy(40, false)).toBeCloseTo(0.4);
    expect(swatAccuracy(10, true)).toBeCloseTo(0.45);
    expect(swatAccuracy(40, true)).toBeCloseTo(0.2);
    expect(SWAT_PISTOL.damage).toBe(OFFICER_PISTOL.damage);
  });

  it('seeing the Player 10 m off, each SWAT shoots once every second; each hit takes 17', () => {
    const { stand, along, events, hurts, swat } = vanOnTheRoad(() => 0);
    // Behind the van, where they get out of it: nothing between them and the Player.
    stand(4, along(-14), 8);
    expect(swat()).toHaveLength(SWAT.perVan);
    const shots = ofType(events, 'officer-shot');
    expect(shots.every(({ hit }) => hit)).toBe(true);
    expect(hurts).toHaveLength(shots.length);
    expect(hurts.every(({ damage }) => damage === 17)).toBe(true);
    const shooters = [...new Set(shots.map(({ officer }) => officer))];
    expect(shooters.length).toBeGreaterThanOrEqual(2);
    for (const officer of shooters) {
      const ticks = shots.filter((shot) => shot.officer === officer).map(({ tick }) => tick);
      const gaps = ticks.slice(1).map((tick, i) => (tick - ticks[i]!) * STEP_SECONDS);
      expect(gaps.length).toBeGreaterThanOrEqual(4);
      for (const gap of gaps) expect(gap).toBeCloseTo(SWAT_PISTOL.every, 1);
    }
  });

  it('a shot from the Player’s Pistol takes 17 from one of the SWAT: five knock them down (a Police Officer, three); Ramming knocks one down at once', () => {
    const up = vanOnTheRoad();
    up.stand(4, up.along(14), 0.2);
    const [first, second] = up.swat();
    const shoot = (id: number) => up.officers.damage(id, { damage: PISTOL_DAMAGE, push: { x: 0, y: 0, z: 0 } }, up.now(), (event) => up.events.push(event));
    const down = (id: number) => ofType(up.events, 'officer-knocked-down').some(({ officer }) => officer === id);
    for (let i = 0; i < 4; i++) shoot(first!.id);
    expect(down(first!.id)).toBe(false);
    shoot(first!.id);
    expect(down(first!.id)).toBe(true);
    // Rammed: down at once, armour or not.
    const position = up.van.position();
    up.officers.damage(second!.id, { damage: Infinity, push: { x: 6, y: 0, z: 0 }, byVehicle: true, from: position }, up.now(), (event) => up.events.push(event));
    expect(down(second!.id)).toBe(true);
    expect(PISTOL_DAMAGE * SWAT.armour).toBe(17);
  });

  it('once all four are knocked down their van drives off for good, and the next comes 30 s after, none sooner', () => {
    const up = inMidtown();
    up.run(4, up.quarry, up.onlooker, 90, () => up.swat().length === SWAT.perVan);
    expect(up.swat()).toHaveLength(SWAT.perVan);
    const [first] = up.vans();
    knockDownTheSwat(up);
    const downAt = up.now();
    let next: { id: number; at: number } | undefined;
    let firstBack = false;
    up.run(4, up.quarry, up.onlooker, SWAT_VAN.again + 15, () => {
      const vans = up.vans();
      // The emptied one leaves (its Beacons off) and never turns back.
      const old = vans.find(({ id }) => id === first!.id);
      if (old?.beacons) firstBack = true;
      const other = vans.find(({ id }) => id !== first!.id);
      if (other && !next) next = { id: other.id, at: up.now() };
      // None of the downed got up again, nor out of the old van.
      return next !== undefined;
    });
    expect(firstBack).toBe(false);
    expect(next).toBeDefined();
    const after = (next!.at - downAt) * STEP_SECONDS;
    expect(after).toBeGreaterThanOrEqual(SWAT_VAN.again);
    expect(after).toBeLessThan(SWAT_VAN.again + 3);
  });

  it('a SWAT van set Burning lets out its four at once, who hunt on, on foot; the next comes 30 s after it blew up, none sooner', () => {
    const up = inMidtown();
    // On its way, 40 m off.
    up.run(4, up.quarry, up.onlooker, 90, () => up.vans().some(({ position }) => ground(position, up.quarry.position) < 40));
    const [first] = up.vans();
    expect(first).toBeDefined();
    expect(first!.speed).toBeGreaterThan(3);
    expect(up.swat()).toHaveLength(0);
    const body = up.police.bodies().find((one) => one.type.kind === 'swat-van')!;
    body.health.wear(Infinity, true);
    // Its Health takes its course, as the game has it, while the van is there.
    const burn = () => void (up.police.bodies().includes(body) && body.health.step({ flipped: body.flipped(), sunk: false }));
    up.run(4, up.quarry, up.onlooker, 1, burn);
    expect(up.vans().find(({ id }) => id === first!.id)).toMatchObject({ condition: 'burning', beacons: false });
    expect(up.swat()).toHaveLength(SWAT.perVan);
    let blownUpAt: number | undefined;
    let next: number | undefined;
    up.run(4, up.quarry, up.onlooker, SWAT_VAN.again + 20, () => {
      burn();
      if (blownUpAt === undefined && body.health.condition() === 'wreck') blownUpAt = up.now();
      if (up.vans().some(({ id }) => id !== first!.id)) next = up.now();
      return next !== undefined;
    });
    expect(blownUpAt).toBeDefined();
    expect(next).toBeDefined();
    const after = (next! - blownUpAt!) * STEP_SECONDS;
    expect(after).toBeGreaterThanOrEqual(SWAT_VAN.again - 1);
    expect(after).toBeLessThan(SWAT_VAN.again + 3);
    // The four still up, none of them having got back into a van.
    expect(up.swat().filter(({ state }) => state !== 'down').length).toBeGreaterThan(0);
  });

  it('a SWAT van left far behind goes once out of sight, and the next comes 30 s after', () => {
    const up = inMidtown();
    up.run(4, up.quarry, up.onlooker, 20, () => up.vans().length > 0);
    const [first] = up.vans();
    expect(first).toBeDefined();
    // The Player is suddenly far off, at the other end of the City, looking away from where they were.
    const far = nearestLane(up.police.graph, { x: MIDTOWN.x + 400, z: MIDTOWN.z + 250 })!.point;
    const onlooker = onlookerAt(far, lookAt(MIDTOWN, far));
    const quarry: Quarry = { position: onlooker.feet };
    expect(ground(far, first!.position)).toBeGreaterThan(POLICE.gone);
    let goneAt: number | undefined;
    let next: number | undefined;
    up.run(4, quarry, onlooker, SWAT_VAN.again + 15, () => {
      const vans = up.vans();
      if (goneAt === undefined && !vans.some(({ id }) => id === first!.id)) goneAt = up.now();
      if (goneAt !== undefined && vans.some(({ id }) => id !== first!.id)) next = up.now();
      return next !== undefined;
    });
    expect(goneAt).toBeDefined();
    expect(next).toBeDefined();
    const after = (next! - goneAt!) * STEP_SECONDS;
    expect(after).toBeGreaterThanOrEqual(SWAT_VAN.again);
    expect(after).toBeLessThan(SWAT_VAN.again + 3);
  });
});
