import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FIXTURE_SHAPES, type PalmKind } from '../../game/fixtures';
import { seededRandom } from '../../game/random';
import { PALETTE } from './palette';

/** A share of each palm's own colour it gives off, so fronds seen from below read as green rather than black. */
const SELF_LIGHT = 0.22;

/**
 * The four kinds of palm, made in code: low-poly, flat-shaded and coloured per vertex, so each kind is one geometry
 * drawn as one instanced mesh. Each stands with its foot at the origin and its trunk up +y, as tall as its solid
 * trunk in FIXTURE_SHAPES; the crown above it is not solid.
 */
export const PALM_MATERIAL = new THREE.MeshStandardMaterial({
  vertexColors: true,
  flatShading: true,
  side: THREE.DoubleSide,
  roughness: 0.85,
});
PALM_MATERIAL.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <emissivemap_fragment>',
    `#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += ${SELF_LIGHT.toFixed(2)} * vColor.rgb;`,
  );
};

export function palmGeometry(kind: PalmKind): THREE.BufferGeometry {
  return { 'coconut-palm': coconutPalm, 'royal-palm': royalPalm, 'fan-palm': fanPalm, 'date-palm': datePalm }[kind]();
}

const colours = PALETTE.palms;

/** Tall, slender, ringed trunk; long drooping fronds over a cluster of coconuts. */
function coconutPalm() {
  const { height } = FIXTURE_SHAPES['coconut-palm'];
  const random = seededRandom(11);
  const { leaves } = colours.coconut;
  const crown = mergeGeometries([
    ...ring(9, random, (turn, jitter) =>
      frond({ length: 3.7 + jitter * 0.5, width: 0.95, rise: 0.45 + jitter * 0.2, droop: 1.7, ...leaves }).rotateY(turn),
    ),
    ...ring(4, random, (turn, jitter) =>
      frond({ length: 2.6, width: 0.8, rise: 0.95, droop: 0.9 + jitter * 0.3, ...leaves }).rotateY(turn + 0.4),
    ),
    ...ring(5, random, (turn) =>
      paint(solid(new THREE.IcosahedronGeometry(0.17, 0)), colours.coconut.nut).translate(0.24 * Math.cos(turn), -0.25, 0.24 * Math.sin(turn)),
    ),
  ]).translate(0, height, 0);
  return mergeGeometries([
    trunk(height, (t) => 0.27 - 0.11 * t, { rows: 16, knob: 0.08, colour: colours.coconut.trunk, ring: colours.coconut.ring }),
    crown,
  ]);
}

/** Smooth pale trunk swelling low down, a glossy green crownshaft on top, and an even arching crown. */
function royalPalm() {
  const { height } = FIXTURE_SHAPES['royal-palm'];
  const random = seededRandom(23);
  const { leaves } = colours.royal;
  const swell = (t: number) => 0.36 - 0.12 * t + 0.05 * Math.sin(Math.PI * Math.min(t * 1.6, 1));
  const shaftHeight = 1.7;
  const crown = mergeGeometries([
    ...ring(11, random, (turn, jitter) =>
      frond({ length: 3.5 + jitter * 0.4, width: 0.85, rise: 0.75 + jitter * 0.25, droop: 1.35, ...leaves }).rotateY(turn),
    ),
    ...ring(3, random, (turn) => frond({ length: 2.2, width: 0.5, rise: 1.35, droop: 0.3, ...leaves }).rotateY(turn)),
  ]).translate(0, height + shaftHeight, 0);
  return mergeGeometries([
    trunk(height, swell, { rows: 10, knob: 0.015, colour: colours.royal.trunk, ring: colours.royal.ring }),
    paint(solid(new THREE.CylinderGeometry(0.21, 0.27, shaftHeight, 9, 1, true)), colours.royal.crownshaft).translate(
      0,
      height + shaftHeight / 2,
      0,
    ),
    crown,
  ]);
}

