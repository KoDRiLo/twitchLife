import { describe, expect, it } from 'vitest';
import { coralBay } from '../game/coralBay';
import { buildCity } from '../game/district';
import { placeIcon } from './placeIcons';

describe('Place icons', () => {
  const places = buildCity(coralBay).landmarks.filter(({ label }) => label !== undefined);

  it('every named place in Coral Bay has its icon', () => {
    expect(places.length).toBeGreaterThan(15);
    for (const { name } of places) expect(placeIcon(name), name).toBeDefined();
  });

  it('places of a kind share one: the beaches, the bridges, the piers', () => {
    expect(placeIcon('heights-beach-place')).toBe(placeIcon('grove-beach-place'));
    expect(placeIcon('heights-bridge')).toBe(placeIcon('grove-little-bridge'));
    expect(placeIcon('pier')).toBe(placeIcon('docks-pier'));
    expect(placeIcon('heights-hospital')).not.toBe(placeIcon('beach-hotel'));
    expect(placeIcon('heights-hospital')).not.toBe(placeIcon('pharmacy'));
    expect(placeIcon('home')).not.toBe(placeIcon('grove-houses'));
  });
});
