import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CRANE_BOOM, SURFACE_TOP, type CityLayout } from '../../game/district';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { craneWork, DOCK_WORK, stackCell, workingCranes, type WorkingCrane } from '../../game/dockWork';
import type { Box } from '../../game/geometry';
import { pick, seededRandom } from '../../game/random';
import { hatchCells, onShip, SHIP, shipHalfWidthAt, type Ship } from '../../game/ship';
import { CORRUGATION_METRES, corrugatedTexture, craneBooms } from './harbour';
import { canvasTexture, glowMaterial, projectUVs, tinted, type SolidScenery } from './helpers';
import { PALETTE } from './palette';

/**
 * The hull's look (m): its red bottom up to just over the waterline (from under the water, where it can be seen),
 * the neon stripe along its sheer, the forecastle at the bow standing over the deck; the bridge's windows, its wings
 * and the funnel and mast behind it.
 */
const HULL = { bottomFrom: -4, bootTop: 1, stripe: 0.35, forecastle: 2.4, outlineStep: 1 };
const BRIDGE_LOOK = { windows: 1.3, windowsFromTop: 2.2, wings: 3, wingThickness: 0.4, cabinDecks: 4, cabinDeckHeight: 3 };
const FUNNEL = { width: 4.5, length: 5, height: 7, fromStern: 1.5, band: 1.2 };
const MAST = { radius: 0.18, height: 8 };
/** A 40-foot container as drawn: a little short of its room every way, so stacked ones show the seams between them. */
const CONTAINER = { length: SHIP.container.length - 0.1, width: SHIP.container.width - 0.08, height: SHIP.container.height - 0.04 };
/**
 * An open hatch (m): its opening a little wider and longer than the cells under it, the hold under it so deep (dark,
 * deeper than a container lowered into it goes), and the coaming round it so thick (as high as SHIP.hatch.coaming);
 * how much of the daylight still reaches a load at the bottom of a crane's reach into the hold (a share: as dark as
 * the hold, so a container left there is lost in the dark).
 */
const HATCH = { margin: 0.3, depth: 5.8, coaming: 0.3, light: 0.005 };

export interface ContainerShips extends SolidScenery {
  /** Puts each crane working a ship where it has got to with its work (s; see craneWork), in the order of workingCranes. */
  update(clocks: number[]): void;
}

/**
 * The container ships moored in the City, the containers on their decks and their open hatches, and the cranes beside
 * them at work: their trolleys, spreaders and the containers on the stacks behind them.
 */
export function createContainerShips(city: CityLayout, anchorModel: GLTF): ContainerShips {
  const group = new THREE.Group();
  const obstacles: THREE.Object3D[] = [];
  const corrugated = corrugatedTexture();
  const random = seededRandom(1986);
  for (const ship of city.ships) {
    const parts = shipLook(ship, city);
    group.add(...parts);
    obstacles.push(...parts);
    group.add(hatchesLook(ship), shipFittings(ship, city, anchorModel));
  }

  const cargo = city.solids.filter(({ kind }) => kind === 'ship-cargo').map(({ box }) => box);
  if (cargo.length > 0) {
    const containers = cargo.flatMap((box) => stackOf(box, random));
    const geometry = mergeGeometries(containers);
    projectUVs(geometry, CORRUGATION_METRES);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, map: corrugated, roughness: 0.6, metalness: 0.3 }));
    group.add(mesh);
    obstacles.push(mesh);
  }

  const work = dockWorkLook(city, corrugated);
  group.add(work.group);
  return { group, obstacles, update: work.update };
}

/** A stack of 40-foot containers filling a cargo box, each its own colour. */
function stackOf({ center, halfExtents: half }: Box, random: () => number): THREE.BufferGeometry[] {
  const high = Math.round((half.y * 2) / SHIP.container.height);
  const bottom = center.y - half.y;
  return Array.from({ length: high }, (_, level) =>
    tinted(new THREE.BoxGeometry(CONTAINER.width, CONTAINER.height, CONTAINER.length), pick(random, PALETTE.harbour.containers)).translate(
      center.x,
      bottom + SHIP.container.height * (level + 0.5),
      center.z,
    ),
  );
}

/**
 * The hull's form (m): how far the bow's stem rakes back from the deck down to the keel, how many points trace each
 * side of the bow, and how often (in height) a section of it is taken. Its bow is fullest at the deck and finer down
 * towards the keel: the half-width goes as the share of the bow's length to the power `fullness` (deck) to `fineness`
 * (keel). All of it within the ship's solid, which is its outline at the deck.
 */
