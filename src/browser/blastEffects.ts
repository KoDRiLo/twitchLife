import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BLAST, type GameEvent, type ShellSnapshot, type Vec3 } from '../game/game';
import { childNamed } from './assets';
import { PALETTE } from './scenery/palette';
import { toVector } from './vectors';

/**
 * A Blast as drawn (s, m, m/s), a shell's: a flash lighting all round it, a fireball swelling and fading, smoke rolling
 * up and spreading, dark debris thrown out and falling back; one reaching further (a Vehicle blowing up), all of it as
 * much bigger. The Tank's gun firing: a flash at its muzzle, a little smoke. A shell in flight: its model, a glowing
 * streak behind it.
 */
const FLASH = { seconds: 0.3, intensity: 400, reach: 40 };
const FIREBALL = { seconds: 0.5, from: 0.6, to: 4.5, rise: 1.5 };
const SMOKE = { puffs: 10, seconds: 5, from: 0.9, to: 4.2, rise: 2.2, spread: 1.6, opacity: 0.8 };
/**
 * Smoke thins out as the camera comes near it (m from its edge): gone within `clear`, whole from `clear + fade` off, so a
 * Blast at the Player does not blind them.
 */
const NEAR_SMOKE = { clear: 1, fade: 7 };
const DEBRIS = { pieces: 18, speed: 13, seconds: 2.2, fall: -14, bounce: 0.35, spin: 12 };
const MUZZLE = { seconds: 0.09, size: 0.8, puffs: 4, smokeSeconds: 1.4, smokeFrom: 0.4, smokeTo: 1.6, intensity: 120, reach: 18 };
const SHELL = { scale: 1.6, streak: 3.2, thickness: 0.07 };
/** A missile's smoke trail, puff by puff: pale, thick enough to be seen across the sky, gone in a few seconds. */
const TRAIL = { seconds: 2.8, from: 0.9, to: 2.8, rise: 0.4, opacity: 0.75 };
/** How many of each may show at once (the oldest giving way). */
const MOST = { fireballs: 4, puffs: 160, debris: 96 };

interface Puff {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  velocity: THREE.Vector3;
  age: number;
  seconds: number;
  from: number;
  to: number;
  /** How thick it is at first. */
  opacity: number;
}

interface Piece {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  rotation: THREE.Euler;
  floor: number;
  age: number;
}

