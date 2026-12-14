import RAPIER from '@dimforge/rapier3d-compat';
import { angleBetween } from './angles';
import { PAST_LIMBS, WALKER_GROUPS } from './collisionGroups';
import { SURFACE_TOP, type CityLayout, type DistrictLayout, type WorldLayout } from './district';
import { tileCentre, tileKindAt } from './district';
import type { Vec3 } from './geometry';
import type { HittablePeople } from './hits';
import { GRAVITY, STEP_SECONDS, type GameEvent, type Look } from './model';
import type { Blow } from './targets';
import { clamp } from './numbers';
import { createRagdoll, type Ragdoll, type RagdollPose } from './ragdoll';
import { seededRandom } from './random';

/**
 * How many Pedestrians there are about the Player: so many by day, so many at night (from `nightFrom` to `nightTo`,
 * minutes since midnight); none nearer the Player than `nearest` when they appear, nor further than `radius`; and
 * further than `gone` from the Player, they go.
 */
export const PEDESTRIANS = { day: 14, night: 7, nightFrom: 21 * 60, nightTo: 5 * 60, nearest: 30, radius: 80, gone: 92 };

/**
 * How a Pedestrian walks (m, m/s, s): at so much speed; keeping to the right of its way by between `laneFrom` and
 * `laneTo` (the street lamps stand further out); taken to have got to a corner within `arrive` of it; stopping a while
 * (`pause` seconds) at a corner so often (`pauseChance`); turning so fast (rad/s). Something or someone within `ahead`
 * in its way, it steps aside (by `aside` of its speed); held up for `stuck` seconds, it turns back.
 */
export const WALKING = {
  speed: 1.3,
  laneFrom: 0.3,
  laneTo: 1.3,
  arrive: 0.7,
  pause: [2, 5] as const,
  pauseChance: 0.12,
  turn: 6,
  ahead: 1.8,
  aside: 0.8,
  stuck: 1.2,
};

/** A Pedestrian's body: a capsule like the Player's, a little slimmer. */
export const PEDESTRIAN_SHAPE = { radius: 0.3, halfHeight: 0.55, feetToCentre: 0.85, height: 1.7 } as const;

/**
 * Hits on a Pedestrian: its Health (a Combo of Fists or three Pistol shots take it all; two shots do not); hit and still
 * standing, it reels for `reel` seconds, shoved along the blow by `shove` of its push, the shove dying away at `settle`
 * (1/s). Knocked down, it lies `lies` seconds, or less once the Player cannot see it and is `outOfSight` metres off.
 */
export const PEDESTRIAN_HEALTH = 70;
export const HIT = { reel: 0.5, shove: 0.5, settle: 5, lies: 20, outOfSight: 20 };
/**
 * A Vehicle too slow to ram a Pedestrian pushes it aside instead, once within `reach` of it: away from the Vehicle at
 * least `least` m/s, or as fast as the Vehicle goes and `more`.
 */
const PUSHED = { reach: 0.15, least: 1.5, more: 1 };
/**
 * Fleeing: a Pedestrian runs from the Player at `speed` (m/s) once the Player shoots within `shot` metres of it, hits
 * it (and it still stands) or hits another Pedestrian within `hit` metres of it, or a Vehicle at ramming speed is on
 * the sidewalk within `vehicle` metres of it, or a slow one pushes it; it runs until it is `safe` metres from the Player.
 * It runs as far from a Burning Vehicle within `fire` metres of it (from where that was), as a Driver out of one does.
 */
export const FLEEING = { shot: 25, hit: 10, vehicle: 6, fire: 15, safe: 40, speed: 5 };
/**
 * Ramming throws a Pedestrian, limp (see ragdoll.ts): it flies on along the Vehicle's way `carry` times as fast as the
 * Vehicle went, rising at `rise` of that (at most `highest` m/s), tumbling backwards over its swept-away legs at
 * `tumble` rad/s for each m/s (at most `fastest`); struck off the Vehicle's middle (`edge` metres out or more counts as
 * its corner), it flies out that side by `aside` of the speed, and spins round at `turn` rad/s for each m/s.
 */
