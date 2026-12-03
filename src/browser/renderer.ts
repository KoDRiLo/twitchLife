import * as THREE from 'three';
import { PLAYER_SHAPE, type DistrictDefinition, type Look } from '../game/game';
import { lerpAngle } from '../game/angles';
import { ThirdPersonCamera } from './camera';
import type { FrameView } from './loop';

/** Below this camera distance the Player turns see-through instead of filling the screen. */
const SEE_THROUGH_DISTANCE = 1.2;

/** Height of the facing marker on the placeholder Player, roughly at the face. */
const NOSE_HEIGHT = 1.45;

const BOX_COLORS = ['#f6c6d9', '#a8e6e2', '#ffd59e', '#c9b6f2', '#f7a8a8'];

export interface Renderer {
  render(view: FrameView): void;
}

export function createRenderer(canvas: HTMLCanvasElement, district: DistrictDefinition): Renderer {
  const webgl = new THREE.WebGLRenderer({ canvas, antialias: true });
  webgl.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ff9a8b');

  scene.add(new THREE.HemisphereLight('#ffd1e8', '#3a2a5a', 1.2));
  const sun = new THREE.DirectionalLight('#ffb070', 2);
  sun.position.set(-20, 30, -10);
  scene.add(sun);

  const obstacles: THREE.Object3D[] = [];

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(district.size, district.size),
    new THREE.MeshStandardMaterial({ color: '#5a4a6e', flatShading: true }),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  obstacles.push(ground);
  scene.add(new THREE.GridHelper(district.size, district.size / 2, '#ff5fa2', '#7a6a8e'));

  district.boxes.forEach(({ center, halfExtents }, index) => {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(halfExtents.x * 2, halfExtents.y * 2, halfExtents.z * 2),
      new THREE.MeshStandardMaterial({
        color: BOX_COLORS[index % BOX_COLORS.length],
        flatShading: true,
      }),
    );
    box.position.set(center.x, center.y, center.z);
    scene.add(box);
    obstacles.push(box);
  });

  // Placeholder Player: the simulation capsule with its origin at the feet, plus a "nose" showing where it faces.
  const player = new THREE.Group();
  const bodyGeometry = new THREE.CapsuleGeometry(
    PLAYER_SHAPE.radius,
    PLAYER_SHAPE.halfHeight * 2,
    4,
    12,
  );
  bodyGeometry.translate(0, PLAYER_SHAPE.feetToCentre, 0);
  const bodyMaterial = new THREE.MeshStandardMaterial({ color: '#25d9e6', flatShading: true, transparent: true });
  const noseMaterial = new THREE.MeshStandardMaterial({ color: '#ff3d8b', transparent: true });
  player.add(new THREE.Mesh(bodyGeometry, bodyMaterial));
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.15, 0.3), noseMaterial);
  nose.position.set(0, NOSE_HEIGHT, -PLAYER_SHAPE.radius);
  player.add(nose);
  scene.add(player);

  const thirdPerson = new ThirdPersonCamera(new THREE.PerspectiveCamera(60, 1, 0.1, 500), obstacles);

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    webgl.setSize(width, height, false);
    thirdPerson.setAspect(width / height);
  };
  window.addEventListener('resize', resize);
  resize();

  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const look: Look = { yaw: 0, pitch: 0 };

  return {
    render({ previous, current, alpha }) {
      from.copy(previous.player.position);
      to.copy(current.player.position);
      player.position.lerpVectors(from, to, alpha);
      player.rotation.y = lerpAngle(previous.player.facing, current.player.facing, alpha);

      look.yaw = lerpAngle(previous.look.yaw, current.look.yaw, alpha);
      look.pitch = previous.look.pitch + (current.look.pitch - previous.look.pitch) * alpha;
      const cameraDistance = thirdPerson.update(player.position, look);
      const opacity = cameraDistance < SEE_THROUGH_DISTANCE ? 0.25 : 1;
      bodyMaterial.opacity = opacity;
      noseMaterial.opacity = opacity;
      webgl.render(scene, thirdPerson.camera);
    },
  };
}
