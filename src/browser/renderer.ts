import * as THREE from 'three';
import { PLAYER_SHAPE, type Look } from '../game/game';
import type { DistrictLayout, Solid, SolidKind, SurfaceKind } from '../game/district';
import { lerpAngle } from '../game/angles';
import { ThirdPersonCamera } from './camera';
import type { FrameView } from './loop';

/** Below this camera distance the Player turns see-through instead of filling the screen. */
const SEE_THROUGH_DISTANCE = 1.2;

/** Height of the facing marker on the placeholder Player, roughly at the face. */
const NOSE_HEIGHT = 1.45;

const BUILDING_COLORS = ['#f6c6d9', '#a8e6e2', '#ffd59e', '#c9b6f2', '#f7a8a8', '#fbe3c4'];

const SURFACE_COLORS: Record<SurfaceKind, string> = {
  road: '#3d3550',
  sidewalk: '#b9a7b8',
  park: '#5fbf7a',
  promenade: '#c99a6b',
  beach: '#f2d9a0',
  pier: '#9b7653',
  'shallow-water': '#d9c58f',
  'deep-water': '#1e4f6e',
};

const materialsByColor = new Map<string, THREE.MeshStandardMaterial>();
const materialFor = (color: string) => {
  let found = materialsByColor.get(color);
  if (!found) {
    found = new THREE.MeshStandardMaterial({ color, flatShading: true });
    materialsByColor.set(color, found);
  }
  return found;
};

/** Deterministic pastel per building, so the city looks the same on every load. */
function buildingColor({ box }: Solid) {
  const hash = Math.abs(Math.round(box.center.x * 7 + box.center.z * 13));
  return BUILDING_COLORS[hash % BUILDING_COLORS.length]!;
}

/** Mesh for a visible solid; edge walls are invisible and never get one. */
function solidMesh(solid: Solid & { kind: Exclude<SolidKind, 'edge'> }) {
  const { center, halfExtents } = solid.box;
  const color = solid.kind === 'building' ? buildingColor(solid) : SURFACE_COLORS[solid.kind];
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(halfExtents.x * 2, halfExtents.y * 2, halfExtents.z * 2),
    materialFor(color),
  );
  mesh.position.set(center.x, center.y, center.z);
  return mesh;
}

export interface Renderer {
  render(view: FrameView): void;
}

export function createRenderer(canvas: HTMLCanvasElement, district: DistrictLayout): Renderer {
  const webgl = new THREE.WebGLRenderer({ canvas, antialias: true });
  webgl.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ff9a8b');

  scene.add(new THREE.HemisphereLight('#ffd1e8', '#3a2a5a', 1.2));
  const sun = new THREE.DirectionalLight('#ffb070', 2);
  sun.position.set(-20, 30, -10);
  scene.add(sun);

  const obstacles: THREE.Object3D[] = [];
  for (const solid of district.solids) {
    if (solid.kind === 'edge') continue;
    const mesh = solidMesh({ kind: solid.kind, box: solid.box });
    scene.add(mesh);
    obstacles.push(mesh);
  }

  const waterMaterial = new THREE.MeshStandardMaterial({
    color: '#2bb3c0',
    transparent: true,
    opacity: 0.75,
  });
  for (const body of district.water) {
    const surface = new THREE.Mesh(
      new THREE.PlaneGeometry(body.halfExtents.x * 2, body.halfExtents.z * 2),
      waterMaterial,
    );
    surface.rotation.x = -Math.PI / 2;
    surface.position.set(body.center.x, district.waterLevel, body.center.z);
    scene.add(surface);
  }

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
