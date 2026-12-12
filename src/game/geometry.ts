export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** An axis-aligned box. */
export interface Box {
  center: Vec3;
  halfExtents: Vec3;
}

/** A rotation as a unit quaternion. */
export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

/** `v` rotated by the unit quaternion `q`. */
export function rotate(q: Quat, v: Vec3): Vec3 {
  // v' = v + 2w (q × v) + 2 q × (q × v)
  const cx = q.y * v.z - q.z * v.y;
  const cy = q.z * v.x - q.x * v.z;
  const cz = q.x * v.y - q.y * v.x;
  return {
    x: v.x + 2 * (q.w * cx + q.y * cz - q.z * cy),
    y: v.y + 2 * (q.w * cy + q.z * cx - q.x * cz),
    z: v.z + 2 * (q.w * cz + q.x * cy - q.y * cx),
  };
}

/** The rotation by `angle` (rad) about the unit `axis`, turning anticlockwise as seen from where it points. */
export function aboutAxis(axis: Vec3, angle: number): Quat {
  const s = Math.sin(angle / 2);
  return { x: axis.x * s, y: axis.y * s, z: axis.z * s, w: Math.cos(angle / 2) };
}

/** The rotation `b` and then `a` (the product a·b of the two unit quaternions). */
export function compose(a: Quat, b: Quat): Quat {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

/** Distance between two points on the ground plane (ignoring height). */
export const groundDistance = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);

/** Straight-line distance between two points. */
export const distance = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** `v` scaled to length 1. */
export function unit(v: Vec3): Vec3 {
  const length = Math.hypot(v.x, v.y, v.z);
  return { x: v.x / length, y: v.y / length, z: v.z / length };
}

export const cross = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});

/** The point `distance` from `from` along `direction`. */
export const along = (from: Vec3, direction: Vec3, distance: number): Vec3 => ({
  x: from.x + direction.x * distance,
  y: from.y + direction.y * distance,
  z: from.z + direction.z * distance,
});

export const scaled = (v: Vec3, factor: number): Vec3 => ({ x: v.x * factor, y: v.y * factor, z: v.z * factor });

/**
 * A slab `width` wide and `thickness` thick whose top runs straight from `from` to `to` (the middles of its two top
 * edges): a box turned to the run's heading and slope. A ramp, a slope of the seabed, a plank of a rope bridge.
 */
export function slabBetween(from: Vec3, to: Vec3, width: number, thickness: number): { box: Box; rotation: Quat } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const run = Math.hypot(dx, dz);
  // Turn about Y to the heading, then tip about the box's own X to the slope.
  const heading = Math.atan2(dx, dz);
  const tip = -Math.atan2(dy, run);
  const [sy, cy, sx, cx] = [Math.sin(heading / 2), Math.cos(heading / 2), Math.sin(tip / 2), Math.cos(tip / 2)];
  const rotation: Quat = { x: cy * sx, y: sy * cx, z: -sy * sx, w: cy * cx };
  const up = rotate(rotation, { x: 0, y: 1, z: 0 });
  const below = thickness / 2;
  return {
    box: {
      center: { x: (from.x + to.x) / 2 - up.x * below, y: (from.y + to.y) / 2 - up.y * below, z: (from.z + to.z) / 2 - up.z * below },
      halfExtents: { x: width / 2, y: thickness / 2, z: Math.hypot(run, dy) / 2 },
    },
    rotation,
  };
}
