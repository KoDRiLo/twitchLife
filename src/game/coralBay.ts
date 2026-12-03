import type { CityDefinition } from './district';
import { coralHeights } from './districts/coralHeights';
import { oceanStrip } from './districts/oceanStrip';
import { palmGrove } from './districts/palmGrove';
import { pelicanDocks } from './districts/pelicanDocks';

/**
 * Coral Bay, the City: Ocean Strip; Coral Heights north of it across the river, and Palm Grove north of that across a
 * canal; Pelican Docks south of Ocean Strip across a Field. Their tiles line up, and their roads meet: each Bridge's
 * roadway carries on the road along the promenade, and the Field's roads carry on from Ocean Strip's.
 */
export const coralBay: CityDefinition = {
  name: 'Coral Bay',
  districts: [
    { district: oceanStrip, centre: { x: 63, z: 0 } },
    { district: coralHeights, centre: { x: 105, z: -234 } },
    { district: pelicanDocks, centre: { x: 105, z: 234 } },
    { district: palmGrove, centre: { x: 105, z: -546 } },
  ],
};
