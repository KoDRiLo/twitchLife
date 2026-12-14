import type { Box, Vec3 } from './geometry';

/**
 * Where a District's Mall stands: on whole tiles of open ground from one corner to the other, MALL.width from west to
 * east and MALL.depth from north to south; its entrance looks south.
 */
export interface MallDefinition {
  from: { col: number; row: number };
  to: { col: number; row: number };
}

/**
 * The Mall's build (m), in its own frame (as tools/forma/mall.forma has it, there with y northwards and z up): x from its
 * middle eastwards, z from its middle southwards, y up from its floor.
 *
 * Its footprint `width` by `depth`, its outer walls `wall` thick. Two storeys: the upper floor's top `upstairs` over the
 * floor, its slab `slab` thick under that; the ceiling over the upper floor `ceiling` high, the roof `roof` thick over
 * it, a parapet `parapet` high round its edge. The Mall's Shops fill its sides on both floors, behind glass fronts on the
 * lines `shops` has: one sees into them from the concourse round the atrium, but does not go in. The atrium (`atrium`)
 * is open from the floor to the glass vault over it, `vault` high over the roof at its ridge; upstairs a gallery runs
 * round it. The entrance hall, `hall` wide, runs from the south front to the shops' line, open to the roof; the door in
 * the middle of the front, `door` wide and high; bollards (`bollards`: how thick and high, how far apart from middle to
 * middle, how far out from the front) stand before it, so close that no Vehicle gets through. The escalators (stopped:
 * one climbs them as stairs) each have `steps` steps `tread` deep, rising `upstairs` in all, `width` wide between
 * balustrades `side` thick standing `balustrade` high over the steps. Upstairs a glass railing `railing` high runs round
 * the atrium and along the entrance hall's end. The Showcase stands in the middle of the atrium: a round fountain
 * (`fountain`: its radius to the kerb's outside, how thick and high the kerb, how deep the water), the podium turning in
 * its middle (`podium`: its radius, how high it stands; a car on it, solid to `solid` over the floor, so that no one
 * gets onto it).
 */
export const MALL = {
  width: 60,
  depth: 42,
  wall: 0.4,
  upstairs: 5.4,
  slab: 0.4,
  ceiling: 10,
  roof: 0.6,
  parapet: 1,
  vault: 3,
  shops: { north: -13, south: 13, west: -21, east: 21 },
  atrium: { west: -13, east: 13, north: -8, south: 8 },
  hall: 10,
  door: { width: 8, height: 3.6 },
  bollards: { size: 0.3, height: 1, every: 1.5, out: 1.5 },
  escalator: { steps: 27, tread: 0.32, width: 1, side: 0.3, balustrade: 1 },
  railing: { height: 1.1, thickness: 0.1 },
  fountain: { radius: 5, kerb: 0.45, height: 0.5, water: 0.35 },
  podium: { radius: 2.6, height: 0.9, solid: 2.4 },
};

/** Round things (the fountain's kerb, the podium) are stood as boxes in rows this deep (m), from north to south. */
const ROW = 0.25;

/** What stands about the Mall: benches, palms in big pots, bins, the board with its plan, the coffee kiosk. */
export type MallPropKind = 'bench' | 'planter' | 'bin' | 'directory' | 'kiosk';

/** Which way a prop's front faces: a bench's seat. */
export type MallSide = 'north' | 'east' | 'south' | 'west';

type PropSpec = { kind: MallPropKind; storey?: 0 | 1; x: [number, number]; z: [number, number]; height: number; facing: MallSide };

/**
 * The Mall's props, in its own frame (see MALL), on which storey, from west to east and north to south, how high, which
 * way they face. Downstairs: a bench either side of the Showcase, facing it, a bin by each; palms in the atrium's two
 * corners the escalators leave free, and at the entrance hall's end either side; the board with the Mall's plan in the
 * hall; the coffee kiosk in the east concourse, a bench across from it in the west one between two palms. Upstairs: a
 * bench on the west and the east gallery, facing the atrium, palms in the gallery's corners.
 */
