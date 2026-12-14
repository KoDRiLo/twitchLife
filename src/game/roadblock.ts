import RAPIER from '@dimforge/rapier3d-compat';
import { PAST_LIMBS } from './collisionGroups';
import type { GroundPoint } from './district';
import type { Vec3 } from './geometry';
import { STEP_SECONDS } from './model';
import type { PatrolCar } from './officers';
import { outOfSight, type Onlooker } from './pedestrians';
import type { PoliceCarSnapshot, PoliceSurroundings } from './police';
import { headingOf, nearestOnLane, pointAlong, ROADS, type LanePoint, type RoadGraph, type RoadLane } from './roads';
import { createVehicleBody, type VehicleBody } from './vehicle';
import { VEHICLE_TYPES } from './vehicleTypes';

/**
 * A Roadblock (m, m/s, s): from `from` stars, while the Player drives along a road faster than `speed`, two police cars
 * appear on the way they are going, between `nearest` and `furthest` ahead along it (looked at every `every`), out of
 * their sight: across the whole road, nose to nose `gap` apart, no nearer than `margin` to either end of their stretch
 * of road, with no Vehicle within `clear` of its middle nor anyone within `clearOfPeople`. At its ends stand two Police
 * Officers, `aside` of the road's middle (at the kerb, past the cars, to shoot by them: not over them, as high as their
 * muzzle) and `guard` back. There is one at a time: it goes once the Player has left it `behind` (so far that it is
 * behind the camera too, not just the Player), or is further off than `gone`, out of their sight; below `from` stars it
 * is lifted (its Beacons off, its officers back in) and goes once out of sight. The next comes no sooner than `wait`
 * after it went. The Player is on a road within `onRoad` of a lane's middle.
 */
export const ROADBLOCK = {
  from: 3,
  speed: 8,
  nearest: 100,
  furthest: 150,
  every: 5,
  gone: 200,
  behind: 20,
  wait: 30,
  gap: 0.1,
  margin: 7,
  clear: 9,
  clearOfPeople: 6,
  guard: 0.3,
  aside: ROADS.laneOffset * 2 + 0.5,
  onRoad: ROADS.laneOffset + 3.5,
};

/**
 * Steered further than this (rad) towards a junction where they cannot go straight on, the Player turns that way; else
 * which way they will go is anyone's guess until they turn.
 */
const STEERING = 0.1;
/** How high over the ground the Player would see a car (m), as when the police come. */
const CAR_SEEN_AT = 1.2;
/** A spot's two halves of road are this level with each other at most (m): not over a kerb or a ramp's foot. */
const LEVEL = 0.3;
/** A car's footprint is looked at for anything in its way from this high over the ground (m), to over a kerb. */
const FOOTPRINT = { above: 0.25, halfHeight: 0.35, inset: 0.05 };

/** Where on the road a Roadblock stands: the road's middle there, and the way the road runs, the Player's way. */
export interface RoadblockSpot {
  middle: GroundPoint;
  way: GroundPoint;
  /** How far ahead of the Player along their way it is (m). */
  ahead: number;
}

/** The Player at the wheel, as the Roadblock goes by: how fast and which way they go, and how they steer. */
export interface Driving {
  velocity: Vec3;
  /** Front wheels' steering angle (rad); positive turns left. */
  steering: number;
}

interface Roadblock {
  spot: RoadblockSpot;
  /** Its middle on the ground. */
  middle: Vec3;
  cars: { id: number; body: VehicleBody; post: { at: Vec3; facing: number } }[];
  /** No longer wanted there: its Beacons off, its officers back in, it goes once out of sight. */
  lifted: boolean;
}

const ground = (a: GroundPoint, b: GroundPoint) => Math.hypot(a.x - b.x, a.z - b.z);
const rotationY = (heading: number) => ({ x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) });

/**
 * The Roadblocks the police set up on the Player's way, from three stars: one at a time, out of their sight, across the
 * road ahead of them. Its cars get their ids from `ids`, the same as the police cars of the Pursuit.
 */
