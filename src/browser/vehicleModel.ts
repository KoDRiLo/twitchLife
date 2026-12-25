import * as THREE from 'three';
import { VEHICLE_MODEL_SCALE, type VehicleCondition, type VehicleSnapshot, type VehicleType } from '../game/game';
import { lerpAngle } from '../game/angles';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { childNamed } from './assets';
import type { Headlight } from './headlights';
import { isPlain, joinedGeometry, JoinedMaterial, type Part } from './joined';
import { PALETTE } from './scenery/palette';

/** The four road wheels every model has (some have a spare too, which stays put). */
const WHEELS = ['wheel-front-left', 'wheel-front-right', 'wheel-back-left', 'wheel-back-right'] as const;

/**
 * A Vehicle's lights, on a model that has them (materials named so): the headlights glow and light the road ahead (see
 * headlights.ts), the tail lights glow red.
 */
const LIGHTS = {
  headlight: { glow: 0xfff4d6, intensity: 1.6 },
  taillight: { glow: 0xff1a10, intensity: 1.4 },
} as const;

/**
 * A Vehicle's Beacons, on a model that has them (materials beacon-red, beacon-blue): while they are on, they flash in
 * turn, each twice quickly, red then blue, every `period` seconds; bright enough to bloom.
 */
const BEACONS = {
  'beacon-red': { glow: 0xff0505, half: 0 },
  'beacon-blue': { glow: 0x1a3cff, half: 1 },
} as const;
const BEACON_PERIOD = 0.7;
const BEACON_INTENSITY = 3;

/**
 * A Vehicle burning chars all over, in `seconds`, to a Wreck's sooty black (`colour`, dull), its tyres burning flat: it
 * comes to sit `sag` (m) lower. A Wreck's lights and Beacons are out for good.
 */
const CHAR = { seconds: 5, colour: new THREE.Color(PALETTE.vehicleFire.charred), roughness: 1, sag: 0.12 };

/** Seen from further off than this (m), a Vehicle is drawn in one piece, its wheels not turning. */
const ONE_PIECE_FROM = 85;
/** What moves or shows by itself in a Vehicle's model, by name: all the rest of it is its body. */
const MOVING_PARTS: ReadonlySet<string> = new Set([...WHEELS, 'driver', 'turret']);
const IN_ONE_PIECE = 'in-one-piece';
/** What draws all the Vehicles' plain parts. */
const JOINED = new JoinedMaterial();

const joinedModels = new WeakMap<THREE.Object3D, THREE.Object3D>();

/**
 * The Vehicle's model `scene` with its plain parts joined (see joined.ts): one mesh for its body and one for each part
 * that moves, its lights, its Beacons and its glass by themselves; and one more, IN_ONE_PIECE, of its body, its wheels
 * and its lamps (out) together, to be seen from afar. Made once for each model: its copies share its geometries.
 */
function joinedModel(scene: THREE.Object3D): THREE.Object3D {
  const known = joinedModels.get(scene);
  if (known) return known;
  scene.updateMatrixWorld(true);
  const toScene = scene.matrixWorld.clone().invert();
  const joined = new THREE.Group();
  const wheels: ReadonlySet<string> = new Set(WHEELS);
  const whole: Part[] = [];
  const parts = new Map<THREE.Object3D, { into: THREE.Object3D; plain: Part[] }>();
  scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    let part: THREE.Object3D = node;
    while (part !== scene && !MOVING_PARTS.has(part.name)) part = part.parent!;
    const inScene = toScene.clone().multiply(node.matrixWorld);
    let its = parts.get(part);
    if (!its) {
      its = { into: joined, plain: [] };
      if (part !== scene) {
        its.into = new THREE.Group();
        its.into.name = part.name;
        toScene.clone().multiply(part.matrixWorld).decompose(its.into.position, its.into.quaternion, its.into.scale);
        joined.add(its.into);
      }
      parts.set(part, its);
    }
    const inPart = part === scene ? inScene : part.matrixWorld.clone().invert().multiply(node.matrixWorld);
    const { geometry, material } = node as { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] };
    const lamp = !Array.isArray(material) && (material.name in LIGHTS || material.name in BEACONS);
    if (isPlain(material) && (part === scene || wheels.has(part.name))) whole.push({ geometry, matrix: inScene, material });
    if (isPlain(material) && !lamp) its.plain.push({ geometry, matrix: inPart, material });
    else {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = node.name;
      inPart.decompose(mesh.position, mesh.quaternion, mesh.scale);
      its.into.add(mesh);
    }
  });
  for (const { into, plain } of parts.values()) if (plain.length > 0) into.add(new THREE.Mesh(joinedGeometry(plain), JOINED));
  const onePiece = new THREE.Mesh(joinedGeometry(whole), JOINED);
  onePiece.name = IN_ONE_PIECE;
  onePiece.visible = false;
  joined.add(onePiece);
  joinedModels.set(scene, joined);
  return joined;
}

