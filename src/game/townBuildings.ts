import type { Box, Vec3 } from './geometry';
import type { Facing } from './district';

/**
 * The designs a Town Building is built to, each modelled once (tools/forma/<design>.forma) and placed many times: the
 * Pharmacy's and the Gun Shop's buildings have their Shop on the ground floor. The towers (glass, deco, condo, hotel,
 * bank and TV) stand in Coral Heights, the rest in Ocean Strip.
 */
export type TownBuildingDesign =
  | 'apartments'
  | 'deco-hotel'
  | 'shop-row'
  | 'offices'
  | 'beach-hotel'
  | 'pharmacy'
  | 'gun-shop'
  | 'glass-tower'
  | 'deco-tower'
  | 'condo-tower'
  | 'hotel-tower'
  | 'bank-tower'
  | 'tv-tower';

/** The Shops the Player walks into, each on the ground floor of a Town Building of its own design. */
export type ShopKind = 'pharmacy' | 'gun-shop';

/** Where a District's Town Building stands: on whole tiles from one corner to the other; which way its front looks. */
export interface TownBuildingDefinition {
  design: TownBuildingDesign;
  from: { col: number; row: number };
  to: { col: number; row: number };
  facing: Facing;
}

/**
 * Each design's build (m): how wide its front is and how deep it is, how high it stands to the top of its parapet (the
 * deco tower to its highest, over its last setback; the bank tower to the tops of its broken gable), and the Shop on
 * its ground floor if it has one. Crowns, masts, spires, signs and the like stand higher, but nothing reaches them.
 */
export const TOWN_BUILDINGS: Record<TownBuildingDesign, { width: number; depth: number; height: number; shop?: ShopKind }> = {
  apartments: { width: 12, depth: 12, height: 17.9 },
  'deco-hotel': { width: 12, depth: 12, height: 11.5 },
  'shop-row': { width: 12, depth: 12, height: 8.1 },
  offices: { width: 12, depth: 12, height: 21.1 },
  'beach-hotel': { width: 12, depth: 12, height: 31.7 },
  pharmacy: { width: 12, depth: 12, height: 14.7, shop: 'pharmacy' },
  'gun-shop': { width: 12, depth: 12, height: 11.5, shop: 'gun-shop' },
  'glass-tower': { width: 12, depth: 12, height: 62.3 },
  'deco-tower': { width: 12, depth: 12, height: 57 },
  'condo-tower': { width: 12, depth: 12, height: 50.4 },
  'hotel-tower': { width: 12, depth: 12, height: 67.4 },
  'bank-tower': { width: 12, depth: 12, height: 61 },
  'tv-tower': { width: 12, depth: 12, height: 45.7 },
};

/** Every design, in the order TOWN_BUILDINGS lists them. */
export const TOWN_BUILDING_DESIGNS = Object.keys(TOWN_BUILDINGS) as TownBuildingDesign[];

/**
 * A Shop's build (m), in its building's own frame (see LocalBox): its storey, from the floor to the top of the slab
 * over it, and how thick that slab and its walls are; its back wall's inner face (behind it the back rooms, shut);
 * the doorway in the middle of its front, how wide and how high (no door in it: it stands open).
 */
export const SHOP = { storey: 4, slab: 0.3, wall: 0.3, back: -2.4, door: { width: 1.8, height: 2.6 } };

/** What stands in a Shop: counters, shelves of goods, a rack of long guns, a glass case of pistols, a dummy in a vest. */
export type ShopPropKind = 'counter' | 'shelves' | 'gondola' | 'display-case' | 'gun-rack' | 'pegboard' | 'mannequin';

/**
 * A rectangle of a Town Building's own frame (m), as its model has it: x across its front, from its left to its right as
 * one faces it; z from its back to its front; its middle at x = z = 0 (and y up from its floor).
 */
interface LocalBox {
  x: [number, number];
  z: [number, number];
}

