import type { DistrictLayout, TileKind } from '../game/district';
import type { GameSnapshot } from '../game/game';
import type { GroundPoint } from './plan';
import { PALETTE } from './scenery/palette';

/** How finely the District's plan is drawn, in canvas pixels per metre. */
export const PLAN_PIXELS_PER_METRE = 2;

const TILE_COLOURS: Record<TileKind, string> = { ...PALETTE.surfaces, building: PALETTE.plan.building };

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
    const { x, z } = planPixel(district, { x: box.center.x - box.halfExtents.x, z: box.center.z - box.halfExtents.z });
    context.fillRect(x, z, box.halfExtents.x * 2 * PLAN_PIXELS_PER_METRE, box.halfExtents.z * 2 * PLAN_PIXELS_PER_METRE);
  }
  return canvas;
}

/** Where a point on the ground is on the District's plan image, in its pixels. */
export const planPixel = (district: DistrictLayout, point: GroundPoint) => ({
  x: (point.x + district.width / 2) * PLAN_PIXELS_PER_METRE,
  z: (point.z + district.depth / 2) * PLAN_PIXELS_PER_METRE,
});

/** Where the Player is and which way they face (yaw): their Vehicle's, while sitting in one. */
export function playerOnPlan({ player, vehicles }: GameSnapshot) {
  const vehicle = player.mode === 'in-vehicle' ? vehicles.find(({ id }) => id === player.vehicle) : undefined;
  return vehicle
    ? { position: vehicle.position, facing: vehicle.heading }
    : { position: player.position, facing: player.facing };
}

/** The Player's arrow at (0, 0) pointing up the screen (-y), `size` pixels long. */
export function drawPlayerArrow(context: CanvasRenderingContext2D, size: number) {
  context.beginPath();
  context.moveTo(0, -size * 0.6);
  context.lineTo(size * 0.42, size * 0.4);
  context.lineTo(0, size * 0.18);
  context.lineTo(-size * 0.42, size * 0.4);
  context.closePath();
  context.fillStyle = PALETTE.plan.player;
  context.strokeStyle = PALETTE.plan.playerEdge;
  context.lineWidth = Math.max(1.5, size * 0.1);
  context.lineJoin = 'round';
  context.stroke();
  context.fill();
}
