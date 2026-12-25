import { tileCentre, type CityLayout, type GroundPoint, type SolidKind, type TileKind } from '../game/district';
import type { GameSnapshot } from '../game/game';
import { hillRadiusAt, ROPE_BRIDGE, ropeBridgeShape } from '../game/island';
import { besideTrack } from '../game/speedway';
import { PALETTE } from './scenery/palette';

/** How finely the City's plan is drawn, in canvas pixels per metre. */
export const PLAN_PIXELS_PER_METRE = 2;

const TILE_COLOURS: Record<TileKind, string> = {
  ...PALETTE.surfaces,
  cornfield: PALETTE.corn.plan,
  building: PALETTE.plan.building,
  fountain: PALETTE.fountain.water,
  crane: PALETTE.surfaces.quay,
  gate: PALETTE.surfaces.concrete,
  'bridge-road': PALETTE.bridge.road,
  'bridge-sidewalk': PALETTE.bridge.sidewalk,
};

/** Solids drawn over their tiles in a colour of their own. */
const SOLID_COLOURS: Partial<Record<SolidKind, string>> = {
  mall: PALETTE.plan.mall,
  warehouse: PALETTE.plan.warehouse,
  containers: PALETTE.plan.containers,
  crane: PALETTE.plan.crane,
  house: PALETTE.plan.house,
  hangar: PALETTE.plan.hangar,
  'guard-booth': PALETTE.plan.booth,
  hospital: PALETTE.plan.hospital,
  'hospital-canopy': PALETTE.plan.hospital,
  home: PALETTE.plan.home,
  'town-building': PALETTE.plan.building,
  mansion: PALETTE.plan.mansion,
  hedge: PALETTE.plan.hedge,
  'military-base': PALETTE.plan.militaryBase,
  pylon: PALETTE.plan.pylon,
  speedway: PALETTE.plan.speedway,
  lighthouse: PALETTE.lighthouse.red,
  'ship-hull': PALETTE.ship.hull,
  'ship-bridge': PALETTE.ship.bridge,
  'ship-cargo': PALETTE.plan.containers,
};
/** How high over the water an island turns from sand to green on the plans (m). */
const ISLAND_GREEN_FROM = 1;

/** Canvas pixels per CSS pixel for the plans: sharp on dense screens, but no more than twice the work. */
export const pixelRatio = () => Math.min(window.devicePixelRatio, 2);

/**
 * The City seen from above, north up: each District's tiles in their colours, the Mall, the harbour's warehouses,
 * containers and cranes, and Palm Grove's houses in their own; the Speedway's track; the islands, the rope bridges to them and the
 * lighthouse over the sea, which is all round. Drawn once.
 */
export function drawCityPlan(city: CityLayout): HTMLCanvasElement {
  const { bounds } = city;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((bounds.east - bounds.west) * PLAN_PIXELS_PER_METRE);
  canvas.height = Math.ceil((bounds.south - bounds.north) * PLAN_PIXELS_PER_METRE);
  const context = canvas.getContext('2d')!;
  // The open sea round and between the Districts.
  context.fillStyle = TILE_COLOURS['deep-water'];
  context.fillRect(0, 0, canvas.width, canvas.height);
  for (const district of city.districts) {
    const { grid } = district;
    const tile = grid.tileSize * PLAN_PIXELS_PER_METRE;
    grid.kinds.forEach((row, r) =>
      row.forEach((kind, c) => {
        const centre = tileCentre(district, r, c);
        const corner = planPixel(city, { x: centre.x - grid.tileSize / 2, z: centre.z - grid.tileSize / 2 });
        context.fillStyle = TILE_COLOURS[kind];
        // A hair wider than the tile, so neighbours meet without seams.
        context.fillRect(corner.x, corner.y, tile + 0.5, tile + 0.5);
      }),
    );
  }
  for (const hill of city.hills) {
    // The island where it rises out of the water: a ring of sand (or of rock, under cliffs) round its green.
    const centre = planPixel(city, hill.centre);
    const cliffs = (hill.height - hill.base) / (hill.foot - hill.top) > 1.5;
    const edge = cliffs ? PALETTE.rock.cliff : PALETTE.island.sand;
    for (const [height, colour] of [[city.waterLevel, edge], [ISLAND_GREEN_FROM, PALETTE.island.grass]] as const) {
      context.fillStyle = colour;
      context.beginPath();
      context.arc(centre.x, centre.y, hillRadiusAt(hill, height) * PLAN_PIXELS_PER_METRE, 0, Math.PI * 2);
      context.fill();
    }
  }
  for (const bridge of city.ropeBridges) {
    const { at, stairsFoot } = ropeBridgeShape(bridge);
    const [foot, end] = [planPixel(city, at(stairsFoot, 0, 0)), planPixel(city, bridge.to)];
    context.strokeStyle = PALETTE.wood.boards[0]!;
    context.lineWidth = ROPE_BRIDGE.width * PLAN_PIXELS_PER_METRE * 1.5;
    context.beginPath();
    context.moveTo(foot.x, foot.y);
    context.lineTo(end.x, end.y);
    context.stroke();
  }
  if (city.speedway) {
    const { track } = city.speedway;
    context.beginPath();
    for (const point of track.points) {
      const { x, y } = planPixel(city, point);
      context.lineTo(x, y);
    }
    context.closePath();
    context.lineJoin = 'round';
    // Pale along its edges.
    for (const [wider, colour] of [[2.5, PALETTE.plan.trackLine], [0, PALETTE.plan.track]] as const) {
      context.lineWidth = (track.width + wider) * PLAN_PIXELS_PER_METRE;
      context.strokeStyle = colour;
      context.stroke();
    }
    const [a, b] = [1, -1].map((side) => planPixel(city, besideTrack(track, 0, (side * track.width) / 2)));
    context.beginPath();
    context.moveTo(a!.x, a!.y);
    context.lineTo(b!.x, b!.y);
    context.lineWidth = 3 * PLAN_PIXELS_PER_METRE;
    context.strokeStyle = PALETTE.plan.trackLine;
    context.stroke();
  }
  for (const { kind, box } of city.solids) {
    const colour = SOLID_COLOURS[kind];
    if (!colour) continue;
    context.fillStyle = colour;
    const { center, halfExtents: half } = box;
    const corner = planPixel(city, { x: center.x - half.x, z: center.z - half.z });
    context.fillRect(corner.x, corner.y, half.x * 2 * PLAN_PIXELS_PER_METRE, half.z * 2 * PLAN_PIXELS_PER_METRE);
  }
  return canvas;
}

/** Where a point on the ground is on the City's plan image, in its pixels (y down the image, to the south). */
export const planPixel = ({ bounds }: Pick<CityLayout, 'bounds'>, point: GroundPoint) => ({
  x: (point.x - bounds.west) * PLAN_PIXELS_PER_METRE,
  y: (point.z - bounds.north) * PLAN_PIXELS_PER_METRE,
});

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
