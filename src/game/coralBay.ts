import type { CityDefinition } from './district';
import { coralHeights } from './districts/coralHeights';
import { oceanStrip } from './districts/oceanStrip';

/**
 * Coral Bay, the City: Ocean Strip, and Coral Heights north of it across the river. Their tiles line up, and the
 * Bridge's roadway meets Ocean Strip's road along the promenade.
 */
export const coralBay: CityDefinition = {
  name: 'Coral Bay',
  districts: [
    { district: oceanStrip, centre: { x: 0, z: 0 } },
    { district: coralHeights, centre: { x: 42, z: -234 } },
  ],
};
