import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SURFACE_TOP, type CityLayout } from '../../game/district';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Box } from '../../game/geometry';
import { pick, seededRandom } from '../../game/random';
import { onShip, SHIP, shipHalfWidthAt, type Ship } from '../../game/ship';
import { BOOM, CORRUGATION_METRES, corrugatedTexture, craneBooms } from './harbour';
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
/**
 * Unloading by the cranes beside a ship (m, s): how long one container takes, round, and the gaps between the
 * cranes' rounds; the trolley, the cables and the spreader; how far the container hangs under the boom at the top,
 * clear of the cabin; how far behind the crane's legs it is set down on the quay.
 */
const UNLOADING = { round: 30, stagger: 7.3, trolley: { size: 2.4, height: 1 }, cable: 0.05, spreader: 0.4, clearOfCabin: 2.2, behind: 7 };
const CONTAINER = { length: SHIP.container.length - 0.1, width: SHIP.container.width - 0.08, height: SHIP.container.height - 0.04 };

export interface ContainerShips extends SolidScenery {
  /** Moves the cranes' loads to the time. */
  update(seconds: number): void;
}

/** The container ships moored in the City, the containers on their decks, and the cranes beside them unloading them. */
export function createContainerShips(city: CityLayout, anchorModel: GLTF): ContainerShips {
  const group = new THREE.Group();
  const obstacles: THREE.Object3D[] = [];
  const corrugated = corrugatedTexture();
  const random = seededRandom(1986);
  for (const ship of city.ships) {
    const parts = shipLook(ship, city);
    group.add(...parts);
    obstacles.push(...parts);
    group.add(shipFittings(ship, city, anchorModel));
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

  const loads = city.ships.flatMap((ship) => unloading(ship, city, cargo, corrugated, random));
  for (const load of loads) group.add(load.group);
  return {
    group,
    obstacles,
    update(seconds) {
      for (const load of loads) load.update(seconds);
    },
  };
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

/** A flat face over a section of the ship at height `y`, facing up: its deck, the forecastle's top. */
function sectionCap(points: THREE.Vector2[], y: number): THREE.BufferGeometry {
  // Drawn in the shape's own plane (x, -z), then laid flat facing up.
  return new THREE.ShapeGeometry(new THREE.Shape(points.map(({ x, y: z }) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, y, 0);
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
    new THREE.Mesh(sectionCap(section(ship, keel, deck), deck + 0.02), material(colours.deck)),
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

interface Load {
  group: THREE.Group;
  update(seconds: number): void;
}

/**
 * Each crane whose boom reaches over the ship, unloading it, one container a round: its spreader comes down onto a
 * stack on the deck, lifts the container on top, turns it to pass between the crane's legs, runs it back along the
 * boom and sets it down on the quay behind the crane; then goes back for the next. A set-down container fades from
 * the quay, and the next one from the stack takes its place there.
 */
function unloading(ship: Ship, city: CityLayout, cargo: Box[], corrugated: THREE.Texture, random: () => number): Load[] {
  const quay = SURFACE_TOP.quay;
  const boomUnderside = quay + BOOM.height - BOOM.depth / 2;
  const high = boomUnderside - UNLOADING.clearOfCabin;
  const { height } = SHIP.container;
  const half = { length: SHIP.container.length / 2, width: SHIP.container.width / 2 };
  const [west, east] = [ship.centre.x - ship.beam / 2, ship.centre.x + ship.beam / 2];
  const [north, south] = [ship.centre.z - ship.length / 2, ship.centre.z + ship.length / 2];
  /** The top of whatever stands on the deck under a container lying along the ship at (x, z). */
  const topUnder = (x: number, z: number) =>
    Math.max(
      ship.deck,
      ...cargo
        .filter(({ center, halfExtents: h }) => Math.abs(center.x - x) < h.x + half.width && Math.abs(center.z - z) < h.z + half.length)
        .map(({ center, halfExtents: h }) => center.y + h.y),
    );

  const cranes = craneBooms(city).filter(({ z }) => z > north + half.length && z < south - half.length);
  return cranes.flatMap(({ x: craneX, z, out }, index) => {
    // Somewhere over the deck within the boom's reach, where the stacks are.
    const reach = [craneX + out * 6, craneX + out * (BOOM.out - 2)].sort((a, b) => a - b) as [number, number];
    const from = Math.max(reach[0], west + 2);
    const to = Math.min(reach[1], east - 2);
    if (from >= to) return [];
    const shipX = from + random() * (to - from);
    const shipTop = topUnder(shipX, z);
    const quayX = craneX - out * UNLOADING.behind;

    const steel = new THREE.MeshStandardMaterial({ color: PALETTE.harbour.craneDark, roughness: 0.6 });
    const trolley = new THREE.Mesh(new THREE.BoxGeometry(UNLOADING.trolley.size, UNLOADING.trolley.height, UNLOADING.trolley.size), steel);
    const cable = new THREE.CylinderGeometry(UNLOADING.cable, UNLOADING.cable, 1, 4).translate(0, -0.5, 0);
    const cables = [-0.8, 0.8].map((dz) => {
      const mesh = new THREE.Mesh(cable, steel);
      mesh.userData.dz = dz;
      return mesh;
    });
    const spreader = new THREE.Mesh(
      new THREE.BoxGeometry(SHIP.container.width, UNLOADING.spreader, SHIP.container.length).translate(0, UNLOADING.spreader / 2, 0),
      new THREE.MeshStandardMaterial({ color: PALETTE.harbour.crane, roughness: 0.5, metalness: 0.4 }),
    );
    const boxGeometry = new THREE.BoxGeometry(CONTAINER.width, CONTAINER.height, CONTAINER.length).translate(0, -height / 2, 0);
    projectUVs(boxGeometry, CORRUGATION_METRES);
    const container = new THREE.Mesh(
      boxGeometry,
      new THREE.MeshStandardMaterial({ color: pick(random, PALETTE.harbour.containers), map: corrugated, roughness: 0.6, metalness: 0.3, transparent: true }),
    );
    const group = new THREE.Group();
    group.add(trolley, ...cables, spreader, container);

    const offset = index * UNLOADING.stagger;
    return [
      {
        group,
        update(seconds) {
          const p = (((seconds + offset) % UNLOADING.round) + UNLOADING.round) % UNLOADING.round;
          const s = (a: number, b: number) => smooth((p - a) / (b - a));
          // Where the trolley runs along the boom, how high the spreader's underside hangs (the carried container's
          // top), and how it is turned: along the ship, or across it to pass between the legs.
          const trolleyX = p < 12 ? shipX : p < 18 ? lerp(shipX, quayX, s(12, 18)) : p < 27 ? quayX : lerp(quayX, shipX, s(27, 30));
          const onDeck = shipTop + height;
          const onQuay = quay + height;
          const hook =
            p < 3 ? high
            : p < 7 ? lerp(high, onDeck, s(3, 7))
            : p < 8 ? onDeck
            : p < 12 ? lerp(onDeck, high, s(8, 12))
            : p < 18 ? high
            : p < 22 ? lerp(high, onQuay, s(18, 22))
            : p < 23 ? onQuay
            : p < 26 ? lerp(onQuay, high, s(23, 26))
            : high;
          const turn = p < 8 ? 0 : p < 12 ? s(8, 12) : p < 27 ? 1 : 1 - s(27, 30);

          trolley.position.set(trolleyX, boomUnderside - UNLOADING.trolley.height / 2, z);
          spreader.position.set(trolleyX, hook, z);
          spreader.rotation.y = (turn * Math.PI) / 2;
          const cableTop = boomUnderside - UNLOADING.trolley.height;
          for (const mesh of cables) {
            mesh.position.set(trolleyX, cableTop, z + (mesh.userData.dz as number) * (1 - turn));
            mesh.scale.y = Math.max(0.01, cableTop - hook - UNLOADING.spreader);
          }

          // The container: waiting on the stack, carried, then set down on the quay; fading in and out.
          const carried = p >= 8 && p < 22.5;
          if (carried) container.position.set(trolleyX, hook, z);
          else if (p < 8) container.position.set(shipX, onDeck, z);
          else container.position.set(quayX, onQuay, z);
          container.rotation.y = p < 8 ? 0 : p < 12 ? (s(8, 12) * Math.PI) / 2 : Math.PI / 2;
          const opacity = p < 3 ? p / 3 : p < 26 ? 1 : p < 27 ? 27 - p : 0;
          (container.material as THREE.MeshStandardMaterial).opacity = opacity;
          container.visible = opacity > 0;
        },
      },
    ];
  });
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};
