import type { Box } from './geometry';

/** Where a District's Club stands: from one corner to the other (whole tile units); its front, with the door, looks south. */
export interface ClubDefinition {
  from: { col: number; row: number };
  to: { col: number; row: number };
}

/**
 * The Club's build (m): how high its walls stand over its floor, how thick they and its roof are; the door in the
 * middle of its front, how wide and high; the stage along its back wall (how deep, how high, how far in from the side
 * walls); the dance floor before the stage (how far it keeps from the stage, the side walls and the front wall).
 */
export const CLUB = {
  height: 6,
  wall: 0.3,
  roof: 0.3,
  door: { width: 2, height: 2.7 },
  stage: { depth: 2.6, height: 0.3, inset: 3 },
  danceFloor: { gap: 0.5, inset: 3, front: 3.2 },
};

/** What stands in the Club. */
export type ClubPropKind = 'dj-booth' | 'speaker' | 'bar' | 'bar-shelf' | 'bar-stool' | 'sofa' | 'table';

/** Which way a prop's front faces: the DJ's side of the booth faces back, to the stage's wall; a sofa's seat; a bar's customers' side. */
export type ClubSide = 'north' | 'east' | 'south' | 'west';

/**
 * The Club's props, in metres from its north-west corner (outside its walls): what, from west to east and north to
 * south, how high, whether it stands on the stage, which way it faces. On the stage the DJ's booth between two tall
 * speakers; along the west wall the bar, its shelf of bottles against the wall behind it, and stools before it; in the
 * east the lounge, two sofas facing across a low table; tall speakers in the front corners too.
 */
const PROPS: { kind: ClubPropKind; x: [number, number]; z: [number, number]; height: number; onStage?: boolean; facing: ClubSide }[] = [
  { kind: 'dj-booth', x: [4.9, 7.1], z: [1.2, 1.9], height: 1.1, onStage: true, facing: 'south' },
  { kind: 'speaker', x: [3.2, 3.95], z: [0.5, 1.25], height: 1.9, onStage: true, facing: 'south' },
  { kind: 'speaker', x: [8.05, 8.8], z: [0.5, 1.25], height: 1.9, onStage: true, facing: 'south' },
  { kind: 'speaker', x: [0.4, 1.1], z: [10.9, 11.6], height: 1.6, facing: 'north' },
  { kind: 'speaker', x: [10.9, 11.6], z: [10.9, 11.6], height: 1.6, facing: 'north' },
  { kind: 'bar-shelf', x: [0.3, 0.7], z: [3.4, 9], height: 2, facing: 'east' },
  { kind: 'bar', x: [1.5, 2.1], z: [3.4, 9], height: 1.1, facing: 'east' },
  { kind: 'bar-stool', x: [2.45, 2.85], z: [4, 4.4], height: 0.75, facing: 'west' },
  { kind: 'bar-stool', x: [2.45, 2.85], z: [5.4, 5.8], height: 0.75, facing: 'west' },
  { kind: 'bar-stool', x: [2.45, 2.85], z: [6.8, 7.2], height: 0.75, facing: 'west' },
  { kind: 'bar-stool', x: [2.45, 2.85], z: [8.2, 8.6], height: 0.75, facing: 'west' },
  { kind: 'sofa', x: [10.8, 11.7], z: [3.6, 6], height: 0.85, facing: 'west' },
  { kind: 'table', x: [9.9, 10.5], z: [4.3, 5.3], height: 0.45, facing: 'west' },
  { kind: 'sofa', x: [10.8, 11.7], z: [6.6, 9], height: 0.85, facing: 'west' },
];

/** A piece of the Club's furnishing as placed: solid, from what it stands on to its top; the way its front faces. */
export interface ClubProp {
  kind: ClubPropKind;
  box: Box;
  facing: ClubSide;
}

/**
 * The Club as placed, all in metres: its floor (the ground it stands on); its building, outside its walls from the floor
 * to the top of its roof; its door (from west to east along the front wall); its stage; its dance floor (on the floor,
 * nothing on it); its props.
 */
export interface Club {
  floor: number;
  building: Box;
  door: { from: number; to: number; height: number };
  stage: Box;
  danceFloor: { west: number; east: number; north: number; south: number };
  props: ClubProp[];
}

const box = (west: number, east: number, north: number, south: number, bottom: number, top: number): Box => ({
  center: { x: (west + east) / 2, y: (bottom + top) / 2, z: (north + south) / 2 },
  halfExtents: { x: (east - west) / 2, y: (top - bottom) / 2, z: (south - north) / 2 },
});

/** The Club on the ground `floor` high, from `west` to `east` and from `north` to `south`. */
export function placeClub(west: number, east: number, north: number, south: number, floor: number): Club {
  const { height, wall, roof, door, stage, danceFloor } = CLUB;
  const middle = (west + east) / 2;
  const stageBox = box(west + stage.inset, east - stage.inset, north + wall, north + wall + stage.depth, floor, floor + stage.height);
  const stageNorth = north + wall + stage.depth;
  return {
    floor,
    building: box(west, east, north, south, floor, floor + height + roof),
    door: { from: middle - door.width / 2, to: middle + door.width / 2, height: door.height },
    stage: stageBox,
    danceFloor: {
      west: west + danceFloor.inset,
      east: east - danceFloor.inset,
      north: stageNorth + danceFloor.gap,
      south: south - danceFloor.front,
    },
    props: PROPS.map(({ kind, x, z, height: tall, onStage, facing }) => {
      const bottom = floor + (onStage ? stage.height : 0);
      return { kind, box: box(west + x[0], west + x[1], north + z[0], north + z[1], bottom, bottom + tall), facing };
    }),
  };
}

/** The Club's solid parts: its walls, but its door; its roof; its stage; its props. */
export interface ClubParts {
  walls: Box[];
  roof: Box[];
  stage: Box[];
  props: Box[];
}

export function clubParts({ floor, building, door, stage, props }: Club): ClubParts {
  const { wall, height } = CLUB;
  const [west, east] = [building.center.x - building.halfExtents.x, building.center.x + building.halfExtents.x];
  const [north, south] = [building.center.z - building.halfExtents.z, building.center.z + building.halfExtents.z];
  const top = floor + height;
  return {
    walls: [
      box(west, east, north, north + wall, floor, top),
      box(west, west + wall, north, south, floor, top),
      box(east - wall, east, north, south, floor, top),
      box(west, door.from, south - wall, south, floor, top),
      box(door.to, east, south - wall, south, floor, top),
      box(door.from, door.to, south - wall, south, floor + door.height, top),
    ],
    roof: [box(west, east, north, south, top, top + CLUB.roof)],
    stage: [stage],
    props: props.map(({ box }) => box),
  };
}

/** All the Club's solids (see clubParts). */
export const clubSolids = (club: Club): Box[] => Object.values(clubParts(club)).flat();
