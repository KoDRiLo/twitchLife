import type { DistrictLayout, Landmark, TileKind } from '../game/district';
import type { GameSnapshot } from '../game/game';
import type { GroundPoint } from './plan';
import { PALETTE } from './scenery/palette';

/** How finely the District's plan is drawn, in canvas pixels per metre. */
export const PLAN_PIXELS_PER_METRE = 2;

const TILE_COLOURS: Record<TileKind, string> = { ...PALETTE.surfaces, building: PALETTE.plan.building };

/** Canvas pixels per CSS pixel for the plans: sharp on dense screens, but no more than twice the work. */
export const pixelRatio = () => Math.min(window.devicePixelRatio, 2);

/** The District seen from above, north up: each tile in its colour, the Mall in its own. Drawn once. */
export function drawDistrictPlan(district: DistrictLayout): HTMLCanvasElement {
  const { grid } = district;
  const tile = grid.tileSize * PLAN_PIXELS_PER_METRE;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(district.width * PLAN_PIXELS_PER_METRE);
  canvas.height = Math.ceil(district.depth * PLAN_PIXELS_PER_METRE);
  const context = canvas.getContext('2d')!;
  grid.kinds.forEach((row, r) =>
    row.forEach((kind, c) => {
      context.fillStyle = TILE_COLOURS[kind];
      // A hair wider than the tile, so neighbours meet without seams.
      context.fillRect(c * tile, r * tile, tile + 0.5, tile + 0.5);
    }),
  );
  context.fillStyle = PALETTE.plan.mall;
  for (const { kind, box } of district.solids) {
    if (kind !== 'mall') continue;
    const { center, halfExtents: half } = box;
    const corner = planPixel(district, { x: center.x - half.x, z: center.z - half.z });
    context.fillRect(corner.x, corner.y, half.x * 2 * PLAN_PIXELS_PER_METRE, half.z * 2 * PLAN_PIXELS_PER_METRE);
  }
  return canvas;
}

/** Where a point on the ground is on the District's plan image, in its pixels (y down the image, to the south). */
export const planPixel = (district: DistrictLayout, point: GroundPoint) => ({
  x: (point.x + district.width / 2) * PLAN_PIXELS_PER_METRE,
  y: (point.z + district.depth / 2) * PLAN_PIXELS_PER_METRE,
});

/** The District's Landmarks that have a name to show on the Map Screen. */
export const labelledPlaces = (district: DistrictLayout) =>
  district.landmarks.filter((landmark): landmark is Landmark & { label: string } => landmark.label !== undefined);

/** Where the Player is and which way they face (yaw): their Vehicle's, while sitting in one. */
export function playerOnPlan({ player, vehicles }: GameSnapshot) {
  const vehicle = player.mode === 'in-vehicle' ? vehicles.find(({ id }) => id === player.vehicle) : undefined;
  return vehicle
    ? { position: vehicle.position, facing: vehicle.heading }
    : { position: player.position, facing: player.facing };
}

/**
 * The Player's arrow at (x, y), `size` pixels long, pointing up the screen turned by `turn` (rad, clockwise on
 * screen).
 */
export function drawPlayerArrow(context: CanvasRenderingContext2D, x: number, y: number, turn: number, size: number) {
  context.save();
  context.translate(x, y);
  context.rotate(turn);
  context.beginPath();
  context.moveTo(0, -size * 0.6);
  context.lineTo(size * 0.42, size * 0.4);
  context.lineTo(0, size * 0.18);
  context.lineTo(-size * 0.42, size * 0.4);
  context.closePath();
  context.fillStyle = PALETTE.plan.player;
  context.strokeStyle = PALETTE.plan.outline;
  context.lineWidth = Math.max(1.5, size * 0.1);
  context.lineJoin = 'round';
  context.stroke();
  context.fill();
  context.restore();
}

/** Text in `colour` with a dark outline `outline` pixels wide, so it reads over any tile; set the font first. */
export function outlinedText(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  colour: string,
  outline: number,
) {
  context.lineJoin = 'round';
  context.lineWidth = outline;
  context.strokeStyle = PALETTE.plan.outline;
  context.strokeText(text, x, y);
  context.fillStyle = colour;
  context.fillText(text, x, y);
}
