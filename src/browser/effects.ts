import * as THREE from 'three';
import type { GameEvent, Vec3 } from '../game/game';
import { PALETTE } from './scenery/palette';
import { glowMaterial } from './scenery/helpers';

const MAX_PARTICLES = 120;
const GRAVITY = -9;

interface Particle {
  velocity: THREE.Vector3;
  life: number;
  lifetime: number;
}

/** Short-lived visual feedback: sparks where a hit lands, a puff of air where a punch misses. */
export function createEffects() {
  const geometry = new THREE.BoxGeometry(0.06, 0.06, 0.06);
  const colours = [...PALETTE.hitSpark, PALETTE.missPuff];
  const meshes = colours.map((colour) => {
    const mesh = new THREE.InstancedMesh(geometry, glowMaterial(colour, colour === PALETTE.missPuff ? 1 : 3), MAX_PARTICLES);
    mesh.count = 0;
    mesh.frustumCulled = false;
    return mesh;
  });
  const object = new THREE.Group();
  object.add(...meshes);

  const live = meshes.map(() => [] as (Particle & { position: THREE.Vector3 })[]);

  const burst = (at: Vec3, colourIndex: number, count: number, speed: number, lifetime: number, upward: number) => {
    for (let i = 0; i < count; i++) {
      const pool = live[colourIndex]!;
      if (pool.length >= MAX_PARTICLES) pool.shift();
      const direction = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5 + upward, Math.random() - 0.5)
        .normalize()
        .multiplyScalar(speed * (0.5 + Math.random() * 0.5));
      pool.push({ position: new THREE.Vector3(at.x, at.y, at.z), velocity: direction, life: 0, lifetime });
    }
  };

  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  return {
    object,

    handle(events: GameEvent[]) {
      for (const event of events) {
        if (event.type === 'target-hit') {
          const sparks = event.knockback ? 14 : 8;
          PALETTE.hitSpark.forEach((_, index) => burst(event.point, index, sparks, event.knockback ? 5 : 3.5, 0.45, 0.4));
        }
        if (event.type === 'punch' && !event.hit) burst(event.point, colours.length - 1, 6, 1.2, 0.3, 0.2);
      }
    },

    update(seconds: number) {
      live.forEach((pool, index) => {
        const mesh = meshes[index]!;
        for (let i = pool.length - 1; i >= 0; i--) {
          const particle = pool[i]!;
          particle.life += seconds;
          if (particle.life >= particle.lifetime) pool.splice(i, 1);
        }
        pool.forEach((particle, i) => {
          particle.velocity.y += GRAVITY * seconds * 0.3;
          particle.position.addScaledVector(particle.velocity, seconds);
          scale.setScalar(1 - particle.life / particle.lifetime);
          mesh.setMatrixAt(i, matrix.compose(particle.position, rotation, scale));
        });
        mesh.count = pool.length;
        mesh.instanceMatrix.needsUpdate = true;
      });
    },
  };
}
