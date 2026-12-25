import * as THREE from 'three';

/** How many of the scene's meshes are sent to the graphics card in one go, before the page may draw the loading's progress. */
const AT_ONCE = 150;

/** Lets the page do what waits (draw, answer), and goes on. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve));

/**
 * Readies all that `scene` may ever show, seen now or not, before play: the shaders of all its materials are built, and
 * its shapes and pictures sent to the graphics card. Left to be done as each first comes into sight, every one of them
 * holds a frame up, a new shader for five frames and more, just as the Player speeds into a new part of the City.
 *
 * `samples` are what is not in the scene yet and may come (a police car, one of the SWAT): one of each. They are only
 * there while it lasts; whoever calls keeps them, for a shader is thrown away with the last thing drawn with it.
 * `target` is where the scene will be drawn, as shaders are built for it. `onProgress` gets 0..1.
 */
export async function warmUp(
  webgl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  target: THREE.WebGLRenderTarget,
  samples: readonly THREE.Object3D[],
  onProgress: (fraction: number) => void,
) {
  scene.add(...samples);
  webgl.setRenderTarget(target);
  // The card builds them side by side, while the page goes on.
  const built = webgl.compileAsync(scene, camera);
  webgl.setRenderTarget(null);
  await built;
  onProgress(0.5);

  // Everything is drawn once, wherever it is: some of it at a time, all else left out by its layers. The lights stay as
  // they are, for the shaders are built for as many as shine.
  const shown: { object: THREE.Object3D; visible: boolean; culled: boolean; layers: number }[] = [];
  const drawn: THREE.Object3D[] = [];
  scene.traverse((object) => {
    if (object instanceof THREE.Light) return;
    shown.push({ object, visible: object.visible, culled: object.frustumCulled, layers: object.layers.mask });
    object.visible = true;
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points || object instanceof THREE.Sprite)) return;
    object.frustumCulled = false;
    object.layers.mask = 0;
    drawn.push(object);
  });
  for (let first = 0; first < drawn.length; first += AT_ONCE) {
    const now = drawn.slice(first, first + AT_ONCE);
    for (const object of now) object.layers.mask = camera.layers.mask;
    webgl.setRenderTarget(target);
    webgl.render(scene, camera);
    webgl.setRenderTarget(null);
    for (const object of now) object.layers.mask = 0;
    onProgress(0.5 + (0.5 * Math.min(drawn.length, first + AT_ONCE)) / drawn.length);
    await breathe();
  }
  for (const { object, visible, culled, layers } of shown) {
    object.visible = visible;
    object.frustumCulled = culled;
    object.layers.mask = layers;
  }
  scene.remove(...samples);
}
