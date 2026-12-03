import type { DistrictLayout } from '../game/district';
import type { GameSnapshot } from '../game/game';
import { drawDistrictPlan, drawPlayerArrow, planPixel, playerOnPlan } from './planImage';
import { PALETTE } from './scenery/palette';

/** The key that opens and closes the Map Screen (KeyboardEvent.code). */
const MAP_KEY = 'KeyM';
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
  const places = district.landmarks.filter(({ label }) => label !== undefined);
  const open = () => !screen.hidden;

  const close = (resume: boolean) => {
    if (!open()) return;
    screen.hidden = true;
    onClose(resume);
  };

  window.addEventListener('keydown', (event) => {
    if (event.code !== MAP_KEY || event.repeat || document.pointerLockElement !== canvas) return;
    event.preventDefault();
    if (open()) {
      close(true);
      return;
    }
    screen.hidden = false;
    draw(target, plan, district, places, snapshot());
    onOpen();
  });
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement !== canvas) close(false);
  });
  window.addEventListener('resize', () => {
    if (open()) draw(target, plan, district, places, snapshot());
  });
}

function draw(
  target: HTMLCanvasElement,
  plan: HTMLCanvasElement,
  district: DistrictLayout,
  places: DistrictLayout['landmarks'],
  snapshot: GameSnapshot,
) {
  const ratio = Math.min(window.devicePixelRatio, 2);
  target.width = Math.round(target.clientWidth * ratio);
  target.height = Math.round(target.clientHeight * ratio);
  const context = target.getContext('2d')!;
  const scale = Math.min((target.width * FILL) / plan.width, (target.height * FILL) / plan.height);
  const left = (target.width - plan.width * scale) / 2;
  const top = (target.height - plan.height * scale) / 2;
  const onScreen = (point: { x: number; z: number }) => {
    const pixel = planPixel(district, point);
    return { x: left + pixel.x * scale, y: top + pixel.z * scale };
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

  // The named places: a dot and the label above it.
  context.font = `800 ${Math.round(15 * ratio)}px system-ui, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'bottom';
  context.lineJoin = 'round';
  for (const { position, label } of places) {
    const { x, y } = onScreen(position);
    context.fillStyle = PALETTE.plan.glow;
    context.beginPath();
    context.arc(x, y, 4 * ratio, 0, Math.PI * 2);
    context.fill();
    context.lineWidth = 4 * ratio;
    context.strokeStyle = PALETTE.plan.playerEdge;
    context.strokeText(label!, x, y - 7 * ratio);
    context.fillStyle = PALETTE.plan.label;
    context.fillText(label!, x, y - 7 * ratio);
  }

  const { position, facing } = playerOnPlan(snapshot);
  const { x, y } = onScreen(position);
  context.save();
  context.translate(x, y);
  context.rotate(-facing);
  drawPlayerArrow(context, 22 * ratio);
  context.restore();
}
