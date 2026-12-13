import type { DistrictDefinition } from '../district';

/**
 * Sunset Hills: new land west of Palm Grove, beside its northern streets, where the Mansion stands in its grounds behind
 * a Hedge: the house and its garage wing in the middle, the pool behind it, lawns all round with Shade Trees, benches and
 * flower beds. Before its gates a street carries on Palm Grove's road west; south of that a strip of park, then the
 * sidewalks and park along the canal's bank, in line with Palm Grove's.
 *
 * Tiles: . road, - sidewalk, p park (palms), l lawn (the Mansion's gardens), o paving (under the house and the garage,
 * round the pool, the drive and the path to the front door), b the pool.
 */
export const sunsetHills: DistrictDefinition = {
  name: 'Sunset Hills',
  tileSize: 6,
  rows: [
    'pppppppppppppppppppp',
    'plllllllllllllllllpp',
    'plllllllllllllllllpp',
    'plllllllllllllllllpp',
    'plllllllllllllllllpp',
    'plllllllllllllllllpp',
    'plllloooooolllllllpp',
    'pllllobbbbolllllllpp',
    'pllllobbbbolllllllpp',
    'plllloooooolllllllpp',
    'plllloooooooooolllpp',
    'plllloooooooooolllpp',
    'plllloooooooooolllpp',
    'plllloooooooooolllpp',
    'plllllloolloooolllpp',
    'plllllloolloooolllpp',
    'plllllloolloooolllpp',
    '--------------------',
    '....................',
    '....................',
    '--------------------',
    'pppppppppppppppppppp',
    'pppppppppppppppppppp',
    'pppppppppppppppppppp',
    'pppppppppppppppppppp',
    'pppppppppppppppppppp',
    '--------------------',
    'pppppppppppppppppppp',
    'pppppppppppppppppppp',
    '--------------------',
  ],
  mansion: { from: { col: 1, row: 1 }, to: { col: 18, row: 17 } },
  // The Mansion's park: Shade Trees over the lawns behind the house and along its sides; the hedge maze (see MANSION)
  // fills the garden east of the pool.
  trees: [
    { at: { col: 2.6, row: 2.6 }, scale: 1.1 },
    { at: { col: 5.5, row: 2.2 }, scale: 0.9 },
    { at: { col: 8.8, row: 2.8 }, scale: 1.2 },
    { at: { col: 2.6, row: 7.5 }, scale: 1 },
    { at: { col: 2.5, row: 11.5 }, scale: 1.1 },
    { at: { col: 2.8, row: 15.2 }, scale: 0.9 },
    { at: { col: 11, row: 4.2 }, scale: 1 },
    { at: { col: 17.3, row: 9 }, scale: 0.9 },
    { at: { col: 16.4, row: 9.5 }, scale: 1.1 },
    { at: { col: 16.4, row: 14.5 }, scale: 0.95 },
  ],
  // Benches in the garden behind the pool, looking at the house; flower beds either side of the path to the front door.
  benches: [
    { at: { col: 6.5, row: 5.2 }, facing: 'south' },
    { at: { col: 9.5, row: 5.2 }, facing: 'south' },
    { at: { col: 13.2, row: 8.75 }, facing: 'north' },
  ],
  flowerBeds: [
    { from: { col: 5.4, row: 14.4 }, to: { col: 6.7, row: 16.4 } },
    { from: { col: 9.3, row: 14.4 }, to: { col: 10.6, row: 16.4 } },
  ],
  landmarks: [
    { name: 'mansion', kind: 'place', label: 'Маєток', at: { col: 8, row: 17.5 } },
    // A Star Pickup in the hedge maze, at the end of its deepest dead end (its cell nine down and seven across).
    { name: 'maze-star', kind: 'pickup', pickup: 'star', at: { col: 14.667, row: 6 } },
    // The Mansion's garage: a car in each bay, facing out.
    { name: 'mansion-car-1', kind: 'vehicle-parking', vehicle: 'sedan-sports', facing: 'south', at: { col: 11.5, row: 11.5 } },
    { name: 'mansion-car-2', kind: 'vehicle-parking', vehicle: 'suv-luxury', facing: 'south', at: { col: 12.5, row: 11.5 } },
    { name: 'mansion-car-3', kind: 'vehicle-parking', vehicle: 'race-future', facing: 'south', at: { col: 13.5, row: 11.5 } },
    { name: 'mansion-car-4', kind: 'vehicle-parking', vehicle: 'hatchback-sports', facing: 'south', at: { col: 14.5, row: 11.5 } },
    // Fire hydrants along the street's north sidewalk, at the kerb (Breakable Props).
    { name: 'sunset-hydrant-1', kind: 'breakable-prop', prop: 'hydrant', at: { col: 2.5, row: 17.85 } },
    { name: 'sunset-hydrant-2', kind: 'breakable-prop', prop: 'hydrant', at: { col: 8.5, row: 17.85 } },
    { name: 'sunset-hydrant-3', kind: 'breakable-prop', prop: 'hydrant', at: { col: 14.5, row: 17.85 } },
  ],
};
