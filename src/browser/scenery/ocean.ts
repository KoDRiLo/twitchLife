import * as THREE from 'three';
import { boundsCentre, type Bounds } from '../../game/district';
import { PALETTE } from './palette';

/** How far the sea reaches past the City on every side (m), and how finely it is cut for its waves (m). */
const OCEAN_MARGIN = 700;
const OCEAN_SEGMENT = 6;
/**
 * Largest wave height above the still water level. Roads and the beach sit just 0.1 m above the water,
 * so crests must stay lower than that or the sea would show through them.
 */
const WAVE_HEIGHT = 0.08;

export interface Ocean {
  object: THREE.Object3D;
  update(seconds: number): void;
}

/**
 * One big animated sea plane at water level, out to the horizon; land simply stands above it.
 * Centred on the City, it surrounds it on every side, so its edges look out to sea rather than into a void.
 */
export function createOcean(waterLevel: number, bounds: Bounds): Ocean {
  const uniforms = { uTime: { value: 0 } };
  const material = new THREE.MeshStandardMaterial({
    color: PALETTE.sea,
    roughness: 0.18,
    metalness: 0.1,
    transparent: true,
    opacity: 0.9,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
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
      .replace('#include <begin_vertex>', /* glsl */ `vec3 transformed = vec3(position.xy, wave.x);`);
  };

  const size = Math.max(bounds.east - bounds.west, bounds.south - bounds.north) + 2 * OCEAN_MARGIN;
  const segments = Math.ceil(size / OCEAN_SEGMENT);
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(size, size, segments, segments), material);
  const centre = boundsCentre(bounds);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.set(centre.x, waterLevel, centre.z);

  return {
    object: ocean,
    update(seconds) {
      uniforms.uTime.value = seconds;
    },
  };
}
