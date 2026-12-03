import * as THREE from 'three';
import { VEHICLE_SHAPE, type VehicleSnapshot } from '../game/game';
import { lerpAngle } from '../game/angles';
import { PALETTE } from './scenery/palette';
import { glowMaterial } from './scenery/helpers';

/** Where the wheels sit under a parked car: the suspension is most of the way to its rest length. */
const WHEEL_CENTRE_HEIGHT = VEHICLE_SHAPE.wheelHubHeight - VEHICLE_SHAPE.suspensionRestLength * 0.8;
const WHEEL_WIDTH = 0.28;

/** Placeholder car: a low two-tone sports car with glowing lights, drawn from the simulation's Vehicle snapshots. */
export function createVehicleModel() {
  const { halfWidth: w, halfHeight: h, halfLength: l, wheelRadius } = VEHICLE_SHAPE;
  const car = new THREE.Group();

  const paint = new THREE.MeshStandardMaterial({ color: PALETTE.car.body, metalness: 0.4, roughness: 0.35 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w * 2, h * 1.3, l * 2), paint);
  body.position.y = -h * 0.35;
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(w * 1.7, h * 1.1, l * 0.95),
    new THREE.MeshStandardMaterial({ color: PALETTE.car.cabin, metalness: 0.8, roughness: 0.1 }),
  );
  cabin.position.set(0, h * 0.85, l * 0.12);
  car.add(body, cabin);

  const lights = (color: string, z: number, intensity: number) => {
    for (const side of [-1, 1]) {
      const light = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.05), glowMaterial(color, intensity));
      light.position.set(side * (w - 0.3), -h * 0.05, z);
      car.add(light);
    }
  };
  lights(PALETTE.car.headlight, -l - 0.01, 3);
  lights(PALETTE.car.taillight, l + 0.01, 2.5);

  const tyre = new THREE.CylinderGeometry(wheelRadius, wheelRadius, WHEEL_WIDTH, 16).rotateZ(Math.PI / 2);
  const rim = new THREE.BoxGeometry(WHEEL_WIDTH + 0.02, wheelRadius * 1.1, 0.12);
  const tyreMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.car.tyre, roughness: 0.9, flatShading: true });
  const rimMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.car.rim, metalness: 0.9, roughness: 0.3 });
  const wheels = VEHICLE_SHAPE.wheels.map((hub) => {
    const steer = new THREE.Group(); // turns with the steering
    steer.position.set(hub.x, WHEEL_CENTRE_HEIGHT, hub.z);
    const spin = new THREE.Group(); // rolls
    spin.add(new THREE.Mesh(tyre, tyreMaterial), new THREE.Mesh(rim, rimMaterial));
    steer.add(spin);
    car.add(steer);
    return { steer, spin, front: hub.z < 0 };
  });

  const from = new THREE.Quaternion();
  const to = new THREE.Quaternion();
  return {
    object: car,
    update(previous: VehicleSnapshot, current: VehicleSnapshot, alpha: number) {
      car.position.set(
        previous.position.x + (current.position.x - previous.position.x) * alpha,
        previous.position.y + (current.position.y - previous.position.y) * alpha,
        previous.position.z + (current.position.z - previous.position.z) * alpha,
      );
      from.set(previous.rotation.x, previous.rotation.y, previous.rotation.z, previous.rotation.w);
      to.set(current.rotation.x, current.rotation.y, current.rotation.z, current.rotation.w);
      car.quaternion.slerpQuaternions(from, to, alpha);
      const steering = previous.steering + (current.steering - previous.steering) * alpha;
      const spin = lerpAngle(previous.wheelSpin, current.wheelSpin, alpha);
      for (const wheel of wheels) {
        wheel.steer.rotation.y = wheel.front ? steering : 0;
        wheel.spin.rotation.x = spin;
      }
    },
  };
}
