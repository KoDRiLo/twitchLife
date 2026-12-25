import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { printOn } from './outfit';
import { lightEverythingIndoors } from './scenery/indoorLight';

/** `material`'s shader as the renderer compiles it: three.js's own, with the changes the material makes to it. */
function shaderOf(material: THREE.MeshStandardMaterial) {
  const { uniforms, vertexShader, fragmentShader } = THREE.ShaderLib.standard;
  const shader = { uniforms: { ...uniforms }, vertexShader, fragmentShader } as unknown as THREE.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, undefined as unknown as THREE.WebGLRenderer);
  return shader;
}

describe('Cloth with a print on it', () => {
  it('is lit by the lamps indoors as plain cloth is, instead of being all but black there at night', () => {
    lightEverythingIndoors();
    const printed = new THREE.MeshStandardMaterial();
    printOn(printed, new THREE.Texture(), 0.5);

    const shader = shaderOf(printed);
    // The lamps are told to all the shaders at once, and each lights its material by them.
    for (const { fragmentShader } of [shader, shaderOf(new THREE.MeshStandardMaterial())]) {
      expect(fragmentShader).toContain('uniform SharedLights');
      expect(fragmentShader).toContain('diffuseColor.rgb * indoorRoomLamps[i]');
    }
    // And it keeps its print.
    expect(shader.uniforms.printScale).toEqual({ value: 2 });
    expect(shader.fragmentShader).toContain('texture2D(map, at.zy)');
  });
});
