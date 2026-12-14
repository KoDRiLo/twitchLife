import * as THREE from 'three';
import type { GameEvent, Vec3 } from '../game/game';
import { PALETTE } from './scenery/palette';
import { glowMaterial } from './scenery/helpers';
import { toVector } from './vectors';

const MAX_PARTICLES_PER_COLOUR = 120;
/** Particles fall a little, slower than real gravity. */
const FALL = -2.7;

/** How a burst of particles looks and moves. */
interface BurstStyle {
  colours: readonly string[];
  glow: number;
  /** Particles per colour. */
  count: number;
  /** Fastest initial speed, m/s. */
  speed: number;
  lifetime: number;
  /** How much the burst leans upwards (0 = all directions alike). */
  upward: number;
}

const HIT_SPARKS: BurstStyle = { colours: PALETTE.hitSpark, glow: 3, count: 8, speed: 3.5, lifetime: 0.45, upward: 0.4 };
const KNOCKBACK_SPARKS: BurstStyle = { ...HIT_SPARKS, count: 14, speed: 5 };
const RICOCHET: BurstStyle = { colours: [PALETTE.pistol.ricochet], glow: 3, count: 6, speed: 2.5, lifetime: 0.25, upward: 0.3 };
/** A bullet striking a Vehicle's bodywork: more sparks than off a wall, brighter, flying further. */
const METAL_SPARKS: BurstStyle = { colours: [PALETTE.pistol.ricochet, PALETTE.pistol.flash], glow: 4, count: 11, speed: 4.5, lifetime: 0.3, upward: 0.35 };
const MISS_PUFF: BurstStyle = { colours: [PALETTE.missPuff], glow: 1, count: 6, speed: 1.2, lifetime: 0.3, upward: 0.2 };

interface Particle {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  age: number;
  lifetime: number;
}

/** Short-lived visual feedback: sparks where a hit lands (on anyone), a puff of air where a punch misses, a ricochet off walls. */
export function createEffects() {
  const object = new THREE.Group();
  const geometry = new THREE.BoxGeometry(0.06, 0.06, 0.06);
  /** One instanced mesh and its live particles per colour and glow. */
  const batches = new Map<string, { mesh: THREE.InstancedMesh; particles: Particle[] }>();
  const batch = (colour: string, glow: number) => {
    const key = `${colour}/${glow}`;
    let found = batches.get(key);
    if (!found) {
      const mesh = new THREE.InstancedMesh(geometry, glowMaterial(colour, glow, { cityLight: false }), MAX_PARTICLES_PER_COLOUR);
      mesh.count = 0;
      mesh.frustumCulled = false;
      object.add(mesh);
      found = { mesh, particles: [] };
      batches.set(key, found);
    }
    return found;
  };

  const burst = (at: Vec3, style: BurstStyle) => {
    for (const colour of style.colours) {
      const { particles } = batch(colour, style.glow);
      for (let i = 0; i < style.count; i++) {
        if (particles.length >= MAX_PARTICLES_PER_COLOUR) particles.shift();
        const velocity = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5 + style.upward, Math.random() - 0.5)
          .normalize()
          .multiplyScalar(style.speed * (0.5 + Math.random() * 0.5));
        particles.push({ position: toVector(at), velocity, age: 0, lifetime: style.lifetime });
      }
    }
  };

  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  return {
    object,

    handle(events: GameEvent[]) {
      for (const event of events) {
        if (event.type === 'target-hit' || event.type === 'pedestrian-hit' || event.type === 'officer-hit') {
          burst(event.point, event.knockback ? KNOCKBACK_SPARKS : HIT_SPARKS);
        }
        if (event.type === 'punch' && !event.hit) burst(event.point, MISS_PUFF);
        if (event.type === 'shot' && event.impact && !event.target && event.pedestrian === undefined && event.officer === undefined) {
          burst(event.impact.point, event.vehicle ? METAL_SPARKS : RICOCHET);
        }
        // A Police Officer's bullet: sparks where it strikes the Player, a ricochet off what is behind them if it misses.
        if (event.type === 'officer-shot' && event.impact) burst(event.impact.point, event.hit ? HIT_SPARKS : event.vehicle ? METAL_SPARKS : RICOCHET);
      }
    },

    update(seconds: number) {
      for (const { mesh, particles } of batches.values()) {
        for (let i = particles.length - 1; i >= 0; i--) {
          particles[i]!.age += seconds;
          if (particles[i]!.age >= particles[i]!.lifetime) particles.splice(i, 1);
        }
        particles.forEach((particle, i) => {
          particle.velocity.y += FALL * seconds;
          particle.position.addScaledVector(particle.velocity, seconds);
          scale.setScalar(1 - particle.age / particle.lifetime);
          mesh.setMatrixAt(i, matrix.compose(particle.position, rotation, scale));
        });
        mesh.count = particles.length;
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
