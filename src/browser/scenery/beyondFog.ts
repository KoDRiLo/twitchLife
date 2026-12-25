import * as THREE from 'three';

/** How far beyond the end of the fog (m) something is still drawn: the camera goes this far, and more, between two looks. */
const MARGIN = 25;
/** How far the camera goes (m) before it is looked again what lies beyond the fog. */
const LOOK_EVERY = 10;
/**
 * What stands higher than this (m) is drawn however far: a tower or a pylon shows in the fog's own colour against the
 * sky, while the sky low over the horizon is of that colour too.
 */
const LOW = 14;
/**
 * And whatever is small is drawn only so many times its own size (its radius) off: further, it is some three pixels on
 * the screen, and costs as much to draw as something big.
 */
const TIMES_ITS_SIZE = 260;

interface Hidden {
  mesh: THREE.Object3D;
  /** The layers it is on while drawn. */
  layers: number;
  centre: THREE.Vector3;
  /** From how far off its middle it is drawn (m). */
  within: number;
}

/**
 * Leaves out of the picture whatever low of `scenery` (which never moves) lies beyond the fog, `fogFar` m off, where it
 * could not be told from the fog itself, and whatever is too small to be made out from where the camera is: the City is far bigger than what is seen of it at once. Done by the meshes'
 * layers, so that whoever shows and hides them for reasons of their own (`visible`) is not in its way.
 */
export function createBeyondFog(scenery: readonly THREE.Object3D[], fogFar: number) {
  const low: Hidden[] = [];
  const box = new THREE.Box3();
  for (const object of scenery) {
    object.updateMatrixWorld(true);
    object.traverse((mesh) => {
      if (!(mesh instanceof THREE.Mesh)) return;
      const materials: THREE.Material[] = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      if (materials.some((material) => 'fog' in material && material.fog === false)) return;
      if (mesh instanceof THREE.InstancedMesh) {
        if (mesh.count === 0) return;
        mesh.computeBoundingBox();
        box.copy(mesh.boundingBox!);
      } else {
        const geometry: THREE.BufferGeometry = mesh.geometry;
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        box.copy(geometry.boundingBox!);
      }
      box.applyMatrix4(mesh.matrixWorld);
      if (box.isEmpty()) return;
      const { center, radius } = box.getBoundingSphere(new THREE.Sphere());
      const beyond = box.max.y > LOW ? Infinity : fogFar + MARGIN + radius;
      const within = Math.min(beyond, radius * TIMES_ITS_SIZE);
      if (within < Infinity) low.push({ mesh, layers: mesh.layers.mask, centre: center, within });
    });
  }
  const lookedFrom = new THREE.Vector3(Infinity, 0, 0);
  return {
    update(camera: THREE.Vector3) {
      if (lookedFrom.distanceTo(camera) < LOOK_EVERY) return;
      lookedFrom.copy(camera);
      for (const { mesh, layers, centre, within } of low) {
        mesh.layers.mask = centre.distanceTo(camera) > within ? 0 : layers;
      }
    },
  };
}