const PROPS: PropSpec[] = [
  { kind: 'bench', x: [-8.9, -8.3], z: [-1.25, 1.25], height: 0.85, facing: 'east' },
  { kind: 'bench', x: [8.3, 8.9], z: [-1.25, 1.25], height: 0.85, facing: 'west' },
  { kind: 'bin', x: [-8.85, -8.35], z: [1.6, 2.1], height: 0.9, facing: 'east' },
  { kind: 'bin', x: [8.35, 8.85], z: [-2.1, -1.6], height: 0.9, facing: 'west' },
  { kind: 'planter', x: [10.6, 11.8], z: [-6.8, -5.6], height: 0.9, facing: 'south' },
  { kind: 'planter', x: [-11.8, -10.6], z: [5.6, 6.8], height: 0.9, facing: 'south' },
  { kind: 'planter', x: [-4.8, -3.6], z: [13.4, 14.6], height: 0.9, facing: 'south' },
  { kind: 'planter', x: [3.6, 4.8], z: [13.4, 14.6], height: 0.9, facing: 'south' },
  { kind: 'directory', x: [3.9, 4.7], z: [17.6, 18.1], height: 2.2, facing: 'west' },
  { kind: 'kiosk', x: [15.8, 18.2], z: [-1.2, 1.2], height: 2.8, facing: 'west' },
  { kind: 'bench', x: [-17.3, -16.7], z: [-1.25, 1.25], height: 0.85, facing: 'east' },
  { kind: 'planter', x: [-17.6, -16.4], z: [-3.6, -2.4], height: 0.9, facing: 'south' },
  { kind: 'planter', x: [-17.6, -16.4], z: [2.4, 3.6], height: 0.9, facing: 'south' },
  { kind: 'bench', storey: 1, x: [-19.6, -19.0], z: [-1.25, 1.25], height: 0.85, facing: 'east' },
  { kind: 'bench', storey: 1, x: [19.0, 19.6], z: [-1.25, 1.25], height: 0.85, facing: 'west' },
  { kind: 'planter', storey: 1, x: [-20.4, -19.2], z: [-12.4, -11.2], height: 0.9, facing: 'south' },
  { kind: 'planter', storey: 1, x: [19.2, 20.4], z: [-12.4, -11.2], height: 0.9, facing: 'south' },
  { kind: 'planter', storey: 1, x: [-20.4, -19.2], z: [11.2, 12.4], height: 0.9, facing: 'south' },
  { kind: 'planter', storey: 1, x: [19.2, 20.4], z: [11.2, 12.4], height: 0.9, facing: 'south' },
];

/** A piece of the Mall's furnishing as placed: from what it stands on to its top; the way its front faces. */
export interface MallProp {
  kind: MallPropKind;
  box: Box;
  facing: MallSide;
}

/** A rectangle on the ground (m). */
export interface MallArea {
  west: number;
  east: number;
  north: number;
  south: number;
}

/**
 * An escalator as placed: its steps, each a box from the floor up to its tread, from its own front edge to the top (the
 * bottom one first); its balustrades either side of each step, from the floor to `balustrade` over the step; where one
 * steps on at the bottom and off at the top, on the middle of its width; which way it rises (its heading: 0 up -Z,
 * positive turning left).
 */
export interface Escalator {
  steps: Box[];
  sides: Box[];
  bottom: Vec3;
  top: Vec3;
  heading: number;
}

/**
 * The Mall as placed, all in metres: its floor (the ground it stands on); the middle of its footprint on its floor; its
 * whole box, from its floor to the top of the vault; the upper floor's top and the ceiling over it; the shops' lines
 * (inside them the concourse, round the atrium); the atrium; the entrance hall; the door (from west to east along the
 * front, how high); the escalators; the Showcase (its middle on the floor, the fountain's radius, the podium's radius
 * and top); its props.
 */
export interface Mall {
  floor: number;
  centre: Vec3;
  building: Box;
  upstairs: number;
  ceiling: number;
  shops: MallArea;
  atrium: MallArea;
  hall: MallArea;
  door: { from: number; to: number; height: number };
  escalators: Escalator[];
  showcase: { centre: Vec3; radius: number; podium: number; top: number };
  props: MallProp[];
}

