import type { CityLayout } from '../game/district';
import type { GameSnapshot } from '../game/game';
import { distanceText } from '../game/destination';
import { groundDistance } from '../game/geometry';
import { minimapRadius, pinnedToMinimap, toMinimap } from './plan';
import { drawPlaceIcon, iconedPlaces } from './placeIcons';
import {
  drawCityPlan,
  drawPlayerArrow,
  outlinedText,
  pixelRatio,
  PLAN_PIXELS_PER_METRE,
  planPixel,
  playerOnPlan,
} from './planImage';
import { LIVERIES } from './livery';
import { PALETTE } from './scenery/palette';

/** How fast the Minimap zooms out on entering a Vehicle and back in on leaving it (1/s). */
const ZOOM_RATE = 2.5;
/** The margin round the plan for the frame's glow and the N's badge on it, as a share of the canvas. */
const MARGIN = 0.085;
/** The named places' icons on it, and the Destination's, as a share of its canvas (radius). */
const ICON = { place: 0.05, destination: 0.068 };

/** A Rival's dot on it, as a share of its canvas (radius). */
const DOT = 0.024;

/** The Minimap in the HUD. */
export interface Minimap {
  /** Draws the ground round the Player for this frame, turned with the look. */
  update(snapshot: GameSnapshot): void;
  /** Shows it while playing (and the Destination's name under it); hides it on the overlay screens and the Map Screen. */
  show(visible: boolean): void;
}

/**
 * The Minimap: the City's plan in a round canvas, the Player in the middle and ahead always up, the named places on it
 * by their icons, and the Destination always (at its edge when further off); under it, in `caption`, the
 * Destination's name and how far it is.
 */
export function createMinimap(canvas: HTMLCanvasElement, caption: HTMLElement, city: CityLayout): Minimap {
  const plan = drawCityPlan(city);
  const places = iconedPlaces(city);
  const context = canvas.getContext('2d')!;
  let radius: number | undefined;
  let lastFrame: number | undefined;

  return {
    show(visible) {
      canvas.hidden = !visible;
      if (!visible) caption.hidden = true;
      lastFrame = undefined;
    },
    update(snapshot) {
      if (canvas.hidden) return;
      const size = Math.round(canvas.clientWidth * pixelRatio());
      if (size === 0) return;
      if (canvas.width !== size) canvas.width = canvas.height = size;

      const now = performance.now();
      const seconds = lastFrame === undefined ? 0 : (now - lastFrame) / 1000;
      lastFrame = now;
      const target = minimapRadius(snapshot.player.mode);
      radius = radius === undefined ? target : radius + (target - radius) * Math.min(1, ZOOM_RATE * seconds);

      const { look } = snapshot;
      const { position, facing } = playerOnPlan(snapshot);
      const half = size / 2;
      const rim = half - size * MARGIN;
      const scale = rim / radius / PLAN_PIXELS_PER_METRE;

      context.clearRect(0, 0, size, size);
      context.save();
      context.beginPath();
      context.arc(half, half, rim, 0, Math.PI * 2);
      context.clip();
      context.fillStyle = PALETTE.plan.backing;
      context.fill();
      // The plan turned so the look points up: turning by the look's yaw brings what lies ahead to the top.
      const centre = planPixel(city, position);
      context.translate(half, half);
      context.rotate(look.yaw);
      context.scale(scale, scale);
      context.translate(-centre.x, -centre.y);
      context.globalAlpha = PALETTE.plan.planOpacity;
      context.drawImage(plan, 0, 0);
      context.restore();

      // The named places within it, upright; then the Destination over them, pinned to the edge when further off.
      const view = { centre: position, yaw: look.yaw, radius };
      const destination = places.find(({ name }) => name === snapshot.destination);
      for (const place of places) {
        if (place === destination) continue;
        const iconRadius = size * ICON.place;
        const at = toMinimap(place.position, view);
        if (Math.hypot(at.x, at.y) > 1 - iconRadius / rim) continue;
        drawPlaceIcon(context, place.icon, half + at.x * rim, half + at.y * rim, iconRadius);
      }
      if (destination) {
        const iconRadius = size * ICON.destination;
        const at = pinnedToMinimap(destination.position, view, 1 - iconRadius / rim);
        drawPlaceIcon(context, destination.icon, half + at.x * rim, half + at.y * rim, iconRadius, 'destination');
      }
      caption.hidden = !destination;
      if (destination) {
        caption.textContent = `${destination.label} · ${distanceText(groundDistance(position, destination.position))}`;
      }

      // The Rivals, each a dot of their livery's colour.
      for (const { rival, position: theirs } of snapshot.race?.rivals ?? []) {
        const at = toMinimap(theirs, view);
        if (Math.hypot(at.x, at.y) > 1) continue;
        context.beginPath();
        context.arc(half + at.x * rim, half + at.y * rim, size * DOT, 0, Math.PI * 2);
        context.fillStyle = LIVERIES[rival]!.body;
        context.strokeStyle = PALETTE.plan.label;
        context.lineWidth = size * 0.008;
        context.fill();
        context.stroke();
      }

      // The arrow shows which way the Player (or their Vehicle) faces, against the look.
      drawPlayerArrow(context, half, half, look.yaw - facing, size * 0.09);

      // The neon frame, glowing.
      context.save();
      context.beginPath();
      context.arc(half, half, rim, 0, Math.PI * 2);
      context.lineWidth = size * 0.016;
      context.strokeStyle = PALETTE.plan.frame;
      context.shadowColor = PALETTE.plan.glow;
      context.shadowBlur = size * 0.05;
      context.stroke();
      context.restore();

      // N in a round badge sitting on the frame, where north is.
      const north = toMinimap({ x: position.x, z: position.z - 1 }, { centre: position, yaw: look.yaw, radius: 1 });
      const badge = { x: half + north.x * rim, y: half + north.y * rim, radius: size * 0.068 };
      context.beginPath();
      context.arc(badge.x, badge.y, badge.radius, 0, Math.PI * 2);
      context.fillStyle = PALETTE.plan.badge;
      context.fill();
      context.lineWidth = size * 0.012;
      context.strokeStyle = PALETTE.plan.frame;
      context.stroke();
      context.font = `800 ${Math.round(size * 0.075)}px system-ui, sans-serif`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      outlinedText(context, 'N', badge.x, badge.y + size * 0.004, PALETTE.plan.north, size * 0.015);
    },
  };
}
