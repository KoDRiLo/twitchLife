import type { Box, Vec3 } from './geometry';
import { seededRandom } from './random';

/**
 * A ship moored in a District, as its definition gives it: where its middle is (tile units), how long and broad it
 * is (m), and which end its bow is at. It lies north–south, along a quay.
 */
export interface ShipDefinition {
  name: string;
  at: { col: number; row: number };
  length: number;
  beam: number;
  bow: 'north' | 'south';
}

/** A ship moored in the City, in world coordinates; `deck` is how high its deck stands. */
export interface Ship {
  name: string;
  centre: { x: number; z: number };
  length: number;
  beam: number;
  bow: 'north' | 'south';
  deck: number;
  /**
   * The cranes working it (their middles), each from the quay abreast of an open hatch in its deck: the hatch's middle
   * is as far along the ship as the crane's.
   */
  cranes: { x: number; z: number }[];
}

/**
 * A container ship's build (m): how high its deck stands over the water and how deep its hull goes under it; how far
 * back from its tip the bow narrows to full beam (in this many steps, for its solid), and the forecastle at the tip;
 * the bridge, the tall block at the stern (how far from the stern, how long, how high over the deck, how far in from
 * the sides); and its cargo: 40-foot containers, a bay of them along the ship, rows side by side across, stacked so
 * high at most, with a little room between bays and in from the sides. Where a crane works it, the bay's hatch is
 * open: so many rows wide across the middle of the ship, its coaming standing so high round it, and the rows stacked
 * on the hatch covers either side of it no higher than `besideHigh`, so the crane carries its containers over them.
 */
export const SHIP = {
  freeboard: 6,
  draught: 9,
  bow: 22,
  bowSteps: 5,
  forecastle: 6,
  bridge: { fromStern: 5, length: 14, height: 18, inset: 2 },
  container: { length: 12.2, width: 2.44, height: 2.6 },
  bayGap: 0.6,
  sideRoom: 1,
  mostHigh: 5,
  hatch: { rows: 3, coaming: 0.9, besideHigh: 4 },
};

/** A container ship's half-width (m) `fromBow` metres back from its tip: narrowing to a point along its bow. */
export function shipHalfWidthAt(ship: Pick<Ship, 'beam'>, fromBow: number): number {
  const t = Math.min(1, Math.max(0, fromBow / SHIP.bow));
  return (ship.beam / 2) * Math.sqrt(t);
}

/** The point `along` metres back from a ship's tip and `across` metres to its port side, at height `y`. */
export function onShip(ship: Pick<Ship, 'centre' | 'length' | 'bow'>, along: number, across: number, y: number): Vec3 {
  const ahead = ship.bow === 'north' ? -1 : 1;
  return {
    x: ship.centre.x + across * -ahead,
    y,
    z: ship.centre.z + ahead * (ship.length / 2 - along),
  };
}

/** How far back from the tip of `ship` the point `z` along it is. */
export function fromTip(ship: Pick<Ship, 'centre' | 'length' | 'bow'>, z: number): number {
  return ship.bow === 'north' ? z - (ship.centre.z - ship.length / 2) : ship.centre.z + ship.length / 2 - z;
}

/** Where along a ship (m back from its tip) its cargo may stand: between the forecastle and the bridge. */
function cargoSpan(ship: Pick<Ship, 'length'>): { from: number; to: number } {
  const { fromStern, length } = SHIP.bridge;
  return { from: SHIP.forecastle + SHIP.bayGap, to: ship.length - fromStern - length - SHIP.bayGap };
}

/**
 * The cells of the hold under an open hatch, where a crane lowers containers in and lifts them out: each one's middle
 * across the ship (x), from west to east. Every open hatch has the same cells, across the middle of the ship.
 */
export function hatchCells(ship: Pick<Ship, 'centre'>): number[] {
  const { rows } = SHIP.hatch;
  return Array.from({ length: rows }, (_, i) => ship.centre.x + (i - (rows - 1) / 2) * SHIP.container.width);
}

/**
 * Which of `cranes` (their middles) work `ship` where it is moored: each on the quay alongside it, abreast of its
 * cargo between the forecastle and the bridge, its boom (reaching `reach` from its middle) out over every cell of the
 * hatch there; never two at one bay.
 */
export function cranesWorking(ship: Omit<Ship, 'cranes'>, cranes: { x: number; z: number }[], reach: number): { x: number; z: number }[] {
  const span = cargoSpan(ship);
  const half = SHIP.container.length / 2;
  const cells = hatchCells(ship);
  const working: { x: number; z: number }[] = [];
  for (const crane of [...cranes].sort((a, b) => a.z - b.z)) {
    const along = fromTip(ship, crane.z);
    if (along - half < span.from || along + half > span.to) continue;
    if (Math.abs(crane.x - ship.centre.x) < ship.beam / 2) continue;
    // The trolley stops a little short of the boom's tip.
    if (cells.some((x) => Math.abs(x - crane.x) > reach - SHIP.container.width)) continue;
    if (working.some(({ z }) => Math.abs(z - crane.z) < SHIP.container.length + SHIP.bayGap)) continue;
    working.push(crane);
  }
  return working;
}

