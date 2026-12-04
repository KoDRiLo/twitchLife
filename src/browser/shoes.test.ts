import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createShoe, type Last } from './shoes';

/**
 * The left foot's last as measured from the character (measureLast in the browser, rounded): straight in places along
 * the sides, where the measured envelope evens out, which is what once left zero-area slivers in the sole.
 */
const LEFT_FOOT: Last = {
  z: [
    -0.149591, -0.149151, -0.147833, -0.145645, -0.142601, -0.13872, -0.134025, -0.128546, -0.122316, -0.115374,
    -0.107762, -0.099527, -0.090721, -0.081397, -0.071613, -0.061429, -0.050909, -0.040116, -0.029118, -0.017982,
    -0.006777, 0.004428, 0.015564, 0.026563, 0.037355, 0.047876, 0.05806, 0.067844, 0.077167, 0.085974, 0.094208,
    0.10182, 0.108763, 0.114993, 0.120472, 0.125167, 0.129048, 0.132092, 0.134279, 0.135597, 0.136038,
  ],
  centre: [
    0.125146, 0.123298, 0.12145, 0.121133, 0.122665, 0.123617, 0.123038, 0.121931, 0.121849, 0.121109, 0.12062,
    0.120156, 0.120349, 0.121516, 0.122516, 0.123875, 0.125608, 0.127036, 0.129466, 0.131477, 0.133463, 0.134088,
    0.133032, 0.131999, 0.131103, 0.13124, 0.131376, 0.131376, 0.131376, 0.13184, 0.132305, 0.130137, 0.126653,
    0.121525, 0.119623, 0.117537, 0.115036, 0.111207, 0.103725, 0.098059, 0.093248,
  ],
  halfWidth: [
    0, 0.003364, 0.007208, 0.01211, 0.016656, 0.022944, 0.028449, 0.034305, 0.037896, 0.041616, 0.04385, 0.045714,
    0.04651, 0.047722, 0.048722, 0.050081, 0.051814, 0.053241, 0.054905, 0.056149, 0.057921, 0.059099, 0.06066,
    0.061693, 0.062861, 0.062998, 0.062878, 0.061804, 0.059962, 0.056997, 0.05344, 0.047258, 0.040698, 0.033148,
    0.027246, 0.021514, 0.015999, 0.010983, 0.005871, 0.002376, 0,
  ],
  height: [
    0.06249, 0.06537, 0.079067, 0.08661, 0.087141, 0.087141, 0.087141, 0.087141, 0.08726, 0.088778, 0.090295, 0.091695,
    0.091695, 0.091695, 0.091695, 0.091695, 0.091455, 0.090947, 0.089837, 0.088967, 0.087146, 0.085927, 0.080143,
    0.075578, 0.071014, 0.068468, 0.062989, 0.05751, 0.052283, 0.049697, 0.046316, 0.045228, 0.042309, 0.039505,
    0.036702, 0.036022, 0.036022, 0.036022, 0.036022, 0.036022, 0.036022,
  ],
  ground: -0.00951,
};

/** Every drawn triangle of `mesh` whose vertices carry a zero-length normal. */
function trianglesWithoutNormals(mesh: THREE.Mesh) {
  const { geometry } = mesh;
  const normal = geometry.getAttribute('normal');
  const index = geometry.getIndex();
  const count = index ? index.count : geometry.getAttribute('position').count;
  const vertex = (k: number) => (index ? index.getX(k) : k);
  const length = (v: number) => Math.hypot(normal.getX(v), normal.getY(v), normal.getZ(v));
  const broken: number[] = [];
  for (let k = 0; k < count; k += 3) {
    if ([k, k + 1, k + 2].some((corner) => !(length(vertex(corner)) > 0.5))) broken.push(k / 3);
  }
  return broken;
}

describe('Shoes', () => {
  it('give every triangle a real normal, so none can shade to NaN', () => {
    // A zero normal is normalised to NaN in the shader. Under 4x MSAA a sample can land on such a sliver as the foot
    // moves, and the bloom then spreads that one NaN pixel over the whole frame: a black frame.
    const material = new THREE.MeshStandardMaterial();
    const shoe = createShoe(LEFT_FOOT, { leather: material, stitching: material, sole: material, laces: material });
    const broken: string[] = [];
    shoe.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const triangles = trianglesWithoutNormals(object);
      if (triangles.length > 0) broken.push(`${object.geometry.type}: triangles ${triangles.join(', ')}`);
    });
    expect(broken).toEqual([]);
  });
});