/** Tall thin trunk wearing a shaggy skirt of dead brown fronds under a crown of round fan leaves on long stalks. */
function fanPalm() {
  const { height } = FIXTURE_SHAPES['fan-palm'];
  const random = seededRandom(37);
  const { dead } = colours.fan;
  const skirt = (count: number, below: number, length: number) =>
    ring(count, random, (turn, jitter) =>
      frond({ length: length + jitter * 0.3, width: 0.55, rise: -1.3 - jitter * 0.15, droop: 0.1, fold: 0.15, ...dead })
        .translate(0.2, 0, 0)
        .rotateY(turn)
        .translate(0, -below, 0),
    );
  return mergeGeometries([
    trunk(height, (t) => 0.31 - 0.1 * t, { rows: 12, knob: 0.03, colour: colours.fan.trunk, ring: colours.fan.ring }),
    ...[...skirt(16, 0, 2.2), ...skirt(13, 0.8, 1.6)].map((geometry) => geometry.translate(0, height + 0.2, 0)),
    ...ring(10, random, (turn, jitter) =>
      fanLeaf({ stalk: 1.6 + jitter * 0.3, radius: 1.05, raise: 0.45 + jitter * 0.45 }).rotateY(turn).translate(0, height + 0.25, 0),
    ),
    ...ring(3, random, (turn) => fanLeaf({ stalk: 1.1, radius: 0.8, raise: 1.15 }).rotateY(turn).translate(0, height + 0.3, 0)),
  ]);
}

/** Short, thick, knobbly trunk under a big dense crown of stiff blue-green fronds, with orange dates hanging inside. */
function datePalm() {
  const { height } = FIXTURE_SHAPES['date-palm'];
  const random = seededRandom(41);
  const { leaves } = colours.date;
  const crown = mergeGeometries([
    ...ring(12, random, (turn, jitter) =>
      frond({ length: 3.2 + jitter * 0.4, width: 0.75, rise: 0.2 + jitter * 0.25, droop: 1.1, ...leaves }).translate(0.25, 0, 0).rotateY(turn),
    ),
    ...ring(10, random, (turn, jitter) =>
      frond({ length: 2.9, width: 0.7, rise: 0.85 + jitter * 0.2, droop: 0.7, ...leaves }).translate(0.2, 0.1, 0).rotateY(turn + 0.3),
    ),
    ...ring(5, random, (turn) => frond({ length: 2.2, width: 0.55, rise: 1.4, droop: 0.25, ...leaves }).rotateY(turn + 0.6)),
    ...ring(3, random, (turn) =>
      paint(solid(new THREE.IcosahedronGeometry(0.22, 0)), colours.date.fruit)
        .scale(1, 1.6, 1)
        .translate(0.55 * Math.cos(turn), -0.35, 0.55 * Math.sin(turn)),
    ),
  ]).translate(0, height, 0);
  return mergeGeometries([
    trunk(height, (t) => 0.52 - 0.1 * t, { rows: 9, knob: 0.13, twist: true, colour: colours.date.trunk, ring: colours.date.ring }),
    crown,
  ]);
}

/** `count` parts evenly around the trunk, each turned a little off its place and given its own jitter in [-1, 1]. */
function ring(count: number, random: () => number, make: (turn: number, jitter: number) => THREE.BufferGeometry) {
  return Array.from({ length: count }, (_, index) =>
    make(((index + (random() - 0.5) * 0.5) / count) * Math.PI * 2, random() * 2 - 1),
  );
}

interface TrunkOptions {
  rows: number;
  /** How far every other row swells out, as a share of the radius: the trunk's rings or knobs. */
  knob: number;
  /** Turn every other row by half a side, so the knobs sit staggered like a date palm's leaf bases. */
  twist?: boolean;
  colour: string;
  /** The colour of every other row. */
  ring: string;
}

/** A trunk from the foot up to `height`, as wide as `radiusAt` (0 at the foot, 1 at the top) says. */
function trunk(height: number, radiusAt: (t: number) => number, { rows, knob, twist = false, colour, ring }: TrunkOptions) {
  const sides = 8;
  const geometry = new THREE.CylinderGeometry(1, 1, height, sides, rows, true).translate(0, height / 2, 0);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const row = Math.round((y / height) * rows);
    const bumpy = row % 2 === 1 && row < rows;
    const radius = radiusAt(y / height) * (bumpy ? 1 + knob : 1);
    const angle = Math.atan2(position.getZ(i), position.getX(i)) + (twist && bumpy ? Math.PI / sides : 0);
    position.setXYZ(i, radius * Math.cos(angle), y, radius * Math.sin(angle));
  }
  const banded = solid(geometry);
  const faces = banded.getAttribute('position');
  const plain = new THREE.Color(colour);
  const darker = new THREE.Color(ring);
  const colourData = new Float32Array(faces.count * 3);
  for (let face = 0; face < faces.count; face += 3) {
    const middle = (faces.getY(face) + faces.getY(face + 1) + faces.getY(face + 2)) / 3;
    const band = Math.floor((middle / height) * rows) % 2 === 0 ? plain : darker;
    for (let corner = 0; corner < 3; corner++) band.toArray(colourData, (face + corner) * 3);
  }
  banded.setAttribute('color', new THREE.BufferAttribute(colourData, 3));
  return banded;
}