/**
 * Each Shop's furnishings (see LocalBox), standing on its floor so high (the models: tools/forma/pharmacy.forma and
 * tools/forma/gun-shop.forma).
 *
 * The Pharmacy: the counter across the room before the shelves of medicines along its back wall; shelves along either
 * side wall, and two gondolas of goods in the middle, either side of the way in.
 * The Gun Shop: the glass case of pistols across the room before the rack of long guns on its back wall, another along
 * its east wall; a pegboard of holsters, knives and boxes of rounds along its west wall; a dummy in a vest by the
 * window.
 */
const SHOP_PROPS: Record<ShopKind, (LocalBox & { kind: ShopPropKind; height: number })[]> = {
  pharmacy: [
    { kind: 'counter', x: [-3.6, 3.6], z: [-1.0, -0.4], height: 1.05 },
    { kind: 'shelves', x: [-5.4, 5.4], z: [-2.4, -1.95], height: 2.5 },
    { kind: 'shelves', x: [-5.7, -5.2], z: [0.2, 4.6], height: 2.0 },
    { kind: 'shelves', x: [5.2, 5.7], z: [0.2, 4.6], height: 2.0 },
    { kind: 'gondola', x: [-3.7, -2.5], z: [1.2, 3.8], height: 1.5 },
    { kind: 'gondola', x: [2.5, 3.7], z: [1.2, 3.8], height: 1.5 },
  ],
  'gun-shop': [
    { kind: 'display-case', x: [-3.2, 3.2], z: [-1.0, -0.4], height: 1.0 },
    { kind: 'gun-rack', x: [-5.4, 5.4], z: [-2.4, -2.1], height: 2.6 },
    { kind: 'display-case', x: [5.0, 5.7], z: [0.2, 3.8], height: 1.0 },
    { kind: 'pegboard', x: [-5.7, -5.3], z: [0.0, 4.6], height: 2.4 },
    { kind: 'mannequin', x: [-4.6, -4.0], z: [4.3, 4.9], height: 1.85 },
  ],
};

/** A piece of a Shop's furnishing as placed: from the floor to its top. */
export interface ShopProp {
  kind: ShopPropKind;
  box: Box;
}

/**
 * A Shop as placed, all in metres: inside its walls, from its floor to its ceiling; its doorway (the middle of its
 * foot, on the wall's outer face, its heading out: see Doorway; how wide and high); its furnishings.
 */
export interface Shop {
  kind: ShopKind;
  room: Box;
  door: { at: Vec3; heading: number; width: number; height: number };
  props: ShopProp[];
}

/**
 * A Town Building as placed: its design; the middle of its footprint on its floor; which way its front looks, and
 * how far (rad) it is turned from its model's frame (front towards +Z) about the vertical, as an Object3D's
 * rotation.y; the box it fills, from its floor to the top of its parapet; its Shop, if it has one.
 */
export interface TownBuilding {
  design: TownBuildingDesign;
  centre: Vec3;
  facing: Facing;
  turn: number;
  building: Box;
  shop?: Shop;
}

/** The turn from a building's own frame (front towards +Z, south) to its facing (see TownBuilding). */
const TURNS: Record<Facing, number> = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 };
/** Its heading (0 faces north, -Z; positive turns left) when it faces each way. */
const HEADINGS: Record<Facing, number> = { north: 0, west: Math.PI / 2, south: Math.PI, east: -Math.PI / 2 };
/** The footprint's width along X when it faces each way: east and west turn its front along Z. */
const TURNED: ReadonlySet<Facing> = new Set(['east', 'west']);

/** How wide (X) and deep (Z) a design's footprint is in the world when it faces `facing`. */
export function townBuildingFootprint(design: TownBuildingDesign, facing: Facing) {
  const { width, depth } = TOWN_BUILDINGS[design];
  return TURNED.has(facing) ? { x: depth, z: width } : { x: width, z: depth };
}

