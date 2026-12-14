import type { DistrictDefinition } from '../district';

/**
 * Coral Heights: the City's business heart, north of Ocean Strip. Blocks of towers between streets around a central
 * plaza of tiles, four steps up, with a fountain, flower beds round it, and lawns railed in at its corners, benches by
 * them: a tower (a Town Building) in the middle of each block, two on each of the long blocks in the south; the bank,
 * glass and deco towers and CBTV's face the plaza, hotels and condos look out over the sea and the river. The
 * promenade, the beach and the sea go on along the east, the beach giving way to a rocky shore towards the river. Off
 * the rocks the Lighthouse Island rises from the sea, its sides cliffs, and a Rope Bridge reaches its top from a
 * platform on the rocks. Along its southern edge a river runs into the sea, and the Bridge carries the road along the
 * promenade over it from Ocean Strip. At the west end of the road from the plaza stands the hospital in its grounds; on
 * the big block in the south-west, the Police Station behind its Metal Fence.
 *
 * Tiles: . road, - sidewalk, p park, o plaza, * fountain, = promenade, s beach, r rocks, ~ shallow water, W deep water,
 * L parking lot, x u v the hospital's tall, middle and one-storey blocks; the Bridge: # roadway and | sidewalk over the
 * river, / roadway and : sidewalk of the ramps up to it.
 */
