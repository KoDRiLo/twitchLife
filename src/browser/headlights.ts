import * as THREE from 'three';

/**
 * The headlights' light, worked out where it falls rather than cast: every lit surface in front of a Vehicle whose
 * headlights are on, low enough (the road, a kerb, a quay, a person's legs, the foot of a wall), takes light by where
 * it is from the car's nose, whatever way it faces. So it lies on whatever is there, a raised pavement as well as the
 * road, and never blazes on a wall close ahead as a lamp's light would.
 */
const HEADLIGHTS = {
  /** The most Vehicles whose headlights light the City at once: those nearest the camera. */
  most: 8,
  /** How far the light reaches ahead of the nose (m), how wide it is at the nose and at its far end (m). */
  length: 22,
  near: 3.6,
  far: 15,
  /** How high it lights (m over the road under the car): full up to the first, nothing over the second. */
  low: 0.5,
  high: 1.4,
  /** Its colour, and how much light it adds at its brightest. */
  color: 0xfff1d0,
  brightness: 1.5,
} as const;

/** Where a Vehicle's headlights shine from: the road under its nose, and which way the car points (unit vectors). */
export interface Headlight {
  origin: THREE.Vector3;
  forward: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
}

const uniforms = {
  headlightCount: { value: 0 },
  headlightOrigin: { value: Array.from({ length: HEADLIGHTS.most }, () => new THREE.Vector3()) },
  headlightForward: { value: Array.from({ length: HEADLIGHTS.most }, () => new THREE.Vector3()) },
  headlightRight: { value: Array.from({ length: HEADLIGHTS.most }, () => new THREE.Vector3()) },
  headlightUp: { value: Array.from({ length: HEADLIGHTS.most }, () => new THREE.Vector3()) },
  headlightColor: { value: new THREE.Color(HEADLIGHTS.color).multiplyScalar(HEADLIGHTS.brightness) },
};

/** Sets the headlights that are on now: of `lit`, those nearest `camera` light the City. */
export function setHeadlights(lit: Headlight[], camera: THREE.Vector3) {
  const nearest = lit.length <= HEADLIGHTS.most ? lit : [...lit].sort((a, b) => a.origin.distanceToSquared(camera) - b.origin.distanceToSquared(camera)).slice(0, HEADLIGHTS.most);
  nearest.forEach(({ origin, forward, right, up }, index) => {
    uniforms.headlightOrigin.value[index]!.copy(origin);
    uniforms.headlightForward.value[index]!.copy(forward);
    uniforms.headlightRight.value[index]!.copy(right);
    uniforms.headlightUp.value[index]!.copy(up);
  });
  uniforms.headlightCount.value = nearest.length;
}

/** Makes a lit material's `shader` take the headlights' light. */
export function addHeadlightsTo(shader: THREE.WebGLProgramParametersWithUniforms) {
  if (!shader.fragmentShader.includes('#include <lights_fragment_end>')) return;
  Object.assign(shader.uniforms, uniforms);
  const { most, length, near, far, low, high } = HEADLIGHTS;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHeadlightAt;').replace(
    '#include <project_vertex>',
    `#include <project_vertex>
    vec4 headlightAt = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      headlightAt = instanceMatrix * headlightAt;
    #endif
    vHeadlightAt = (modelMatrix * headlightAt).xyz;`,
  );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      varying vec3 vHeadlightAt;
      uniform int headlightCount;
      uniform vec3 headlightOrigin[${most}];
      uniform vec3 headlightForward[${most}];
      uniform vec3 headlightRight[${most}];
      uniform vec3 headlightUp[${most}];
      uniform vec3 headlightColor;`,
    )
    .replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      {
        float headlit = 0.0;
        for (int i = 0; i < ${most}; i++) {
          if (i >= headlightCount) break;
          vec3 fromNose = vHeadlightAt - headlightOrigin[i];
          float ahead = dot(fromNose, headlightForward[i]) / ${length.toFixed(1)};
          if (ahead <= 0.0 || ahead >= 1.0) continue;
          float halfWidth = 0.5 * mix(${near.toFixed(2)}, ${far.toFixed(2)}, ahead);
          float across = 1.0 - smoothstep(0.45, 1.0, abs(dot(fromNose, headlightRight[i])) / halfWidth);
          float along = min(1.0, ahead / 0.12) * pow(1.0 - ahead, 1.3);
          float height = dot(fromNose, headlightUp[i]);
          float upright = (1.0 - smoothstep(${low.toFixed(2)}, ${high.toFixed(2)}, height)) * smoothstep(-1.5, -0.5, height);
          headlit += along * across * upright;
        }
        // Light by where it falls, not by the surface's colour alone: a dark road shows it, a white wall does not blaze.
        reflectedLight.indirectDiffuse += headlightColor * min(headlit, 1.0) * (diffuseColor.rgb * 0.4 + 0.25);
      }`,
    );
}