const worldBox = (west: number, east: number, north: number, south: number, bottom: number, top: number): Box => ({
  center: { x: (west + east) / 2, y: (bottom + top) / 2, z: (north + south) / 2 },
  halfExtents: { x: (east - west) / 2, y: (top - bottom) / 2, z: (south - north) / 2 },
});

/**
 * A building's own frame (see LocalBox) in the world's, its middle at `centre` (on its floor), turned by `turn`: where
 * a point of it is, and where a box of it is from `bottom` to `top` over its floor.
 */
function ownFrame(centre: Vec3, turn: number) {
  const [cos, sin] = [Math.round(Math.cos(turn)), Math.round(Math.sin(turn))];
  const toWorld = (x: number, z: number) => ({ x: centre.x + x * cos + z * sin, z: centre.z - x * sin + z * cos });
  const placed = ({ x, z }: LocalBox, bottom: number, top: number): Box => {
    const [a, b] = [toWorld(x[0], z[0]), toWorld(x[1], z[1])];
    return worldBox(Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.z, b.z), Math.max(a.z, b.z), centre.y + bottom, centre.y + top);
  };
  return { toWorld, placed };
}

/**
 * The Town Building of `design` on the ground `floor` high, its footprint from `west` to `east` and `north` to `south`
 * (as townBuildingFootprint gives it), its front towards `facing`.
 */
export function placeTownBuilding(design: TownBuildingDesign, facing: Facing, west: number, east: number, north: number, south: number, floor: number): TownBuilding {
  const turn = TURNS[facing];
  const centre = { x: (west + east) / 2, y: floor, z: (north + south) / 2 };
  const { height, shop: kind, width, depth } = TOWN_BUILDINGS[design];
  const building = worldBox(west, east, north, south, floor, floor + height);
  if (!kind) return { design, centre, facing, turn, building };

  const { toWorld, placed } = ownFrame(centre, turn);
  const { wall, slab, storey, back, door } = SHOP;
  const front = toWorld(0, depth / 2);
  return {
    design,
    centre,
    facing,
    turn,
    building,
    shop: {
      kind,
      room: placed({ x: [-width / 2 + wall, width / 2 - wall], z: [back, depth / 2 - wall] }, 0, storey - slab),
      door: { at: { x: front.x, y: floor, z: front.z }, heading: HEADINGS[facing], width: door.width, height: door.height },
      props: SHOP_PROPS[kind].map(({ kind: prop, x, z, height: tall }) => ({ kind: prop, box: placed({ x, z }, 0, tall) })),
    },
  };
}

/**
 * A Town Building's solids: the whole of it, but a Shop. A Shop's building is solid over the Shop's ceiling and behind
 * its back wall (the back rooms); round the Shop its walls, open at the doorway; its furnishings.
 */
export function townBuildingSolids({ design, centre, turn, building, shop }: TownBuilding): Box[] {
  if (!shop) return [building];
  const { width, depth, height } = TOWN_BUILDINGS[design];
  const [hw, hd] = [width / 2, depth / 2];
  const { wall, slab, storey, back, door } = SHOP;
  const { placed } = ownFrame(centre, turn);
  const ceiling = storey - slab;
  return [
    // Over the Shop's ceiling, and the back rooms behind it.
    placed({ x: [-hw, hw], z: [-hd, hd] }, ceiling, height),
    placed({ x: [-hw, hw], z: [-hd, back] }, 0, ceiling),
    // Its side walls, and its front either side of the doorway and over it.
    placed({ x: [-hw, -hw + wall], z: [back, hd] }, 0, ceiling),
    placed({ x: [hw - wall, hw], z: [back, hd] }, 0, ceiling),
    placed({ x: [-hw + wall, -door.width / 2], z: [hd - wall, hd] }, 0, ceiling),
    placed({ x: [door.width / 2, hw - wall], z: [hd - wall, hd] }, 0, ceiling),
    placed({ x: [-door.width / 2, door.width / 2], z: [hd - wall, hd] }, door.height, ceiling),
    ...shop.props.map(({ box }) => box),
  ];
}
