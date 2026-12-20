import * as THREE from 'three';
import { pick } from '../../game/random';

/**
 * A window pane's material: as `source`, lit from inside after dark in `colour`, as bright as `glow`; its light dims by
 * day as the City's lights do.
 */
export function litWindow(source: THREE.MeshStandardMaterial, colour: string, glow: number) {
  const material = source.clone();
  material.emissive.set(colour);
  material.emissiveIntensity = glow;
  material.userData.cityLight = { emissiveIntensity: glow };
  return material;
}

/**
 * A building's glass split into its panes (each a piece of the mesh on its own): a `share` of them, as `random` picks,
 * lit after dark, by the colour of their light (one of `colours`); the rest dark.
 */
export function windowPanes(geometry: THREE.BufferGeometry, random: () => number, share: number, colours: readonly string[]) {
  const position = geometry.getAttribute('position');
  const index = geometry.index!.array;
  // Vertices at one spot are one, though the mesh splits them by face: then each pane's triangles join up.
  const spots = new Map<string, number>();
  const spotOf = Array.from({ length: position.count }, (_, i) => {
    const key = `${Math.round(position.getX(i) * 200)},${Math.round(position.getY(i) * 200)},${Math.round(position.getZ(i) * 200)}`;
    return spots.get(key) ?? spots.set(key, spots.size).get(key)!;
  });
  const parent = Array.from({ length: spots.size }, (_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [root(spotOf[index[t]!]!), root(spotOf[index[t + 1]!]!), root(spotOf[index[t + 2]!]!)];
    parent[b] = a;
    parent[root(c)] = a;
  }
  const lightOf = new Map<number, string | null>();
  const dark: number[] = [];
  const litIndices = new Map<string, number[]>();
  for (let t = 0; t < index.length; t += 3) {
    const pane = root(spotOf[index[t]!]!);
    if (!lightOf.has(pane)) lightOf.set(pane, random() < share ? pick(random, colours) : null);
    const colour = lightOf.get(pane)!;
    const into = colour === null ? dark : (litIndices.get(colour) ?? litIndices.set(colour, []).get(colour)!);
    into.push(index[t]!, index[t + 1]!, index[t + 2]!);
  }
  const withIndices = (indices: number[]) => {
    const part = geometry.clone();
    part.setIndex(indices);
    return part;
  };
  return {
    dark: dark.length > 0 ? withIndices(dark) : undefined,
    lit: new Map([...litIndices].map(([colour, indices]) => [colour, withIndices(indices)])),
  };
}
