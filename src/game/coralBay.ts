import type { CityDefinition } from './district';
import { coralHeights } from './districts/coralHeights';
import { flamingoKey } from './districts/flamingoKey';
import { fortHeron } from './districts/fortHeron';
import { oceanStrip } from './districts/oceanStrip';
import { palmGrove } from './districts/palmGrove';
import { pelicanDocks } from './districts/pelicanDocks';
import { sunsetHills } from './districts/sunsetHills';

/**
 * Coral Bay, the City: Ocean Strip; Coral Heights north of it across the river, and Palm Grove north of that across a
 * canal, Sunset Hills west of Palm Grove's north end; Pelican Docks south of Ocean Strip across a Field, and Fort Heron west of the docks
 * across the sea, over the Great Bridge; Flamingo Key west of Sunset Hills across the sea, over the Sunset Bridge. Their tiles line up, and their roads meet: each Bridge's
 * roadway carries on the road along the promenade, and the Field's roads carry on from Ocean Strip's.
 */
export const coralBay: CityDefinition = {
  name: 'Coral Bay',
  districts: [
    { district: oceanStrip, centre: { x: 63, z: 0 } },
    { district: coralHeights, centre: { x: 63, z: -234 } },
    { district: pelicanDocks, centre: { x: 105, z: 258 } },
    { district: palmGrove, centre: { x: 105, z: -582 } },
    { district: sunsetHills, centre: { x: -123, z: -684 } },
    { district: fortHeron, centre: { x: -381, z: 258 } },
    { district: flamingoKey, centre: { x: -603, z: -660 } },
  ],
};