const box = (west: number, east: number, north: number, south: number, bottom: number, top: number): Box => ({
  center: { x: (west + east) / 2, y: (bottom + top) / 2, z: (north + south) / 2 },
  halfExtents: { x: (east - west) / 2, y: (top - bottom) / 2, z: (south - north) / 2 },
});

/** Where a heading points on the ground (0 up -Z, positive turning left). */
const HEADINGS: Record<MallSide, number> = { north: 0, west: Math.PI / 2, south: Math.PI, east: -Math.PI / 2 };

/**
 * An escalator along the atrium's `edge` (north or south), inside it, rising towards `rises` (west or east) to the
 * gallery's edge there; in the Mall's own frame.
 */
function placeEscalator(edge: 'north' | 'south', rises: 'west' | 'east'): { steps: [number, number, number, number, number][]; sides: [number, number, number, number, number, number][]; bottom: [number, number]; top: [number, number] } {
  const { atrium, upstairs, escalator } = MALL;
  const { steps, tread, width, side, balustrade } = escalator;
  const rise = upstairs / steps;
  const across = width + 2 * side;
  // From the atrium's edge inwards: a balustrade, the steps, a balustrade.
  const [z0, z1] = edge === 'north' ? [atrium.north, atrium.north + across] : [atrium.south - across, atrium.south];
  const [s0, s1] = [z0 + side, z1 - side];
  const topX = rises === 'west' ? atrium.west : atrium.east;
  const way = rises === 'west' ? -1 : 1;
  const bottomX = topX - way * steps * tread;
  /** Step `i`'s front edge (towards the bottom) and back edge, along x. */
  const front = (i: number) => bottomX + way * i * tread;
  const span = (a: number, b: number): [number, number] => [Math.min(a, b), Math.max(a, b)];
  return {
    steps: Array.from({ length: steps }, (_, i) => [...span(front(i), topX), s0, s1, (i + 1) * rise] as [number, number, number, number, number]),
    sides: Array.from({ length: steps }, (_, i) => {
      const [x0, x1] = span(front(i), front(i + 1));
      const top = (i + 1) * rise + balustrade;
      return [
        [x0, x1, z0, s0, 0, top],
        [x0, x1, s1, z1, 0, top],
      ] as [number, number, number, number, number, number][];
    }).flat(),
    bottom: [bottomX - way * 0.6, (s0 + s1) / 2],
    top: [topX + way * 0.6, (s0 + s1) / 2],
  };
}

/** The Mall's two escalators: one rising west along the atrium's north edge, the other east along its south edge. */
const ESCALATORS = [placeEscalator('north', 'west'), placeEscalator('south', 'east')];

/** The Mall on the ground `floor` high, from `west` to `east` and from `north` to `south` (laid out for MALL.width × MALL.depth). */
export function placeMall(west: number, east: number, north: number, south: number, floor: number): Mall {
  const { width, depth, upstairs, ceiling, roof, vault, shops, atrium, hall, door, fountain, podium } = MALL;
  if (Math.abs(east - west - width) > 1e-6 || Math.abs(south - north - depth) > 1e-6) {
    throw new Error(`the Mall is laid out for ${width} × ${depth} m, not ${east - west} × ${south - north}`);
  }
  const centre = { x: (west + east) / 2, y: floor, z: (north + south) / 2 };
  const area = (w: number, e: number, n: number, s: number): MallArea => ({ west: centre.x + w, east: centre.x + e, north: centre.z + n, south: centre.z + s });
  const local = (x: number, y: number, z: number): Vec3 => ({ x: centre.x + x, y: floor + y, z: centre.z + z });
  const localBox = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) =>
    box(centre.x + x0, centre.x + x1, centre.z + z0, centre.z + z1, floor + y0, floor + y1);
  return {
    floor,
    centre,
    building: box(west, east, north, south, floor, floor + ceiling + roof + vault),
    upstairs: floor + upstairs,
    ceiling: floor + ceiling,
    shops: area(shops.west, shops.east, shops.north, shops.south),
    atrium: area(atrium.west, atrium.east, atrium.north, atrium.south),
    hall: area(-hall / 2, hall / 2, shops.south, depth / 2),
    door: { from: centre.x - door.width / 2, to: centre.x + door.width / 2, height: door.height },
    escalators: ESCALATORS.map(({ steps, sides, bottom, top }) => ({
      steps: steps.map(([x0, x1, z0, z1, y1]) => localBox(x0, x1, z0, z1, 0, y1)),
      sides: sides.map(([x0, x1, z0, z1, y0, y1]) => localBox(x0, x1, z0, z1, y0, y1)),
      bottom: local(bottom[0], 0, bottom[1]),
      top: local(top[0], upstairs, top[1]),
      heading: top[0] < bottom[0] ? HEADINGS.west : HEADINGS.east,
    })),
    showcase: { centre: local(0, 0, 0), radius: fountain.radius, podium: podium.radius, top: floor + podium.height },
    props: PROPS.map(({ kind, storey = 0, x, z, height, facing }) => {
      const bottom = storey === 0 ? 0 : upstairs;
      return { kind, box: localBox(x[0], x[1], z[0], z[1], bottom, bottom + height), facing };
    }),
  };
}

