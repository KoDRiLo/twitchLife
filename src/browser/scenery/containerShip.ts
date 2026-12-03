import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SURFACE_TOP, type CityLayout } from '../../game/district';
import type { Box } from '../../game/geometry';
import { pick, seededRandom } from '../../game/random';
import { onShip, SHIP, shipHalfWidthAt, type Ship } from '../../game/ship';
import { BOOM, CORRUGATION_METRES, corrugatedTexture, craneBooms } from './harbour';
import { glowMaterial, projectUVs, tinted, type SolidScenery } from './helpers';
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
export function createContainerShips(city: CityLayout): ContainerShips {
  const group = new THREE.Group();
  const obstacles: THREE.Object3D[] = [];
  const corrugated = corrugatedTexture();
  const random = seededRandom(1986);
  for (const ship of city.ships) {
    const parts = shipLook(ship, city);
    group.add(...parts);
    obstacles.push(...parts);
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

/** The ship's outline seen from above, as world points (x, z): its bow narrowing to a point, its stern square. */
function outline(ship: Ship, upTo = ship.length): THREE.Vector2[] {
  const port: THREE.Vector2[] = [];
  const steps = Math.ceil(Math.min(upTo, SHIP.bow) / HULL.outlineStep);
  for (let i = 0; i <= steps; i++) {
    const along = (Math.min(upTo, SHIP.bow) * i) / steps;
    const { x, z } = onShip(ship, along, shipHalfWidthAt(ship, along), 0);
    port.push(new THREE.Vector2(x, z));
  }
  const { x: sx, z: sz } = onShip(ship, upTo, ship.beam / 2, 0);
  port.push(new THREE.Vector2(sx, sz));
  const starboard = port.map(({ x, y }) => {
    const mirrored = 2 * ship.centre.x - x;
    return new THREE.Vector2(mirrored, y);
  });
  return [...port, ...starboard.reverse()];
}

/** A prism over the ship's outline (up to `upTo` back from the tip), from `bottom` to `top`. */
function hullSlice(ship: Ship, bottom: number, top: number, upTo = ship.length): THREE.BufferGeometry {
  // Drawn in the shape's own plane (x, -z), then stood up: its depth becomes the height.
  const shape = new THREE.Shape(outline(ship, upTo).map(({ x, y }) => new THREE.Vector2(x, -y)));
  return new THREE.ExtrudeGeometry(shape, { depth: top - bottom, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, bottom, 0);
}

/** The ship itself: its hull in bands, the forecastle, and the bridge with its windows, wings, funnel and mast. */
function shipLook(ship: Ship, city: CityLayout): THREE.Object3D[] {
  const { deck } = ship;
  const water = city.waterLevel;
  const { ship: colours } = PALETTE;
  const material = (colour: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color: colour, roughness: 0.7, metalness: 0.2, ...extra });
  const parts: THREE.Object3D[] = [
    new THREE.Mesh(hullSlice(ship, water + HULL.bottomFrom, water + HULL.bootTop), material(colours.bottom)),
    new THREE.Mesh(hullSlice(ship, water + HULL.bootTop, deck - HULL.stripe), material(colours.hull)),
    new THREE.Mesh(hullSlice(ship, deck - HULL.stripe, deck), glowMaterial(colours.stripe, 1.6)),
    new THREE.Mesh(hullSlice(ship, deck, deck + 0.05), material(colours.deck)),
    new THREE.Mesh(hullSlice(ship, deck, deck + HULL.forecastle, SHIP.forecastle), material(colours.hull)),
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
