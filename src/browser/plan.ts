import type { GroundPoint } from '../game/district';
import type { PlayerMode } from '../game/game';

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

/**
 * Where a point falls on the Minimap (as `toMinimap`), but never further out than `edge` (a share of its rim): one
 * beyond it is pinned there, in its direction.
 */
export function pinnedToMinimap(point: GroundPoint, view: MinimapView, edge: number) {
  const at = toMinimap(point, view);
  const out = Math.hypot(at.x, at.y);
  return out <= edge ? at : { x: (at.x / out) * edge, y: (at.y / out) * edge };
}
