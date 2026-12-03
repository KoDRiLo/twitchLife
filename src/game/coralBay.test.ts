import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, playerStart, tileCentre, tileKindAt } from './district';

describe('Coral Bay', () => {
  const city = buildCity(coralBay);
  const [oceanStrip, coralHeights] = city.districts;

  it('is Ocean Strip and Coral Heights, north of it, with the Player starting in Ocean Strip', () => {
    expect(city.districts.map(({ name }) => name)).toEqual(['Ocean Strip', 'Coral Heights']);
    expect(oceanStrip!.landmarks).toContainEqual(playerStart(city));
    expect(coralHeights!.centre.z + coralHeights!.depth / 2).toBeCloseTo(oceanStrip!.centre.z - oceanStrip!.depth / 2);
  });

  it("where Coral Heights' roads reach Ocean Strip, Ocean Strip's road goes on", () => {
    const heights = coralHeights!;
    const southRow = heights.grid.rows - 1;
    const roads = heights.grid.kinds[southRow]!.flatMap((kind, col) =>
      kind === 'road' || kind === 'bridge-road' ? [tileCentre(heights, southRow, col)] : [],
    );
    expect(roads.length).toBeGreaterThan(0);
    for (const { x, z } of roads) {
      expect(tileKindAt(city, { x, z: z + heights.grid.tileSize })).toBe('road');
    }
  });

  it('Coral Heights has its own shores, named places and parked sedans and taxis', () => {
    const kinds = (kind: string) => coralHeights!.landmarks.filter((landmark) => landmark.kind === kind);
    expect(kinds('shore').length).toBeGreaterThan(0);
    expect(kinds('place').map(({ label }) => label)).toContain('Центральна площа');
    expect(new Set(kinds('vehicle-parking').map(({ vehicle }) => vehicle))).toEqual(new Set(['sedan', 'taxi']));
  });
});