const FORM = { rake: 8, points: 24, every: 1.5, fullness: 0.5, fineness: 0.9 };

/** How far down from the deck towards the keel `y` is: 0 at the deck, 1 at the keel. */
const downFromDeck = (ship: Ship, keel: number, y: number) => Math.min(1, Math.max(0, (ship.deck - y) / (ship.deck - keel)));

/** How far back from the deck's tip the bow's stem is at height `y`. */
const stemSetback = (ship: Ship, keel: number, y: number) => FORM.rake * downFromDeck(ship, keel, y) ** 1.4;

/** The hull's half-width at height `y`, `along` metres back from the deck's tip. */
function hullHalfWidth(ship: Ship, keel: number, y: number, along: number): number {
  const down = downFromDeck(ship, keel, y);
  const setback = stemSetback(ship, keel, y);
  const power = FORM.fullness + (FORM.fineness - FORM.fullness) * down;
  const t = Math.min(1, Math.max(0, (along - setback) / (SHIP.bow - setback)));
  // Never wider than the deck is there, so the hull keeps inside its solid.
  return Math.min(shipHalfWidthAt(ship, along), (ship.beam / 2) * t ** power);
}

/**
 * The ship's section at height `y`, as world points (x, z) round it: from the tip of its bow along its port side to
 * the stern (or to `upTo` back from the deck's tip), across, and back up the starboard side. Always the same number
 * of points, so sections one over another can be joined.
 */
function section(ship: Ship, keel: number, y: number, upTo = ship.length): THREE.Vector2[] {
  const setback = stemSetback(ship, keel, y);
  const bowEnd = Math.min(upTo, SHIP.bow);
  const halfWidth = (along: number) => hullHalfWidth(ship, keel, y, along);
  const port: THREE.Vector2[] = [];
  for (let i = 0; i <= FORM.points; i++) {
    const along = Math.min(bowEnd, setback) + ((bowEnd - Math.min(bowEnd, setback)) * i) / FORM.points;
    const { x, z } = onShip(ship, along, halfWidth(along), 0);
    port.push(new THREE.Vector2(x, z));
  }
  const { x: sx, z: sz } = onShip(ship, upTo, halfWidth(upTo), 0);
  port.push(new THREE.Vector2(sx, sz));
  const starboard = port.map(({ x, y: z }) => new THREE.Vector2(2 * ship.centre.x - x, z));
  // The tip is shared by both sides.
  return [...port, ...starboard.slice(1).reverse()];
}

