import * as THREE from 'three';
import { VEHICLE_MODEL_SCALE, type VehicleSnapshot, type VehicleType } from '../game/game';
import { lerpAngle } from '../game/angles';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { childNamed } from './assets';

/** The four road wheels every model has (some have a spare too, which stays put). */
const WHEELS = ['wheel-front-left', 'wheel-front-right', 'wheel-back-left', 'wheel-back-right'] as const;

/**
 * A Vehicle's lights, on a model that has them (materials named so): the headlights glow and throw their beam down the
 * road ahead, the tail lights glow red.
 */
const LIGHTS = {
  headlight: { glow: 0xfff4d6, intensity: 1.6 },
  taillight: { glow: 0xff1a10, intensity: 1.4 },
  /**
   * The beam, a faint one: it lights what stands ahead (a wall, a person) only a little, never past the glow's
   * threshold, which would blur a wall close ahead into a white blaze. How bright, how far it reaches (m), how wide (half
   * its angle), how soft its edge; it does not fade with distance, but at its reach.
   */
  beam: { color: 0xfff1d0, intensity: 2.5, distance: 30, angle: 0.45, penumbra: 0.5, decay: 0 },
  /** Where the beam comes from: over the middle of the car, this high (m); and how far ahead of the nose it aims (m). */
  height: 2.6,
  aim: 10,
  /**
   * The road the headlights light: a pool of light laid on the road ahead, from the nose this long (m), this wide at
   * the nose and at its far end (m), and how much light it adds at its brightest. It lights the road and nothing else,
   * so the road shows well ahead while a wall just in front stays as it is.
   */
  pool: { color: 0xfff1d0, length: 22, near: 2.6, far: 12, brightness: 1.1 },
} as const;

/**
 * The headlights' pool of light on the road, one for every Vehicle: a flat shape from the nose forward, widening, added
 * onto what is under it, brightest a few metres out and fading to nothing at its sides and far end.
 */
/** How much higher the pool's far end is than its near end (m). */
const LIFT = 0.15;

