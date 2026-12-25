import * as THREE from 'three';

/** The most rooms the City's buildings may have, all told, and the most headlights lighting the City at once. */
export const MAX_ROOMS = 24;
export const MAX_HEADLIGHTS = 8;

/**
 * What every lit material is told alike: the rooms indoors with their lamps, and the headlights that are on. It is laid
 * in one buffer on the graphics card, once a frame, which all the shaders read: told to each material by itself, as
 * uniforms are, it took a third of the time a frame has.
 */
const FIELDS = {
  indoorRoomMin: MAX_ROOMS,
  indoorRoomMax: MAX_ROOMS,
  indoorRoomLamps: MAX_ROOMS,
  headlightOrigin: MAX_HEADLIGHTS,
  headlightForward: MAX_HEADLIGHTS,
  headlightRight: MAX_HEADLIGHTS,
  headlightUp: MAX_HEADLIGHTS,
} as const;
type Field = keyof typeof FIELDS;

/** Every value takes four floats, as the shaders lay it out (std140); after them, how many rooms and headlights there are. */
const offsets = {} as Record<Field, number>;
let length = 0;
for (const field of Object.keys(FIELDS) as Field[]) {
  offsets[field] = length;
  length += FIELDS[field] * 4;
}
const counts = length;
const data = new Float32Array(length + 4);

/** Sets the `index`th value of `field`. */
export function setShared(field: Field, index: number, x: number, y: number, z: number) {
  const at = offsets[field] + index * 4;
  data[at] = x;
  data[at + 1] = y;
  data[at + 2] = z;
}

export function setRoomCount(count: number) {
  data[counts] = count;
}

export function setHeadlightCount(count: number) {
  data[counts + 1] = count;
}

/** The shaders' declaration of it all, for a fragment shader: the values are vec4s, their xyz used. */
export const SHARED_LIGHTS_GLSL = `
layout(std140) uniform SharedLights {
${Object.entries(FIELDS)
  .map(([field, count]) => `  vec4 ${field}[${count}];`)
  .join('\n')}
  vec4 sharedCounts;
};
#define indoorRoomCount int(sharedCounts.x)
#define headlightCount int(sharedCounts.y)`;

/** The buffer on `webgl`'s card; its function lays the lights as they are now in it, to be called before each frame is drawn. */
export function createSharedLights(webgl: THREE.WebGLRenderer) {
  const gl = webgl.getContext() as WebGL2RenderingContext;
  let buffer: WebGLBuffer | null = null;
  // Lost with the context: made anew once it is back. (Asking the card whether it still has it would wait for all it is at.)
  webgl.domElement.addEventListener('webglcontextrestored', () => (buffer = null));
  return () => {
    if (!buffer) {
      buffer = gl.createBuffer();
      gl.bindBuffer(gl.UNIFORM_BUFFER, buffer);
      gl.bufferData(gl.UNIFORM_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    }
    gl.bindBuffer(gl.UNIFORM_BUFFER, buffer);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, data);
    // Where a shader's block is unless it is told otherwise.
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, buffer);
  };
}