/** Whether a Beacon lighting in half `half` (0 or 1) of the flashing is lit `seconds` in: twice in its half. */
function beaconLit(half: 0 | 1, seconds: number) {
  const phase = ((seconds / BEACON_PERIOD) % 1) * 2 - half;
  return phase >= 0 && phase < 1 && phase % 0.5 < 0.32;
}

/** What a Vehicle's model follows: a parked one's snapshot, or one in Traffic. */
type Moving = Pick<VehicleSnapshot, 'position' | 'rotation' | 'steering' | 'wheelSpin'>;

/**
 * A Vehicle: its low-poly model (CC0, see CREDITS.md) drawn from the simulation's snapshots of it. The model is brought
 * to the Vehicle's size (the simulation's sizes come from the same model) and stands where its chassis does.
 */
export function createVehicleModel(gltf: GLTF, type: VehicleType) {
  const car = new THREE.Group();
  const body = joinedModel(gltf.scene).clone();
  body.scale.set(VEHICLE_MODEL_SCALE.x, VEHICLE_MODEL_SCALE.y, VEHICLE_MODEL_SCALE.z);
  body.rotation.y = Math.PI; // the model's nose points along +Z
  body.position.set(type.modelOrigin.x, type.modelOrigin.y, type.modelOrigin.z);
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

  // Its own copies of the Beacons' materials too, dark until they flash.
  const beacons: { material: THREE.MeshStandardMaterial; half: 0 | 1 }[] = [];
  body.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const own = (material: THREE.Material) => {
      const beacon = BEACONS[material.name as keyof typeof BEACONS];
      if (!beacon || !(material instanceof THREE.MeshStandardMaterial)) return material;
      const copy = material.clone();
      copy.emissive.set(beacon.glow);
      copy.emissiveIntensity = 0;
      beacons.push({ material: copy, half: beacon.half });
      return copy;
    };
    node.material = Array.isArray(node.material) ? node.material.map(own) : own(node.material);
  });
  let lightsOn = false;
  /** How far it has charred (0–1), and whether it is a Wreck. */
  let char = 0;
  let wrecked = false;
  /** Its meshes' materials as they were before it charred, to put back when it is whole again; its own charring copies. */
  let unburnt: { mesh: THREE.Mesh; was: THREE.Material | THREE.Material[] }[] | undefined;
  let charring: { material: THREE.MeshStandardMaterial; colour: THREE.Color; roughness: number; made: boolean }[] = [];
  /** Its own copies of all its materials, to char (those of its lights and Beacons are its own already). */
  const startCharring = () => {
    unburnt = [];
    const own = new Set<THREE.Material>([...glows.map(({ material }) => material), ...beacons.map(({ material }) => material)]);
    const copies = new Map<THREE.Material, THREE.Material>();
    car.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      unburnt!.push({ mesh: node, was: node.material });
      const copy = (material: THREE.Material) => {
        if (!(material instanceof THREE.MeshStandardMaterial)) return material;
        let made = copies.get(material);
        if (!made) {
          const charrable = own.has(material) ? material : material.clone();
          charring.push({ material: charrable, colour: material.color.clone(), roughness: material.roughness, made: charrable !== material });
          copies.set(material, charrable);
          made = charrable;
        }
        return made;
      };
      node.material = Array.isArray(node.material) ? node.material.map(copy) : copy(node.material);
    });
  };
  const charTo = (amount: number) => {
    if (amount === char) return;
    char = amount;
    for (const { material, colour, roughness } of charring) {
      material.color.copy(colour).lerp(CHAR.colour, char);
      material.roughness = roughness + (CHAR.roughness - roughness) * char;
    }
    body.position.y = type.modelOrigin.y - CHAR.sag * char;
  };
  /** Whole again (a Vehicle Respawned): its own materials back, as they were. */
  const unchar = () => {
    charTo(0);
    for (const { mesh, was } of unburnt ?? []) mesh.material = was;
    for (const { material, made } of charring) if (made) material.dispose();
    unburnt = undefined;
    charring = [];
  };

  // A Tank's turret turns on its own: taken out of the body, which is scaled more along than across (turned in it, the
  // turret would stretch as it turned), its meshes scaled to metres themselves, about its ring's middle.
  const turretNode = body.getObjectByName('turret');
  let turret: THREE.Object3D | undefined;
  if (turretNode) {
    car.updateMatrixWorld(true);
    turret = new THREE.Group();
    turret.position.copy(turretNode.getWorldPosition(new THREE.Vector3()));
    turret.rotation.y = Math.PI; // its front, like the body's, points along +Z
    const toTurret = new THREE.Matrix4().makeTranslation(turretNode.matrixWorld.elements[12], turretNode.matrixWorld.elements[13], turretNode.matrixWorld.elements[14]);
    const unturned = new THREE.Matrix4().makeRotationY(Math.PI);
    const fromCar = toTurret.multiply(unturned).invert();
    turretNode.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const mesh = new THREE.Mesh(node.geometry.clone().applyMatrix4(fromCar.clone().multiply(node.matrixWorld)), node.material);
      turret!.add(mesh);
    });
    turretNode.removeFromParent();
    car.add(turret);
  }

  const wheels = WHEELS.map((name) => {
    const wheel = childNamed(body, name, `The ${type.kind} model`);
    wheel.rotation.order = 'YXZ'; // steer, then roll
    return { wheel, front: name.includes('front') };
  });

  // An open Vehicle's driver (the kart's, the racing car's): the Player themselves is hidden while they drive.
  const driver = body.getObjectByName('driver');
  if (driver) driver.visible = false;

  // From afar it is drawn in one piece, in place of its body, its wheels and its lamps that are out.
  const onePiece = childNamed(body, IN_ONE_PIECE, `The ${type.kind} model`);
  const bodyMeshes = body.children.filter((child): child is THREE.Mesh => child instanceof THREE.Mesh && child !== onePiece);
  const inPieces = bodyMeshes.filter(({ material }) => material === JOINED);
  const lamps = bodyMeshes.flatMap((mesh) => {
    const lamp = [...glows, ...beacons].find(({ material }) => material === mesh.material);
    return lamp ? [{ mesh, material: lamp.material }] : [];
  });
  let far = false;
  const showLamps = () => {
    for (const { mesh, material } of lamps) mesh.visible = !far || material.emissiveIntensity > 0;
  };

  const fromPosition = new THREE.Vector3();
  const toPosition = new THREE.Vector3();
  const from = new THREE.Quaternion();
  const to = new THREE.Quaternion();
  return {
    object: car,
    /** Its length, nose to tail (m). */
    length: type.halfLength * 2,
    /** Where its headlights shine from into `into`, if they are on; false if not. */
    headlight(into: Headlight) {
      if (!lightsOn || !hasHeadlights) return false;
      into.origin.set(0, -type.rideHeight, -type.halfLength).applyQuaternion(car.quaternion).add(car.position);
      into.forward.set(0, 0, -1).applyQuaternion(car.quaternion);
      into.right.set(1, 0, 0).applyQuaternion(car.quaternion);
      into.up.set(0, 1, 0).applyQuaternion(car.quaternion);
      return true;
    },
    /** Turns its lights on or off (a model without them stays as it is; a Wreck's are out). */
    setLights(on: boolean) {
      const lit = on && !wrecked;
      if (lit === lightsOn) return;
      lightsOn = lit;
      for (const { material, intensity } of glows) material.emissiveIntensity = lit ? intensity : 0;
    },
    /** Draws it as it is seen `metres` off. */
    seenFrom(metres: number) {
      const now = metres > ONE_PIECE_FROM;
      if (now !== far) {
        far = now;
        onePiece.visible = far;
        for (const mesh of inPieces) mesh.visible = !far;
        for (const { wheel } of wheels) wheel.visible = !far;
      }
      showLamps();
    },
    /** Shows or hides whoever sits at its wheel (a closed one's cannot be seen). */
    setDriver(on: boolean) {
      if (driver) driver.visible = on;
    },
    /**
     * As the Vehicle is, `seconds` on: burning, it chars; a Wreck, it is charred black, its lights and Beacons out;
     * whole (Respawned), it is as it was made.
     */
    setCondition(condition: VehicleCondition, seconds: number) {
      if (condition === 'whole') {
        if (unburnt) unchar();
        wrecked = false;
        return;
      }
      if (condition !== 'burning' && condition !== 'wreck') return;
      if (!unburnt) startCharring();
      charTo(condition === 'wreck' ? 1 : Math.min(1, char + seconds / CHAR.seconds));
      if (condition === 'wreck' && !wrecked) {
        wrecked = true;
        this.setLights(false);
        this.setBeacons(false, 0);
      }
    },
    /** Turns its turret (a model with none has nothing to turn) `angle` from its nose (rad; positive turns left). */
    setTurret(angle: number) {
      if (turret) turret.rotation.y = Math.PI + angle;
    },
    /** Its Beacons (a model with none has nothing to flash): on, flashing, `seconds` into the game's run; or off. */
    setBeacons(on: boolean, seconds: number) {
      for (const { material, half } of beacons) material.emissiveIntensity = on && !wrecked && beaconLit(half, seconds) ? BEACON_INTENSITY : 0;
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