export const THROW = { carry: 1, rise: 0.2, highest: 4, tumble: 0.35, fastest: 8, edge: 1, aside: 0.3, turn: 0.25 };
/** How far above its feet and below its head a blow aims at a Pedestrian (m). */
export const STRIKE_INSET = 0.1;
/** How far its hips' middle is above the ground it lies on, thrown (m): the pelvis's thickness, about. */
export const HIPS_LYING = 0.12;
/** The height a Pedestrian lying knocked down is looked at, over the ground under it (m). */
export const LYING_HEIGHT = 0.3;

/** How far across a road a crossing may reach, in tiles (a road is two tiles wide). */
const CROSSING_TILES = 4;
/** How wide the Player's view is taken to be either side of where they look (rad): nobody appears inside it. */
const VIEW_HALF_ANGLE = (70 * Math.PI) / 180;
/** The eye height a Pedestrian is seen from, and looked at (m over the feet). */
export const EYE_HEIGHT = 1.6;
/** A Driver jumping out of their Vehicle lands on the ground found up to this far (m) under its door. */
const DOOR_DROP = 2;
/** How many places a step tries to put a new Pedestrian at, at most. */
const SPAWN_TRIES = 6;
/** Room kept between a new Pedestrian and the others where it appears (m). */
const SPAWN_GAP = 0.3;
const SEED = 1301;
const CONTROLLER_SKIN = 0.01;

/** A corner of the sidewalks: the middle of a sidewalk tile, and the corners a Pedestrian can walk on to from it. */
export interface SidewalkNode {
  position: Vec3;
  /** The corners next to it along the sidewalk, and over the road at a junction (`crossing`). */
  next: { node: number; crossing: boolean }[];
}

const DIRECTIONS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;

/** The Districts of a layout: the City's, or the one District a layout on its own is. */
const districtsOf = (layout: WorldLayout): DistrictLayout[] =>
  'districts' in layout ? (layout as CityLayout).districts : 'grid' in layout ? [layout as DistrictLayout] : [];

/**
 * Where Pedestrians may walk: every sidewalk tile (but those the Home, the Club, the Mall or a Town Building stands on), joined
 * to its neighbours along the sidewalk, and at junctions straight over the road to the sidewalk opposite: from a tile
 * at the end of its run of sidewalk that way (a block's corner), never from the middle of a run.
 */
export function sidewalkGraph(layout: WorldLayout): SidewalkNode[] {
  const nodes: SidewalkNode[] = [];
  for (const district of districtsOf(layout)) {
    const { kinds, lifts } = district.grid;
    const buildings = [
      ...district.homes.flatMap(({ house, garage }) => [house, garage]),
      ...district.clubs.map(({ building }) => building),
      ...district.malls.map(({ building }) => building),
      ...district.townBuildings.map(({ building }) => building),
      // A Police Station's grounds, all of them: its fence closes them off.
      ...district.policeStations.map(({ grounds: { west, east, north, south } }) => ({
        center: { x: (west + east) / 2, z: (north + south) / 2 },
        halfExtents: { x: (east - west) / 2, z: (south - north) / 2 },
      })),
    ];
    const built = (row: number, col: number) => {
      const { x, z } = tileCentre(district, row, col);
      return buildings.some(({ center: c, halfExtents: h }) => Math.abs(x - c.x) < h.x && Math.abs(z - c.z) < h.z);
    };
    const at = (row: number, col: number) => kinds[row]?.[col];
    const sidewalk = (row: number, col: number) => at(row, col) === 'sidewalk' && !built(row, col);
    const ids = new Map<string, number>();
    kinds.forEach((line, row) =>
      line.forEach((_, col) => {
        if (!sidewalk(row, col)) return;
        const { x, z } = tileCentre(district, row, col);
        ids.set(`${row},${col}`, nodes.length);
        nodes.push({ position: { x, y: SURFACE_TOP.sidewalk + (lifts?.[row]?.[col] ?? 0), z }, next: [] });
      }),
    );
    /** A run of sidewalk goes on through (row, col) across the way (dr, dc): it may not be crossed from there. */
    const midRun = (row: number, col: number, dr: number, dc: number) => sidewalk(row + dc, col + dr) && sidewalk(row - dc, col - dr);
    for (const [key, id] of ids) {
      const [row, col] = key.split(',').map(Number) as [number, number];
      for (const [dr, dc] of DIRECTIONS) {
        if (sidewalk(row + dr, col + dc)) {
          nodes[id]!.next.push({ node: ids.get(`${row + dr},${col + dc}`)!, crossing: false });
          continue;
        }
        if (midRun(row, col, dr, dc)) continue;
        for (let k = 1; k <= CROSSING_TILES; k++) {
          const [r, c] = [row + dr * k, col + dc * k];
          if (at(r, c) === 'road') continue;
          if (k > 1 && sidewalk(r, c) && !midRun(r, c, dr, dc)) nodes[id]!.next.push({ node: ids.get(`${r},${c}`)!, crossing: true });
          break;
        }
      }
    }
  }
  return nodes;
}

