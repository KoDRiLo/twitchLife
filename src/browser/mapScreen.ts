import type { DistrictLayout } from '../game/district';
import type { GameSnapshot } from '../game/game';
import { MAP_KEYS } from './input';
import type { GroundPoint } from './plan';
import {
  drawDistrictPlan,
  drawPlayerArrow,
  labelledPlaces,
  outlinedText,
  pixelRatio,
  planPixel,
  playerOnPlan,
} from './planImage';
import { PALETTE } from './scenery/palette';

/** The share of the screen the District's plan may fill. */
const FILL = 0.86;

/**
 * The Map Screen: M (while playing) shows the whole District's plan, north up, with the Player and the named places,
 * and pauses the game until M again. Losing the pointer (Esc) closes it and leaves the pause screen to take over.
 */
export function connectMapScreen(options: {
  canvas: HTMLCanvasElement;
  screen: HTMLElement;
  plan: HTMLCanvasElement;
  district: DistrictLayout;
  snapshot(): GameSnapshot;
  onOpen(): void;
  /** `resume`: whether play goes on (M), or stays paused for the pause screen (the pointer was lost). */
  onClose(resume: boolean): void;
}) {
  const { canvas, screen, plan: target, district, snapshot, onOpen, onClose } = options;
  const plan = drawDistrictPlan(district);
  const places = labelledPlaces(district);
  const isOpen = () => !screen.hidden;
  const redraw = () => draw(target, plan, district, places, snapshot());

  const close = (resume: boolean) => {
    if (!isOpen()) return;
    screen.hidden = true;
    onClose(resume);
  };

  window.addEventListener('keydown', (event) => {
    if (!MAP_KEYS.includes(event.code) || event.repeat || document.pointerLockElement !== canvas) return;
    if (isOpen()) {
      close(true);
      return;
    }
    screen.hidden = false;
    redraw();
    onOpen();
  });
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement !== canvas) close(false);
  });
  window.addEventListener('resize', () => {
    if (isOpen()) redraw();
  });
}

function draw(
  target: HTMLCanvasElement,
  plan: HTMLCanvasElement,
  district: DistrictLayout,
  places: ReturnType<typeof labelledPlaces>,
  snapshot: GameSnapshot,
) {
  const ratio = pixelRatio();
  target.width = Math.round(target.clientWidth * ratio);
  target.height = Math.round(target.clientHeight * ratio);
  const context = target.getContext('2d')!;
  const scale = Math.min((target.width * FILL) / plan.width, (target.height * FILL) / plan.height);
  const left = (target.width - plan.width * scale) / 2;
  const top = (target.height - plan.height * scale) / 2;
  const onScreen = (point: GroundPoint) => {
    const pixel = planPixel(district, point);
    return { x: left + pixel.x * scale, y: top + pixel.y * scale };
  };

  context.clearRect(0, 0, target.width, target.height);
  context.save();
  context.shadowColor = PALETTE.plan.glow;
  context.shadowBlur = 24 * ratio;
  context.strokeStyle = PALETTE.plan.frame;
  context.lineWidth = 4 * ratio;
  context.strokeRect(left, top, plan.width * scale, plan.height * scale);
  context.restore();
  context.drawImage(plan, left, top, plan.width * scale, plan.height * scale);

  // The named places: a dot and the name above it.
  context.font = `800 ${Math.round(15 * ratio)}px system-ui, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'bottom';
  for (const { position, label } of places) {
    const { x, y } = onScreen(position);
    context.fillStyle = PALETTE.plan.glow;
    context.beginPath();
    context.arc(x, y, 4 * ratio, 0, Math.PI * 2);
    context.fill();
    outlinedText(context, label, x, y - 7 * ratio, PALETTE.plan.label, 4 * ratio);
  }

  // North is up, so the arrow turns by the facing alone (positive yaw turns left: anticlockwise on screen).
  const { position, facing } = playerOnPlan(snapshot);
  const player = onScreen(position);
  drawPlayerArrow(context, player.x, player.y, -facing, 22 * ratio);
}
