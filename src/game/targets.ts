import RAPIER from '@dimforge/rapier3d-compat';
import type { PropKind, WorldLayout } from './district';
import { createFallenLamps } from './fallenLamps';
import { FIXTURE_SHAPES, streetLamps } from './fixtures';
import type { Vec3 } from './geometry';
import { clamp } from './numbers';
import {
  STEP_SECONDS,
  type DummySnapshot,
  type FallenLampSnapshot,
  type GameEvent,
  type LandmarkName,
  type PropSnapshot,
  type RespawnSubject,
} from './model';

const DUMMY_RADIUS = 0.3;
const DUMMY_HALF_HEIGHT = 0.55;
/** A Target Dummy's body: a standing capsule on its spot. */
export const DUMMY_SHAPE = {
  radius: DUMMY_RADIUS,
  halfHeight: DUMMY_HALF_HEIGHT,
  height: 2 * (DUMMY_RADIUS + DUMMY_HALF_HEIGHT),
} as const;

/** A Breakable Prop's body on its spot: a box (crates) or an upright cylinder (hydrants, lamp posts). */
export type PropShape =
  | { form: 'box'; halfWidth: number; height: number }
  | { form: 'cylinder'; radius: number; height: number };
export const PROP_SHAPES: Record<PropKind, PropShape> = {
  crate: { form: 'box', halfWidth: 0.45, height: 0.9 },
  hydrant: { form: 'cylinder', radius: 0.2, height: 0.8 },
  'lamp-post': { form: 'cylinder', radius: 0.12, height: 4.5 },
};

const RESPAWN_SECONDS = 10;
/** Gap that must stay free around a target's body for it to Respawn, in metres. */
const SPOT_CLEARANCE = 0.2;
/** How far above its base and below its top a blow aims at a target. */
const STRIKE_INSET = 0.1;

/**
 * A blow to a target: the damage it does and how hard (m/s) it pushes the target, or what is left of it, away; and
 * whether it is a Vehicle driven into it (only that breaks a lamp post), from where (the Vehicle's middle).
 */
export interface Blow {
  damage: number;
  push: Vec3;
  byVehicle?: boolean;
  from?: Vec3;
}

/** What a target is: a Target Dummy, a Breakable Prop of some kind, or a street lamp. */
type TargetType = 'target-dummy' | PropKind | 'street-lamp';

/**
 * Each type of target: its body on its spot (centred halfway up, grown by `grow` metres all round), its height, how
 * much damage it takes before it breaks, and whether only a Vehicle driven into it breaks it (Fists and the Firearms do
 * nothing to it).
 */
const TARGET_TYPES: Record<
  TargetType,
  { body(grow: number): RAPIER.Shape; height: number; strength: number; onlyByVehicle?: boolean }
> = {
  'target-dummy': {
    body: (grow) => new RAPIER.Capsule(DUMMY_SHAPE.halfHeight, DUMMY_SHAPE.radius + grow),
    height: DUMMY_SHAPE.height,
    strength: 100,
  },
  crate: { ...propBody(PROP_SHAPES.crate), strength: 40 },
  hydrant: { ...propBody(PROP_SHAPES.hydrant), strength: 80 },
  'lamp-post': { ...propBody(PROP_SHAPES['lamp-post']), strength: 120, onlyByVehicle: true },
  'street-lamp': {
    ...propBody({ form: 'cylinder', ...FIXTURE_SHAPES['street-lamp'] }),
    strength: 1,
    onlyByVehicle: true,
  },
};

function propBody(shape: PropShape) {
  return {
    height: shape.height,
    body: (grow: number) => {
      const half = shape.height / 2 + grow;
      return shape.form === 'box'
        ? new RAPIER.Cuboid(shape.halfWidth + grow, half, shape.halfWidth + grow)
        : new RAPIER.Cylinder(half, shape.radius + grow);
    },
  };
}

const isDummy = (target: Target) => target.type === 'target-dummy';
const isProp = (target: Target): target is Target & { type: PropKind } =>
  target.type !== 'target-dummy' && target.type !== 'street-lamp';

interface Target {
  id: LandmarkName;
  type: TargetType;
  spot: Vec3;
  height: number;
  collider: RAPIER.Collider;
  /** The body grown by the clearance: the room that must be free of the Player and the Vehicle for it to Respawn. */
  spotRoom: RAPIER.Shape;
  fullStrength: number;
  strength: number;
  respawnIn: number;
}

const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };

/**
 * Everything that can be hit and broken: on the Landmarks, Target Dummies (knocked down) and Breakable Props
 * (destroyed); and the street lamps (knocked down, by a Vehicle only: one falls, loose, see fallenLamps.ts). A broken
 * target Respawns on its spot after a while, once nothing stands there.
 */
