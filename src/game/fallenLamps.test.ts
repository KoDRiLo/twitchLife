import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { createFallenLamps, FALLEN_LAMP } from './fallenLamps';
import { rotate, type Vec3 } from './geometry';
import { GRAVITY, STEP_SECONDS, type FallenLampSnapshot, type GameEvent } from './model';
import { createVehicleBody } from './vehicle';
import { VEHICLE_TYPES } from './vehicleTypes';

beforeAll(() => RAPIER.init());

/** Flat ground with its top at y = 0, and the street lamps knocked down on it. */
function ground() {
  const world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
  world.timestep = STEP_SECONDS;
  world.createCollider(RAPIER.ColliderDesc.cuboid(200, 1, 200).setTranslation(0, -1, 0));
  world.step();
  const lamps = createFallenLamps(world);
  const events: GameEvent[] = [];
  let tick = 0;
  /** Steps the lamps and the world for `seconds`, `each` step first. */
  const run = (seconds: number, each: () => void = () => {}) => {
    for (let i = 0; i < Math.round(seconds / STEP_SECONDS); i++) {
      each();
      lamps.step(++tick, (event) => events.push(event));
      world.step();
    }
  };
  return { world, lamps, events, run };
}

/** The middle of a fallen lamp's pole, 2.5 m from its foot along it. */
const middleOf = ({ foot, rotation }: FallenLampSnapshot): Vec3 => {
  const way = rotate(rotation, { x: 0, y: 2.5, z: 0 });
  return { x: foot.x + way.x, y: foot.y + way.y, z: foot.z + way.z };
};

describe('A fallen street lamp', () => {
  it('lying where it came to rest, keeps still: it does not roll', () => {
    const { lamps, run } = ground();
    lamps.knockDown('lamp', { x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 });
    run(3);
    const lying = middleOf(lamps.snapshot()[0]!);
    run(3);
    const later = middleOf(lamps.snapshot()[0]!);
    expect(lying.y).toBeLessThan(0.2);
    expect(Math.hypot(later.x - lying.x, later.z - lying.z)).toBeLessThan(0.02);
  });

  it("a Vehicle driven over it bumps over it on its wheels, and drives on upright", () => {
    const { world, lamps, run } = ground();
    // Knocked down eastwards: it lies across the way north.
    lamps.knockDown('lamp', { x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 });
    run(3);
    const lying = middleOf(lamps.snapshot()[0]!);
    const car = createVehicleBody(world, VEHICLE_TYPES['sedan-classic'], { x: lying.x, y: 0, z: lying.z + 12 }, 0);
    run(1, () => car.step({ throttle: 0, steer: 0, handbrake: true }));
    const level = car.position().y;
    let highest = level;
    run(4, () => {
      const { x, z } = car.velocity();
      car.step({ throttle: Math.hypot(x, z) < 6 ? 1 : 0, steer: 0, handbrake: false });
      highest = Math.max(highest, car.position().y);
    });
    expect(highest - level).toBeGreaterThan(0.01);
    expect(car.position().z).toBeLessThan(lying.z - 5);
    expect(car.flipped()).toBe(false);
  });

  it(`is gone ${FALLEN_LAMP.lies} s after it was knocked down, leaving nothing of itself behind`, () => {
    const { world, lamps, run } = ground();
    const before = { bodies: world.bodies.len(), colliders: world.colliders.len() };
    lamps.knockDown('lamp', { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -8 });
    run(FALLEN_LAMP.lies - 0.1);
    expect(lamps.snapshot()).toHaveLength(1);
    run(0.2);
    expect(lamps.snapshot()).toHaveLength(0);
    expect({ bodies: world.bodies.len(), colliders: world.colliders.len() }).toEqual(before);
  });
});