/** A box lying along a ship, from `from` to `to` metres back from its tip, `width` across its middle. */
function alongShip(ship: Ship, from: number, to: number, width: number, bottom: number, top: number): Box {
  const middle = onShip(ship, (from + to) / 2, 0, (bottom + top) / 2);
  return { center: middle, halfExtents: { x: width / 2, y: (top - bottom) / 2, z: (to - from) / 2 } };
}

/** A ship at `centre` with its deck over `waterLevel`, no crane working it yet (see cranesWorking). */
export function placeShip(definition: ShipDefinition, centre: { x: number; z: number }, waterLevel: number): Ship {
  const { name, length, beam, bow } = definition;
  return { name, centre, length, beam, bow, deck: waterLevel + SHIP.freeboard, cranes: [] };
}

/**
 * A container ship's solids: its hull, from under the water up to its deck (its bow in narrowing steps that keep
 * inside its curve); the bridge at its stern; and its cargo, stacks of containers in bays along the deck between the
 * forecastle and the bridge, each row of a bay its own height: some bays stacked high, some nearly emptied, as if it
 * were being unloaded. Abreast of each crane working it, its bay's hatch stands open, the rows either side of it
 * stacked on the covers. The same ship always carries the same.
 */
export function shipSolids(ship: Ship, waterLevel: number): { kind: 'ship-hull' | 'ship-bridge' | 'ship-cargo'; box: Box }[] {
  const { length, deck } = ship;
  const keel = waterLevel - SHIP.draught;
  const solids: { kind: 'ship-hull' | 'ship-bridge' | 'ship-cargo'; box: Box }[] = [];
  solids.push({ kind: 'ship-hull', box: alongShip(ship, SHIP.bow, length, ship.beam, keel, deck) });
  const step = SHIP.bow / SHIP.bowSteps;
  for (let i = 0; i < SHIP.bowSteps; i++) {
    const width = shipHalfWidthAt(ship, i * step) * 2;
    if (width > 0) solids.push({ kind: 'ship-hull', box: alongShip(ship, i * step, (i + 1) * step, width, keel, deck) });
  }

  const { fromStern, length: bridgeLength, height, inset } = SHIP.bridge;
  const bridgeFrom = length - fromStern - bridgeLength;
  solids.push({ kind: 'ship-bridge', box: alongShip(ship, bridgeFrom, length - fromStern, ship.beam - 2 * inset, deck, deck + height) });

  const random = seededRandom(Math.round(ship.centre.x * 31 + ship.centre.z * 17) >>> 0);
  const { container, bayGap, sideRoom, mostHigh, hatch } = SHIP;
  /** A stack `high` containers high in the bay `from` metres back from the tip, `across` metres to port of the middle. */
  const stack = (from: number, across: number, high: number) => {
    const box = alongShip(ship, from, from + container.length, container.width, deck, deck + high * container.height);
    const { x } = onShip(ship, 0, across, 0);
    solids.push({ kind: 'ship-cargo', box: { ...box, center: { ...box.center, x } } });
  };

  const half = container.length / 2;
  const worked = ship.cranes.map(({ z }) => fromTip(ship, z));
  const span = cargoSpan(ship);
  // Whole bays wherever there is room for one between the forecastle, the worked bays and the bridge.
  let from = span.from;
  while (from + container.length <= span.to) {
    const inTheWay = worked.find((along) => from < along + half + bayGap && from + container.length > along - half - bayGap);
    if (inTheWay !== undefined) {
      from = inTheWay + half + bayGap;
      continue;
    }
    // Rows side by side, as many as fit where the hull is narrowest along the bay.
    const rows = Math.floor((shipHalfWidthAt(ship, from) * 2 - 2 * sideRoom) / container.width);
    // How full this bay still is: some already emptied down to a container or two.
    const full = random() < 0.3 ? 2 : mostHigh;
    for (let row = 0; row < rows; row++) {
      stack(from, (row - (rows - 1) / 2) * container.width, Math.max(1, full - Math.floor(random() * 3)));
    }
    from += container.length + bayGap;
  }
  // The worked bays: rows in line with the hatch's cells, on the covers either side of it, as far out as the hull allows.
  for (const along of worked) {
    const bayFrom = along - half;
    const room = shipHalfWidthAt(ship, bayFrom) - sideRoom;
    const most = Math.floor((room - container.width / 2) / container.width + 1e-9);
    for (let k = -most; k <= most; k++) {
      if (Math.abs(k) <= (hatch.rows - 1) / 2) continue;
      stack(bayFrom, k * container.width, 2 + Math.floor(random() * (hatch.besideHigh - 1)));
    }
  }
  return solids;
}
