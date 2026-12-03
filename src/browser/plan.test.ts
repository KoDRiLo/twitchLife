import { describe, expect, it } from 'vitest';
import { minimapRadius, toMinimap } from './plan';

/** (0, 0) is the Minimap's middle and its rim is 1 away; right is +x and up the screen is -y. */
const near = (actual: { x: number; y: number }, expected: { x: number; y: number }) => {
  expect(actual.x).toBeCloseTo(expected.x, 6);
  expect(actual.y).toBeCloseTo(expected.y, 6);
};

describe('Minimap plan', () => {
  const player = { x: 10, z: 20 };

  it('looking north, north is up and east is to the right', () => {
    const view = { centre: player, yaw: 0, radius: 60 };
    near(toMinimap({ x: 10, z: -10 }, view), { x: 0, y: -0.5 });
    near(toMinimap({ x: 40, z: 20 }, view), { x: 0.5, y: 0 });
  });

  it('turns with the view: what is ahead is always up', () => {
    // Looking west (yaw +90° turns left from north): west is ahead, so up; north is then on the right.
    const view = { centre: player, yaw: Math.PI / 2, radius: 60 };
    near(toMinimap({ x: -20, z: 20 }, view), { x: 0, y: -0.5 });
    near(toMinimap({ x: 10, z: -10 }, view), { x: 0.5, y: 0 });

    // Looking south-east, a point 30 m ahead along the view is straight up.
    const yaw = (-3 * Math.PI) / 4;
    const ahead = { x: player.x - Math.sin(yaw) * 30, z: player.z - Math.cos(yaw) * 30 };
    near(toMinimap(ahead, { centre: player, yaw, radius: 60 }), { x: 0, y: -0.5 });
  });

  it('shows 60 m around the Player on foot and 120 m in a Vehicle', () => {
    expect(minimapRadius('on-foot')).toBe(60);
    expect(minimapRadius('in-vehicle')).toBe(120);
    near(toMinimap({ x: 10, z: -10 }, { centre: player, yaw: 0, radius: minimapRadius('in-vehicle') }), {
      x: 0,
      y: -0.25,
    });
  });
});
