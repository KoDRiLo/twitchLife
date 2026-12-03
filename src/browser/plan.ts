import type { PlayerMode } from '../game/game';

/** Where on the ground, in metres. */
export interface GroundPoint {
  x: number;
  z: number;
}

/** What the Minimap shows: the ground within `radius` metres of `centre`, turned so that `yaw`'s view points up. */
export interface MinimapView {
  centre: GroundPoint;
  /** The look's yaw (rad; 0 looks north, -Z, and positive turns left). */
  yaw: number;
  radius: number;
}

/** How far the Minimap reaches (m): further in a Vehicle, to see ahead at speed. */
export const minimapRadius = (mode: PlayerMode) => (mode === 'on-foot' ? 60 : 120);

/**
 * Where a point on the ground falls on the Minimap: (0, 0) is its middle (the Player) and its rim is 1 away; +x is
 * to the right and -y is up the screen, which is straight ahead along the view.
 */
export function toMinimap(point: GroundPoint, { centre, yaw, radius }: MinimapView) {
  const dx = point.x - centre.x;
  const dz = point.z - centre.z;
  const ahead = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
  const right = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  return { x: right / radius, y: -ahead / radius };
}
