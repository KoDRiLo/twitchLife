import type { DistrictDefinition } from '../district';

/**
 * Fort Heron: an island in the sea west of Pelican Docks, and the Military Base on it. The Great Bridge comes over to it
 * from the docks' middle road, held up by the cables of two pylons, onto a round about a small park, where the City's
 * Traffic turns back; from there a road goes in at the gate in the base's chain-link fence. Inside, north of the main
 * road the barracks, the headquarters and its parade ground; south of it the hangars and the motor pool, and beyond the
 * apron before them the airfield: a runway from east to west along the shore. Sea walls north and south, rocks east and
 * west.
 *
 * Tiles: . road, - sidewalk, p park, f field, T apron, R runway, q quay, r rocks, W deep water; the Great Bridge's
 * deck (M roadway, m sidewalk) and ramps (Z roadway, z sidewalk).
 */
export const fortHeron: DistrictDefinition = {
  name: 'Fort Heron',
  tileSize: 6,
  rows: [
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrffffffffffffffffffffffffffffffffffffffffffffffffffffffrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrffffffffffffffffffffffffffffffffffffffffffffffffffffffrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrffff....................................ffffffffffffffrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrffff....................................ffffffffffffffrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrffff..fffffffffffffff..fffffffffffffff..ffffffffffffffrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrffff..fffffffffffffff..fffffffffffffff..ffffffffffffffrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrffff..fffffffffffffff..fffffffffffffff..ffffffffffffffrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrffff..TTTTTTTTTTTTTTT..fTTTTTTTTTTTTTf..ffffffffffffffrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrffff..fffffffffffffff..fTTTTTTTTTTTTTf..ffffffffffffffrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrffff..fffffffffffffff..fTTTTTTTTTTTTTf..fff----------frWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrffff..fffffffffffffff..fTTTTTTTTTTTTTf..fff-........-frWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrffff..TTTTTTTTTTTTTTT..fTTTTTTTTTTTTTf..fff-........-fqWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrffff..fffffffffffffff..fTTTTTTTTTTTTTf..fff-..pppp..-fqWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrffff..fffffffffffffff..fffffffffffffff..fff-..pppp..---zzzzzzzzmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmzzzzzzzzq',
    'WWWrffff..........................................pppp.....ZZZZZZZZMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMZZZZZZZZ.',
    'WWWrffff..........................................pppp.....ZZZZZZZZMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMZZZZZZZZ.',
    'WWWrfffffTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTfffff-..pppp..---zzzzzzzzmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmzzzzzzzzq',
    'WWWrfffffTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTfffff-..pppp..-fqWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrfffffTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTfffff-........-fqWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrfffffTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTfffff-........-frWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrfffffTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTf----------frWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrfffffTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTffffffffffffrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrfffffTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTffffffffffffrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrfffffTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTffffffffffffrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrffffffffTTffffffffffffffffffffffTTffffffffffffffffffffrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrffffffffTTffffffffffffffffffffffTTffffffffffffffffffffrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrfRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRffffffffffffffrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrfRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRffffffffffffffrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrfRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRffffffffffffffrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrfRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRRffffffffffffffrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrffffffffffffffffffffffffffffffffffffffffffffffffffffffrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrffffffffffffffffffffffffffffffffffffffffffffffffffffffrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWrqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqrWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWq',
  ],
  pylons: [
    { col: 74.5, row: 19 },
    { col: 89.5, row: 19 },
  ],
  militaryBase: {
    fence: { from: { col: 4, row: 4 }, to: { col: 46, row: 36 } },
    runway: { from: { col: 5, row: 30 }, to: { col: 44, row: 34 } },
    buildings: [
      // The barracks: two rows of three, each row's doors onto its path.
      { design: 'barracks', at: { col: 12.5, row: 10.1 }, facing: 'south' },
      { design: 'barracks', at: { col: 17.5, row: 10.1 }, facing: 'south' },
      { design: 'barracks', at: { col: 22.5, row: 10.1 }, facing: 'south' },
      { design: 'barracks', at: { col: 12.5, row: 14.1 }, facing: 'south' },
      { design: 'barracks', at: { col: 17.5, row: 14.1 }, facing: 'south' },
      { design: 'barracks', at: { col: 22.5, row: 14.1 }, facing: 'south' },
      // The headquarters behind the parade ground, the flag before it.
      { design: 'headquarters', at: { col: 34.5, row: 9.6 }, facing: 'south' },
      { design: 'flagpole', at: { col: 34.5, row: 11.7 }, facing: 'south' },
      // The hangars, open onto the apron; in one of them a jet, two more out on the apron.
      { design: 'hangar', at: { col: 11.7, row: 22 }, facing: 'south' },
      { design: 'hangar', at: { col: 17.2, row: 22 }, facing: 'south' },
      { design: 'hangar', at: { col: 22.7, row: 22 }, facing: 'south' },
      { design: 'hangar', at: { col: 28.2, row: 22 }, facing: 'south' },
      { design: 'jet', at: { col: 22.7, row: 21.8 }, facing: 'south' },
      { design: 'jet', at: { col: 40.2, row: 25.9 }, facing: 'south' },
      { design: 'jet', at: { col: 43.4, row: 25.9 }, facing: 'south' },
      // The airfield's: its control tower, its fuel, its windsock and its radar.
      { design: 'control-tower', at: { col: 43.6, row: 22 }, facing: 'south' },
      { design: 'fuel-tanks', at: { col: 44, row: 29.1 }, facing: 'north' },
      { design: 'windsock', at: { col: 26, row: 29 }, facing: 'south' },
      { design: 'radar', at: { col: 6.6, row: 22.5 }, facing: 'south' },
      // The gate's: the gatehouse, its barrier raised beside the road, and sandbags either side of the way in.
      { design: 'gatehouse', at: { col: 45.2, row: 17.55 }, facing: 'west' },
      { design: 'sandbags', at: { col: 47.5, row: 16.6 }, facing: 'east' },
      { design: 'sandbags', at: { col: 47.5, row: 21.4 }, facing: 'east' },
      // A guard tower at each corner of the fence.
      { design: 'guard-tower', at: { col: 4.8, row: 4.9 }, facing: 'south' },
      { design: 'guard-tower', at: { col: 45.2, row: 4.9 }, facing: 'south' },
      { design: 'guard-tower', at: { col: 4.8, row: 35.1 }, facing: 'north' },
      { design: 'guard-tower', at: { col: 45.2, row: 35.1 }, facing: 'north' },
      // Floodlights over the parade ground, the barracks, the motor pool and the apron.
      { design: 'floodlight', at: { col: 27.4, row: 17.6 }, facing: 'south' },
      { design: 'floodlight', at: { col: 41.6, row: 17.6 }, facing: 'south' },
      { design: 'floodlight', at: { col: 15, row: 12.6 }, facing: 'south' },
      { design: 'floodlight', at: { col: 20, row: 12.6 }, facing: 'south' },
      { design: 'floodlight', at: { col: 42.4, row: 20.6 }, facing: 'south' },
      { design: 'floodlight', at: { col: 33.5, row: 28.3 }, facing: 'south' },
      { design: 'floodlight', at: { col: 10, row: 28.3 }, facing: 'south' },
      { design: 'floodlight', at: { col: 20, row: 28.3 }, facing: 'south' },
    ],
    sentries: [
      // At the gate, either side of the road.
      { at: { col: 46.5, row: 17.6 }, facing: 'east' },
      { at: { col: 46.5, row: 20.4 }, facing: 'east' },
      // At the headquarters' door.
      { at: { col: 33.6, row: 10.85 }, facing: 'south' },
      { at: { col: 35.4, row: 10.85 }, facing: 'south' },
      // Drawn up on the parade ground, facing the flag.
      { at: { col: 33, row: 13.6 }, facing: 'north' },
      { at: { col: 34, row: 13.6 }, facing: 'north' },
      { at: { col: 35, row: 13.6 }, facing: 'north' },
      { at: { col: 36, row: 13.6 }, facing: 'north' },
      { at: { col: 33, row: 14.4 }, facing: 'north' },
      { at: { col: 34, row: 14.4 }, facing: 'north' },
      { at: { col: 35, row: 14.4 }, facing: 'north' },
      { at: { col: 36, row: 14.4 }, facing: 'north' },
      // On their beats: along the barracks, the north road, the main road, the motor pool and the apron.
      { at: { col: 10.6, row: 11.5 }, beat: [{ col: 24.4, row: 11.5 }] },
      { at: { col: 10.6, row: 7.6 }, beat: [{ col: 41.4, row: 7.6 }] },
      { at: { col: 28.6, row: 17.5 }, beat: [{ col: 40.6, row: 17.5 }] },
      { at: { col: 33.4, row: 23.6 }, beat: [{ col: 41.4, row: 23.6 }] },
      { at: { col: 10.6, row: 27.5 }, beat: [{ col: 32.4, row: 27.5 }] },
      // By the first hangar and the control tower.
      { at: { col: 14.4, row: 24.2 }, facing: 'south' },
      { at: { col: 42.7, row: 24.2 }, facing: 'south' },
    ],
  },
  landmarks: [
    // The motor pool: a tank by the main road, army trucks and jeeps in line; more in the hangars.
    { name: 'fort-tank-1', kind: 'vehicle-parking', vehicle: 'tank', facing: 'north', at: { col: 34.8, row: 21.7 } },
    { name: 'fort-truck-1', kind: 'vehicle-parking', vehicle: 'army-truck', facing: 'north', at: { col: 36, row: 21.8 } },
    { name: 'fort-truck-2', kind: 'vehicle-parking', vehicle: 'army-truck', facing: 'north', at: { col: 36.9, row: 21.8 } },
    { name: 'fort-truck-3', kind: 'vehicle-parking', vehicle: 'army-truck', facing: 'north', at: { col: 37.8, row: 21.8 } },
    { name: 'fort-jeep-1', kind: 'vehicle-parking', vehicle: 'army-jeep', facing: 'north', at: { col: 38.8, row: 21.7 } },
    { name: 'fort-jeep-2', kind: 'vehicle-parking', vehicle: 'army-jeep', facing: 'north', at: { col: 39.6, row: 21.7 } },
    { name: 'fort-jeep-3', kind: 'vehicle-parking', vehicle: 'army-jeep', facing: 'north', at: { col: 40.4, row: 21.7 } },
    { name: 'fort-tank-2', kind: 'vehicle-parking', vehicle: 'tank', facing: 'south', at: { col: 11, row: 22.1 } },
    { name: 'fort-jeep-4', kind: 'vehicle-parking', vehicle: 'army-jeep', facing: 'south', at: { col: 12.8, row: 22.4 } },
    { name: 'fort-truck-4', kind: 'vehicle-parking', vehicle: 'army-truck', facing: 'south', at: { col: 17.2, row: 22.1 } },
    { name: 'fort-jeep-5', kind: 'vehicle-parking', vehicle: 'army-jeep', facing: 'east', at: { col: 30, row: 10.2 } },
    // The place names of the map.
    { name: 'great-bridge', kind: 'place', label: 'Великий міст', at: { col: 58.5, row: 19 } },
    { name: 'fort-gate', kind: 'place', label: 'Військова база', at: { col: 44, row: 19 } },
    { name: 'fort-airfield', kind: 'place', label: 'Аеродром', at: { col: 25, row: 31.5 } },
    // Fire hydrants on the round-about's sidewalks, at the kerb (Breakable Props).
    { name: 'fort-hydrant-1', kind: 'breakable-prop', prop: 'hydrant', at: { col: 49, row: 13.85 } },
    { name: 'fort-hydrant-2', kind: 'breakable-prop', prop: 'hydrant', at: { col: 55, row: 13.85 } },
    { name: 'fort-hydrant-3', kind: 'breakable-prop', prop: 'hydrant', at: { col: 49, row: 24.15 } },
    { name: 'fort-hydrant-4', kind: 'breakable-prop', prop: 'hydrant', at: { col: 55, row: 24.15 } },
    // What lies about in the hangars: a Rifle, Armor and a Health Pack; crates.
    { name: 'fort-rifle', kind: 'pickup', pickup: 'rifle', at: { col: 28.2, row: 20.9 } },
    { name: 'fort-armor', kind: 'pickup', pickup: 'armor', at: { col: 27.2, row: 20.9 } },
    { name: 'fort-health', kind: 'pickup', pickup: 'health-pack', at: { col: 29.2, row: 20.9 } },
    // A Star, behind the radar in the corner of the fence.
    { name: 'fort-star', kind: 'pickup', pickup: 'star', at: { col: 5.2, row: 22.5 } },
    { name: 'fort-crate-1', kind: 'breakable-prop', prop: 'crate', at: { col: 26.5, row: 20.6 } },
    { name: 'fort-crate-2', kind: 'breakable-prop', prop: 'crate', at: { col: 26.67, row: 20.6 } },
    { name: 'fort-crate-3', kind: 'breakable-prop', prop: 'crate', at: { col: 26.5, row: 20.77 } },
    { name: 'fort-crate-4', kind: 'breakable-prop', prop: 'crate', at: { col: 30, row: 20.7 } },
    { name: 'fort-crate-5', kind: 'breakable-prop', prop: 'crate', at: { col: 30.17, row: 20.7 } },
    { name: 'fort-crate-6', kind: 'breakable-prop', prop: 'crate', at: { col: 15.4, row: 20.6 } },
    { name: 'fort-crate-7', kind: 'breakable-prop', prop: 'crate', at: { col: 15.57, row: 20.6 } },
    { name: 'fort-crate-8', kind: 'breakable-prop', prop: 'crate', at: { col: 15.4, row: 20.77 } },
    { name: 'fort-crate-9', kind: 'breakable-prop', prop: 'crate', at: { col: 18.9, row: 20.6 } },
    { name: 'fort-crate-10', kind: 'breakable-prop', prop: 'crate', at: { col: 19.07, row: 20.6 } },
    { name: 'fort-crate-11', kind: 'breakable-prop', prop: 'crate', at: { col: 9.8, row: 20.7 } },
    { name: 'fort-crate-12', kind: 'breakable-prop', prop: 'crate', at: { col: 9.97, row: 20.7 } },
  ],
};
