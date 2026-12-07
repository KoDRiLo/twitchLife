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
   * The beam: how bright, how far it reaches (m), how wide (half its angle), how soft its edge, and how fast it fades
   * with distance (1: slower than real light, so the road is lit well ahead).
   */
  beam: { color: 0xfff1d0, intensity: 120, distance: 40, angle: 0.5, penumbra: 0.4, decay: 1 },
  /**
   * Where the beam comes from: over the nose, this high above the ground (m), higher than the headlights themselves:
   * from their own height it would only graze the road and light it a few metres out. And how far ahead of the nose
   * its middle meets the road (m): dipped, onto the road.
   */
  height: 2.6,
  aim: 13,
} as const;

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
  // The headlights' beam, from over the nose down onto the road ahead; dark until they are on.
  const beam = new THREE.SpotLight(LIGHTS.beam.color, 0, LIGHTS.beam.distance, LIGHTS.beam.angle, LIGHTS.beam.penumbra, LIGHTS.beam.decay);
  if (hasHeadlights) {
    const y = LIGHTS.height - type.rideHeight;
    beam.position.set(0, y, -type.halfLength);
    beam.target.position.set(0, -type.rideHeight, -type.halfLength - LIGHTS.aim); // dipped: onto the road ahead
    car.add(beam, beam.target);
  }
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
    },
    update(previous: Moving, current: Moving, alpha: number) {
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
