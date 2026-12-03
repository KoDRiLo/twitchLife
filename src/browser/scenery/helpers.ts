import * as THREE from 'three';
import type { Solid } from '../../game/district';

/** Unlit material bright enough to bloom: neon tubes, lamp globes, the sun. */
export function glowMaterial(color: string, intensity: number, options: { fog?: boolean } = {}) {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(intensity),
    toneMapped: false,
    fog: options.fog ?? true,
  });
}

/** A box geometry occupying a solid's box, turned with it (the Bridge's ramps are). */
export function solidGeometry({ box: { center, halfExtents }, rotation }: Solid) {
  const geometry = new THREE.BoxGeometry(halfExtents.x * 2, halfExtents.y * 2, halfExtents.z * 2);
  if (rotation) geometry.applyQuaternion(new THREE.Quaternion(rotation.x, rotation.y, rotation.z, rotation.w));
  return geometry.translate(center.x, center.y, center.z);
}

/** A box geometry occupying an axis-aligned box. */
export function boxGeometry(box: { center: THREE.Vector3Like; halfExtents: THREE.Vector3Like }) {
  const { center, halfExtents } = box;
  return new THREE.BoxGeometry(halfExtents.x * 2, halfExtents.y * 2, halfExtents.z * 2).translate(
    center.x,
    center.y,
    center.z,
  );
}

/** Appends `item` to the list stored under `key`. */
export function addTo<K, V>(map: Map<K, V[]>, key: K, item: V) {
  const list = map.get(key);
  if (list) list.push(item);
  else map.set(key, [item]);
}

/** A part of the scenery: what to add to the scene, and which of its meshes the camera must not look through. */
export interface SolidScenery {
  group: THREE.Group;
  obstacles: THREE.Object3D[];
}

/** A repeating sRGB texture drawn on a canvas `width` × `height` pixels. */
export function canvasTexture(width: number, height: number, paint: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Gives every face texture coordinates in metres of the world (one repeat per `metres`), seen along its normal. */
export function projectUVs(geometry: THREE.BufferGeometry, metres: number) {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const [nx, ny, nz] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))];
    if (ny >= nx && ny >= nz) uv.setXY(i, x / metres, z / metres);
    else if (nx >= nz) uv.setXY(i, z / metres, y / metres);
    else uv.setXY(i, x / metres, y / metres);
  }
}

/** `geometry` with every vertex coloured `colour`, for a merged mesh of many tints. */
export function tinted(geometry: THREE.BufferGeometry, colour: string) {
  const { r, g, b } = new THREE.Color(colour);
  const count = geometry.getAttribute('position').count;
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3));
  return geometry;
}