/** The hull's side from `bottom` up to `top`: sections taken every so often, joined into a skin facing out. */
function hullBand(ship: Ship, keel: number, bottom: number, top: number): THREE.BufferGeometry {
  const levels = Math.max(1, Math.ceil((top - bottom) / FORM.every));
  const rings = Array.from({ length: levels + 1 }, (_, i) => {
    const y = bottom + ((top - bottom) * i) / levels;
    return { y, points: section(ship, keel, y) };
  });
  const count = rings[0]!.points.length;
  const positions = rings.flatMap(({ y, points }) => points.flatMap(({ x, y: z }) => [x, y, z]));
  // Which way round the points go (seen from above), so each face is wound to face out.
  const ring = rings[0]!.points;
  const area = ring.reduce((sum, p, i) => sum + (p.x * ring[(i + 1) % count]!.y - ring[(i + 1) % count]!.x * p.y), 0);
  const indices: number[] = [];
  for (let level = 0; level < levels; level++) {
    for (let i = 0; i < count; i++) {
      const [a, b] = [level * count + i, level * count + ((i + 1) % count)];
      const [c, d] = [a + count, b + count];
      if (area > 0) indices.push(a, c, b, b, c, d);
      else indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  const flat = geometry.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

/** A rectangle on a deck, seen from above: its middle (x, z) and half its size each way. */
interface Opening {
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
}

/** A flat face over a section of the ship at height `y`, facing up, with `openings` cut out of it: its deck, the forecastle's top. */
function sectionCap(points: THREE.Vector2[], y: number, openings: Opening[] = []): THREE.BufferGeometry {
  // Drawn in the shape's own plane (x, -z), then laid flat facing up.
  const shape = new THREE.Shape(points.map(({ x, y: z }) => new THREE.Vector2(x, -z)));
  for (const { x, z, halfX, halfZ } of openings) {
    const corners = [
      [x - halfX, z - halfZ],
      [x + halfX, z - halfZ],
      [x + halfX, z + halfZ],
      [x - halfX, z + halfZ],
    ];
    shape.holes.push(new THREE.Path(corners.map(([cx, cz]) => new THREE.Vector2(cx!, -cz!))));
  }
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, y, 0);
}

/** The openings of a ship's open hatches, one abreast of each crane working it, over the cells of the hold. */
function hatchOpenings(ship: Ship): Opening[] {
  const halfX = (hatchCells(ship).length * SHIP.container.width) / 2 + HATCH.margin;
  const halfZ = SHIP.container.length / 2 + HATCH.margin;
  return ship.cranes.map(({ z }) => ({ x: ship.centre.x, z, halfX, halfZ }));
}

/** Down each open hatch the hold, dark, its walls seen from inside; round it the coaming, standing up from the deck. */
function hatchesLook(ship: Ship): THREE.Group {
  const group = new THREE.Group();
  const openings = hatchOpenings(ship);
  if (openings.length === 0) return group;
  const { deck } = ship;
  const holds = openings.map(({ x, z, halfX, halfZ }) =>
    new THREE.BoxGeometry(halfX * 2, HATCH.depth, halfZ * 2).translate(x, deck + 0.02 - HATCH.depth / 2, z),
  );
  group.add(new THREE.Mesh(mergeGeometries(holds), new THREE.MeshStandardMaterial({ color: PALETTE.ship.hold, roughness: 1, side: THREE.BackSide })));
  const { coaming: high } = SHIP.hatch;
  const t = HATCH.coaming;
  const coamings = openings.flatMap(({ x, z, halfX, halfZ }) => [
    new THREE.BoxGeometry(t, high, halfZ * 2 + t * 2).translate(x - halfX - t / 2, deck + high / 2, z),
    new THREE.BoxGeometry(t, high, halfZ * 2 + t * 2).translate(x + halfX + t / 2, deck + high / 2, z),
    new THREE.BoxGeometry(halfX * 2, high, t).translate(x, deck + high / 2, z - halfZ - t / 2),
    new THREE.BoxGeometry(halfX * 2, high, t).translate(x, deck + high / 2, z + halfZ + t / 2),
  ]);
  group.add(new THREE.Mesh(mergeGeometries(coamings), new THREE.MeshStandardMaterial({ color: PALETTE.ship.hull, roughness: 0.7, metalness: 0.2 })));
  return group;
}

/** A prism over a section of the ship at deck level (up to `upTo` back from its tip), from `bottom` to `top`. */
function deckPrism(ship: Ship, keel: number, bottom: number, top: number, upTo: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(section(ship, keel, ship.deck, upTo).map(({ x, y }) => new THREE.Vector2(x, -y)));
  return new THREE.ExtrudeGeometry(shape, { depth: top - bottom, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, bottom, 0);
}

/** The ship itself: its hull in bands, the forecastle, and the bridge with its windows, wings, funnel and mast. */
function shipLook(ship: Ship, city: CityLayout): THREE.Object3D[] {
  const { deck } = ship;
  const water = city.waterLevel;
  const keel = water + HULL.bottomFrom;
  const { ship: colours } = PALETTE;
  const material = (colour: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color: colour, roughness: 0.7, metalness: 0.2, ...extra });
  const parts: THREE.Object3D[] = [
    new THREE.Mesh(hullBand(ship, keel, keel, water + HULL.bootTop), material(colours.bottom)),
    new THREE.Mesh(hullBand(ship, keel, water + HULL.bootTop, deck - HULL.stripe), material(colours.hull)),
    new THREE.Mesh(hullBand(ship, keel, deck - HULL.stripe, deck), glowMaterial(colours.stripe, 1.6)),
    new THREE.Mesh(sectionCap(section(ship, keel, deck), deck + 0.02, hatchOpenings(ship)), material(colours.deck)),
    new THREE.Mesh(deckPrism(ship, keel, deck, deck + HULL.forecastle, SHIP.forecastle), material(colours.hull)),
  ];

  const bridge = city.solids.find(({ kind, box }) => kind === 'ship-bridge' && Math.abs(box.center.x - ship.centre.x) < ship.beam);
  if (bridge) {
    const { center, halfExtents: half } = bridge.box;
    const top = center.y + half.y;
    const ahead = ship.bow === 'north' ? -1 : 1;
    const white = new THREE.BoxGeometry(half.x * 2, half.y * 2, half.z * 2).translate(center.x, center.y, center.z);
    const wings = new THREE.BoxGeometry(ship.beam, BRIDGE_LOOK.wingThickness, BRIDGE_LOOK.wings).translate(
      center.x,
      top - BRIDGE_LOOK.windowsFromTop - BRIDGE_LOOK.windows,
      center.z + ahead * (half.z - BRIDGE_LOOK.wings / 2),
    );
    const windows = new THREE.BoxGeometry(half.x * 2 + 0.1, BRIDGE_LOOK.windows, half.z * 2 + 0.1).translate(
      center.x,
      top - BRIDGE_LOOK.windowsFromTop + BRIDGE_LOOK.windows / 2,
      center.z,
    );
    // A row of cabins' windows round each deck under the bridge's.
    const portholes = Array.from({ length: BRIDGE_LOOK.cabinDecks }, (_, i) =>
      new THREE.BoxGeometry(half.x * 2 + 0.08, 0.6, half.z * 2 + 0.08).translate(
        center.x,
        top - BRIDGE_LOOK.windowsFromTop - 2.6 - i * BRIDGE_LOOK.cabinDeckHeight,
        center.z,
      ),
    );
    const funnelAt = onShip(ship, ship.length - FUNNEL.fromStern - FUNNEL.length / 2, 0, 0);
    const funnel = new THREE.BoxGeometry(FUNNEL.width, FUNNEL.height, FUNNEL.length).translate(funnelAt.x, top + FUNNEL.height / 2, funnelAt.z);
    const funnelTop = new THREE.BoxGeometry(FUNNEL.width + 0.05, FUNNEL.band, FUNNEL.length + 0.05).translate(
      funnelAt.x,
      top + FUNNEL.height - FUNNEL.band / 2,
      funnelAt.z,
    );
    const mastAt = { x: center.x, z: center.z + ahead * (half.z - 2) };
    const mast = new THREE.CylinderGeometry(MAST.radius, MAST.radius, MAST.height, 6).translate(mastAt.x, top + MAST.height / 2, mastAt.z);
    parts.push(
      new THREE.Mesh(mergeGeometries([white, wings]), material(colours.bridge)),
      new THREE.Mesh(mergeGeometries([windows, ...portholes]), glowMaterial(colours.windows, 0.9)),
      new THREE.Mesh(funnel, material(colours.funnel)),
      new THREE.Mesh(mergeGeometries([funnelTop, mast]), material(colours.funnelTop)),
      new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6).translate(mastAt.x, top + MAST.height + 0.3, mastAt.z), glowMaterial(colours.mastLight, 2.5)),
    );
  }
  return parts;
}

