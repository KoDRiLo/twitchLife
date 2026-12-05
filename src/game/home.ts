import type { Box } from './geometry';

/** Where a District's Home stands: from one corner to the other (whole tile units); its front looks south. */
export interface HomeDefinition {
  from: { col: number; row: number };
  to: { col: number; row: number };
}

/**
 * The Home's build (m): a storey, floor to floor; how thick its walls, the upper floor and the roofs are; how wide its
 * garage is, at its east end; its front door (how far from the house's west end, how wide, how high), the garage
 * door's opening and the doorway from the house into the garage (how far from the front); the stairs along the
 * house's north wall up to the upper floor (how far from its west end they start, how wide, how many steps, how
 * deep each); the railing round the stairwell upstairs.
 */
export const HOME = {
  storey: 3.2,
  wall: 0.25,
  slab: 0.25,
  roof: 0.3,
  garageWidth: 7,
  door: { fromWest: 4, width: 1.4, height: 2.4 },
  garageDoor: { width: 5, height: 2.7 },
  innerDoor: { fromSouth: 2, width: 1.1, height: 2.3 },
  stairs: { fromWest: 6, width: 1.2, steps: 20, tread: 0.3 },
  railing: { height: 1, thickness: 0.06 },
};

/** A doorway through one of the Home's walls: from its west (or north) side to its east (or south) side, and how high. */
export interface HomeDoorway {
  from: number;
  to: number;
  height: number;
}

/**
 * The Home as placed, all in metres: its floor (the ground it stands on); the two-storey house and the one-storey garage
 * at its east end, each outside its walls from the floor to the top of its roof; the front door and the garage door
 * (from west to east along the south wall), the doorway between them (from north to south along the wall between);
 * the stairs, each step from the floor up, from the bottom one; the upper floor's height, and the stairwell in it.
 */
export interface Home {
  floor: number;
  house: Box;
  garage: Box;
  door: HomeDoorway;
  garageDoor: HomeDoorway;
  innerDoor: HomeDoorway;
  stairs: Box[];
  upstairs: number;
  stairwell: { west: number; east: number; north: number; south: number };
}

const box = (west: number, east: number, north: number, south: number, bottom: number, top: number): Box => ({
  center: { x: (west + east) / 2, y: (bottom + top) / 2, z: (north + south) / 2 },
  halfExtents: { x: (east - west) / 2, y: (top - bottom) / 2, z: (south - north) / 2 },
});

/** The Home on the ground `floor` high, from `west` to `east` and from `north` to `south`. */
export function placeHome(west: number, east: number, north: number, south: number, floor: number): Home {
  const { storey, wall, roof, garageWidth, door, garageDoor, innerDoor, stairs } = HOME;
  const split = east - garageWidth;
  const upstairs = floor + storey;
  const garageMiddle = (split + east) / 2;
  const rise = storey / stairs.steps;
  const [stairsWest, stairsNorth] = [west + stairs.fromWest, north + wall];
  const stairsEast = stairsWest + stairs.steps * stairs.tread;
  return {
    floor,
    house: box(west, split, north, south, floor, floor + 2 * storey + roof),
    garage: box(split, east, north, south, floor, upstairs + roof),
    door: { from: west + door.fromWest, to: west + door.fromWest + door.width, height: door.height },
    garageDoor: { from: garageMiddle - garageDoor.width / 2, to: garageMiddle + garageDoor.width / 2, height: garageDoor.height },
    innerDoor: { from: south - innerDoor.fromSouth - innerDoor.width, to: south - innerDoor.fromSouth, height: innerDoor.height },
    stairs: Array.from({ length: stairs.steps }, (_, step) =>
      box(stairsWest + step * stairs.tread, stairsEast, stairsNorth, stairsNorth + stairs.width, floor, floor + (step + 1) * rise),
    ),
    upstairs,
    // Open over all the stairs and a little before them, so no one climbing them knocks their head.
    stairwell: { west: stairsWest - 0.3, east: stairsEast, north: stairsNorth, south: stairsNorth + stairs.width },
  };
}

/** The Home's solid parts, each a list of boxes: see homeParts. */
export interface HomeParts {
  walls: Box[];
  floors: Box[];
  stairs: Box[];
  railing: Box[];
  roofs: Box[];
}

/**
 * The Home's solid parts: its walls, but its doorways; the upper floor, but the stairwell; the stairs; the railing round
 * the stairwell upstairs, open only at the top of the stairs; the roofs. The windows are glass in the walls: solid.
 */
export function homeParts({ floor, house, garage, door, garageDoor, innerDoor, stairs, upstairs, stairwell }: Home): HomeParts {
  const { wall, slab, storey, roof, railing } = HOME;
  const [west, split, east] = [house.center.x - house.halfExtents.x, garage.center.x - garage.halfExtents.x, garage.center.x + garage.halfExtents.x];
  const [north, south] = [house.center.z - house.halfExtents.z, house.center.z + house.halfExtents.z];
  const [houseTop, garageTop] = [floor + 2 * storey, upstairs];
  /** A wall along the south side, from `a` to `b`, `top` high, but for `doorway`. */
  const southWall = (a: number, b: number, top: number, doorway: HomeDoorway) => [
    box(a, doorway.from, south - wall, south, floor, top),
    box(doorway.to, b, south - wall, south, floor, top),
    box(doorway.from, doorway.to, south - wall, south, floor + doorway.height, top),
  ];
  const { west: sw, east: se, north: sn, south: ss } = stairwell;
  const r = railing.thickness;
  return {
    walls: [
      // The house: north and west walls whole, the front door in the south one, the doorway into the garage in the east.
      box(west, split, north, north + wall, floor, houseTop),
      box(west, west + wall, north, south, floor, houseTop),
      ...southWall(west, split, houseTop, door),
      box(split - wall, split, north, innerDoor.from, floor, houseTop),
      box(split - wall, split, innerDoor.to, south, floor, houseTop),
      box(split - wall, split, innerDoor.from, innerDoor.to, floor + innerDoor.height, houseTop),
      // The garage: north and east walls, the wide garage door in the south one.
      box(split, east, north, north + wall, floor, garageTop),
      box(east - wall, east, north, south, floor, garageTop),
      ...southWall(split, east, garageTop, garageDoor),
    ],
    // The upper floor round the stairwell.
    floors: [
      box(west, split, ss, south, upstairs - slab, upstairs),
      box(west, sw, north, ss, upstairs - slab, upstairs),
      box(se, split, north, ss, upstairs - slab, upstairs),
    ],
    stairs,
    // Along the stairwell's south side and across its west end, open at its east end, where the stairs come up.
    railing: [box(sw, se, ss, ss + r, upstairs, upstairs + railing.height), box(sw - r, sw, sn, ss + r, upstairs, upstairs + railing.height)],
    roofs: [box(west, split, north, south, houseTop, houseTop + roof), box(split, east, north, south, garageTop, garageTop + roof)],
  };
}

/** All the Home's solids (see homeParts). */
export const homeSolids = (home: Home): Box[] => Object.values(homeParts(home)).flat();
