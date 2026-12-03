import * as THREE from 'three';
import { VEHICLE_SHAPE, type VehicleSnapshot } from '../game/game';
import { lerpAngle } from '../game/angles';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** Where the wheels sit under a parked car: the suspension is most of the way to its rest length. */
const WHEEL_CENTRE_HEIGHT = VEHICLE_SHAPE.wheelHubHeight - VEHICLE_SHAPE.suspensionRestLength * 0.8;
/** The model is made at toy scale: this brings it to the Vehicle's size. */
const MODEL_SCALE = 1.5;
/** Height of the model's wheel centres above its base, at its own scale. */
const MODEL_WHEEL_CENTRE = 0.3;
const WHEELS = ['wheel-front-left', 'wheel-front-right', 'wheel-back-left', 'wheel-back-right'] as const;

/** The Vehicle: a low-poly sports car (CC0, see CREDITS.md) drawn from the simulation's Vehicle snapshots. */
export function createVehicleModel(gltf: GLTF) {
  const car = new THREE.Group();
  const body = gltf.scene.clone();
  body.scale.setScalar(MODEL_SCALE);
  body.rotation.y = Math.PI; // the model's nose points along +Z
  body.position.y = WHEEL_CENTRE_HEIGHT - MODEL_WHEEL_CENTRE * MODEL_SCALE; // wheels where the simulation has them
  body.traverse((node) => {
    if (node instanceof THREE.Mesh && node.material instanceof THREE.MeshStandardMaterial && node.material.map) {
      node.material.map.magFilter = THREE.NearestFilter; // crisp colour blocks
    }
  });
  car.add(body);

  const wheels = WHEELS.map((name) => {
    const wheel = body.getObjectByName(name);
    if (!wheel) throw new Error(`The car model has no "${name}"`);
    wheel.rotation.order = 'YXZ'; // steer, then roll
    return { wheel, front: name.includes('front') };
  });

  const fromPosition = new THREE.Vector3();
  const toPosition = new THREE.Vector3();
  const from = new THREE.Quaternion();
  const to = new THREE.Quaternion();
  return {
    object: car,
    update(previous: VehicleSnapshot, current: VehicleSnapshot, alpha: number) {
      car.position.lerpVectors(fromPosition.copy(previous.position), toPosition.copy(current.position), alpha);
      from.set(previous.rotation.x, previous.rotation.y, previous.rotation.z, previous.rotation.w);
      to.set(current.rotation.x, current.rotation.y, current.rotation.z, current.rotation.w);
      car.quaternion.slerpQuaternions(from, to, alpha);
      const steering = previous.steering + (current.steering - previous.steering) * alpha;
      const spin = lerpAngle(previous.wheelSpin, current.wheelSpin, alpha);
      for (const { wheel, front } of wheels) {
        wheel.rotation.y = front ? steering : 0;
        wheel.rotation.x = -spin; // the model is turned around, so it rolls the other way about its own axis
      }
    },
  };
}
