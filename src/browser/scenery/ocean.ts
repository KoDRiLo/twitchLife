import * as THREE from 'three';
import { boundsCentre, type Bounds, type GroundPoint } from '../../game/district';
import { PALETTE } from './palette';

/** How far the sea reaches past the City on every side (m), and how finely it is cut for its waves (m). */
const OCEAN_MARGIN = 700;
const OCEAN_SEGMENT = 6;
/** How many of those a tile of the sea is across: a tile out of sight is not drawn. */
const OCEAN_TILE = 80;
/**
 * Largest wave height above the still water level. Roads and the beach sit just 0.1 m above the water,
 * so crests must stay lower than that or the sea would show through them.
 */
const WAVE_HEIGHT = 0.08;
/**
 * Over the shallows the sea shows the sand under it: up to this deep (m) it turns from clear turquoise at the water's
 * edge, this see-through, to the open sea's own colour and opacity. Out past the Districts, and between them, the sea is
 * this deep (m).
 */
const SHALLOWS = { depth: 2.4, opacity: 0.35 };
const OPEN_SEA_DEPTH = 10;
/** No seabed in a District lies deeper than this (m; see SURFACE_TOP's deep water). */
const SEABED_DEPTH = 2.95;

export interface Ocean {
  object: THREE.Object3D;
  update(seconds: number): void;
}

/**
 * One big animated sea plane at water level, out to the horizon; land simply stands above it.
 * Centred on the City, it surrounds it on every side, so its edges look out to sea rather than into a void.
 */
