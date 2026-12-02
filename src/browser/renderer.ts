import * as THREE from 'three';
import { PLAYER_SHAPE, type DistrictDefinition } from '../game/game';
import type { FrameView } from './loop';

const CAMERA_OFFSET = new THREE.Vector3(0, 4, 8);

export interface Renderer {
  render(view: FrameView): void;
}

export function createRenderer(canvas: HTMLCanvasElement, district: DistrictDefinition): Renderer {
  const webgl = new THREE.WebGLRenderer({ canvas, antialias: true });
  webgl.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ff9a8b');

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);

  scene.add(new THREE.HemisphereLight('#ffd1e8', '#3a2a5a', 1.2));
  const sun = new THREE.DirectionalLight('#ffb070', 2);
  sun.position.set(-20, 30, -10);
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(district.size, district.size),
    new THREE.MeshStandardMaterial({ color: '#5a4a6e', flatShading: true }),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  scene.add(new THREE.GridHelper(district.size, district.size / 2, '#ff5fa2', '#7a6a8e'));

  // Placeholder Player: the simulation capsule, with its origin moved to the feet.
  const playerGeometry = new THREE.CapsuleGeometry(
    PLAYER_SHAPE.radius,
    PLAYER_SHAPE.halfHeight * 2,
    4,
    12,
  );
  playerGeometry.translate(0, PLAYER_SHAPE.feetToCentre, 0);
  const player = new THREE.Mesh(
    playerGeometry,
    new THREE.MeshStandardMaterial({ color: '#25d9e6', flatShading: true }),
  );
  scene.add(player);

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    webgl.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();

  const from = new THREE.Vector3();
  const to = new THREE.Vector3();

  return {
    render({ previous, current, alpha }) {
      from.copy(previous.player.position);
      to.copy(current.player.position);
      player.position.lerpVectors(from, to, alpha);

      camera.position.copy(player.position).add(CAMERA_OFFSET);
      camera.lookAt(player.position.x, player.position.y + 1, player.position.z);

      webgl.render(scene, camera);
    },
  };
}
