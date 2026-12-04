import * as THREE from 'three';
import { holdInBindPose, strongestBone } from './bindPose';
import { PALETTE } from './scenery/palette';

/**
 * The Player's shoes, made in code: brown leather derby shoes (a cap toe, laced over the instep, a welted sole and a
 * stacked heel), each held by its foot bone. Built in the character's bind pose around the foot inside, measured from
 * the body's skin: metres, Y up, toes towards +Z. Along a shoe, `t` runs from the back of the heel (0) to the tip of
 * the toe (1); around it, `angle` runs over the top from one side (0) to the other (π).
 */

/** Stations along the shoe and points around each, for its leather upper. */
const STATIONS = 40;
const AROUND = 24;
/** How much room the shoe leaves round the foot (m), at the sides and over the top. */
const ROOM = { side: 0.008, top: 0.007 };
/**
 * The shoe goes round all the foot's skin below COLLAR (the leg goes on up out of it): the skin the clothes take
 * away inside it (outfit.ts' INSIDE_SHOE, lower) included.
 */
const COLLAR = 0.085;
/** The shoe's own height over the ground along it (m) where the foot inside is lower: heel, instep, toe. */
const PROFILE: [t: number, height: number][] = [
  [0, 0.072],
  [0.3, 0.075],
  [0.42, 0.088],
  [0.72, 0.052],
  [0.92, 0.04],
  [1, 0.03],
];
/**
 * The opening for the ankle, behind the lacing: the height over the ground (m) the leather comes up to along it, low
 * at the sides under the ankle bones; from OPENING_END on the upper is closed (under the laces).
 */
const OPENING: [t: number, height: number][] = [
  [0, 0.066],
  [0.18, 0.054],
  [0.3, 0.064],
  [0.38, 0.11],
];
const OPENING_END = 0.38;
/** The rolled edge round the opening. */
const COLLAR_EDGE_RADIUS = 0.0025;
/** How the outline rounds off at the heel and toe: over this much of the length at each end. */
const ROUNDING = { heel: 0.14, toe: 0.3 };
/** Squarer than round: the sides stand up (a power under 1 on the cross-section's sine). */
const SIDE_STEEPNESS = 0.5;
/** The sole: its top (where the upper sits), the welt standing out round the upper, the heel and the tread under it. */
const SOLE = {
  top: 0.016,
  bottom: 0.006,
  welt: 0.005,
  heelEnd: 0.27,
  treadStart: 0.6,
  groundSink: 0.002,
  inset: 0.002,
};
/** The stitching: thread radius; the cap toe's two seams; the eyestays (either side of the laces) and their seams. */
const STITCH = { radius: 0.0011, standOff: 0.0012 };
const CAP_SEAMS = [0.77, 0.79];
const EYESTAY = { from: 0.35, to: 0.62, angle: 0.42 };
/**
 * Twice the area (m²) under which a triangle counts as a sliver and is left out. A sliver has no normal: the shader
 * normalises it to NaN, a 4x MSAA sample can land on it as the foot moves, and the bloom spreads that one NaN pixel
 * over the whole frame, which then shows black.
 */
const SLIVER_AREA = 1e-10;
/** The laces: rows across the eyestays, cord radius, and the bow on the top row. */
const LACES = { rows: [0.4, 0.45, 0.5, 0.55], radius: 0.0016, standOff: 0.003, bow: 0.008 };

/** A foot measured along its length: how the shoe goes round it at each station. */
export interface Last {
  z: number[];
  centre: number[];
  halfWidth: number[];
  height: number[];
  ground: number;
}

/** Value of a piecewise-linear `table` (heights along the shoe) at `t`. */
function along(table: [t: number, height: number][], t: number) {
  for (let k = 1; k < table.length; k++) {
    const [t1, h1] = table[k]!;
    const [t0, h0] = table[k - 1]!;
    if (t <= t1) return h0 + ((h1 - h0) * (t - t0)) / (t1 - t0);
  }
  return table.at(-1)![1];
}

/** Station `i`'s place along the shoe, closer together at the ends where it rounds off. */
const stationT = (i: number) => (1 - Math.cos((Math.PI * i) / STATIONS)) / 2;

/**
 * Fills gaps (NaN) in measurements along the shoe from the nearest measured one, then makes them an envelope: each is
 * the most of its neighbours' (`most`: Math.max, or Math.min for a lower bound), evened out a little, so the shoe never
 * comes in tighter than the foot anywhere between stations.
 */