export function createOcean(waterLevel: number, bounds: Bounds, seabedAt: (point: GroundPoint) => number | undefined, inDistrict: (point: GroundPoint) => boolean): Ocean {
  const uniforms = { uTime: { value: 0 } };
  const material = new THREE.MeshStandardMaterial({
    color: PALETTE.sea,
    roughness: 0.18,
    metalness: 0.1,
    transparent: true,
    opacity: 0.9,
  });
  const shallowColour = new THREE.Color(PALETTE.seaShallow)
    .toArray()
    .map((channel) => channel.toFixed(3))
    .join(', ');
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        attribute float aDepth;
        varying float vDepth;
        uniform float uTime;
        const float WAVE_HEIGHT = ${WAVE_HEIGHT.toFixed(3)};
        // Sum of a few travelling sine waves; returns height and its slope.
        vec3 waves(vec2 p) {
          float h = 0.0; vec2 slope = vec2(0.0);
          // x, y: direction; z: wave number (all waves at least 30 m long, so the mesh can show them); w: speed.
          vec4 dirs[3] = vec4[3](vec4(0.8, 0.6, 0.09, 0.7), vec4(-0.4, 0.9, 0.14, 1.0), vec4(0.2, -1.0, 0.2, 1.3));
          for (int i = 0; i < 3; i++) {
            vec2 d = normalize(dirs[i].xy);
            float k = dirs[i].z, speed = dirs[i].w, a = WAVE_HEIGHT * (i == 0 ? 0.55 : i == 1 ? 0.3 : 0.15);
            float phase = dot(d, p) * k + uTime * speed;
            h += a * sin(phase);
            slope += a * k * cos(phase) * d;
          }
          return vec3(h, slope);
        }`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `vec3 wave = waves(position.xy);
        vec3 objectNormal = normalize(vec3(-wave.y, -wave.z, 1.0));`,
      )
      .replace('#include <begin_vertex>', /* glsl */ `vec3 transformed = vec3(position.xy, wave.x);
        vDepth = aDepth;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying float vDepth;`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        float open = smoothstep(0.0, ${SHALLOWS.depth.toFixed(2)}, vDepth);
        diffuseColor.rgb = mix(vec3(${shallowColour}), diffuseColor.rgb, open);
        diffuseColor.a = mix(${SHALLOWS.opacity.toFixed(2)}, diffuseColor.a, open);
        // Out where there is no seabed to see, nothing shows through it.
        diffuseColor.a = mix(diffuseColor.a, 1.0, smoothstep(${SEABED_DEPTH.toFixed(2)}, ${(SEABED_DEPTH + 0.6).toFixed(2)}, vDepth));`,
      );
  };

  const size = Math.max(bounds.east - bounds.west, bounds.south - bounds.north) + 2 * OCEAN_MARGIN;
  const segments = Math.ceil(size / OCEAN_SEGMENT);
  const segment = size / segments;
  const centre = boundsCentre(bounds);
  /**
   * How deep the sea is at `point`. Under land (where the sea is hidden) it takes the depth of the water just beside,
   * so that colour carries smoothly up to the shore: shallow by a beach, deep by a river's wall.
   */
  const depthAt = (point: GroundPoint) => {
    const depthOver = (at: GroundPoint) => {
      if (!inDistrict(at)) return OPEN_SEA_DEPTH;
      const seabed = seabedAt(at);
      return seabed === undefined ? undefined : waterLevel - seabed;
    };
    const depth = depthOver(point);
    // Deep at a District's edge, it is the open sea already: no line shows where the seabed ends.
    const atEdge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, z]) => !inDistrict({ x: point.x + x! * OCEAN_SEGMENT, z: point.z + z! * OCEAN_SEGMENT }));
    if (depth !== undefined) return atEdge && depth > SHALLOWS.depth ? OPEN_SEA_DEPTH : depth;
    const step = OCEAN_SEGMENT / 2;
    const beside = [
      { x: point.x + step, z: point.z },
      { x: point.x - step, z: point.z },
      { x: point.x, z: point.z + step },
      { x: point.x, z: point.z - step },
    ].flatMap((near) => {
      const below = depthOver(near);
      return below === undefined ? [] : [below];
    });
    return beside.length > 0 ? Math.min(...beside) : 0;
  };
  // Cut into tiles, so that those out of sight are not drawn. Each lies turned flat: its y runs north, against the world's z.
  const ocean = new THREE.Group();
  const across = Math.ceil(segments / OCEAN_TILE);
  for (let row = 0; row < across; row++) {
    for (let column = 0; column < across; column++) {
      const [first, rows] = [row * OCEAN_TILE, Math.min(segments - row * OCEAN_TILE, OCEAN_TILE)];
      const [left, columns] = [column * OCEAN_TILE, Math.min(segments - column * OCEAN_TILE, OCEAN_TILE)];
      const count = (rows + 1) * (columns + 1);
      const [positions, normals, depths] = [new Float32Array(count * 3), new Float32Array(count * 3), new Float32Array(count)];
      for (let r = 0, i = 0; r <= rows; r++) {
        for (let c = 0; c <= columns; c++, i++) {
          const [x, y] = [(left + c) * segment - size / 2, size / 2 - (first + r) * segment];
          positions[i * 3] = x;
          positions[i * 3 + 1] = y;
          normals[i * 3 + 2] = 1;
          depths[i] = depthAt({ x: centre.x + x, z: centre.z - y });
        }
      }
      const corners = new Uint16Array(rows * columns * 6);
      for (let r = 0, n = 0; r < rows; r++) {
        for (let c = 0; c < columns; c++) {
          const [a, b] = [r * (columns + 1) + c, (r + 1) * (columns + 1) + c];
          for (const corner of [a, b, a + 1, b, b + 1, a + 1]) corners[n++] = corner;
        }
      }
      const tile = new THREE.BufferGeometry();
      tile.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      tile.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      tile.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));
      tile.setIndex(new THREE.BufferAttribute(corners, 1));
      tile.computeBoundingBox();
      tile.boundingBox!.expandByScalar(WAVE_HEIGHT);
      tile.boundingSphere = tile.boundingBox!.getBoundingSphere(new THREE.Sphere());
      ocean.add(new THREE.Mesh(tile, material));
    }
  }
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.set(centre.x, waterLevel, centre.z);

  return {
    object: ocean,
    update(seconds) {
      uniforms.uTime.value = seconds;
    },
  };
}