/**
 * A ship's fittings (m): an anchor stowed each side of the bow, so far back from the deck's tip, its shackle so far
 * under the deck, in the dark mouth of its hawse pipe; the railing round the deck's edge and the forecastle's (posts so
 * far apart, rails so high, so thick); its name along each side of the hull and on its stern, with its home port.
 */
const ANCHOR = { along: 6.5, belowDeck: 0.9, off: 0.22, hawse: 0.6 };
const RAILING = { postEvery: 2.4, height: 1.1, rail: 0.05, post: 0.06, inFromEdge: 0.12 };
const NAME = { text: 'PELICAN STAR', port: 'CORAL BAY', along: 38, length: 26, height: 2.6, belowStripe: 1.5, stern: { width: 13, height: 3.4, below: 2.6 } };

/** The anchors, their hawse pipes, the railings and the name boards of `ship`. */
function shipFittings(ship: Ship, city: CityLayout, anchorModel: GLTF): THREE.Group {
  const group = new THREE.Group();
  const keel = city.waterLevel + HULL.bottomFrom;
  const ahead = ship.bow === 'north' ? -1 : 1;
  /** Which way is out from the hull at `along` and height `y`, on the side `side` (1 port, -1 starboard), as world (x, z). */
  const outward = (along: number, y: number, side: number) => {
    const slope = (hullHalfWidth(ship, keel, y, along + 0.25) - hullHalfWidth(ship, keel, y, along - 0.25)) / 0.5;
    const length = Math.hypot(slope, 1);
    const [nAlong, nAcross] = [-slope / length, 1 / length];
    return { x: -ahead * side * nAcross, z: -ahead * nAlong };
  };

  // The anchors, each flat against the hull under its hawse pipe.
  const source = findMesh(anchorModel.scene);
  const anchorBox = new THREE.Box3().setFromBufferAttribute(source.geometry.getAttribute('position') as THREE.BufferAttribute);
  const anchorTop = ship.deck - ANCHOR.belowDeck;
  const anchorMiddle = anchorTop - (anchorBox.max.y - anchorBox.min.y) / 2;
  // Painted, lighter than the hull, so it shows against it.
  const anchorPaint = new THREE.MeshStandardMaterial({ color: PALETTE.ship.anchor, roughness: 0.55, metalness: 0.5 });
  const hawses: THREE.BufferGeometry[] = [];
  for (const side of [1, -1]) {
    const normal = outward(ANCHOR.along, anchorMiddle, side);
    const width = hullHalfWidth(ship, keel, anchorMiddle, ANCHOR.along);
    const foot = onShip(ship, ANCHOR.along, side * width, 0);
    const anchor = new THREE.Mesh(source.geometry, anchorPaint);
    anchor.position.set(foot.x + normal.x * ANCHOR.off, anchorTop - anchorBox.max.y, foot.z + normal.z * ANCHOR.off);
    anchor.rotation.y = Math.atan2(normal.x, normal.z);
    group.add(anchor);
    // The hawse pipe's mouth round the anchor's head.
    const mouthY = anchorTop - ANCHOR.hawse / 2;
    const mouthWidth = hullHalfWidth(ship, keel, mouthY, ANCHOR.along);
    const mouth = onShip(ship, ANCHOR.along, side * mouthWidth, 0);
    const mouthNormal = outward(ANCHOR.along, mouthY, side);
    hawses.push(
      new THREE.CircleGeometry(ANCHOR.hawse, 16)
        .scale(1, 0.8, 1)
        .rotateY(Math.atan2(mouthNormal.x, mouthNormal.z))
        .translate(mouth.x + mouthNormal.x * 0.04, mouthY, mouth.z + mouthNormal.z * 0.04),
    );
  }
  group.add(new THREE.Mesh(mergeGeometries(hawses), new THREE.MeshStandardMaterial({ color: '#0b0a10', roughness: 0.9 })));

  // The railings: round the forecastle's top, and along the main deck's sides and across the stern.
  const rods: THREE.BufferGeometry[] = [];
  const edge = (along: number, side: number, y: number) => {
    const width = Math.max(0, hullHalfWidth(ship, keel, ship.deck, along) - RAILING.inFromEdge);
    const { x, z } = onShip(ship, along, side * width, y);
    return new THREE.Vector3(x, y, z);
  };
  const railAlong = (points: THREE.Vector3[]) => {
    for (const lift of [RAILING.height / 2, RAILING.height]) {
      for (let i = 1; i < points.length; i++) rods.push(rod(points[i - 1]!.clone().setY(points[i - 1]!.y + lift), points[i]!.clone().setY(points[i]!.y + lift), RAILING.rail));
    }
    for (const point of points) rods.push(rod(point, point.clone().setY(point.y + RAILING.height), RAILING.post));
  };
  const steps = (from: number, to: number) => {
    const count = Math.max(1, Math.round((to - from) / RAILING.postEvery));
    return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
  };
  const forecastleTop = ship.deck + HULL.forecastle;
  const bowRail = steps(0.6, SHIP.forecastle - 0.2);
  railAlong([...bowRail.map((a) => edge(a, 1, forecastleTop)).reverse(), ...bowRail.map((a) => edge(a, -1, forecastleTop))]);
  const deckRail = steps(SHIP.forecastle + 0.3, ship.length - RAILING.inFromEdge);
  railAlong([...deckRail.map((a) => edge(a, 1, ship.deck)), ...deckRail.map((a) => edge(a, -1, ship.deck)).reverse()]);
  group.add(new THREE.Mesh(mergeGeometries(rods), new THREE.MeshStandardMaterial({ color: PALETTE.ship.bridge, roughness: 0.5, metalness: 0.3 })));

  // The name, along both sides where the hull runs straight, and on the stern with the home port under it.
  const nameY = ship.deck - HULL.stripe - NAME.belowStripe;
  const sideName = nameTexture([NAME.text]);
  for (const side of [1, -1]) {
    const normal = outward(NAME.along, nameY, side);
    const at = onShip(ship, NAME.along, side * (ship.beam / 2 + 0.04), nameY);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(NAME.length, NAME.height), nameMaterial(sideName));
    board.position.set(at.x, at.y, at.z);
    board.rotation.y = Math.atan2(normal.x, normal.z);
    group.add(board);
  }
  const stern = onShip(ship, ship.length + 0.04, 0, ship.deck - NAME.stern.below);
  const sternBoard = new THREE.Mesh(new THREE.PlaneGeometry(NAME.stern.width, NAME.stern.height), nameMaterial(nameTexture([NAME.text, NAME.port])));
  sternBoard.position.set(stern.x, stern.y, stern.z);
  sternBoard.rotation.y = Math.atan2(0, -ahead);
  group.add(sternBoard);
  return group;
}