export const coralHeights: DistrictDefinition = {
  name: 'Coral Heights',
  tileSize: 6,
  rows: [
    '........................................=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '........................................=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '--------------..----..----..----..----..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-pppppppppppp-..----..----..----..----..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-pppppppppppp-..----..----..----..----..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-pppppppppppp-..----..----..----..----..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-ppxxxxxppppp-..........................=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-ppxxxxxppppp-..........................=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-ppxxxxxppppp-..----..----..----..----..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-ppxxxxxppppp-..----..----..----..----..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-ppxxxxxppppp-..----..----..----..----..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-ppxxxxxppppp-..----..----..----..----..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-ppxxxxxppppp-..........................=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-ppuuuuuuuoop-..........................=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-ppuuuuuuuoo--..----..----------..----..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-ppuuuuuuuoo--..----..-ppoooopp-..----..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-ppuuuuuuuoop-..----..-poooooop-..----..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-pppvvvvvpppp-..----..-oooooooo-..----..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-p....................-ooo**ooo-........=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-p....................-ooo**ooo-........=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-p..vvvvvpppp-..----..-oooooooo-..----..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-p..ppppppppp-..----..-poooooop-..----..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-p..LLLLLpppp-..----..-ppoooopp-..----..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-p..LLLLLpppp-..----..----------..----..=sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-p......................................=rrrWWWWWWWWWWWWWWWWWWWWWWWWWW',
    '-p......................................=rrrWWWWWWWWWWWWWWWWWWWWWWWWWW',
    '-pppppppppppp-..----..----..----..----..=rrrWWWWWWWWWWWWWWWWWWWWWWWWWW',
    '-pppppppppppp-..----..----..----..----..=rrrWWWWWWWWWWWWWWWWWWWWWWWWWW',
    '-pppppppppppp-..----..----..----..----..=rrrWWWWWWWWWWWWWWWWWWWWWWWWWW',
    '--------------..----..----..----..----..=rrrWWWWWWWWWWWWWWWWWWWWWWWWWW',
    '........................................=rrrWWWWWWWWWWWWWWWWWWWWWWWWWW',
    '........................................=rrrWWWWWWWWWWWWWWWWWWWWWWWWWW',
    '..----..------..----..----..----..----..=rrrWWWWWWWWWWWWWWWWWWWWWWWWWW',
    '..----..------..----..----..----..----..=rrrWWWWWWWWWWWWWWWWWWWWWWWWWW',
    '..----..------..----..----..----..----..=rrrWWWWWWWWWWWWWWWWWWWWWWWWWW',
    '..----..------..----..----..----..----..=rrrWWWWWWWWWWWWWWWWWWWWWWWWWW',
    '..----..------..----..----..----..----..=rrrWWWWWWWWWWWWWWWWWWWWWWWWWW',
    '..----..------..----..----..----..----..=rrrWWWWWWWWWWWWWWWWWWWWWWWWWW',
    '........................................=rrrWWWWWWWWWWWWWWWWWWWWWWWWWW',
    '........................................=rrrWWWWWWWWWWWWWWWWWWWWWWWWWW',
    '-------------------------------------://:rrrWWWWWWWWWWWWWWWWWWWWWWWWWW',
    'ppppppppppppppppppppppppppppppppppppp://:rrrWWWWWWWWWWWWWWWWWWWWWWWWWW',
    'ppppppppppppppppppppppppppppppppppppp://:rrrWWWWWWWWWWWWWWWWWWWWWWWWWW',
    '-------------------------------------://:rrrWWWWWWWWWWWWWWWWWWWWWWWWWW',
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW|##|WWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW|##|WWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW|##|WWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW|##|WWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
    '-------------------------------------://:sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'ppppppppppppppppppppppppppppppppppppp://:sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    'ppppppppppppppppppppppppppppppppppppp://:sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
    '-------------------------------------://:sss~~~WWWWWWWWWWWWWWWWWWWWWWW',
  ],
  // A tower in the middle of each block, a sidewalk all round it.
  townBuildings: [
    { design: 'glass-tower', from: { col: 17, row: 3 }, to: { col: 19, row: 5 }, facing: 'north' },
    { design: 'deco-tower', from: { col: 23, row: 3 }, to: { col: 25, row: 5 }, facing: 'south' },
    { design: 'hotel-tower', from: { col: 29, row: 3 }, to: { col: 31, row: 5 }, facing: 'north' },
    { design: 'condo-tower', from: { col: 35, row: 3 }, to: { col: 37, row: 5 }, facing: 'east' },
    { design: 'condo-tower', from: { col: 17, row: 9 }, to: { col: 19, row: 11 }, facing: 'west' },
    { design: 'bank-tower', from: { col: 23, row: 9 }, to: { col: 25, row: 11 }, facing: 'south' },
    { design: 'glass-tower', from: { col: 29, row: 9 }, to: { col: 31, row: 11 }, facing: 'south' },
    { design: 'hotel-tower', from: { col: 35, row: 9 }, to: { col: 37, row: 11 }, facing: 'east' },
    { design: 'deco-tower', from: { col: 17, row: 15 }, to: { col: 19, row: 17 }, facing: 'east' },
    { design: 'glass-tower', from: { col: 35, row: 15 }, to: { col: 37, row: 17 }, facing: 'west' },
    { design: 'glass-tower', from: { col: 17, row: 21 }, to: { col: 19, row: 23 }, facing: 'east' },
    { design: 'deco-tower', from: { col: 35, row: 21 }, to: { col: 37, row: 23 }, facing: 'west' },
    { design: 'hotel-tower', from: { col: 17, row: 27 }, to: { col: 19, row: 29 }, facing: 'south' },
    { design: 'tv-tower', from: { col: 23, row: 27 }, to: { col: 25, row: 29 }, facing: 'north' },
    { design: 'deco-tower', from: { col: 29, row: 27 }, to: { col: 31, row: 29 }, facing: 'north' },
    { design: 'condo-tower', from: { col: 35, row: 27 }, to: { col: 37, row: 29 }, facing: 'east' },
    { design: 'condo-tower', from: { col: 3, row: 33 }, to: { col: 5, row: 35 }, facing: 'north' },
    { design: 'hotel-tower', from: { col: 3, row: 35 }, to: { col: 5, row: 37 }, facing: 'south' },
    { design: 'glass-tower', from: { col: 17, row: 33 }, to: { col: 19, row: 35 }, facing: 'north' },
    { design: 'condo-tower', from: { col: 17, row: 35 }, to: { col: 19, row: 37 }, facing: 'south' },
    { design: 'deco-tower', from: { col: 23, row: 33 }, to: { col: 25, row: 35 }, facing: 'north' },
    { design: 'hotel-tower', from: { col: 23, row: 35 }, to: { col: 25, row: 37 }, facing: 'south' },
    { design: 'bank-tower', from: { col: 29, row: 33 }, to: { col: 31, row: 35 }, facing: 'north' },
    { design: 'glass-tower', from: { col: 29, row: 35 }, to: { col: 31, row: 37 }, facing: 'south' },
    { design: 'hotel-tower', from: { col: 35, row: 33 }, to: { col: 37, row: 35 }, facing: 'east' },
    { design: 'condo-tower', from: { col: 35, row: 35 }, to: { col: 37, row: 37 }, facing: 'south' },
  ],
  hills: [{ name: 'lighthouse-island', at: { col: 52.08, row: 32.5 }, height: 6, top: 12, foot: 16, lighthouse: true }],
  // From a platform just off the rocks to the very edge of the island's top, so its sagging deck nowhere dips into it.
  ropeBridges: [{ name: 'rope-bridge', from: { col: 44.25, row: 32.5 }, to: { col: 50.06, row: 32.5 }, height: 6 }],
  // The hospital, at the west end of the road from the plaza, in grounds closed in by a concrete fence: a tall block,
  // a lower one in front of it with the main entrance (a path to it from the street), and the one-storey emergency
  // department, the drive in off that road running right through it: an ambulance pulls in under its roof, drops off
  // at the emergency entrance and drives on, round past the small car park and out again onto the street.
  concreteFences: [{ from: { col: 1, row: 3 }, to: { col: 13, row: 29 } }],
  // The Police Station on the whole block south of the road from the Bridge, behind its Metal Fence, facing north.
  policeStation: { from: { col: 8, row: 32 }, to: { col: 14, row: 38 } },
  hospitals: [
    {
      main: { at: { col: 10, row: 15 }, facing: 'east' },
      emergency: { at: { col: 6.5, row: 18 }, facing: 'south' },
      passage: { from: { col: 4, row: 18 }, to: { col: 9, row: 20 } },
    },
  ],
  // The hospital's small car park, a row of bays painted right across it, the Vehicles in them facing the street to its south.
  parkingBays: [{ from: { col: 4, row: 23 }, to: { col: 9, row: 23 }, facing: 'south' }],
  // Big shade trees on the hospital's lawns, their crowns well clear of its walls.
  trees: [
    { at: { col: 2, row: 4 }, scale: 1.15 },
    { at: { col: 5, row: 3.8 }, scale: 1.25 },
    { at: { col: 8, row: 4.2 }, scale: 1.05 },
    { at: { col: 11, row: 3.8 }, scale: 1.2 },
    { at: { col: 10.8, row: 7.2 }, scale: 1.3 },
    { at: { col: 11.2, row: 10.8 }, scale: 1.1 },
    { at: { col: 1.6, row: 8 }, scale: 1 },
    { at: { col: 1.6, row: 12 }, scale: 1.05 },
    { at: { col: 1.6, row: 15.5 }, scale: 0.95 },
    { at: { col: 10.8, row: 21.6 }, scale: 1.15 },
    { at: { col: 2.5, row: 27.2 }, scale: 1.2 },
    { at: { col: 6, row: 27.5 }, scale: 1.05 },
    { at: { col: 9.5, row: 27.2 }, scale: 1.3 },
    { at: { col: 11.8, row: 27.4 }, scale: 1 },
  ],
  // The plaza and its lawns stand four steps up, with steps all round them on the sidewalk.
  terraces: [{ from: { col: 23, row: 15 }, to: { col: 31, row: 23 }, steps: 4 }],
  // In the plaza's corners, in the nook of each lawn, two benches with their backs to it, looking out over the plaza;
  // a bin beside each.
  benches: [
    { at: { col: 24.6, row: 16.2 }, facing: 'south' },
    { at: { col: 24.2, row: 16.68 }, facing: 'east' },
    { at: { col: 29.4, row: 16.2 }, facing: 'south' },
    { at: { col: 29.8, row: 16.68 }, facing: 'west' },
    { at: { col: 24.6, row: 21.8 }, facing: 'north' },
    { at: { col: 24.2, row: 21.32 }, facing: 'east' },
    { at: { col: 29.4, row: 21.8 }, facing: 'north' },
    { at: { col: 29.8, row: 21.32 }, facing: 'west' },
  ],
  // Round the fountain, one on each side of it, with a way to it between them at its corners.
  flowerBeds: [
    { from: { col: 26.1, row: 17.15 }, to: { col: 27.9, row: 17.6 } },
    { from: { col: 26.1, row: 20.4 }, to: { col: 27.9, row: 20.85 } },
    { from: { col: 25.15, row: 18.1 }, to: { col: 25.6, row: 19.9 } },
    { from: { col: 28.4, row: 18.1 }, to: { col: 28.85, row: 19.9 } },
  ],
  landmarks: [
    // Fire hydrants on the sidewalks, at the kerb (Breakable Props).
    { name: 'heights-hydrant-1', kind: 'breakable-prop', prop: 'hydrant', at: { col: 0.5, row: 2.15 } },
    { name: 'heights-hydrant-2', kind: 'breakable-prop', prop: 'hydrant', at: { col: 8.5, row: 2.15 } },
    { name: 'heights-hydrant-3', kind: 'breakable-prop', prop: 'hydrant', at: { col: 16.5, row: 2.15 } },
    { name: 'heights-hydrant-4', kind: 'breakable-prop', prop: 'hydrant', at: { col: 24.5, row: 2.15 } },
    { name: 'heights-hydrant-5', kind: 'breakable-prop', prop: 'hydrant', at: { col: 34.5, row: 2.15 } },
    { name: 'heights-hydrant-6', kind: 'breakable-prop', prop: 'hydrant', at: { col: 19.85, row: 9.5 } },
    { name: 'heights-hydrant-7', kind: 'breakable-prop', prop: 'hydrant', at: { col: 28.15, row: 9.5 } },
    { name: 'heights-hydrant-8', kind: 'breakable-prop', prop: 'hydrant', at: { col: 37.85, row: 9.5 } },
    { name: 'heights-hydrant-9', kind: 'breakable-prop', prop: 'hydrant', at: { col: 13.85, row: 15.5 } },
    { name: 'heights-hydrant-10', kind: 'breakable-prop', prop: 'hydrant', at: { col: 22.15, row: 17.5 } },
    { name: 'heights-hydrant-11', kind: 'breakable-prop', prop: 'hydrant', at: { col: 31.85, row: 17.5 } },
    { name: 'heights-hydrant-12', kind: 'breakable-prop', prop: 'hydrant', at: { col: 13.5, row: 23.85 } },
    { name: 'heights-hydrant-13', kind: 'breakable-prop', prop: 'hydrant', at: { col: 37.5, row: 23.85 } },
    { name: 'heights-hydrant-14', kind: 'breakable-prop', prop: 'hydrant', at: { col: 22.5, row: 26.15 } },
    { name: 'heights-hydrant-15', kind: 'breakable-prop', prop: 'hydrant', at: { col: 0.5, row: 29.85 } },
    { name: 'heights-hydrant-16', kind: 'breakable-prop', prop: 'hydrant', at: { col: 30.5, row: 29.85 } },
    { name: 'heights-hydrant-17', kind: 'breakable-prop', prop: 'hydrant', at: { col: 8.5, row: 29.85 } },
    { name: 'heights-hydrant-18', kind: 'breakable-prop', prop: 'hydrant', at: { col: 16.5, row: 32.15 } },
    { name: 'heights-hydrant-19', kind: 'breakable-prop', prop: 'hydrant', at: { col: 37.85, row: 33.5 } },
    { name: 'heights-hydrant-20', kind: 'breakable-prop', prop: 'hydrant', at: { col: 25.85, row: 36.5 } },
    { name: 'heights-hydrant-21', kind: 'breakable-prop', prop: 'hydrant', at: { col: 2.5, row: 37.85 } },
    { name: 'heights-hydrant-22', kind: 'breakable-prop', prop: 'hydrant', at: { col: 10.5, row: 40.15 } },
    { name: 'heights-hydrant-23', kind: 'breakable-prop', prop: 'hydrant', at: { col: 18.5, row: 40.15 } },
    { name: 'heights-plaza', kind: 'place', label: 'Центральна площа', at: { col: 27, row: 16.5 } },
    { name: 'heights-riverside', kind: 'place', label: 'Набережна', at: { col: 25.5, row: 41.5 } },
    { name: 'heights-bridge', kind: 'place', label: 'Міст', at: { col: 36.5, row: 42.5 } },
    { name: 'heights-beach-place', kind: 'place', label: 'Пляж Хайтс', at: { col: 42.5, row: 20.5 } },
    { name: 'lighthouse', kind: 'place', label: 'Маяк', at: { col: 52.08, row: 33.3 } },
    // A Star Pickup on the Lighthouse Island's top, round the far side of the lighthouse from the Rope Bridge.
    { name: 'lighthouse-star', kind: 'pickup', pickup: 'star', at: { col: 53.1, row: 32.5 } },
    // A Pistol Pickup on the plaza, west of the fountain; a Health Pack by the Hospital's main entrance.
    { name: 'heights-plaza-pistol', kind: 'pickup', pickup: 'pistol', at: { col: 24.5, row: 18.5 } },
    { name: 'heights-hospital-health-pack', kind: 'pickup', pickup: 'health-pack', at: { col: 11.2, row: 15 } },
    // The Police Station, and the two police cars in its yard, facing the driveway out.
    { name: 'police-station', kind: 'place', label: 'Поліція', at: { col: 11, row: 32.5 } },
    { name: 'police-car-1', kind: 'vehicle-parking', vehicle: 'police', facing: 'north', at: { col: 8.75, row: 34 } },
    // Armor on the path up to the Police Station's doors.
    { name: 'police-armor', kind: 'pickup', pickup: 'armor', at: { col: 11, row: 34.5 } },
    // Busted, the Player is brought out before the Police Station's doors, facing the yard (north): 3.5 m from the doors
    // (room for the camera behind them), between the canopy's columns, 1.5 m short of the Armor on the path.
    { name: 'police-station-entrance', kind: 'player-busted', facing: 'north', at: { col: 11, row: 34.75 } },
    { name: 'police-car-2', kind: 'vehicle-parking', vehicle: 'police', facing: 'north', at: { col: 9.25, row: 34 } },
    { name: 'heights-hospital', kind: 'place', label: 'Лікарня', at: { col: 10.5, row: 13.5 } },
    // Where the Player Respawns after Death: under the canopy at the main entrance, facing away from the doors.
    { name: 'heights-hospital-entrance', kind: 'player-respawn', facing: 'east', at: { col: 10.4, row: 15 } },
    { name: 'hospital-ambulance', kind: 'vehicle-parking', vehicle: 'ambulance', facing: 'south', at: { col: 5.1, row: 23 } },
    { name: 'hospital-sedan', kind: 'vehicle-parking', vehicle: 'sedan', facing: 'south', at: { col: 7.9, row: 23 } },
  ],
};