function envelope(values: number[], most: (...values: number[]) => number) {
  const known = values.map((value, i) => [i, value] as const).filter(([, value]) => !Number.isNaN(value));
  const filled = values.map((value, i) =>
    Number.isNaN(value) ? known.reduce((a, b) => (Math.abs(b[0] - i) < Math.abs(a[0] - i) ? b : a))[1] : value,
  );
  const neighbours = (list: number[], i: number, reach: number) => list.slice(Math.max(0, i - reach), i + reach + 1);
  const widest = filled.map((_, i) => most(...neighbours(filled, i, 2)));
  return widest.map((_, i) => {
    const near = neighbours(widest, i, 1);
    return near.reduce((a, b) => a + b, 0) / near.length;
  });
}

/** Measures one foot of `body` (`suffix` l or r) into the last its shoe is built round. */
function measureLast(body: THREE.SkinnedMesh, suffix: 'l' | 'r'): Last {
  const position = body.geometry.getAttribute('position');
  const foot: THREE.Vector3[] = [];
  for (let i = 0; i < position.count; i++) {
    const bone = strongestBone(body, i).name;
    if (/^(foot|ball|calf)_/.test(bone) && bone.endsWith(`_${suffix}`) && position.getY(i) < COLLAR) {
      foot.push(new THREE.Vector3().fromBufferAttribute(position, i));
    }
  }
  const back = Math.min(...foot.map((point) => point.z)) - ROOM.side;
  const front = Math.max(...foot.map((point) => point.z)) + ROOM.side;
  const ground = Math.min(...foot.map((point) => point.y));
  // The widest gap between stations (they are closest at the ends).
  const slice = ((front - back) * Math.PI) / (2 * STATIONS);

  const z: number[] = [];
  const left: number[] = [];
  const right: number[] = [];
  const top: number[] = [];
  for (let i = 0; i <= STATIONS; i++) {
    const at = back + stationT(i) * (front - back);
    const near = (point: THREE.Vector3) => Math.abs(point.z - at) < slice;
    const xs = foot.filter(near).map((point) => point.x);
    z.push(at);
    left.push(xs.length ? Math.min(...xs) : NaN);
    right.push(xs.length ? Math.max(...xs) : NaN);
    const ys = foot.filter(near).map((point) => point.y);
    top.push(ys.length ? Math.max(...ys) : NaN);
  }
  const leftmost = envelope(left, Math.min);
  const rightmost = envelope(right, Math.max);
  return {
    z,
    centre: leftmost.map((l, i) => (l + rightmost[i]!) / 2),
    halfWidth: leftmost.map((l, i) => {
      const width = (rightmost[i]! - l) / 2 + ROOM.side;
      const t = stationT(i);
      const end =
        t < ROUNDING.heel ? 1 - t / ROUNDING.heel : t > 1 - ROUNDING.toe ? (t - 1 + ROUNDING.toe) / ROUNDING.toe : 0;
      return width * Math.sqrt(Math.max(0, 1 - end * end));
    }),
    height: envelope(top, Math.max).map((footTop, i) =>
      Math.max(ground + along(PROFILE, stationT(i)), footTop + ROOM.top),
    ),
    ground,
  };
}

/** Where the upper meets the sole. */
const upperBase = (last: Last) => last.ground + SOLE.top - 0.002;

/**
 * At station `i` (whole), the angle from either side up to which the leather goes before the opening for the ankle,
 * or undefined where the upper is closed over the top.
 */
function openingAngle(last: Last, i: number) {
  const t = stationT(i);
  if (t >= OPENING_END) return undefined;
  const base = upperBase(last);
  const up = (last.ground + along(OPENING, t) - base) / (last.height[i]! - base);
  if (up >= 1) return undefined;
  return Math.asin(Math.max(0, up) ** (1 / SIDE_STEEPNESS));
}

/** A point on the upper's surface at station `i` (fractional between stations) and `angle` around. */
function upperPoint(last: Last, i: number, angle: number) {
  const k = Math.min(STATIONS - 1, Math.floor(i));
  const f = i - k;
  const lerp = (values: number[]) => values[k]! + (values[k + 1]! - values[k]!) * f;
  const base = upperBase(last);
  const cos = Math.cos(angle);
  return new THREE.Vector3(
    lerp(last.centre) + lerp(last.halfWidth) * Math.sign(cos) * Math.abs(cos) ** 0.8,
    base + (lerp(last.height) - base) * Math.sin(angle) ** SIDE_STEEPNESS,
    lerp(last.z),
  );
}

/** Station number (fractional) for a place `t` along the shoe. */
const stationAt = (t: number) => (Math.acos(1 - 2 * t) / Math.PI) * STATIONS;