/** The first mesh in a loaded model. */
function findMesh(root: THREE.Object3D): THREE.Mesh {
  let found: THREE.Mesh | undefined;
  root.traverse((object) => {
    if (!found && (object as THREE.Mesh).isMesh) found = object as THREE.Mesh;
  });
  if (!found) throw new Error('the anchor model has no mesh');
  return found;
}

/** A round rod from `a` to `b`, `thickness` across. */
function rod(a: THREE.Vector3, b: THREE.Vector3, thickness: number): THREE.BufferGeometry {
  const length = a.distanceTo(b);
  const geometry = new THREE.CylinderGeometry(thickness / 2, thickness / 2, Math.max(length, 0.001), 5);
  const direction = b.clone().sub(a).normalize();
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction));
  return geometry.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/** Painted white letters, each line under the last (the first the biggest), on nothing. */
function nameTexture(lines: string[]): THREE.Texture {
  const [width, height] = lines.length > 1 ? [512, 160] : [1024, 112];
  return canvasTexture(width, height, (context) => {
    context.clearRect(0, 0, width, height);
    context.fillStyle = '#f4f1ea';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    lines.forEach((line, i) => {
      const size = i === 0 ? (lines.length > 1 ? 64 : 92) : 44;
      context.font = `800 ${size}px system-ui, sans-serif`;
      const y = lines.length > 1 ? (i === 0 ? height * 0.36 : height * 0.78) : height / 2;
      context.fillText(line, width / 2, y);
    });
  });
}

