import type { DistrictDefinition } from '../district';
import { driveOf, type GroveBuildingDefinition, type HouseLotDesign } from '../groveHouses';
import type { VehicleKind } from '../vehicleTypes';

/** The House Lots, each with a car on its drive, if it has one (see palmGrove). */
const LOTS: (GroveBuildingDefinition & { design: HouseLotDesign; car?: VehicleKind })[] = [
  // Along the street from Sunset Hills: their backs to the cornfield; across it, villas on the lagoon.
  { design: 'cottage', at: { col: 2.5, row: 15.5 }, facing: 'south' },
  { design: 'bungalow', at: { col: 5.5, row: 15.5 }, facing: 'south', mirrored: true, car: 'sedan' },
  { design: 'deco-house', at: { col: 8.5, row: 15.5 }, facing: 'south', car: 'hatchback-sports' },
  { design: 'bungalow', at: { col: 17.5, row: 15.5 }, facing: 'south' },
  { design: 'cottage', at: { col: 20.5, row: 15.5 }, facing: 'south', mirrored: true, car: 'truck' },
  { design: 'villa', at: { col: 2.5, row: 23 }, facing: 'north' },
  { design: 'modern-house', at: { col: 5.5, row: 23 }, facing: 'north', mirrored: true, car: 'sedan-sports' },
  { design: 'villa', at: { col: 8.5, row: 23 }, facing: 'north', mirrored: true },
  { design: 'modern-house', at: { col: 17.5, row: 23 }, facing: 'north' },
  { design: 'villa', at: { col: 20.5, row: 23 }, facing: 'north', car: 'suv-luxury' },
  // Across the lagoon, their backs to it.
  { design: 'modern-house', at: { col: 2.5, row: 35 }, facing: 'south' },
  { design: 'villa', at: { col: 5.5, row: 35 }, facing: 'south', car: 'suv' },
  { design: 'modern-house', at: { col: 8.5, row: 35 }, facing: 'south', mirrored: true },
  { design: 'villa', at: { col: 17.5, row: 35 }, facing: 'south', mirrored: true },
  { design: 'modern-house', at: { col: 20.5, row: 35 }, facing: 'south', car: 'sedan' },
  // On the west shore, looking down their street.
  { design: 'villa', at: { col: 4, row: 42.5 }, facing: 'east' },
  { design: 'modern-house', at: { col: 4, row: 45.5 }, facing: 'east', mirrored: true, car: 'hatchback-sports' },
  { design: 'villa', at: { col: 4, row: 48.5 }, facing: 'east' },
  // Back to back between the two streets; and one over the promenade.
  { design: 'deco-house', at: { col: 11.5, row: 42.5 }, facing: 'west' },
  { design: 'cottage', at: { col: 11.5, row: 45.5 }, facing: 'west', car: 'van' },
  { design: 'bungalow', at: { col: 11.5, row: 48.5 }, facing: 'west', mirrored: true },
  { design: 'bungalow', at: { col: 14.5, row: 42.5 }, facing: 'east', car: 'suv' },
  { design: 'deco-house', at: { col: 14.5, row: 45.5 }, facing: 'east', mirrored: true },
  { design: 'cottage', at: { col: 14.5, row: 48.5 }, facing: 'east', mirrored: true },
  { design: 'deco-house', at: { col: 21.5, row: 42.5 }, facing: 'east', car: 'sedan-sports' },
  // Along the canal.
  { design: 'bungalow', at: { col: 3.5, row: 55.5 }, facing: 'north', mirrored: true },
  { design: 'cottage', at: { col: 6.5, row: 55.5 }, facing: 'north', mirrored: true, car: 'sedan' },
  { design: 'deco-house', at: { col: 14.5, row: 55.5 }, facing: 'north' },
  { design: 'bungalow', at: { col: 17.5, row: 55.5 }, facing: 'north', mirrored: true },
];

/**
 * Palm Grove: the City's quiet homes, north of Coral Heights across a canal, laid out round water and greens and not on
 * a grid. A street runs in from Sunset Hills to the promenade's road; from the middle of it a short Bridge crosses the
 * lagoon to the first of two streets that run from the west shore to the sea; two more join those, either side of a
 * double row of houses. Only the promenade's road goes straight through from north to south. Every house stands on a House Lot of its own: bungalows, cottages
 * and deco houses along the streets; villas and modern houses with swimming pools along the lagoon and the west shore,
 * their docks behind them. Two greens: one with a gazebo where the Bridge's road ends, one with a gazebo and a
 * playground by the sea. The promenade, beach and sea go on along the east; the Bridge over the main canal carries on
 * Coral Heights' road along the promenade. Along its north edge, past a strip of grass, a cornfield closed in by a
 * Wooden Fence.
 *
 * Tiles: . road, - sidewalk, p park, l lawn (the House Lots) and b their pools, , cornfield, = promenade, s beach,
 * P pier (the docks), ~ shallow water, W deep water; the Bridges: # roadway and | sidewalk over the water, / roadway
 * and : sidewalk of the ramps.
 */
