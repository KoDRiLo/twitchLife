import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createLayer } from './playerModel';

/** A figure with one upper-body bone and a clip that holds it away from its bind pose (x = 0). */
function figureWithShot() {
  const figure = new THREE.Group();
  const arm = new THREE.Bone();
  arm.name = 'upperarm_r';
  figure.add(arm);
  const shoot = new THREE.AnimationClip('Pistol_Shoot', 0.5, [
    new THREE.NumberKeyframeTrack('upperarm_r.position[x]', [0, 0.5], [1, 1]),
  ]);
  const mixer = new THREE.AnimationMixer(figure);
  return { arm, mixer, layer: createLayer(mixer, new Map([[shoot.name, shoot]]), 'upper') };
}

describe('Player model animation layer', () => {
  it('restarting the move it is playing (another shot) keeps the pose instead of fading through the bind pose', () => {
    const { arm, mixer, layer } = figureWithShot();
    layer.play('Pistol_Shoot', { once: true });
    mixer.update(0.2);
    expect(arm.position.x).toBeCloseTo(1);

    layer.play('Pistol_Shoot', { once: true, restart: true });
    mixer.update(0.02);
    // Fading out into itself, the move would drop to no weight and the arms would spread into the bind pose.
    expect(arm.position.x).toBeCloseTo(1);
  });
});