/** What a Pedestrian is doing: walking, standing a while, running from the Player, reeling from a hit, or lying knocked down. */
export type PedestrianState = 'walking' | 'standing' | 'fleeing' | 'reeling' | 'down';

export interface PedestrianSnapshot {
  /** Its own number, never reused: the same one from when it appears until it goes. */
  id: number;
  /** Where its feet are; thrown, the ground under its hips (in the air while it flies). */
  position: Vec3;
  /** The way it faces (rad; 0 faces -Z, positive turns left). */
  facing: number;
  state: PedestrianState;
  /** How fast it is going over the ground (m/s). */
  speed: number;
  /** Thrown by Ramming: where each part of its limp body is. */
  ragdoll?: RagdollPose;
}

interface Pedestrian {
  id: number;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  /** The corner it came from and the one it is walking to. */
  from: number;
  to: number;
  /** How far right of its way it keeps (m). */
  lane: number;
  facing: number;
  /** Falling (m/s, down negative), and whether it stood on the ground after its last step. */
  fall: number;
  grounded: boolean;
  speed: number;
  /** Standing still until this many seconds have passed. */
  standing: number;
  /** How long it has been held up. */
  stuck: number;
  health: number;
  /** Reeling from a hit for this many seconds more. */
  reeling: number;
  /** Pushed (by a blow, a Vehicle), m/s over the ground, dying away. */
  shove: { x: number; z: number };
  /** Knocked down: for how long it has lain. */
  down?: number;
  /** Thrown by Ramming: its limp body, in place of its upright one. */
  ragdoll?: Ragdoll;
  /** Running from the Player, or from a Burning Vehicle, where that was (`fire`). */
  fleeing: boolean;
  fire?: Vec3;
}

/** The Player as the Pedestrians see them: where their feet are, where they look, and their body (to look past). */
export interface Onlooker {
  feet: Vec3;
  look: Look;
  collider?: RAPIER.Collider;
}

/**
 * What may scare the Pedestrians this step: the events since the last (`heard`), where the Vehicles going at ramming
 * speed or more are (`speeding`), and where the Burning Vehicles are (`burning`).
 */
export interface Alarms {
  heard?: readonly GameEvent[];
  speeding?: readonly Vec3[];
  burning?: readonly Vec3[];
}

/**
 * Whether `point` (on the ground) is out of the Player's sight: behind them, or hidden from their eyes by something
 * solid (their own body, `collider`, and what is looked at, `itself`, aside); looked at `height` over the point.
 */
export function outOfSight(world: RAPIER.World, point: Vec3, { feet, look, collider }: Onlooker, height = EYE_HEIGHT, itself?: RAPIER.RigidBody) {
  const dx = point.x - feet.x;
  const dz = point.z - feet.z;
  const ahead = { x: -Math.sin(look.yaw), z: -Math.cos(look.yaw) };
  const angle = Math.acos(clamp((dx * ahead.x + dz * ahead.z) / (Math.hypot(dx, dz) || 1), -1, 1));
  if (angle > VIEW_HALF_ANGLE) return true;
  const eye = { x: feet.x, y: feet.y + EYE_HEIGHT, z: feet.z };
  const target = { x: point.x, y: point.y + height, z: point.z };
  const length = Math.hypot(target.x - eye.x, target.y - eye.y, target.z - eye.z);
  const direction = { x: (target.x - eye.x) / length, y: (target.y - eye.y) / length, z: (target.z - eye.z) / length };
  return world.castRay(new RAPIER.Ray(eye, direction), length, true, undefined, PAST_LIMBS, collider, itself) !== null;
}