export const palmGrove: DistrictDefinition = {
  name: 'Palm Grove',
  tileSize: 6,
  rows: [
    ',,,,,,,,,,,,,,,,,,,,,,,,,,=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    ',,,,,,,,,,,,,,,,,,,,,,,,,,=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    ',,,,,,,,,,,,,,,,,,,,,,,,,,=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    ',,,,,,,,,,,,,,,,,,,,,,,,,,=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    ',,,,,,,,,,,,,,,,,,,,,,,,,,=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    ',,,,,,,,,,,,,,,,,,,,,,,,,,=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    ',,,,,,,,,,,,,,,,,,,,,,,,,,=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    ',,,,,,,,,,,,,,,,,,,,,,,,,,=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    ',,,,,,,,,,,,,,,,,,,,,,,,,,=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    ',,,,,,,,,,,,,,,,,,,,,,,,,,=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    ',,,,,,,,,,,,,,,,,,,,,,,,,,=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    ',,,,,,,,,,,,,,,,,,,,,,,,,,=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'pppppppppppppppppppppppppp=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'pppppppppppppppppppppppppp=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'plllllllllppppppllllllpppp=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'plllllllllppppppllllllpppp=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'plllllllllpp--ppllllllpppp=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '--------------------------=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '..........................=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '..........................=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '------------..----------..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-lllllllllp-..-pllllllp-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-lllllllllp-..-pllllllp-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-lllllllllp-..-pllllllp-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-lbllbllblp-..-plbllblp-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-ppPWWPWWPp-..-pPWWWWPp-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '---WWWWWWWp://:pWWWWWWp-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-p-WWWWWWWp://:pWWWWPP--..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-p-WWWWWWWp://:pWWWWWWp-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '---WWWWWWWp://:pWWWWWWp-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'WWWWWWWWWWW|##|WWWWWWWp-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'WWWWWWWWWWW|##|WWWWWWWp-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'WWWWPWWPWWp://:pWWPPWWp-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'Wlbllbllblp://:plbllblp-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'Wlllllllllp://:pllllllp-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'Wlllllllllp://:pllllllp-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'Wlllllllllp-..-pllllllp-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'W-----------..----------..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'W--.......................=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'W--.......................=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'W------..--------..-----..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'WWllll-..-llllll-..-lll-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'WWblll-..-llllll-..-lll-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'WWllll-..-llllll-..-lll-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'WPllll-..-llllll-..-ppp-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'WWblll-..-llllll-..-ppp-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'WWllll-..-llllll-..-----..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'WWllll-..-llllll-..-ppp-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'WWblll-..-llllll-..-ppp-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'WPllll-..-llllll-..-ppp-..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'W------..--------..-----..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'W--.......................=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'W--.......................=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'W----------------------://:sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'W-llllll-ppp-llllll-ppp://:sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'W-llllll-ppp-llllll-ppp://:sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'W-llllll-----llllll----://:sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'WWWWWWWWWWWWWWWWWWWWWWW|##|sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'WWWWWWWWWWWWWWWWWWWWWWW|##|sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'WWWWWWWWWWWWWWWWWWWWWWW|##|sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-----------------------://:sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'ppppppppppppppppppppppp://:sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'ppppppppppppppppppppppp://:sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-----------------------://:sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
  ],
  // Along the north edge, past a strip of grass where the streets end, a cornfield closed in by a Wooden Fence.
  woodenFences: [{ from: { col: 0, row: 0 }, to: { col: 26, row: 12 } }],
  // On from the cornfield's fence across the promenade and the beach to the water, so nobody gets round it.
  woodenFenceLines: [{ row: 12, from: 26, to: 30 }],
  // Where the fence meets the water, one heap of big rocks run into each other and sunk into the sand and the seabed, a
  // wall across the beach and out over the shallows past the drop into deep water: too big to climb, nobody wades
  // round them.
  boulders: [
    // The wall: the biggest, along the end of the beach and out over the shallows.
    { at: { col: 29.3, row: 11.05 }, scale: 4.2, sunk: 0.6 },
    { at: { col: 31.3, row: 11.3 }, scale: 5.6, sunk: 0.4 },
    { at: { col: 33.5, row: 11.55 }, scale: 5 },
    { at: { col: 35.4, row: 11.9 }, scale: 4.4 },
    // Behind it, on the sand and in the shallows, sunk deep, filling the gaps.
    { at: { col: 32.45, row: 10.95 }, scale: 4.8, sunk: 0.6 },
    { at: { col: 33.2, row: 10.05 }, scale: 4.6, sunk: 0.8 },
    { at: { col: 31.1, row: 9.75 }, scale: 4.4, sunk: 0.9 },
    { at: { col: 29.5, row: 9.95 }, scale: 4.2, sunk: 0.9 },
    { at: { col: 34.6, row: 10.4 }, scale: 4, sunk: 0.7 },
    { at: { col: 30.55, row: 10.65 }, scale: 4.8, sunk: 0.5 },
    { at: { col: 33.4, row: 11.95 }, scale: 3.8, sunk: 0.4 },
    { at: { col: 32.75, row: 11.5 }, scale: 3.8, sunk: 0.2 },
    // Low ones under the big ones' bulges, at the water, so no sand shows beneath them.
    { at: { col: 31.85, row: 11.95 }, scale: 3, sunk: 0.8 },
    { at: { col: 32.3, row: 11.6 }, scale: 2.6, sunk: 0.6 },
    { at: { col: 31.1, row: 11.85 }, scale: 2.4, sunk: 0.7 },
    { at: { col: 28.3, row: 11.35 }, scale: 2.6, sunk: 0.8 },
    { at: { col: 29.1, row: 10.6 }, scale: 3.1, sunk: 1.4 },
    { at: { col: 30.2, row: 10.55 }, scale: 3.6, sunk: 1.6 },
    { at: { col: 31.2, row: 10.35 }, scale: 3, sunk: 1.2 },
    { at: { col: 32.3, row: 10.6 }, scale: 3.8, sunk: 1.4 },
    { at: { col: 33.4, row: 10.85 }, scale: 3.2, sunk: 0.9 },
    { at: { col: 34.5, row: 11.15 }, scale: 3.4, sunk: 0.6 },
    { at: { col: 30.1, row: 11.6 }, scale: 3, sunk: 1 },
    { at: { col: 32.4, row: 11.85 }, scale: 3.2, sunk: 0.8 },
    { at: { col: 34.5, row: 11.75 }, scale: 3, sunk: 0.6 },
    // In front, at the quay's corner and out in the deep water, standing on the seabed.
    { at: { col: 30.35, row: 11.95 }, scale: 3.6, sunk: 0.3 },
    { at: { col: 29.75, row: 12.3 }, scale: 2.2, sunk: 0.7 },
    { at: { col: 30.95, row: 12.55 }, scale: 3.6 },
    { at: { col: 30.5, row: 12.95 }, scale: 3.9 },
    { at: { col: 31.6, row: 12.8 }, scale: 3.2 },
    { at: { col: 32.1, row: 12.35 }, scale: 3.3 },
    { at: { col: 33, row: 12.5 }, scale: 3.7 },
    { at: { col: 34.6, row: 12.55 }, scale: 3.5 },
    { at: { col: 36.2, row: 12.25 }, scale: 3.9 },
    { at: { col: 36.9, row: 11.65 }, scale: 3.1 },
    { at: { col: 37.5, row: 12.35 }, scale: 2.6 },
    // Small ones tumbled off the heap.
    { at: { col: 28.8, row: 11.7 }, scale: 1.1, sunk: 0.2 },
    { at: { col: 27.85, row: 11.75 }, scale: 1.3, sunk: 0.4 },
    { at: { col: 27.5, row: 11.45 }, scale: 0.8, sunk: 0.2 },
    { at: { col: 29.4, row: 12.55 }, scale: 1.2, sunk: 0.3 },
  ],
  groveBuildings: [
    ...LOTS.map(({ design, at, facing, mirrored }) => ({ design, at, facing, ...(mirrored && { mirrored }) })),
    // The greens.
    { design: 'gazebo', at: { col: 13, row: 15.2 }, facing: 'south' },
    { design: 'gazebo', at: { col: 21.5, row: 48.5 }, facing: 'north' },
    { design: 'playground', at: { col: 21.5, row: 45 }, facing: 'south' },
    // By the docks.
    { design: 'motorboat', at: { col: 4.32, row: 25.7 }, facing: 'south' },
    { design: 'sailboat', at: { col: 7.34, row: 25.8 }, facing: 'south' },
    { design: 'motorboat', at: { col: 8.68, row: 25.7 }, facing: 'north' },
    { design: 'motorboat', at: { col: 17.32, row: 25.7 }, facing: 'south' },
    { design: 'sailboat', at: { col: 20.66, row: 25.8 }, facing: 'south' },
    { design: 'motorboat', at: { col: 20.9, row: 28.4 }, facing: 'west' },
    { design: 'sailboat', at: { col: 5.34, row: 32.2 }, facing: 'north' },
    { design: 'motorboat', at: { col: 6.68, row: 32.3 }, facing: 'north' },
    { design: 'motorboat', at: { col: 17.68, row: 32.3 }, facing: 'north' },
    { design: 'sailboat', at: { col: 20.34, row: 32.2 }, facing: 'north' },
    { design: 'sailboat', at: { col: 0.66, row: 44.5 }, facing: 'north' },
    { design: 'motorboat', at: { col: 0.68, row: 49.4 }, facing: 'north' },
  ],
  landmarks: [
    // Cars on the drives, facing out.
    ...LOTS.flatMap(({ car, ...lot }, index) => (car ? [{ name: `grove-car-${index}`, kind: 'vehicle-parking' as const, vehicle: car, facing: lot.facing, at: driveOf(lot, 6) }] : [])),
    // Fire hydrants on the sidewalks, at the kerb (Breakable Props).
    { name: 'grove-hydrant-1', kind: 'breakable-prop', prop: 'hydrant', at: { col: 0.5, row: 17.85 } },
    { name: 'grove-hydrant-2', kind: 'breakable-prop', prop: 'hydrant', at: { col: 10.5, row: 17.85 } },
    { name: 'grove-hydrant-3', kind: 'breakable-prop', prop: 'hydrant', at: { col: 18.4, row: 20.15 } },
    { name: 'grove-hydrant-4', kind: 'breakable-prop', prop: 'hydrant', at: { col: 23.5, row: 17.85 } },
    { name: 'grove-hydrant-5', kind: 'breakable-prop', prop: 'hydrant', at: { col: 23.85, row: 27.5 } },
    { name: 'grove-hydrant-6', kind: 'breakable-prop', prop: 'hydrant', at: { col: 10.5, row: 37.85 } },
    { name: 'grove-hydrant-7', kind: 'breakable-prop', prop: 'hydrant', at: { col: 4.5, row: 37.85 } },
    { name: 'grove-hydrant-8', kind: 'breakable-prop', prop: 'hydrant', at: { col: 15.5, row: 40.15 } },
    { name: 'grove-hydrant-9', kind: 'breakable-prop', prop: 'hydrant', at: { col: 23.85, row: 36.5 } },
    { name: 'grove-hydrant-10', kind: 'breakable-prop', prop: 'hydrant', at: { col: 6.85, row: 45.5 } },
    { name: 'grove-hydrant-11', kind: 'breakable-prop', prop: 'hydrant', at: { col: 16.85, row: 48.75 } },
    { name: 'grove-hydrant-12', kind: 'breakable-prop', prop: 'hydrant', at: { col: 23.85, row: 47.5 } },
    { name: 'grove-hydrant-13', kind: 'breakable-prop', prop: 'hydrant', at: { col: 10.5, row: 53.15 } },
    { name: 'grove-hydrant-14', kind: 'breakable-prop', prop: 'hydrant', at: { col: 3.75, row: 53.15 } },
    { name: 'grove-hydrant-15', kind: 'breakable-prop', prop: 'hydrant', at: { col: 20.5, row: 53.15 } },
    // A Pistol Pickup in the park along the north, before the cornfields.
    { name: 'grove-park-pistol', kind: 'pickup', pickup: 'pistol', at: { col: 12.5, row: 12.5 } },
    // A Star Pickup at the end of a villa's dock on the west shore: the way to it is through the garden, past the pool.
    { name: 'grove-dock-star', kind: 'pickup', pickup: 'star', at: { col: 1.4, row: 49.5 } },
    { name: 'grove-canal', kind: 'place', label: 'Канал', at: { col: 10.5, row: 56.5 } },
    { name: 'grove-little-bridge', kind: 'place', label: 'Місток', at: { col: 15.5, row: 27.5 } },
    { name: 'grove-lagoon', kind: 'place', label: 'Лагуна', at: { col: 21.5, row: 27.5 } },
    { name: 'grove-green', kind: 'place', label: 'Сквер біля моря', at: { col: 20.5, row: 46.5 } },
    { name: 'grove-beach-place', kind: 'place', label: 'Пляж Палм-Гроув', at: { col: 28.5, row: 34.5 } },
    { name: 'grove-houses', kind: 'place', label: 'Палм-Гроув', at: { col: 9.5, row: 45.5 } },
  ],
};