/** Like `upperPoint`, but `standOff` out from the surface, for things lying on it (seams, laces). */
function onUpper(last: Last, t: number, angle: number, standOff: number) {
  const i = THREE.MathUtils.clamp(stationAt(t), 0.01, STATIONS - 0.01);
  const a = THREE.MathUtils.clamp(angle, 0.01, Math.PI - 0.01);
  const point = upperPoint(last, i, a);
  const along = upperPoint(last, i + 0.01, a).sub(upperPoint(last, i - 0.01, a));
  const across = upperPoint(last, i, a + 0.01).sub(upperPoint(last, i, a - 0.01));
  const normal = new THREE.Vector3().crossVectors(across, along).normalize();
  return point.addScaledVector(normal, standOff);
}

/**
 * The leather upper: a shell over the sole, pinched to a rounded point at the heel and toe, open over the top behind
 * the lacing for the ankle (points that would lie in the opening are pulled down to its edge).
 */
function upperGeometry(last: Last) {
  const positions: number[] = [];
  const inOpening: boolean[] = [];
  for (let i = 0; i <= STATIONS; i++) {
    const edge = openingAngle(last, i);
    for (let j = 0; j <= AROUND; j++) {
      let angle = (Math.PI * j) / AROUND;
      const open = edge !== undefined && angle > edge && angle < Math.PI - edge;
      if (open) angle = angle < Math.PI / 2 ? edge : Math.PI - edge;
      inOpening.push(open);
      positions.push(...upperPoint(last, Math.min(i, STATIONS - 1e-6), angle).toArray());
    }
  }
  const index: number[] = [];
  const at = (i: number, j: number) => i * (AROUND + 1) + j;
  const corner = (k: number) => new THREE.Vector3().fromArray(positions, 3 * k);
  // Where points meet (the pinched heel and toe, the edge of the opening) a triangle has no area and so no normal.
  const triangle = (a: number, b: number, c: number) => {
    const area = corner(b).sub(corner(a)).cross(corner(c).sub(corner(a))).length();
    if (area > SLIVER_AREA) index.push(a, b, c);
  };
  for (let i = 0; i < STATIONS; i++) {
    for (let j = 0; j < AROUND; j++) {
      if ([at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1)].every((k) => inOpening[k])) continue;
      triangle(at(i, j), at(i, j + 1), at(i + 1, j));
      triangle(at(i, j + 1), at(i + 1, j + 1), at(i + 1, j));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** The upper's outline on the sole, grown by `grow` all round, for the stations from `fromT` to `toT`. */
function soleShape(last: Last, grow: number, fromT: number, toT: number) {
  const ring: THREE.Vector2[] = [];
  const stations = Array.from({ length: STATIONS + 1 }, (_, i) => i).filter(
    (i) => stationT(i) >= fromT && stationT(i) <= toT,
  );
  // Shapes lie in X and -Z (see `flat`).
  for (const i of stations) ring.push(new THREE.Vector2(last.centre[i]! + last.halfWidth[i]!, -last.z[i]!));
  for (const i of [...stations].reverse())
    ring.push(new THREE.Vector2(last.centre[i]! - last.halfWidth[i]!, -last.z[i]!));
  const grown = ring.map((point, k) => {
    const before = ring[(k - 1 + ring.length) % ring.length]!;
    const after = ring[(k + 1) % ring.length]!;
    const tangent = after.clone().sub(before).normalize();
    // The ring runs clockwise seen from above, so its outward side is to the left of the tangent.
    return point.clone().add(new THREE.Vector2(-tangent.y, tangent.x).multiplyScalar(grow));
  });
  // Where the side runs straight, three points in a row would be cut into a sliver with no normal (see `upperGeometry`).
  const turning = grown.filter((point, k) => {
    const before = grown[(k - 1 + grown.length) % grown.length]!;
    const after = grown[(k + 1) % grown.length]!;
    return Math.abs(point.clone().sub(before).cross(after.clone().sub(point))) > SLIVER_AREA;
  });
  return new THREE.Shape(turning);
}

/** An outline turned to lie flat, from `bottom` up to `top`. */
function flat(shape: THREE.Shape, bottom: number, top: number) {
  return new THREE.ExtrudeGeometry(shape, { depth: top - bottom, bevelEnabled: false, curveSegments: 1 })
    .rotateX(-Math.PI / 2)
    .translate(0, bottom, 0);
}

/** A cord or thread through `points`. */
function cord(points: THREE.Vector3[], radius: number) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 6, radius, 5);
}

