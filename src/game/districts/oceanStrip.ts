import type { DistrictDefinition } from '../district';

/**
 * Ocean Strip: the first District of Coral Bay. 4 × 4 city blocks between streets, a promenade,
 * the beach and the sea to the east, and a pier.
 *
 * Tiles: . road, - sidewalk, p park, = promenade, s beach, P pier, ~ shallow water, W deep water,
 * 1-9 building (digit × 4 m tall).
 */
export const oceanStrip: DistrictDefinition = {
  name: 'Ocean Strip',
  tileSize: 6,
  rows: [
    '..........................=sss~WWWW',
    '..........................=sss~WWWW',
    '..----..----..----..----..=sss~WWWW',
    '..-34-..-55-..-23-..-44-..=sss~WWWW',
    '..-24-..-66-..-32-..-45-..=sss~WWWW',
    '..----..----..----..----..=sss~WWWW',
    '..........................=sss~WWWW',
    '..........................=sss~WWWW',
    '..----..----..----..----..=sss~WWWW',
    '..-65-..-33-..-78-..-99-..=sss~WWWW',
    '..-75-..-22-..-87-..-99-..=sss~WWWW',
    '..----..----..----..----..=sss~WWWW',
    '..........................=sss~WWWW',
    '..........................=sssPPPPP',
    '..----..----..----..pppp..=sss~WWWW',
    '..-24-..-54-..-33-..pppp..=sss~WWWW',
    '..-23-..-65-..-44-..pppp..=sss~WWWW',
    '..----..----..----..pppp..=sss~WWWW',
    '..........................=sss~WWWW',
    '..........................=sss~WWWW',
    '..----..----..----..----..=sss~WWWW',
    '..-43-..-22-..-65-..-35-..=sss~WWWW',
    '..-34-..-22-..-56-..-34-..=sss~WWWW',
    '..----..----..----..----..=sss~WWWW',
    '..........................=sss~WWWW',
    '..........................=sss~WWWW',
  ],
  landmarks: [
    { name: 'start', kind: 'player-start', at: { col: 26.5, row: 12.5 } },
    { name: 'parking', kind: 'vehicle-parking', vehicle: 'sedan-sports', at: { col: 24.5, row: 10.5 } },
    { name: 'beach', kind: 'shore', at: { col: 28.5, row: 12.5 } },
    { name: 'pier', kind: 'place', at: { col: 32.5, row: 13.5 } },
    { name: 'beach-hotel', kind: 'place', at: { col: 23.6, row: 9.5 } },
    { name: 'park', kind: 'place', at: { col: 22, row: 16 } },
    { name: 'dummy-1', kind: 'target-dummy', at: { col: 21, row: 15 } },
    { name: 'dummy-2', kind: 'target-dummy', at: { col: 22.5, row: 15.2 } },
    { name: 'dummy-3', kind: 'target-dummy', at: { col: 21.8, row: 16.6 } },
    { name: 'prop-1', kind: 'breakable-prop', prop: 'crate', at: { col: 26.5, row: 8.5 } },
    { name: 'prop-2', kind: 'breakable-prop', prop: 'crate', at: { col: 26.5, row: 9.5 } },
    { name: 'prop-3', kind: 'breakable-prop', prop: 'hydrant', at: { col: 26.5, row: 16.5 } },
    { name: 'prop-4', kind: 'breakable-prop', prop: 'lamp-post', at: { col: 23.6, row: 14.4 } },
  ],
};