/**
 * A round thing standing on the Mall's floor as boxes in rows ROW deep from north to south: a disc of `outer` radius, or
 * with `inner` a ring, from `bottom` to `top` (all in the Mall's own frame, round its middle).
 */
function roundRows(outer: number, inner: number, bottom: number, top: number): [number, number, number, number, number, number][] {
  const rows: [number, number, number, number, number, number][] = [];
  const count = Math.ceil((2 * outer) / ROW);
  for (let i = 0; i < count; i++) {
    const [z0, z1] = [-outer + i * ROW, Math.min(outer, -outer + (i + 1) * ROW)];
    // The row reaches as far as the circle does anywhere along it (at its edge nearest the middle).
    const nearest = z0 <= 0 && z1 >= 0 ? 0 : Math.min(Math.abs(z0), Math.abs(z1));
    const reach = Math.sqrt(Math.max(0, outer * outer - nearest * nearest));
    const farthest = Math.max(Math.abs(z0), Math.abs(z1));
    if (inner > 0 && farthest < inner) {
      // Through the hole: a piece either side of it, to where the inner circle is at its widest along the row.
      const hole = Math.sqrt(inner * inner - farthest * farthest);
      rows.push([-reach, -hole, z0, z1, bottom, top], [hole, reach, z0, z1, bottom, top]);
    } else {
      rows.push([-reach, reach, z0, z1, bottom, top]);
    }
  }
  return rows;
}

/** The Mall's solid parts, each a list of boxes: see mallParts. */
export interface MallParts {
  shops: Box[];
  front: Box[];
  floors: Box[];
  roof: Box[];
  parapet: Box[];
  railings: Box[];
  escalators: Box[];
  showcase: Box[];
  bollards: Box[];
  props: Box[];
}

/**
 * The Mall's solid parts: the Shops round its sides on both floors, solid behind their glass fronts to the roof; its
 * front either side of the door and over it, round the entrance hall; the upper floor round the atrium (the gallery);
 * the roof over the concourse and the hall, and the vault's glass over the atrium at its ridge; the parapet; the
 * railings upstairs round the atrium (open where the escalators come up) and along the hall's end; the escalators,
 * steps and balustrades; the Showcase's kerb, and its podium with the car on it; the bollards before the door; the
 * props.
 */
