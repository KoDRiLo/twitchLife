import type { CityDefinition } from './district';
import { coralHeights } from './districts/coralHeights';
import { oceanStrip } from './districts/oceanStrip';
import { pelicanDocks } from './districts/pelicanDocks';

/**
 * Coral Bay, the City: Ocean Strip; Coral Heights north of it across the river; Pelican Docks south of it across a
 * Field. Their tiles line up, and their roads meet: the Bridge's roadway and the Field's roads both carry on from
 * Ocean Strip's.
 */
export const coralBay: CityDefinition = {
  name: 'Coral Bay',
  districts: [
    { district: oceanStrip, centre: { x: 0, z: 0 } },
    { district: coralHeights, centre: { x: 42, z: -234 } },
    { district: pelicanDocks, centre: { x: 42, z: 234 } },
  ],
};