/**
 * The limp body of someone standing upright at `feet`, facing `facing`, thrown by a Vehicle's `blow` (see THROW): a
 * Pedestrian or a Police Officer.
 */
export function throwLimp(world: RAPIER.World, feet: Vec3, facing: number, { push, from }: Blow) {
  const speed = Math.hypot(push.x, push.z);
  const ahead = speed > 0 ? { x: push.x / speed, y: 0, z: push.z / speed } : { x: -Math.sin(facing), y: 0, z: -Math.cos(facing) };
  // Right of its way (yaw 0 faces -Z, whose right is +X): the line it tumbles over about, too.
  const right = { x: -ahead.z, y: 0, z: ahead.x };
  // Struck off the Vehicle's middle: towards its right corner (+1) or its left (-1).
  const off = from ? clamp(((feet.x - from.x) * right.x + (feet.z - from.z) * right.z) / THROW.edge, -1, 1) : 0;
  const velocity = {
    x: push.x * THROW.carry + right.x * off * THROW.aside * speed,
    y: push.y + Math.min(THROW.highest, THROW.rise * speed),
    z: push.z * THROW.carry + right.z * off * THROW.aside * speed,
  };
  // Over backwards, the legs swept on ahead of the rest; struck by a corner, spun round away from the Vehicle's middle.
  const tumble = Math.min(THROW.fastest, THROW.tumble * speed);
  const spin = { x: right.x * tumble, y: -off * THROW.turn * speed, z: right.z * tumble };
  return createRagdoll(world, feet, facing, velocity, spin);
}

/**
 * A Vehicle (anything that moves of itself) touching the upright body with its middle at `centre` (a Pedestrian's or a
 * Police Officer's): how it pushes it aside, away from it (see PUSHED); none touching, nothing.
 */
export function pushedBy(world: RAPIER.World, centre: Vec3): { x: number; z: number } | undefined {
  let shove: { x: number; z: number } | undefined;
  const room = new RAPIER.Capsule(PEDESTRIAN_SHAPE.halfHeight, PEDESTRIAN_SHAPE.radius + PUSHED.reach);
  world.intersectionsWithShape(
    centre,
    { x: 0, y: 0, z: 0, w: 1 },
    room,
    (collider) => {
      const body = collider.parent();
      if (!body?.isDynamic()) return true;
      const from = body.translation();
      const velocity = body.linvel();
      const [dx, dz] = [centre.x - from.x, centre.z - from.z];
      const length = Math.hypot(dx, dz) || 1;
      const speed = Math.max(PUSHED.least, Math.hypot(velocity.x, velocity.z) + PUSHED.more);
      shove = { x: (dx / length) * speed, z: (dz / length) * speed };
      return false;
    },
    undefined,
    PAST_LIMBS,
  );
  return shove;
}

