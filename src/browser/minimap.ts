import type { DistrictLayout } from '../game/district';
import type { GameSnapshot, Look } from '../game/game';
import { minimapRadius, toMinimap } from './plan';
import { drawDistrictPlan, drawPlayerArrow, PLAN_PIXELS_PER_METRE, planPixel, playerOnPlan } from './planImage';
import { PALETTE } from './scenery/palette';

/** How fast the Minimap zooms out on entering a Vehicle and back in on leaving it (1/s). */
const ZOOM_RATE = 2.5;

export interface Minimap {
  /** Draws the ground round the Player for this frame, turned with the look. */
  update(snapshot: GameSnapshot, look: Look, seconds: number): void;
  show(visible: boolean): void;
}

/** The Minimap: the District's plan in a round canvas, the Player in the middle and ahead always up. */
export function createMinimap(canvas: HTMLCanvasElement, district: DistrictLayout): Minimap {
  const plan = drawDistrictPlan(district);
  const context = canvas.getContext('2d')!;
  let radius: number | undefined;

  return {
    show(visible) {
      canvas.hidden = !visible;
    },
    update(snapshot, look, seconds) {
      if (canvas.hidden) return;
      const size = Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio, 2));
      if (size === 0) return;
      if (canvas.width !== size) canvas.width = canvas.height = size;

      const target = minimapRadius(snapshot.player.mode);
      radius = radius === undefined ? target : radius + (target - radius) * Math.min(1, ZOOM_RATE * seconds);
      const { position, facing } = playerOnPlan(snapshot);
      const half = size / 2;
      const pixelsPerMetre = half / radius;

      context.save();
      context.clearRect(0, 0, size, size);
      context.beginPath();
      context.arc(half, half, half, 0, Math.PI * 2);
      context.clip();
      context.fillStyle = PALETTE.surfaces['deep-water'];
      context.fill();

      // The plan turned so the look points up: the look's yaw turns the plan the same way round the Player.
      const centre = planPixel(district, position);
      context.translate(half, half);
      context.rotate(look.yaw);
      context.scale(pixelsPerMetre / PLAN_PIXELS_PER_METRE, pixelsPerMetre / PLAN_PIXELS_PER_METRE);
      context.translate(-centre.x, -centre.z);
      context.globalAlpha = 0.88;
      context.drawImage(plan, 0, 0);
      context.restore();

      context.save();
      context.translate(half, half);
      context.rotate(look.yaw - facing);
      drawPlayerArrow(context, size * 0.09);
      context.restore();

      // North on the rim.
      const north = toMinimap({ x: position.x, z: position.z - 1 }, { centre: position, yaw: look.yaw, radius: 1 });
      const rim = half - size * 0.08;
      context.font = `800 ${Math.round(size * 0.085)}px system-ui, sans-serif`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.lineWidth = size * 0.02;
      context.strokeStyle = PALETTE.plan.playerEdge;
      context.fillStyle = PALETTE.plan.north;
      context.strokeText('N', half + north.x * rim, half + north.y * rim);
      context.fillText('N', half + north.x * rim, half + north.y * rim);
    },
  };
}