/** The Blasts, the Tank's gun's muzzle blasts and its shells in flight, drawn from the game's events and snapshots. */
export function createBlastEffects(gear: GLTF) {
  const object = new THREE.Group();

  // The light of the last flash (a Blast's, or the gun's).
  const light = new THREE.PointLight(PALETTE.blast.flash, 0, FLASH.reach, 1.6);
  object.add(light);
  let lit = { left: 0, seconds: FLASH.seconds, intensity: FLASH.intensity };

  const ballGeometry = new THREE.IcosahedronGeometry(1, 1);
  const fireballs = Array.from({ length: MOST.fireballs }, () => {
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.blast.fire).multiplyScalar(4), transparent: true, depthWrite: false, toneMapped: false });
    const mesh = new THREE.Mesh(ballGeometry, material);
    mesh.visible = false;
    object.add(mesh);
    return { mesh, material, age: 0, seconds: 0, from: 0, to: 0, rise: 0, start: new THREE.Vector3() };
  });
  let nextFireball = 0;

  const puffs: Puff[] = [];
  const puff = (at: THREE.Vector3, velocity: THREE.Vector3, seconds: number, from: number, to: number, colour: string, opacity = SMOKE.opacity) => {
    if (puffs.length >= MOST.puffs) {
      const oldest = puffs.shift()!;
      object.remove(oldest.mesh);
      oldest.mesh.material.dispose();
    }
    const material = new THREE.MeshLambertMaterial({ color: colour, transparent: true, opacity, depthWrite: false });
    const mesh = new THREE.Mesh(ballGeometry, material);
    mesh.position.copy(at);
    mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    object.add(mesh);
    puffs.push({ mesh, velocity, age: 0, seconds, from, to, opacity });
  };

  const pieceGeometry = new THREE.BoxGeometry(0.26, 0.14, 0.32);
  const debris = new THREE.InstancedMesh(pieceGeometry, new THREE.MeshLambertMaterial({ color: PALETTE.blast.debris }), MOST.debris);
  debris.count = 0;
  debris.frustumCulled = false;
  object.add(debris);
  const pieces: Piece[] = [];

  const flash = (at: THREE.Vector3, intensity: number, seconds: number, reach: number) => {
    light.position.copy(at);
    light.distance = reach;
    lit = { left: seconds, seconds, intensity };
  };

  const blast = (at: Vec3, radius: number) => {
    const middle = toVector(at);
    /** How many times as big as a shell's it is. */
    const size = radius / BLAST.radius;
    flash(middle, FLASH.intensity * size, FLASH.seconds, FLASH.reach * size);
    const fireball = fireballs[nextFireball]!;
    nextFireball = (nextFireball + 1) % fireballs.length;
    Object.assign(fireball, { age: 0, seconds: FIREBALL.seconds, from: FIREBALL.from, to: FIREBALL.to * size, rise: FIREBALL.rise });
    fireball.start.copy(middle);
    fireball.mesh.visible = true;
    for (let i = 0; i < SMOKE.puffs; i++) {
      const out = new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize().multiplyScalar(Math.random() * SMOKE.spread * size);
      const velocity = new THREE.Vector3(out.x, SMOKE.rise * (0.6 + Math.random() * 0.6), out.z);
      const shade = PALETTE.blast.smoke[i % PALETTE.blast.smoke.length]!;
      puff(middle.clone().addScaledVector(out, 0.4), velocity, SMOKE.seconds * (0.7 + Math.random() * 0.5), SMOKE.from, SMOKE.to * size * (0.7 + Math.random() * 0.5), shade);
    }
    for (let i = 0; i < DEBRIS.pieces; i++) {
      if (pieces.length >= MOST.debris) pieces.shift();
      const velocity = new THREE.Vector3(Math.random() - 0.5, 0.5 + Math.random(), Math.random() - 0.5).normalize().multiplyScalar(DEBRIS.speed * Math.sqrt(size) * (0.4 + Math.random() * 0.6));
      const spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(DEBRIS.spin);
      // It burst on or just over what it struck: the debris falls back about as low as that.
      pieces.push({ position: middle.clone(), velocity, spin, rotation: new THREE.Euler(), floor: at.y - 0.35, age: 0 });
    }
  };

  const muzzleBlast = (from: Vec3, direction: Vec3) => {
    const muzzle = toVector(from);
    flash(muzzle, MUZZLE.intensity, MUZZLE.seconds * 2, MUZZLE.reach);
    const fireball = fireballs[nextFireball]!;
    nextFireball = (nextFireball + 1) % fireballs.length;
    Object.assign(fireball, { age: 0, seconds: MUZZLE.seconds, from: MUZZLE.size * 0.5, to: MUZZLE.size, rise: 0 });
    fireball.start.copy(muzzle);
    fireball.mesh.visible = true;
    const ahead = toVector(direction);
    for (let i = 0; i < MUZZLE.puffs; i++) {
      const velocity = ahead.clone().multiplyScalar(2 + Math.random() * 3).add(new THREE.Vector3((Math.random() - 0.5) * 1.5, 0.4 + Math.random() * 0.6, (Math.random() - 0.5) * 1.5));
      puff(muzzle.clone().addScaledVector(ahead, 0.3 + i * 0.25), velocity, MUZZLE.smokeSeconds * (0.7 + Math.random() * 0.6), MUZZLE.smokeFrom, MUZZLE.smokeTo, PALETTE.blast.smoke[0]!);
    }
  };

  // The shells in flight: their model, a little bigger than it is, to be seen at all; a streak glowing behind each.
  const shellModel = childNamed(gear.scene, 'tank_shell', 'army-gear.glb');
  const streakGeometry = new THREE.BoxGeometry(SHELL.thickness, SHELL.thickness, SHELL.streak).translate(0, 0, -SHELL.streak / 2);
  const streakMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.blast.streak).multiplyScalar(3), transparent: true, opacity: 0.7, depthWrite: false, toneMapped: false });
  const shells = new Map<number, THREE.Object3D>();
  const forward = new THREE.Vector3(0, 0, 1);
  const way = new THREE.Vector3();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();

  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  return {
    object,

    /** A puff of a missile's smoke trail at `at`. */
    trail(at: THREE.Vector3) {
      const drift = new THREE.Vector3((Math.random() - 0.5) * 0.6, TRAIL.rise, (Math.random() - 0.5) * 0.6);
      puff(at.clone(), drift, TRAIL.seconds * (0.8 + Math.random() * 0.4), TRAIL.from, TRAIL.to, PALETTE.blast.trail, TRAIL.opacity);
    },

    handle(events: GameEvent[]) {
      for (const event of events) {
        if (event.type === 'blast') blast(event.at, event.radius);
        if (event.type === 'tank-fired') muzzleBlast(event.from, event.direction);
      }
    },

    /**
     * Moves everything on by `seconds`; the shells to where they are, `alpha` of the way from `previous` to `current`;
     * thins the smoke the camera, at `camera`, is close to.
     */
    update(seconds: number, previous: readonly ShellSnapshot[], current: readonly ShellSnapshot[], alpha: number, camera: THREE.Vector3) {
      lit.left = Math.max(0, lit.left - seconds);
      light.intensity = lit.left > 0 ? lit.intensity * (lit.left / lit.seconds) ** 2 : 0;

      for (const fireball of fireballs) {
        if (!fireball.mesh.visible) continue;
        fireball.age += seconds;
        const t = fireball.age / fireball.seconds;
        if (t >= 1) {
          fireball.mesh.visible = false;
          continue;
        }
        fireball.mesh.scale.setScalar(fireball.from + (fireball.to - fireball.from) * Math.sqrt(t));
        fireball.mesh.position.copy(fireball.start).y += fireball.rise * t;
        fireball.material.opacity = 1 - t * t;
      }

      for (let i = puffs.length - 1; i >= 0; i--) {
        const smoke = puffs[i]!;
        smoke.age += seconds;
        const t = smoke.age / smoke.seconds;
        if (t >= 1) {
          object.remove(smoke.mesh);
          smoke.mesh.material.dispose();
          puffs.splice(i, 1);
          continue;
        }
        smoke.velocity.multiplyScalar(Math.max(0, 1 - 0.8 * seconds));
        smoke.mesh.position.addScaledVector(smoke.velocity, seconds);
        const size = smoke.from + (smoke.to - smoke.from) * Math.sqrt(t);
        smoke.mesh.scale.setScalar(size);
        // Thick at first, thinning out towards its end, and close to the camera.
        const near = THREE.MathUtils.clamp((smoke.mesh.position.distanceTo(camera) - size - NEAR_SMOKE.clear) / NEAR_SMOKE.fade, 0, 1);
        smoke.mesh.material.opacity = smoke.opacity * (1 - t * t) * near;
        smoke.mesh.visible = near > 0;
      }

      for (let i = pieces.length - 1; i >= 0; i--) {
        const piece = pieces[i]!;
        piece.age += seconds;
        if (piece.age >= DEBRIS.seconds) {
          pieces.splice(i, 1);
          continue;
        }
        piece.velocity.y += DEBRIS.fall * seconds;
        piece.position.addScaledVector(piece.velocity, seconds);
        if (piece.position.y < piece.floor) {
          piece.position.y = piece.floor;
          piece.velocity.multiplyScalar(DEBRIS.bounce);
          piece.velocity.y = Math.abs(piece.velocity.y);
          piece.spin.multiplyScalar(DEBRIS.bounce);
        }
        piece.rotation.x += piece.spin.x * seconds;
        piece.rotation.y += piece.spin.y * seconds;
        piece.rotation.z += piece.spin.z * seconds;
      }
      pieces.forEach((piece, i) => {
        const shrink = Math.min(1, 4 * (1 - piece.age / DEBRIS.seconds));
        debris.setMatrixAt(i, matrix.compose(piece.position, quaternion.setFromEuler(piece.rotation), one.set(shrink, shrink, shrink)));
      });
      debris.count = pieces.length;
      debris.instanceMatrix.needsUpdate = true;

      for (const [id, shell] of shells) {
        if (current.some((each) => each.id === id)) continue;
        object.remove(shell);
        shells.delete(id);
      }
      for (const now of current) {
        let shell = shells.get(now.id);
        if (!shell) {
          shell = new THREE.Group();
          const model = shellModel.clone();
          model.scale.setScalar(SHELL.scale);
          shell.add(model, new THREE.Mesh(streakGeometry, streakMaterial));
          object.add(shell);
          shells.set(now.id, shell);
        }
        const before = previous.find((each) => each.id === now.id) ?? now;
        shell.position.lerpVectors(from.copy(before.position), to.copy(now.position), alpha);
        shell.quaternion.setFromUnitVectors(forward, way.copy(now.direction));
      }
    },
  };
}