/** The Pedestrians about the Player: they appear out of the Player's sight, walk the sidewalks, and go far away. */
export function createPedestrians(world: RAPIER.World, layout: WorldLayout) {
  const nodes = sidewalkGraph(layout);
  const random = seededRandom(SEED);
  const controller = world.createCharacterController(CONTROLLER_SKIN);
  controller.enableSnapToGround(0.3);
  controller.enableAutostep(0.35, 0.2, false);
  const shape = new RAPIER.Capsule(PEDESTRIAN_SHAPE.halfHeight, PEDESTRIAN_SHAPE.radius);
  const pedestrians: Pedestrian[] = [];
  let nextId = 1;

  const feetOf = (pedestrian: Pedestrian): Vec3 => {
    if (pedestrian.ragdoll) {
      const hips = pedestrian.ragdoll.hips();
      return { x: hips.x, y: hips.y - HIPS_LYING, z: hips.z };
    }
    const centre = pedestrian.body.translation();
    return { x: centre.x, y: centre.y - PEDESTRIAN_SHAPE.feetToCentre, z: centre.z };
  };
  const between = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);

  const unseen = (point: Vec3, onlooker: Onlooker, height?: number) => outOfSight(world, point, onlooker, height);

  /** Puts a new Pedestrian on a corner of the sidewalks that the Player cannot see, if one is free. */
  const appear = (onlooker: Onlooker) => {
    const near = nodes.flatMap((node, index) => {
      const distance = between(node.position, onlooker.feet);
      return distance >= PEDESTRIANS.nearest && distance <= PEDESTRIANS.radius && node.next.length > 0 ? [index] : [];
    });
    for (let tries = 0; tries < SPAWN_TRIES && near.length > 0; tries++) {
      const from = near[Math.floor(random() * near.length)]!;
      const node = nodes[from]!;
      if (!unseen(node.position, onlooker)) continue;
      const centre = { x: node.position.x, y: node.position.y + PEDESTRIAN_SHAPE.feetToCentre + 0.05, z: node.position.z };
      // Free of everything solid, and of the others (one put there this step is not in the world's queries yet).
      if (world.intersectionWithShape(centre, { x: 0, y: 0, z: 0, w: 1 }, shape)) continue;
      if (pedestrians.some((other) => between(feetOf(other), node.position) < PEDESTRIAN_SHAPE.radius * 2 + SPAWN_GAP)) continue;
      const way = node.next[Math.floor(random() * node.next.length)]!;
      const to = nodes[way.node]!.position;
      add(centre, from, way.node, Math.atan2(-(to.x - node.position.x), -(to.z - node.position.z)));
      return true;
    }
    return false;
  };

  /** A new Pedestrian with its middle at `centre`, facing `facing`, walking from the corner `from` to the corner `to`. */
  const add = (centre: Vec3, from: number, to: number, facing: number) => {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(centre.x, centre.y, centre.z));
    const collider = world.createCollider(
      RAPIER.ColliderDesc.capsule(PEDESTRIAN_SHAPE.halfHeight, PEDESTRIAN_SHAPE.radius).setCollisionGroups(WALKER_GROUPS),
      body,
    );
    const pedestrian: Pedestrian = {
      id: nextId++,
      body,
      collider,
      from,
      to,
      lane: WALKING.laneFrom + random() * (WALKING.laneTo - WALKING.laneFrom),
      facing,
      fall: 0,
      grounded: false,
      speed: 0,
      standing: 0,
      stuck: 0,
      health: PEDESTRIAN_HEALTH,
      reeling: 0,
      shove: { x: 0, z: 0 },
      fleeing: false,
    };
    pedestrians.push(pedestrian);
    return pedestrian;
  };

  const go = (pedestrian: Pedestrian) => {
    pedestrian.ragdoll?.remove();
    world.removeRigidBody(pedestrian.body);
    pedestrians.splice(pedestrians.indexOf(pedestrian), 1);
  };

  /** Where `pedestrian` heads for: the corner it walks to, kept to the right of its way by its lane. */
  const aim = (pedestrian: Pedestrian) => {
    const a = nodes[pedestrian.from]!.position;
    const b = nodes[pedestrian.to]!.position;
    const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    // Right of the way from a to b (yaw 0 faces -Z): (-dz, dx) turned.
    const right = { x: -(b.z - a.z) / length, z: (b.x - a.x) / length };
    return { x: b.x + right.x * pedestrian.lane, y: b.y, z: b.z + right.z * pedestrian.lane };
  };

  /**
   * On at a corner: on along the sidewalk or over the road, any way but back (unless there is no other); at random, or
   * Fleeing, the way that leads furthest from the Player (at `away`), with no stop.
   */
  const onwards = (pedestrian: Pedestrian, away: Vec3) => {
    const node = nodes[pedestrian.to]!;
    const ways = node.next.filter(({ node: next }) => next !== pedestrian.from);
    const furthest = (a: { node: number }, b: { node: number }) =>
      between(nodes[b.node]!.position, away) - between(nodes[a.node]!.position, away);
    const way =
      ways.length === 0
        ? { node: pedestrian.from }
        : pedestrian.fleeing
          ? [...ways].sort(furthest)[0]!
          : ways[Math.floor(random() * ways.length)]!;
    pedestrian.from = pedestrian.to;
    pedestrian.to = way.node;
    if (!pedestrian.fleeing && random() < WALKING.pauseChance) {
      pedestrian.standing = WALKING.pause[0] + random() * (WALKING.pause[1] - WALKING.pause[0]);
    }
  };

  /**
   * Scared: it starts (or keeps) running from the Player, at `away` (or from a Burning Vehicle there, `fire`), turning
   * back if it was walking towards them.
   */
  const scare = (pedestrian: Pedestrian, away: Vec3, fire = false) => {
    if (pedestrian.down !== undefined) return;
    pedestrian.standing = 0;
    if (pedestrian.fleeing) return;
    pedestrian.fleeing = true;
    if (fire) pedestrian.fire = { ...away };
    if (between(nodes[pedestrian.to]!.position, away) < between(nodes[pedestrian.from]!.position, away)) {
      [pedestrian.from, pedestrian.to] = [pedestrian.to, pedestrian.from];
    }
  };

  /** Others (the Player too) in the way from `feet` along `heading`, within reach ahead: which side to step to (+1 right), or 0. */
  const sidestep = (feet: Vec3, heading: { x: number; z: number }, others: Vec3[]) => {
    for (const other of others) {
      const dx = other.x - feet.x;
      const dz = other.z - feet.z;
      const forward = dx * heading.x + dz * heading.z;
      if (forward <= 0.05 || forward > WALKING.ahead) continue;
      const across = dx * -heading.z + dz * heading.x;
      if (Math.abs(across) < PEDESTRIAN_SHAPE.radius * 2 + 0.25) return 1;
    }
    return 0;
  };

  const walk = (pedestrian: Pedestrian, others: Vec3[], player: Vec3) => {
    const feet = feetOf(pedestrian);
    // From the Player, or from where the Burning Vehicle it runs from was.
    const away = pedestrian.fire ?? player;
    if (pedestrian.fleeing && between(feet, away) >= FLEEING.safe) {
      pedestrian.fleeing = false;
      pedestrian.fire = undefined;
    }
    const pace = pedestrian.fleeing ? FLEEING.speed : WALKING.speed;
    let wanted = { x: 0, z: 0 };
    if (pedestrian.reeling > 0) {
      pedestrian.reeling -= STEP_SECONDS;
    } else if (pedestrian.standing > 0) {
      pedestrian.standing -= STEP_SECONDS;
    } else {
      let target = aim(pedestrian);
      if (between(feet, target) < WALKING.arrive) {
        onwards(pedestrian, away);
        target = aim(pedestrian);
      }
      if (pedestrian.standing <= 0) {
        const dx = target.x - feet.x;
        const dz = target.z - feet.z;
        const length = Math.hypot(dx, dz) || 1;
        const heading = { x: dx / length, z: dz / length };
        const aside = sidestep(feet, heading, others) * WALKING.aside;
        // Right of the heading: (-z, x).
        const x = heading.x + -heading.z * aside;
        const z = heading.z + heading.x * aside;
        const norm = Math.hypot(x, z);
        wanted = { x: (x / norm) * pace, z: (z / norm) * pace };
      }
    }

    pedestrian.fall = pedestrian.grounded ? 0 : pedestrian.fall + GRAVITY * STEP_SECONDS;
    const { shove } = pedestrian;
    controller.computeColliderMovement(
      pedestrian.collider,
      {
        x: (wanted.x + shove.x) * STEP_SECONDS,
        y: pedestrian.fall * STEP_SECONDS,
        z: (wanted.z + shove.z) * STEP_SECONDS,
      },
      undefined,
      PAST_LIMBS,
    );
    const settled = Math.exp(-HIT.settle * STEP_SECONDS);
    shove.x *= settled;
    shove.z *= settled;
    const moved = controller.computedMovement();
    pedestrian.grounded = controller.computedGrounded();
    const centre = pedestrian.body.translation();
    pedestrian.body.setNextKinematicTranslation({ x: centre.x + moved.x, y: centre.y + moved.y, z: centre.z + moved.z });

    const going = Math.hypot(moved.x, moved.z) / STEP_SECONDS;
    pedestrian.speed = going;
    if (wanted.x !== 0 || wanted.z !== 0) {
      const turn = angleBetween(pedestrian.facing, Math.atan2(-wanted.x, -wanted.z));
      const most = WALKING.turn * STEP_SECONDS;
      pedestrian.facing = angleBetween(0, pedestrian.facing + clamp(turn, -most, most));
      // Held up (a lamp, a hydrant, someone who will not give way): after a while, back the way it came.
      pedestrian.stuck = going < pace * 0.3 ? pedestrian.stuck + STEP_SECONDS : 0;
      if (pedestrian.stuck > WALKING.stuck) {
        [pedestrian.from, pedestrian.to] = [pedestrian.to, pedestrian.from];
        pedestrian.lane = WALKING.laneFrom + random() * (WALKING.laneTo - WALKING.laneFrom);
        pedestrian.stuck = 0;
      }
    } else {
      pedestrian.stuck = 0;
    }
  };

  /** A Vehicle (anything that moves of itself) touching `pedestrian`: it is pushed aside, away from it, and scared. */
  const pushedAside = (pedestrian: Pedestrian, away: Vec3) => {
    const shove = pushedBy(world, pedestrian.body.translation());
    if (!shove) return;
    pedestrian.shove = shove;
    scare(pedestrian, away);
  };

  const byCollider = (collider: RAPIER.Collider) =>
    pedestrians.find((pedestrian) => pedestrian.collider.handle === collider.handle && pedestrian.down === undefined);
  const byId = (id: number) => pedestrians.find((pedestrian) => pedestrian.id === id && pedestrian.down === undefined);

  /**
   * Knocks `pedestrian` down by `blow`: a Vehicle's throws it, limp (see THROW); any other fells it where it stands,
   * facing back the way the blow came. Then it lies there.
   */
  const knockDown = (pedestrian: Pedestrian, blow: Blow, tick: number, emit: (event: GameEvent) => void) => {
    const { push } = blow;
    const feet = feetOf(pedestrian);
    pedestrian.health = 0;
    pedestrian.down = 0;
    pedestrian.reeling = 0;
    pedestrian.standing = 0;
    pedestrian.shove = { x: 0, z: 0 };
    pedestrian.speed = 0;
    pedestrian.collider.setEnabled(false);
    if (blow.byVehicle) pedestrian.ragdoll = throwLimp(world, feet, pedestrian.facing, blow);
    else if (Math.hypot(push.x, push.z) > 0) pedestrian.facing = Math.atan2(push.x, push.z);
    emit({ type: 'pedestrian-knocked-down', tick, pedestrian: pedestrian.id, push: { ...push } });
  };

  const hits: HittablePeople = {
    at: (collider) => byCollider(collider)?.id,
    strikePoint(id, from) {
      const pedestrian = byId(id);
      if (!pedestrian) return undefined;
      const feet = feetOf(pedestrian);
      return { x: feet.x, y: clamp(from.y, feet.y + STRIKE_INSET, feet.y + PEDESTRIAN_SHAPE.height - STRIKE_INSET), z: feet.z };
    },
    damage(id: number, blow: Blow, tick: number, emit: (event: GameEvent) => void) {
      const pedestrian = byId(id);
      if (!pedestrian) return;
      pedestrian.health -= blow.damage;
      if (pedestrian.health <= 0) return knockDown(pedestrian, blow, tick, emit);
      pedestrian.reeling = HIT.reel;
      pedestrian.shove = { x: blow.push.x * HIT.shove, z: blow.push.z * HIT.shove };
    },
  };

  return {
    ...hits,

    /**
     * A Driver out of their Burning Vehicle: a Pedestrian from then on, standing on the ground under the first of `doors`
     * with room for them, facing `facing`, Fleeing the Vehicle where it is (`fire`), first to the corner of the
     * sidewalks nearest them that is further from it. Whether there was room for them anywhere.
     */
    flee(doors: readonly Vec3[], facing: number, fire: Vec3) {
      if (nodes.length === 0) return false;
      for (const door of doors) {
        const ray = new RAPIER.Ray(door, { x: 0, y: -1, z: 0 });
        const flags = RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS;
        const hit = world.castRay(ray, DOOR_DROP, true, flags, PAST_LIMBS);
        if (!hit) continue;
        const feet = { x: door.x, y: door.y - hit.timeOfImpact, z: door.z };
        const centre = { x: feet.x, y: feet.y + PEDESTRIAN_SHAPE.feetToCentre + 0.05, z: feet.z };
        if (world.intersectionWithShape(centre, { x: 0, y: 0, z: 0, w: 1 }, shape, undefined, PAST_LIMBS)) continue;
        const byNearness = nodes.map((node, index) => ({ index, metres: between(node.position, feet) })).sort((a, b) => a.metres - b.metres);
        const away = byNearness.find(({ index }) => between(nodes[index]!.position, fire) > between(feet, fire)) ?? byNearness[0]!;
        // Bound for that corner, and on from it any way but back towards the fire.
        const pedestrian = add(centre, away.index, away.index, facing);
        scare(pedestrian, fire, true);
        return true;
      }
      return false;
    },

    /** How many Pedestrians there should be about the Player at the Time of Day `minutes`. */
    wanted(minutes: number) {
      const night = minutes >= PEDESTRIANS.nightFrom || minutes < PEDESTRIANS.nightTo;
      return night ? PEDESTRIANS.night : PEDESTRIANS.day;
    },

    /**
     * One step: those too far away go, and those that have lain long enough (or out of the Player's sight); new ones
     * appear out of sight (up to as many as are wanted); Vehicles push aside those they touch, and all walk on.
     */
    step(onlooker: Onlooker, minutes: number, { heard = [], speeding = [], burning = [] }: Alarms = {}) {
      for (const pedestrian of [...pedestrians]) {
        const feet = feetOf(pedestrian);
        if (between(feet, onlooker.feet) > PEDESTRIANS.gone) go(pedestrian);
        else if (pedestrian.down !== undefined) {
          pedestrian.down += STEP_SECONDS;
          pedestrian.ragdoll?.step(STEP_SECONDS);
          const forgotten = between(feet, onlooker.feet) >= HIT.outOfSight && unseen(feet, onlooker, LYING_HEIGHT);
          if (pedestrian.down >= HIT.lies || forgotten) go(pedestrian);
        }
      }
      // What scares them: the Player's shots and hits on Pedestrians, and Vehicles speeding along the sidewalk.
      const away = onlooker.feet;
      const within = (point: Vec3, metres: number) =>
        pedestrians.filter((pedestrian) => between(feetOf(pedestrian), point) <= metres);
      for (const event of heard) {
        if (event.type === 'shot') for (const pedestrian of within(event.from, FLEEING.shot)) scare(pedestrian, away);
        if (event.type === 'pedestrian-hit') {
          const struck = pedestrians.find(({ id }) => id === event.pedestrian);
          if (struck) scare(struck, away);
          for (const pedestrian of within(event.point, FLEEING.hit)) scare(pedestrian, away);
        }
      }
      for (const vehicle of speeding) {
        if (tileKindAt({ districts: districtsOf(layout) }, vehicle) !== 'sidewalk') continue;
        for (const pedestrian of within(vehicle, FLEEING.vehicle)) scare(pedestrian, away);
      }
      for (const fire of burning) for (const pedestrian of within(fire, FLEEING.fire)) scare(pedestrian, fire, true);

      const wanted = this.wanted(minutes);
      while (pedestrians.length < wanted && appear(onlooker));
      const everyone = [...pedestrians.map(feetOf), onlooker.feet];
      for (const pedestrian of pedestrians) {
        if (pedestrian.down !== undefined) continue;
        pushedAside(pedestrian, away);
        const mine = feetOf(pedestrian);
        walk(
          pedestrian,
          everyone.filter((other) => other.x !== mine.x || other.z !== mine.z),
          away,
        );
      }
    },

    snapshot(): PedestrianSnapshot[] {
      return pedestrians.map((pedestrian) => ({
        id: pedestrian.id,
        position: feetOf(pedestrian),
        facing: pedestrian.facing,
        state:
          pedestrian.down !== undefined
            ? 'down'
            : pedestrian.reeling > 0
              ? 'reeling'
              : pedestrian.fleeing
                ? 'fleeing'
                : pedestrian.standing > 0
                  ? 'standing'
                  : 'walking',
        speed: pedestrian.speed,
        ...(pedestrian.ragdoll && { ragdoll: pedestrian.ragdoll.pose() }),
      }));
    },
  };
}
