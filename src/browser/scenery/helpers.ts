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