export function createTargets(world: RAPIER.World, layout: WorldLayout) {
  const spots = [
    ...layout.landmarks.flatMap(({ name, kind, position, prop }) =>
      kind === 'target-dummy' || kind === 'breakable-prop'
        ? [{ name, type: (kind === 'target-dummy' ? kind : prop!) as TargetType, position }]
        : [],
    ),
    ...streetLamps(layout).map(({ id, fixture }) => ({ name: id, type: 'street-lamp' as const, position: fixture.position })),
  ];
  const targets: Target[] = spots.flatMap(({ name, type, position }): Target[] => {
    const { body, height, strength } = TARGET_TYPES[type];
    const centre = { x: position.x, y: position.y + height / 2, z: position.z };
    return [
      {
        id: name,
        type,
        spot: position,
        height,
        collider: world.createCollider(new RAPIER.ColliderDesc(body(0)).setTranslation(centre.x, centre.y, centre.z)),
        spotRoom: body(SPOT_CLEARANCE),
        fullStrength: strength,
        strength,
        respawnIn: 0,
      },
    ];
  });
  const fallenLamps = createFallenLamps(world);
  const byCollider = new Map(targets.map((target) => [target.collider.handle, target]));
  const byId = new Map(targets.map((target) => [target.id, target]));
  const standing = (target: Target) => target.strength > 0;

  /** Something that moves (the Player on foot, the Vehicle) is in the target's room on its spot. */
  const spotTaken = ({ collider, spotRoom }: Target) =>
    world.intersectionWithShape(collider.translation(), UPRIGHT, spotRoom, RAPIER.QueryFilterFlags.EXCLUDE_FIXED) !==
    null;

  const snapshot = ({ id, spot, respawnIn }: Target) => ({ id, position: { ...spot }, respawnIn });

  return {
    /** The standing target a collider belongs to, if any. */
    at(collider: RAPIER.Collider): LandmarkName | undefined {
      const target = byCollider.get(collider.handle);
      return target && standing(target) ? target.id : undefined;
    },

    /** The point on a target's upright axis to strike at from `from`: level with it, within the target's height. */
    strikePoint(id: LandmarkName, from: Vec3): Vec3 | undefined {
      const target = byId.get(id);
      if (!target) return undefined;
      const { spot, height } = target;
      return { x: spot.x, y: clamp(from.y, spot.y + STRIKE_INSET, spot.y + height - STRIKE_INSET), z: spot.z };
    },

    /** Lands a blow on a standing target; once its strength is gone it breaks. */
    damage(id: LandmarkName, blow: Blow, tick: number, emit: (event: GameEvent) => void) {
      const target = byId.get(id);
      if (!target || !standing(target)) return;
      if (TARGET_TYPES[target.type].onlyByVehicle && !blow.byVehicle) return;
      target.strength -= blow.damage;
      if (standing(target)) return;
      target.collider.setEnabled(false);
      target.respawnIn = RESPAWN_SECONDS;
      const push = { ...blow.push };
      if (target.type === 'street-lamp') fallenLamps.knockDown(id, target.spot, push);
      emit(
        isDummy(target)
          ? { type: 'dummy-knocked-down', tick, dummy: id, push }
          : target.type === 'street-lamp'
            ? { type: 'street-lamp-knocked-down', tick, lamp: id, position: { ...target.spot }, push }
            : { type: 'prop-destroyed', tick, prop: id, push },
      );
    },

    /**
     * Counts down broken targets; one Respawns when its time is up and nothing stands on its spot (nor lies there: a
     * fallen lamp). Before the world's step.
     */
    step(tick: number, emit: (event: GameEvent) => void) {
      fallenLamps.step(tick, emit);
      for (const target of targets) {
        if (standing(target)) continue;
        target.respawnIn = Math.max(0, target.respawnIn - STEP_SECONDS);
        if (target.respawnIn > 0 || spotTaken(target)) continue;
        target.strength = target.fullStrength;
        target.collider.setEnabled(true);
        const subject: RespawnSubject = isDummy(target)
          ? 'target-dummy'
          : target.type === 'street-lamp'
            ? 'street-lamp'
            : 'breakable-prop';
        emit({ type: 'respawn', tick, subject, landmark: target.id });
      }
    },

    dummies: (): DummySnapshot[] =>
      targets
        .filter(isDummy)
        .map((target) => ({ ...snapshot(target), state: standing(target) ? 'standing' : 'down' })),

    fallenLamps: (): FallenLampSnapshot[] => fallenLamps.snapshot(),

    props: (): PropSnapshot[] =>
      targets
        .filter(isProp)
        .map((target) => ({ ...snapshot(target), prop: target.type, state: standing(target) ? 'intact' : 'destroyed' })),
  };
}

export type Targets = ReturnType<typeof createTargets>;
