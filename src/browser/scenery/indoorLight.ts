import * as THREE from 'three';
import { addHeadlightsTo } from '../headlights';

/**
 * How much of the light outside reaches in: the sun's (or the moon's) straight in, and the sky's all round. Nothing
 * casts shadows, so without this the rooms would be as bright as the walls out in the sun.
 */
export const INDOORS = { direct: 0.15, sky: 0.5 };

/** The most rooms the City's buildings may have, all told (the shader keeps them in arrays this long). */
const MAX_ROOMS = 24;

/** A room indoors: a world box, and how its lamps light what is in it (colour times brightness, as of now). */
interface Room {
  min: THREE.Vector3;
  max: THREE.Vector3;
  colour: THREE.Color;
  lamps: { value: number };
}

const rooms: Room[] = [];
const seen = new WeakSet<object>();
const uniforms = {
  indoorRoomCount: { value: 0 },
  indoorRoomMin: { value: Array.from({ length: MAX_ROOMS }, () => new THREE.Vector3()) },
  indoorRoomMax: { value: Array.from({ length: MAX_ROOMS }, () => new THREE.Vector3()) },
  indoorRoomLamps: { value: Array.from({ length: MAX_ROOMS }, () => new THREE.Color()) },
};

/**
 * Adds a building's `boxes` (its rooms, world boxes) to those lit by lamps of `colour`, as bright as `lamps` holds:
 * whatever comes into them (a Vehicle, a person) is lit by those lamps, and the light from outside reaches it only as
 * it does the walls. A building gives them for each of its materials, under the same `building`; they are added once.
 */
export function addIndoorRooms(building: object, boxes: { min: THREE.Vector3; max: THREE.Vector3 }[], colour: THREE.Color, lamps: { value: number }) {
  if (seen.has(building)) return;
  seen.add(building);
  for (const { min, max } of boxes) {
    if (rooms.length === MAX_ROOMS) throw new Error(`More than ${MAX_ROOMS} rooms indoors: raise MAX_ROOMS.`);
    const index = rooms.length;
    rooms.push({ min, max, colour, lamps });
    uniforms.indoorRoomMin.value[index]!.copy(min);
    uniforms.indoorRoomMax.value[index]!.copy(max);
  }
  uniforms.indoorRoomCount.value = rooms.length;
  updateIndoorLamps();
}

/** Brings the lamps indoors to how bright their buildings' lamps are now (after the City's lights change). */
export function updateIndoorLamps() {
  rooms.forEach(({ colour, lamps }, index) => uniforms.indoorRoomLamps.value[index]!.copy(colour).multiplyScalar(lamps.value));
}

/**
 * Every lit material not made for a building's inside (a Vehicle's, a person's, a prop's) is lit as the walls are when
 * it is indoors: a little of the light from outside, and the room's lamps. Set once, for every material that has no
 * shader changes of its own.
 */
export function lightEverythingIndoors() {
  THREE.Material.prototype.onBeforeCompile = function (this: THREE.Material, shader) {
    // Not glass: a pane sits in the middle of its wall, just where a room ends, and would be in and out speckled.
    if (this.transparent || !shader.fragmentShader.includes('#include <lights_fragment_end>')) return;
    addHeadlightsTo(shader); // and the headlights' light, after the room's
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vIndoorLightAt;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvIndoorLightAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vIndoorLightAt;
        uniform int indoorRoomCount;
        uniform vec3 indoorRoomMin[${MAX_ROOMS}];
        uniform vec3 indoorRoomMax[${MAX_ROOMS}];
        uniform vec3 indoorRoomLamps[${MAX_ROOMS}];`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        for (int i = 0; i < ${MAX_ROOMS}; i++) {
          if (i >= indoorRoomCount) break;
          if (all(greaterThan(vIndoorLightAt, indoorRoomMin[i])) && all(lessThan(vIndoorLightAt, indoorRoomMax[i]))) {
            reflectedLight.directDiffuse *= ${INDOORS.direct.toFixed(2)};
            reflectedLight.directSpecular *= ${INDOORS.direct.toFixed(2)};
            reflectedLight.indirectDiffuse *= ${INDOORS.sky.toFixed(2)};
            reflectedLight.indirectSpecular *= ${INDOORS.sky.toFixed(2)};
            reflectedLight.indirectDiffuse += diffuseColor.rgb * indoorRoomLamps[i];
            break;
          }
        }`,
      );
  };
  // Glass gets a program of its own, without the change (the change is the same code for every other material).
  THREE.Material.prototype.customProgramCacheKey = function (this: THREE.Material) {
    return this.onBeforeCompile.toString() + (this.transparent ? ':clear' : '');
  };
}