/** One shoe round `last`. */
export function createShoe(last: Last, materials: Record<'leather' | 'stitching' | 'sole' | 'laces', THREE.Material>) {
  const shoe = new THREE.Group();
  shoe.add(new THREE.Mesh(upperGeometry(last), materials.leather));

  // The welted sole round the upper; under it the stacked heel at the back and the tread at the front.
  const { ground } = last;
  shoe.add(
    new THREE.Mesh(flat(soleShape(last, SOLE.welt, 0, 1), ground + SOLE.bottom, ground + SOLE.top), materials.sole),
  );
  for (const [from, to] of [
    [0, SOLE.heelEnd],
    [SOLE.treadStart, 1],
  ] as const) {
    shoe.add(
      new THREE.Mesh(
        flat(soleShape(last, SOLE.welt - SOLE.inset, from, to), ground - SOLE.groundSink, ground + SOLE.bottom),
        materials.sole,
      ),
    );
  }

  const across = (t: number, from: number, to: number, standOff: number) =>
    Array.from({ length: 13 }, (_, k) => onUpper(last, t, from + ((to - from) * k) / 12, standOff));
  const lengthways = (angle: number, from: number, to: number) =>
    Array.from({ length: 9 }, (_, k) => onUpper(last, from + ((to - from) * k) / 8, angle, STITCH.standOff));

  // The cap toe's double seam, side to side over the toe.
  for (const t of CAP_SEAMS)
    shoe.add(
      new THREE.Mesh(
        cord(across(t, 0.06 * Math.PI, 0.94 * Math.PI, STITCH.standOff), STITCH.radius),
        materials.stitching,
      ),
    );

  // The rolled edge round the opening for the ankle: back along one side, round the heel and forward along the other.
  const open = Array.from({ length: STATIONS + 1 }, (_, i) => i).filter((i) => openingAngle(last, i) !== undefined);
  const edge = [
    ...[...open].reverse().map((i) => upperPoint(last, i, openingAngle(last, i)!)),
    ...open.slice(1).map((i) => upperPoint(last, i, Math.PI - openingAngle(last, i)!)),
  ];
  shoe.add(new THREE.Mesh(cord(edge, COLLAR_EDGE_RADIUS), materials.leather));

  // Each eyestay's seam along the lacing.
  for (const side of [-1, 1]) {
    const angle = Math.PI / 2 + side * EYESTAY.angle;
    shoe.add(new THREE.Mesh(cord(lengthways(angle, EYESTAY.to, EYESTAY.from), STITCH.radius), materials.stitching));
  }

  // The laces: straight across between the eyestays, and a bow on the top row.
  const lacing = EYESTAY.angle * 0.85;
  for (const t of LACES.rows) {
    shoe.add(
      new THREE.Mesh(
        cord(across(t, Math.PI / 2 - lacing, Math.PI / 2 + lacing, LACES.standOff), LACES.radius),
        materials.laces,
      ),
    );
  }
  const knot = onUpper(last, LACES.rows[0]!, Math.PI / 2, LACES.standOff + LACES.radius);
  for (const side of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(LACES.bow, LACES.radius, 5, 14), materials.laces);
    loop.position.copy(knot).add(new THREE.Vector3(side * LACES.bow * 0.9, 0.002, -0.002));
    loop.rotation.set(-Math.PI / 2.6, 0, side * 0.3);
    shoe.add(loop);
    const end = cord([knot, knot.clone().add(new THREE.Vector3(side * 0.006, -0.004, 0.022))], LACES.radius);
    shoe.add(new THREE.Mesh(end, materials.laces));
  }
  return shoe;
}

/** Puts shoes on both feet of `body`. */
export function putOnShoes(body: THREE.SkinnedMesh) {
  const colours = PALETTE.outfit.shoes;
  const materials = {
    // Both sides: the inside shows through the opening.
    leather: new THREE.MeshStandardMaterial({ color: colours.leather, roughness: 0.55, side: THREE.DoubleSide }),
    stitching: new THREE.MeshStandardMaterial({ color: colours.stitching, roughness: 0.7 }),
    sole: new THREE.MeshStandardMaterial({ color: colours.sole, roughness: 0.8 }),
    laces: new THREE.MeshStandardMaterial({ color: colours.laces, roughness: 0.85 }),
  };
  for (const suffix of ['l', 'r'] as const) {
    holdInBindPose(
      createShoe(measureLast(body, suffix), materials),
      body,
      body.skeleton.getBoneByName(`foot_${suffix}`)!,
    );
  }
}