export function mallParts(mall: Mall): MallParts {
  const { width, depth, wall, upstairs, slab, ceiling, roof, parapet, vault, shops, atrium, hall, door, bollards, railing, fountain, podium } = MALL;
  const [w, d] = [width / 2, depth / 2];
  const { centre, floor } = mall;
  const at = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) =>
    box(centre.x + x0, centre.x + x1, centre.z + z0, centre.z + z1, floor + y0, floor + y1);
  const top = ceiling + roof;
  const [h, t] = [hall / 2, railing.thickness];
  const [escalatorWest, escalatorEast] = ESCALATORS;
  /** Where each escalator's balustrades meet the gallery's edge it rises to (z from–to). */
  const across = (escalator: typeof escalatorWest): [number, number] => {
    const zs = escalator!.sides.flatMap(([, , z0, z1]) => [z0, z1]);
    return [Math.min(...zs), Math.max(...zs)];
  };
  const [westGap0, westGap1] = across(escalatorWest);
  const [eastGap0, eastGap1] = across(escalatorEast);
  const bollardCount = Math.floor((door.width + 2 * bollards.every) / bollards.every) + 1;
  const bollardsFrom = -((bollardCount - 1) * bollards.every) / 2;
  return {
    shops: [
      at(-w, w, -d, shops.north, 0, top),
      at(-w, -h, shops.south, d, 0, top),
      at(h, w, shops.south, d, 0, top),
      at(-w, shops.west, shops.north, shops.south, 0, top),
      at(shops.east, w, shops.north, shops.south, 0, top),
    ],
    front: [
      at(-h, -door.width / 2, d - wall, d, 0, top),
      at(door.width / 2, h, d - wall, d, 0, top),
      at(-door.width / 2, door.width / 2, d - wall, d, door.height, top),
    ],
    floors: [
      at(shops.west, shops.east, shops.north, atrium.north, upstairs - slab, upstairs),
      at(shops.west, shops.east, atrium.south, shops.south, upstairs - slab, upstairs),
      at(shops.west, atrium.west, atrium.north, atrium.south, upstairs - slab, upstairs),
      at(atrium.east, shops.east, atrium.north, atrium.south, upstairs - slab, upstairs),
    ],
    roof: [
      at(shops.west, shops.east, shops.north, atrium.north, ceiling, top),
      at(shops.west, shops.east, atrium.south, shops.south, ceiling, top),
      at(shops.west, atrium.west, atrium.north, atrium.south, ceiling, top),
      at(atrium.east, shops.east, atrium.north, atrium.south, ceiling, top),
      at(-h, h, shops.south, d - wall, ceiling, top),
      at(atrium.west, atrium.east, atrium.north, atrium.south, top + vault - 0.1, top + vault),
    ],
    parapet: [
      at(-w, w, -d, -d + wall, top, top + parapet),
      at(-w, w, d - wall, d, top, top + parapet),
      at(-w, -w + wall, -d + wall, d - wall, top, top + parapet),
      at(w - wall, w, -d + wall, d - wall, top, top + parapet),
    ],
    railings: [
      at(atrium.west, atrium.east, atrium.north - t, atrium.north, upstairs, upstairs + railing.height),
      at(atrium.west, atrium.east, atrium.south, atrium.south + t, upstairs, upstairs + railing.height),
      at(atrium.west - t, atrium.west, westGap1, atrium.south + t, upstairs, upstairs + railing.height),
      at(atrium.west - t, atrium.west, atrium.north - t, westGap0, upstairs, upstairs + railing.height),
      at(atrium.east, atrium.east + t, atrium.north - t, eastGap0, upstairs, upstairs + railing.height),
      at(atrium.east, atrium.east + t, eastGap1, atrium.south + t, upstairs, upstairs + railing.height),
      at(-h, h, shops.south - t, shops.south, upstairs, upstairs + railing.height),
    ].filter(({ halfExtents }) => halfExtents.x > 1e-6 && halfExtents.z > 1e-6),
    escalators: mall.escalators.flatMap(({ steps, sides }) => [...steps, ...sides]),
    showcase: [
      ...roundRows(fountain.radius, fountain.radius - fountain.kerb, 0, fountain.height),
      ...roundRows(podium.radius, 0, 0, podium.solid),
    ].map(([x0, x1, z0, z1, y0, y1]) => at(x0, x1, z0, z1, y0, y1)),
    bollards: Array.from({ length: bollardCount }, (_, i) => {
      const x = bollardsFrom + i * bollards.every;
      const z = d + bollards.out;
      return at(x - bollards.size / 2, x + bollards.size / 2, z - bollards.size / 2, z + bollards.size / 2, 0, bollards.height);
    }),
    props: mall.props.map(({ box: b }) => b),
  };
}

/** All the Mall's solids (see mallParts). */
export const mallSolids = (mall: Mall): Box[] => Object.values(mallParts(mall)).flat();