export function createRoadblock(world: RAPIER.World, graph: RoadGraph, ids: () => number) {
  const type = VEHICLE_TYPES.police;
  let current: Roadblock | undefined;
  /** How long before the next may come (s). */
  let waitFor = 0;

  /** How high the ground is under `point`, past people and Vehicles: the top of whatever stays put there. */
  const groundAt = (point: GroundPoint) => {
    const ray = new RAPIER.Ray({ x: point.x, y: 60, z: point.z }, { x: 0, y: -1, z: 0 });
    const flags = RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS;
    const hit = world.castRay(ray, 120, true, flags, PAST_LIMBS);
    return hit ? 60 - hit.timeOfImpact : undefined;
  };

  /** The lane nearest `point` running about the way `heading` points: a road's, or a way through a junction. */
  const laneAt = (point: GroundPoint, heading: number) => {
    let best: LanePoint | undefined;
    for (const lane of graph.lanes) {
      const near = nearestOnLane(lane, point);
      if (Math.abs(Math.atan2(Math.sin(near.heading - heading), Math.cos(near.heading - heading))) > Math.PI / 2) continue;
      if (!best || near.distance < best.distance) best = near;
    }
    return best;
  };

  /**
   * The way the Player most likely goes on from `lane`: straight on where they can, else the way they steer (none if
   * they do not yet, nor at a dead end).
   */
  const nextLane = (lane: RoadLane, steering: number): RoadLane | undefined => {
    const ways = lane.next.map((id) => graph.lanes[id]!).filter((way) => way.turn !== 'back');
    if (ways.length <= 1) return ways[0];
    const straight = ways.find((way) => way.turn === 'straight');
    if (straight) return straight;
    const turning = steering > STEERING ? 'left' : steering < -STEERING ? 'right' : undefined;
    return ways.find((way) => way.turn === turning);
  };

  /** The spots on the road along the Player's likely way from `start`, `nearest` to `furthest` ahead, the nearest first. */
  const spotsAhead = (start: LanePoint, steering: number): RoadblockSpot[] => {
    const spots: RoadblockSpot[] = [];
    let lane: RoadLane | undefined = graph.lanes[start.lane]!;
    /** How far ahead of the Player `lane` starts. */
    let from = -start.along;
    const passed = new Set<number>();
    while (lane && from <= ROADBLOCK.furthest && !passed.has(lane.id)) {
      passed.add(lane.id);
      if (lane.junction === undefined) {
        for (let ahead = ROADBLOCK.nearest; ahead <= ROADBLOCK.furthest; ahead += ROADBLOCK.every) {
          const at = ahead - from;
          if (at < ROADBLOCK.margin || at > lane.length - ROADBLOCK.margin) continue;
          const { point, direction } = pointAlong(lane, at);
          // The road's middle is left of its lane's: (z, -x) is left of the way.
          const middle = { x: point.x + direction.z * ROADS.laneOffset, z: point.z - direction.x * ROADS.laneOffset };
          spots.push({ middle, way: direction, ahead });
        }
      }
      from += lane.length;
      lane = nextLane(lane, steering);
    }
    return spots;
  };

  /**
   * How the Roadblock at `spot` stands: each car's middle on the ground and its heading, nose to nose across the road
   * (the first on the right of the way, the second on its left), and its officer's post past its tail, facing back the
   * way the Player comes.
   */
  const layoutAt = ({ middle, way }: RoadblockSpot) => {
    const right = { x: -way.z, z: way.x };
    const reach = type.halfLength + ROADBLOCK.gap / 2;
    const back = ROADBLOCK.guard;
    return [1, -1].map((side) => ({
      at: { x: middle.x + right.x * side * reach, z: middle.z + right.z * side * reach },
      heading: headingOf({ x: -right.x * side, z: -right.z * side }),
      post: { x: middle.x + way.x * back + right.x * side * ROADBLOCK.aside, z: middle.z + way.z * back + right.z * side * ROADBLOCK.aside },
      facing: headingOf({ x: -way.x, z: -way.z }),
    }));
  };

  /** Whether `body` (a car of the Roadblock) is out of the Player's sight. */
  const carUnseen = (body: VehicleBody, onlooker: Onlooker) => {
    const position = body.position();
    return outOfSight(world, { ...position, y: position.y - body.type.rideHeight }, onlooker, CAR_SEEN_AT, body.chassis);
  };

  /** Sets up the Roadblock at `spot` if it fits there, out of the Player's sight; whether it did. */
  const setUp = (spot: RoadblockSpot, onlooker: Onlooker, around: PoliceSurroundings, unseen = true) => {
    const middleY = groundAt(spot.middle);
    if (middleY === undefined) return false;
    if (around.vehicles.some((body) => ground(body.position(), spot.middle) < ROADBLOCK.clear)) return false;
    if (around.people.some((person) => ground(person, spot.middle) < ROADBLOCK.clearOfPeople)) return false;
    const stands = layoutAt(spot);
    const grounds = stands.map(({ at }) => groundAt(at));
    if (grounds.some((y) => y === undefined || Math.abs(y - middleY) > LEVEL)) return false;
    for (const [i, { at, heading }] of stands.entries()) {
      const centre = { x: at.x, y: grounds[i]! + FOOTPRINT.above + FOOTPRINT.halfHeight, z: at.z };
      const footprint = new RAPIER.Cuboid(type.halfWidth - FOOTPRINT.inset, FOOTPRINT.halfHeight, type.halfLength - FOOTPRINT.inset);
      if (world.intersectionWithShape(centre, rotationY(heading), footprint, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, PAST_LIMBS)) return false;
    }
    if (unseen) {
      const seen = [{ ...spot.middle, y: middleY }, ...stands.map(({ at }, i) => ({ ...at, y: grounds[i]! }))].some(
        (point) => !outOfSight(world, point, onlooker, CAR_SEEN_AT),
      );
      if (seen) return false;
    }
    current = {
      spot,
      middle: { x: spot.middle.x, y: middleY, z: spot.middle.z },
      cars: stands.map(({ at, heading, post, facing }, i) => ({
        id: ids(),
        body: createVehicleBody(world, type, { x: at.x, y: grounds[i]!, z: at.z }, heading),
        post: { at: { x: post.x, y: middleY, z: post.z }, facing },
      })),
      lifted: false,
    };
    return true;
  };

  const takeDown = () => {
    for (const { body } of current!.cars) body.remove();
    current = undefined;
    waitFor = ROADBLOCK.wait;
  };

  return {
    /** Its cars, for the Traffic and the police to stop for, the Pedestrians to keep clear of and the Player to ram. */
    bodies: () => current?.cars.map(({ body }) => body) ?? [],

    /** Its cars as their Police Officers know them: each one's officer stands guard at its post, its car Burning or not. */
    cars: (): PatrolCar[] =>
      current?.cars.map(({ id, body, post }) => ({ id, body, leaving: current!.lifted, post, ...(body.health.gone() && { burning: true }) })) ?? [],

    /** Where it stands, and the way the road runs there: none while there is no Roadblock. */
    spot: () => current?.spot,

    /** Whether one of its cars, while it stands (not Burning), has its bodywork within `within` (m) of any of `points`. */
    standingBy: (points: readonly Vec3[], within: number) =>
      !!current &&
      !current.lifted &&
      current.cars.some(({ body }) => !body.health.gone() && points.some((point) => body.distanceTo(point) <= within)),

    /** Sets up a Roadblock at `spot` at once, seen or not (for checks); whether it fitted. */
    place: (spot: RoadblockSpot, onlooker: Onlooker, around: PoliceSurroundings) => !current && setUp(spot, onlooker, around, false),

    /**
     * One step, before the world's, at Wanted Level `level`, the Player at `where` (their feet, or their seat) and
     * `driving` (at the wheel, else none): its cars stand braked (one blown up, a Wreck, the other stands on); it goes
     * once out of the Player's sight, left behind, far off or lifted (`crewUnseen` says whether a car's officers are out
     * of sight too); a new one is set up ahead of the Player driving fast enough along a road, out of their sight.
     */
    step(
      level: number,
      where: Vec3,
      driving: Driving | undefined,
      onlooker: Onlooker,
      around: PoliceSurroundings,
      crewUnseen: (car: number) => boolean = () => true,
    ) {
      if (current) {
        current.lifted = level < ROADBLOCK.from;
        const { middle, spot } = current;
        const behind = (where.x - middle.x) * spot.way.x + (where.z - middle.z) * spot.way.z > ROADBLOCK.behind;
        const far = ground(where, middle) > ROADBLOCK.gone;
        if ((current.lifted || behind || far) && current.cars.every(({ id, body }) => carUnseen(body, onlooker) && crewUnseen(id))) takeDown();
      }
      if (current) {
        for (const { body } of current.cars) body.step(body.flipped() ? undefined : { throttle: 0, steer: 0, handbrake: true });
        return;
      }
      waitFor = Math.max(0, waitFor - STEP_SECONDS);
      if (level < ROADBLOCK.from || waitFor > 0 || !driving) return;
      const speed = Math.hypot(driving.velocity.x, driving.velocity.z);
      if (speed <= ROADBLOCK.speed) return;
      const start = laneAt(where, headingOf({ x: driving.velocity.x / speed, z: driving.velocity.z / speed }));
      if (!start || start.distance > ROADBLOCK.onRoad) return;
      for (const spot of spotsAhead(start, driving.steering)) if (setUp(spot, onlooker, around)) return;
    },

    snapshot(): PoliceCarSnapshot[] {
      return (
        current?.cars.map(({ id, body }) => ({
          id,
          kind: body.type.kind,
          position: body.position(),
          rotation: body.rotation(),
          heading: body.heading(),
          speed: body.speed(),
          steering: body.steering,
          wheelSpin: body.wheelSpin(),
          flipped: body.flipped(),
          beacons: !current!.lifted && !body.health.gone(),
          condition: body.health.condition(),
          health: body.health.left(),
        })) ?? []
      );
    },
  };
}

export type Roadblocks = ReturnType<typeof createRoadblock>;
