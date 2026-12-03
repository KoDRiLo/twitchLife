/** Signed smallest rotation from `from` to `to`, in -PI..PI radians. */
export function angleBetween(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** Interpolates between two angles along the shorter way round. */
export function lerpAngle(from: number, to: number, alpha: number): number {
  return from + angleBetween(from, to) * alpha;
}
