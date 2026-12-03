import * as THREE from 'three';
import { PALETTE } from './palette';

const OCEAN_SIZE = 1200;

export interface Ocean {
  object: THREE.Object3D;
  update(seconds: number): void;
}

/** One big animated sea plane at water level, out to the horizon; land simply stands above it. */
export function createOcean(waterLevel: number): Ocean {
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
        // Sum of a few travelling sine waves; returns height and its slope.
        vec3 waves(vec2 p) {
          float h = 0.0; vec2 slope = vec2(0.0);
          vec4 dirs[3] = vec4[3](vec4(0.8, 0.6, 0.16, 0.9), vec4(-0.4, 0.9, 0.28, 1.4), vec4(0.2, -1.0, 0.45, 2.1));
          for (int i = 0; i < 3; i++) {
            vec2 d = normalize(dirs[i].xy);
            float k = dirs[i].z, speed = dirs[i].w, a = 0.12 / float(i + 1);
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

  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(OCEAN_SIZE, OCEAN_SIZE, 120, 120), material);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = waterLevel;

  return {
    object: ocean,
    update(seconds) {
      uniforms.uTime.value = seconds;
    },
  };
}
