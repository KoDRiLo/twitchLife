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
  canvas.style.borderColor = PALETTE.plan.frame;
  canvas.style.boxShadow = `0 0 14px ${PALETTE.plan.glow}, 0 0 6px ${PALETTE.plan.frame}`;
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
      const scale = half / radius / PLAN_PIXELS_PER_METRE;

      context.save();
      context.clearRect(0, 0, size, size);
      context.beginPath();
      context.arc(half, half, half, 0, Math.PI * 2);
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

      const north = toMinimap({ x: position.x, z: position.z - 1 }, { centre: position, yaw: look.yaw, radius: 1 });
      const rim = half - size * 0.08;
      context.font = `800 ${Math.round(size * 0.085)}px system-ui, sans-serif`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      outlinedText(context, 'N', half + north.x * rim, half + north.y * rim, PALETTE.plan.north, size * 0.02);
    },
  };
}
