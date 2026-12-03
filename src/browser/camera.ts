import * as THREE from 'three';
import type { Look } from '../game/game';

/** How the camera frames its target: orbit point height above the target and distance from it. */
export interface Framing {
  pivotHeight: number;
  distance: number;
}

/** On foot: just above the Player's head. */
export const ON_FOOT_FRAMING: Framing = { pivotHeight: 1.6, distance: 5 };
/** Gap kept between the camera and whatever blocks its view of the Player. */
const WALL_MARGIN = 0.25;
/**
 * Closest the camera gets, even if that puts it slightly inside a wall: from inside, a wall's faces are culled,
 * so the Player stays visible instead of the camera ending up inside the Player's capsule.
 */
const MIN_DISTANCE = 0.8;

/** Third-person camera orbiting a target by the simulation's look direction, pulled in when something is in the way. */
export class ThirdPersonCamera {
  private readonly raycaster = new THREE.Raycaster();
  private readonly pivot = new THREE.Vector3();
  private readonly backwards = new THREE.Vector3();

  constructor(
    readonly camera: THREE.PerspectiveCamera,
    private readonly obstacles: THREE.Object3D[],
  ) {}

  setAspect(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /** Places the camera; returns its distance from the orbit point so callers can react to a tight squeeze. */
  update(target: THREE.Vector3, look: Look, framing: Framing = ON_FOOT_FRAMING): number {
    this.pivot.copy(target).y += framing.pivotHeight;

    const cosPitch = Math.cos(look.pitch);
    // Opposite of the look direction (yaw 0 looks towards -Z, positive pitch looks up).
    this.backwards.set(
      Math.sin(look.yaw) * cosPitch,
      -Math.sin(look.pitch),
      Math.cos(look.yaw) * cosPitch,
    );

    this.raycaster.set(this.pivot, this.backwards);
    this.raycaster.far = framing.distance;
    const [hit] = this.raycaster.intersectObjects(this.obstacles, false);
    const distance = hit ? Math.max(MIN_DISTANCE, hit.distance - WALL_MARGIN) : framing.distance;

    this.camera.position.copy(this.pivot).addScaledVector(this.backwards, distance);
    this.camera.lookAt(this.pivot);
    return distance;
  }
}
