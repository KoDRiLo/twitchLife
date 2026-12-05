import { describe, expect, it } from 'vitest';
import { minimapRadius, pinnedToMinimap, toMinimap } from './plan';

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

  it('a point beyond the Minimap is pinned to its edge, in its direction; one within it stays where it is', () => {
    const view = { centre: player, yaw: 0, radius: 60 };
    // 600 m due north: straight up, at the edge (0.9 of the way out).
    near(pinnedToMinimap({ x: 10, z: -580 }, view, 0.9), { x: 0, y: -0.9 });
    // 300 m east and 300 m south: down and to the right, along the diagonal.
    near(pinnedToMinimap({ x: 310, z: 320 }, view, 0.9), { x: 0.9 / Math.SQRT2, y: 0.9 / Math.SQRT2 });
    // 30 m north: halfway up, as it is.
    near(pinnedToMinimap({ x: 10, z: -10 }, view, 0.9), { x: 0, y: -0.5 });
  });
});