const nameMaterial = (map: THREE.Texture) =>
  new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.3, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });

/** The colour of container `number` on the stacks of crane `crane`: one of `count`, always the same. */
function containerColour(crane: number, number: number, count: number): number {
  let h = Math.imul(number ^ 0x5bd1e995, 0x85ebca6b) ^ Math.imul(crane + 1, 0xc2b2ae35);
  h ^= h >>> 13;
  h = Math.imul(h, 0x27d4eb2f);
  h ^= h >>> 16;
  return ((h % count) + count) % count;
}

/**
 * How much of the daylight reaches a load whose top is at `top` under crane `crane`'s trolley at `x`: all of it above
 * the coaming, less and less (by the same share each metre) the further it goes down into the dark hold.
 */
function lightDownHold(crane: WorkingCrane, x: number, top: number): number {
  const half = SHIP.container.width / 2;
  if (x < Math.min(...crane.cells) - half || x > Math.max(...crane.cells) + half) return 1;
  const bottom = crane.deck - DOCK_WORK.intoHold;
  const share = THREE.MathUtils.clamp((top - bottom) / (crane.deck + SHIP.hatch.coaming - bottom), 0, 1);
  return HATCH.light ** (1 - share);
}

/**
 * The cranes beside the ships: each working one's trolley under its boom, the cables and the spreader hanging from it,
 * and the containers it handles, on the stacks behind it and under its spreader (see craneWork); the others' trolleys
 * parked between their legs, their spreaders up.
 */