interface FrondOptions {
  length: number;
  /** Widest across its leaflets. */
  width: number;
  /** How steeply it leaves the crown (rad above level) and how much it bends down by its tip. */
  rise: number;
  droop: number;
  /** How far its leaflets hang down either side of the midrib, as a share of their span. */
  fold?: number;
  /** Its colour at the crown and at the tip. */
  base: string;
  tip: string;
}

/**
 * A feathery frond from the origin out along +x: a midrib arching up and over, with leaflets folded down either side
 * and a jagged edge, narrow at the crown and the tip.
 */
function frond({ length, width, rise, droop, fold = 0.35, base, tip }: FrondOptions) {
  const segments = 12;
  const step = length / segments;
  const rows: { centre: THREE.Vector3; left: THREE.Vector3; right: THREE.Vector3; colour: THREE.Color }[] = [];
  const at = new THREE.Vector3();
  const baseColour = new THREE.Color(base);
  const tipColour = new THREE.Color(tip);
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const jagged = i > 0 && i < segments && i % 2 === 1 ? 0.55 : 1;
    const half = (width / 2) * Math.sin(Math.PI * Math.min(0.1 + t * 0.88, 1)) * jagged;
    rows.push({
      centre: at.clone(),
      left: at.clone().add(new THREE.Vector3(0, -fold * half, -half)),
      right: at.clone().add(new THREE.Vector3(0, -fold * half, half)),
      colour: baseColour.clone().lerp(tipColour, t),
    });
    const angle = rise - droop * (t + 0.5 / segments);
    at.add(new THREE.Vector3(Math.cos(angle) * step, Math.sin(angle) * step, 0));
  }
  const triangles = new Triangles();
  for (let i = 0; i < segments; i++) {
    const [near, far] = [rows[i]!, rows[i + 1]!];
    for (const side of ['left', 'right'] as const) {
      triangles.add([near.centre, near.colour], [near[side], near.colour], [far[side], far.colour]);
      triangles.add([near.centre, near.colour], [far[side], far.colour], [far.centre, far.colour]);
    }
  }
  return triangles.geometry();
}

/** A fan palm's leaf: a stalk out along +x, then a round pleated fan, cupped and drooping at its edges, raised by `raise`. */
function fanLeaf({ stalk, radius, raise }: { stalk: number; radius: number; raise: number }) {
  const { stalk: stalkColour, base, tip } = colours.fan.leaves;
  const spokes = 16;
  const spread = Math.PI * 1.4;
  const centre = new THREE.Vector3(stalk, 0, 0);
  const centreColour = new THREE.Color(base);
  const tipColour = new THREE.Color(tip);
  const triangles = new Triangles();
  const rim = Array.from({ length: spokes + 1 }, (_, k) => {
    const angle = -spread / 2 + (spread * k) / spokes;
    const reach = radius * (k % 2 === 1 ? 0.72 : 1);
    const edge = Math.abs(angle) / (spread / 2); // 0 straight out, 1 at the fan's sides
    return new THREE.Vector3(
      stalk + reach * Math.cos(angle),
      (k % 2 === 1 ? -0.08 : 0.06) - 0.35 * radius * edge * edge,
      reach * Math.sin(angle),
    );
  });
  for (let k = 0; k < spokes; k++) triangles.add([centre, centreColour], [rim[k]!, tipColour], [rim[k + 1]!, tipColour]);
  return mergeGeometries([
    paint(solid(new THREE.BoxGeometry(stalk, 0.05, 0.07)), stalkColour).translate(stalk / 2, 0, 0),
    triangles.geometry(),
  ]).rotateZ(raise);
}

/** Triangles with a colour at each corner, gathered into a non-indexed geometry. */
class Triangles {
  private positions: number[] = [];
  private colours: number[] = [];

  add(...corners: [THREE.Vector3, THREE.Color][]) {
    for (const [point, colour] of corners) {
      this.positions.push(point.x, point.y, point.z);
      this.colours.push(colour.r, colour.g, colour.b);
    }
  }

  geometry() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
}

/** A stock geometry as flat triangles with only positions and normals, so it merges with the palms' other parts. */
function solid(geometry: THREE.BufferGeometry) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute('uv');
  flat.computeVertexNormals();
  return flat;
}

/** Colours every vertex of a geometry the same. */
function paint(geometry: THREE.BufferGeometry, colour: string) {
  const data = new Float32Array(geometry.getAttribute('position').count * 3);
  const rgb = new THREE.Color(colour);
  for (let i = 0; i < data.length; i += 3) rgb.toArray(data, i);
  geometry.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return geometry;
}
