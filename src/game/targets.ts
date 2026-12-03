import RAPIER from '@dimforge/rapier3d-compat';
import type { DistrictLayout, PropKind } from './district';
import type { Vec3 } from './geometry';
import { clamp } from './numbers';
import {
  STEP_SECONDS,
  type DummySnapshot,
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

/** A blow to a target: the damage it does and how hard (m/s) it pushes the target, or what is left of it, away. */
export interface Blow {
  damage: number;
  push: Vec3;
}

/** What a target is: a Target Dummy, or a Breakable Prop of some kind. */
type TargetType = 'target-dummy' | PropKind;

/** Each type of target: its body on its spot (centred halfway up, grown by `grow` metres all round), its height and
 * how much damage it takes before it breaks. */
const TARGET_TYPES: Record<TargetType, { body(grow: number): RAPIER.Shape; height: number; strength: number }> = {
  'target-dummy': {
    body: (grow) => new RAPIER.Capsule(DUMMY_SHAPE.halfHeight, DUMMY_SHAPE.radius + grow),
    height: DUMMY_SHAPE.height,
    strength: 100,
  },
  crate: { ...propBody(PROP_SHAPES.crate), strength: 40 },
  hydrant: { ...propBody(PROP_SHAPES.hydrant), strength: 80 },
  'lamp-post': { ...propBody(PROP_SHAPES['lamp-post']), strength: 120 },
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
 * Everything on the District's Landmarks that can be hit and broken: Target Dummies (knocked down) and Breakable Props
 * (destroyed). A broken target Respawns on its spot after a while, once nothing stands there.
 */
export function createTargets(world: RAPIER.World, district: DistrictLayout) {
  const targets: Target[] = district.landmarks.flatMap(({ name, kind, position, prop }): Target[] => {
    if (kind !== 'target-dummy' && kind !== 'breakable-prop') return [];
    const type: TargetType = kind === 'target-dummy' ? kind : prop!;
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
      target.strength -= blow.damage;
      if (standing(target)) return;
      target.collider.setEnabled(false);
      target.respawnIn = RESPAWN_SECONDS;
      const push = { ...blow.push };
      emit(
        isDummy(target)
          ? { type: 'dummy-knocked-down', tick, dummy: id, push }
          : { type: 'prop-destroyed', tick, prop: id, push },
      );
    },

    /** Counts down broken targets; one Respawns when its time is up and nothing stands on its spot. */
    step(tick: number, emit: (event: GameEvent) => void) {
      for (const target of targets) {
        if (standing(target)) continue;
        target.respawnIn = Math.max(0, target.respawnIn - STEP_SECONDS);
        if (target.respawnIn > 0 || spotTaken(target)) continue;
        target.strength = target.fullStrength;
        target.collider.setEnabled(true);
        const subject: RespawnSubject = isDummy(target) ? 'target-dummy' : 'breakable-prop';
        emit({ type: 'respawn', tick, subject, landmark: target.id });
      }
    },

    dummies: (): DummySnapshot[] =>
      targets
        .filter(isDummy)
        .map((target) => ({ ...snapshot(target), state: standing(target) ? 'standing' : 'down' })),

    props: (): PropSnapshot[] =>
      targets.flatMap((target) =>
        target.type === 'target-dummy'
          ? []
          : [{ ...snapshot(target), prop: target.type, state: standing(target) ? 'intact' : 'destroyed' }],
      ),
  };
}

export type Targets = ReturnType<typeof createTargets>;