const roadPool = (() => {
  const { length, near, far, brightness, color } = LIGHTS.pool;
  const geometry = new THREE.PlaneGeometry(1, 1, 12, 32); // fine, so its light lies even on the widening shape
  const position = geometry.getAttribute('position');
  for (let index = 0; index < position.count; index += 1) {
    const ahead = position.getY(index) + 0.5; // 0 at the nose, 1 at the far end
    const width = near + (far - near) * ahead;
    // Raised a little more the further out, so a car's nose dipping as it brakes does not sink its far end into the road.
    position.setXYZ(index, position.getX(index) * width, LIFT * ahead, -ahead * length);
  }
  geometry.computeVertexNormals();
  // How bright across (u) and along (v): soft at the sides; rising from the nose, then fading out ahead.
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    const v = y / (size - 1);
    const along = Math.min(1, v / 0.12) * (1 - v) ** 1.3;
    for (let x = 0; x < size; x += 1) {
      const u = Math.abs(x / (size - 1) - 0.5) * 2;
      const across = 1 - THREE.MathUtils.smoothstep(u, 0.45, 1);
      const value = Math.round(255 * along * across);
      data.set([value, value, value, 255], (y * size + x) * 4);
    }
  }
  const map = new THREE.DataTexture(data, size, size);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const material = new THREE.MeshBasicMaterial({
    map,
    color: new THREE.Color(color).multiplyScalar(brightness),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  return { geometry, material };
})();

/**
 * A Vehicle: its low-poly model (CC0, see CREDITS.md) drawn from the simulation's snapshots of it. The model is brought
 * to the Vehicle's size (the simulation's sizes come from the same model) and stands where its chassis does.
 */
/** What a Vehicle's model follows: a parked one's snapshot, or one in Traffic. */
type Moving = Pick<VehicleSnapshot, 'position' | 'rotation' | 'steering' | 'wheelSpin'>;

export function createVehicleModel(gltf: GLTF, type: VehicleType) {
  const car = new THREE.Group();
  const body = gltf.scene.clone();
  body.scale.set(VEHICLE_MODEL_SCALE.x, VEHICLE_MODEL_SCALE.y, VEHICLE_MODEL_SCALE.z);
  body.rotation.y = Math.PI; // the model's nose points along +Z
  body.position.set(type.modelOrigin.x, type.modelOrigin.y, type.modelOrigin.z);
  body.traverse((node) => {
    if (node instanceof THREE.Mesh && node.material instanceof THREE.MeshStandardMaterial && node.material.map) {
      node.material.map.magFilter = THREE.NearestFilter; // crisp colour blocks
    }
  });
  car.add(body);

  // Its own copies of the lights' materials, so each Vehicle's lights go on and off by themselves.
  const glows: { material: THREE.MeshStandardMaterial; intensity: number }[] = [];
  body.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const own = (material: THREE.Material) => {
      const light = LIGHTS[material.name as 'headlight' | 'taillight'];
      if (!light || !(material instanceof THREE.MeshStandardMaterial)) return material;
      const copy = material.clone();
      copy.emissive.set(light.glow);
      copy.emissiveIntensity = 0;
      glows.push({ material: copy, intensity: light.intensity });
      return copy;
    };
    node.material = Array.isArray(node.material) ? node.material.map(own) : own(node.material);
  });
  const hasHeadlights = glows.some(({ material }) => material.name === 'headlight');
  // The headlights' beam, from over the car down onto the road ahead; dark until they are on.
  const beam = new THREE.SpotLight(LIGHTS.beam.color, 0, LIGHTS.beam.distance, LIGHTS.beam.angle, LIGHTS.beam.penumbra, LIGHTS.beam.decay);
  if (hasHeadlights) {
    const y = LIGHTS.height - type.rideHeight;
    beam.position.set(0, y, 0);
    beam.target.position.set(0, -type.rideHeight, -type.halfLength - LIGHTS.aim); // dipped: onto the road ahead
    car.add(beam, beam.target);
  }
  // The pool of light on the road ahead, just over it so it does not flicker into it; dark until they are on.
  const pool = new THREE.Mesh(roadPool.geometry, roadPool.material);
  pool.position.set(0, 0.03 - type.rideHeight, -type.halfLength);
  pool.visible = false;
  pool.renderOrder = 1;
  if (hasHeadlights) car.add(pool);
  let lightsOn = false;

  const wheels = WHEELS.map((name) => {
    const wheel = childNamed(body, name, `The ${type.kind} model`);
    wheel.rotation.order = 'YXZ'; // steer, then roll
    return { wheel, front: name.includes('front') };
  });

  const fromPosition = new THREE.Vector3();
  const toPosition = new THREE.Vector3();
  const from = new THREE.Quaternion();
  const to = new THREE.Quaternion();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  return {
    object: car,
    /** Its length, nose to tail (m). */
    length: type.halfLength * 2,
    /** Turns its lights on or off (a model without them stays as it is). */
    setLights(on: boolean) {
      if (on === lightsOn) return;
      lightsOn = on;
      for (const { material, intensity } of glows) material.emissiveIntensity = on ? intensity : 0;
      beam.intensity = on && hasHeadlights ? LIGHTS.beam.intensity : 0;
      pool.visible = on && hasHeadlights;
    },
    update(previous: Moving, current: Moving, alpha: number) {
      car.position.lerpVectors(fromPosition.copy(previous.position), toPosition.copy(current.position), alpha);
      from.set(previous.rotation.x, previous.rotation.y, previous.rotation.z, previous.rotation.w);
      to.set(current.rotation.x, current.rotation.y, current.rotation.z, current.rotation.w);
      car.quaternion.slerpQuaternions(from, to, alpha);
      if (pool.visible) {
        // Level across, as the road is: a car leaning in a turn would tip one side of the pool into the road.
        right.set(1, 0, 0).applyQuaternion(car.quaternion);
        up.set(0, 1, 0).applyQuaternion(car.quaternion);
        pool.rotation.z = -Math.atan2(right.y, up.y);
      }
      const steering = previous.steering + (current.steering - previous.steering) * alpha;
      const spin = lerpAngle(previous.wheelSpin, current.wheelSpin, alpha);
      for (const { wheel, front } of wheels) {
        wheel.rotation.y = front ? steering : 0;
        wheel.rotation.x = -spin; // the model is turned around, so it rolls the other way about its own axis
      }
    },
  };
}