function dockWorkLook(city: CityLayout, corrugated: THREE.Texture): { group: THREE.Group; update(clocks: number[]): void } {
  const cranes = workingCranes(city);
  const group = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: PALETTE.harbour.craneDark, roughness: 0.6 });
  const yellow = new THREE.MeshStandardMaterial({ color: PALETTE.harbour.crane, roughness: 0.5, metalness: 0.4 });
  const { trolley: trolleySize, cable, spreader: spreaderHeight } = DOCK_WORK;
  const boomUnderside = SURFACE_TOP.quay + CRANE_BOOM.height - CRANE_BOOM.depth / 2;
  const cableTop = boomUnderside - trolleySize.height;
  const high = boomUnderside - DOCK_WORK.clearOfCabin;
  const trolleyGeometry = new THREE.BoxGeometry(trolleySize.size, trolleySize.height, trolleySize.size);
  const cableGeometry = new THREE.CylinderGeometry(cable, cable, 1, 4).translate(0, -0.5, 0);
  const spreaderGeometry = new THREE.BoxGeometry(SHIP.container.width, spreaderHeight, SHIP.container.length).translate(0, spreaderHeight / 2, 0);
  /** A trolley, with the cables and the spreader hanging from it; its spreader's own paint, to darken down a hold. */
  const rig = () => {
    const trolley = new THREE.Mesh(trolleyGeometry, steel);
    const paint = yellow.clone();
    const spreader = new THREE.Mesh(spreaderGeometry, paint);
    // Hung from either end of the trolley's middle, down to the spreader, turning with it.
    const cables = [-0.8, 0.8].map((along) => ({ along, mesh: new THREE.Mesh(cableGeometry, steel) }));
    group.add(trolley, spreader, ...cables.map(({ mesh }) => mesh));
    return { trolley, spreader, paint, cables };
  };
  /** Puts a rig's trolley at `x` along the boom of the crane at `z`, its spreader's underside at `hook`, turned `turn`. */
  const hang = ({ trolley, spreader, paint, cables }: ReturnType<typeof rig>, x: number, z: number, hook: number, turn: number, light = 1) => {
    trolley.position.set(x, boomUnderside - trolleySize.height / 2, z);
    spreader.position.set(x, hook, z);
    const angle = (turn * Math.PI) / 2;
    spreader.rotation.y = angle;
    paint.color.copy(yellow.color).multiplyScalar(light);
    for (const { along, mesh } of cables) {
      mesh.position.set(x + along * Math.sin(angle), cableTop, z + along * Math.cos(angle));
      mesh.scale.y = Math.max(0.01, cableTop - hook - spreaderHeight);
    }
  };
  const rigs = cranes.map(rig);
  for (const site of craneBooms(city)) {
    if (cranes.some(({ x, z }) => Math.abs(x - site.x) < 1 && Math.abs(z - site.z) < 1)) continue;
    // Turned across, to fit between the legs.
    hang(rig(), site.x, site.z, high, 1);
  }

  const box = new THREE.BoxGeometry(CONTAINER.width, CONTAINER.height, CONTAINER.length);
  projectUVs(box, CORRUGATION_METRES);
  const most = cranes.length * (DOCK_WORK.rows.length * DOCK_WORK.high + 1);
  const containers = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ map: corrugated, roughness: 0.6, metalness: 0.3 }), Math.max(1, most));
  containers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  containers.count = 0;
  // They move about, so they are never culled all together.
  containers.frustumCulled = false;
  group.add(containers);

  const matrix = new THREE.Matrix4();
  const turned = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const position = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const colour = new THREE.Color();
  const { containers: colours } = PALETTE.harbour;
  return {
    group,
    update(clocks) {
      let count = 0;
      const place = (crane: number, number: number, x: number, y: number, z: number, turn: number, light = 1) => {
        turned.setFromAxisAngle(up, (turn * Math.PI) / 2);
        containers.setMatrixAt(count, matrix.compose(position.set(x, y, z), turned, one));
        containers.setColorAt(count, colour.set(colours[containerColour(crane, number, colours.length)]!).multiplyScalar(light));
        count++;
      };
      cranes.forEach((crane, index) => {
        const pose = craneWork(crane, clocks[index] ?? 0);
        const light = lightDownHold(crane, pose.trolley, pose.hook);
        hang(rigs[index]!, pose.trolley, crane.z, pose.hook, pose.turn, light);
        pose.stacks.forEach((stack, row) =>
          stack.forEach((number, level) => {
            const { center } = stackCell(crane, row, level);
            place(index, number, center.x, center.y, center.z, 0);
          }),
        );
        if (pose.carried !== undefined) {
          place(index, pose.carried, pose.trolley, pose.hook - SHIP.container.height / 2, crane.z, pose.turn, light);
        }
      });
      containers.count = count;
      containers.instanceMatrix.needsUpdate = true;
      if (containers.instanceColor) containers.instanceColor.needsUpdate = true;
    },
  };
}
