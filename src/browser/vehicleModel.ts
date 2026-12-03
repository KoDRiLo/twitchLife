import * as THREE from 'three';
import { VEHICLE_SHAPE, type VehicleSnapshot } from '../game/game';
import { lerpAngle } from '../game/angles';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { childNamed } from './assets';

/** The ground under a parked car (its wheels' lowest point; the suspension is most of the way to its rest length). */
const GROUND =
  VEHICLE_SHAPE.wheelHubHeight - VEHICLE_SHAPE.suspensionRestLength * 0.8 - VEHICLE_SHAPE.wheelRadius;
/** The model's size at its own (toy) scale; its wheels stand on its base (y = 0). */
const MODEL_SIZE = { width: 1.3, length: 2.55 };
/**
 * Brings the model to the Vehicle's size: as long and as wide as its body. Height follows the length, so the wheels
 * stay round; they keep the model's own places and size, standing on the ground the simulation's wheels stand on.
 */
const LENGTHWISE = (VEHICLE_SHAPE.halfLength * 2) / MODEL_SIZE.length;
const MODEL_SCALE = new THREE.Vector3((VEHICLE_SHAPE.halfWidth * 2) / MODEL_SIZE.width, LENGTHWISE, LENGTHWISE);
const WHEELS = ['wheel-front-left', 'wheel-front-right', 'wheel-back-left', 'wheel-back-right'] as const;

/** The Vehicle: a low-poly sports car (CC0, see CREDITS.md) drawn from the simulation's Vehicle snapshots. */
export function createVehicleModel(gltf: GLTF) {
  const car = new THREE.Group();
  const body = gltf.scene.clone();
  body.scale.copy(MODEL_SCALE);
  body.rotation.y = Math.PI; // the model's nose points along +Z
  body.position.y = GROUND; // the model's base is where its wheels touch the ground
  body.traverse((node) => {
    if (node instanceof THREE.Mesh && node.material instanceof THREE.MeshStandardMaterial && node.material.map) {
      node.material.map.magFilter = THREE.NearestFilter; // crisp colour blocks
    }
  });
  car.add(body);

  const wheels = WHEELS.map((name) => {
    const wheel = childNamed(body, name, 'The Vehicle model');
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
