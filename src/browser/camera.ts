import * as THREE from 'three';
import type { Look } from '../game/game';

/** Height of the point the camera orbits around, above the Player's feet. */
const PIVOT_HEIGHT = 1.6;
const DISTANCE = 5;
/** Gap kept between the camera and whatever blocks its view of the Player. */
const WALL_MARGIN = 0.25;
/**
 * Closest the camera gets, even if that puts it slightly inside a wall: from inside, a wall's faces are culled,
 * so the Player stays visible instead of the camera ending up inside the Player's capsule.
 */
const MIN_DISTANCE = 0.8;

/** Third-person camera orbiting the Player by the simulation's look direction, pulled in when something is in the way. */
export class ThirdPersonCamera {
  private readonly raycaster = new THREE.Raycaster();
  private readonly pivot = new THREE.Vector3();
  private readonly backwards = new THREE.Vector3();

  constructor(
    readonly camera: THREE.PerspectiveCamera,
    private readonly obstacles: THREE.Object3D[],
  ) {}

  /** Places the camera; returns its distance from the orbit point so callers can react to a tight squeeze. */
  setAspect(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  update(playerFeet: THREE.Vector3, look: Look): number {
    this.pivot.copy(playerFeet).y += PIVOT_HEIGHT;

    const cosPitch = Math.cos(look.pitch);
    // Opposite of the look direction (yaw 0 looks towards -Z, positive pitch looks up).
    this.backwards.set(
      Math.sin(look.yaw) * cosPitch,
      -Math.sin(look.pitch),
      Math.cos(look.yaw) * cosPitch,
    );

    this.raycaster.set(this.pivot, this.backwards);
    this.raycaster.far = DISTANCE;
    const [hit] = this.raycaster.intersectObjects(this.obstacles, false);
    const distance = hit ? Math.max(MIN_DISTANCE, hit.distance - WALL_MARGIN) : DISTANCE;

    this.camera.position.copy(this.pivot).addScaledVector(this.backwards, distance);
    this.camera.lookAt(this.pivot);
    return distance;
  }
}
