import * as THREE from 'three';

/**
 * Helpers for building things onto a skinned character in its bind pose (the pose its mesh was modelled in), in the
 * mesh's own space.
 */

/** The bone that moves vertex `i` of `mesh` the most. */
export function strongestBone(mesh: THREE.SkinnedMesh, i: number) {
  const skinIndex = mesh.geometry.getAttribute('skinIndex');
  const skinWeight = mesh.geometry.getAttribute('skinWeight');
  let strongest = 0;
  for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, strongest)) strongest = k;
  return mesh.skeleton.bones[skinIndex.getComponent(i, strongest)]!;
}

/** Where `bone` is in the bind pose, in `mesh`'s space. */
export function bonePosition(mesh: THREE.SkinnedMesh, bone: THREE.Bone) {
  const inverse = mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(bone)]!;
  return new THREE.Vector3().setFromMatrixPosition(mesh.bindMatrixInverse.clone().multiply(inverse.clone().invert()));
}

/** Gives `bone` to hold `object`, which was placed in `mesh`'s space as it is in the bind pose: it then moves with the bone. */
export function holdInBindPose(object: THREE.Object3D, mesh: THREE.SkinnedMesh, bone: THREE.Bone) {
  object.updateMatrix();
  const inverse = mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(bone)]!;
  inverse
    .clone()
    .multiply(mesh.bindMatrix)
    .multiply(object.matrix)
    .decompose(object.position, object.quaternion, object.scale);
  bone.add(object);
}
