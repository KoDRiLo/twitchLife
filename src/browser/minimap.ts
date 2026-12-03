import type { DistrictLayout } from '../game/district';
import type { GameSnapshot } from '../game/game';
import { minimapRadius, toMinimap } from './plan';
import {
  drawDistrictPlan,
  drawPlayerArrow,
  outlinedText,
  pixelRatio,
  PLAN_PIXELS_PER_METRE,
  planPixel,
  playerOnPlan,
} from './planImage';
import { PALETTE } from './scenery/palette';

/** How fast the Minimap zooms out on entering a Vehicle and back in on leaving it (1/s). */
const ZOOM_RATE = 2.5;
/** The margin round the plan for the frame's glow and the N's badge on it, as a share of the canvas. */
const MARGIN = 0.085;

/** The Minimap in the HUD. */
export interface Minimap {
  /** Draws the ground round the Player for this frame, turned with the look. */
  update(snapshot: GameSnapshot): void;
  /** Shows it while playing; hides it on the overlay screens and the Map Screen. */
  show(visible: boolean): void;
}

/** The Minimap: the District's plan in a round canvas, the Player in the middle and ahead always up. */
export function createMinimap(canvas: HTMLCanvasElement, district: DistrictLayout): Minimap {
  const plan = drawDistrictPlan(district);
  const context = canvas.getContext('2d')!;
  let radius: number | undefined;
  let lastFrame: number | undefined;

  return {
    show(visible) {
      canvas.hidden = !visible;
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
      const centre = planPixel(district, position);
      context.translate(half, half);
      context.rotate(look.yaw);
      context.scale(scale, scale);
      context.translate(-centre.x, -centre.y);
      context.globalAlpha = PALETTE.plan.planOpacity;
      context.drawImage(plan, 0, 0);
      context.restore();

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
