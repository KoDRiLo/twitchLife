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
