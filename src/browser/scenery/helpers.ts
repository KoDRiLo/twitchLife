import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Solid } from '../../game/district';
import { childNamed } from '../assets';

/**
 * Unlit material bright enough to bloom: neon tubes, lamp globes, lit windows. Unless `cityLight` is false (a muzzle
 * flash, a Target Dummy's target), it is one of the City's lights, which dim by day: see `cityLightOf`.
 */
export function glowMaterial(color: string, intensity: number, options: { fog?: boolean; cityLight?: boolean } = {}) {
  const material = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(intensity),
    toneMapped: false,
    fog: options.fog ?? true,
  });
  // Plain numbers: a cloned material copies its userData through JSON.
  if (options.cityLight ?? true) material.userData.cityLight = { color: material.color.toArray() };
  return material;
}

/**
 * The City's light `material` is, as it is at full brightness: a glowMaterial (its colour), or a material lit by its
 * `emissiveMap` (a facade's lit windows, a sign: its emissive intensity); undefined if it is not one.
 */
export function cityLightOf(material: THREE.Material): { color?: number[]; emissiveIntensity?: number } | undefined {
  if (material.userData.cityLight) return material.userData.cityLight;
  if (material instanceof THREE.MeshStandardMaterial && material.emissiveMap) {
    return (material.userData.cityLight = { emissiveIntensity: material.emissiveIntensity });
  }
  return undefined;
}

/** The lamps lighting `material` indoors, if any: their uniform, and how bright it is with the City's lights full on. */
export function indoorLampsOf(material: THREE.Material): { uniform: { value: number }; full: number } | undefined {
  return material.userData.indoorLamps;
}

/** A box geometry occupying a solid's box, turned with it (the Bridge's ramps are). */
export function solidGeometry({ box: { center, halfExtents }, rotation }: Solid) {
  const geometry = new THREE.BoxGeometry(halfExtents.x * 2, halfExtents.y * 2, halfExtents.z * 2);
  if (rotation) geometry.applyQuaternion(new THREE.Quaternion(rotation.x, rotation.y, rotation.z, rotation.w));
  return geometry.translate(center.x, center.y, center.z);
}

/** A solid's box (as `solidGeometry`) in two: its top face, and the rest of it (its sides and its underside). */
export function solidFaces(solid: Solid) {
  const box = solidGeometry(solid);
  const index = box.getIndex()!;
  // BoxGeometry's faces come in the order +x, -x, +y, -y, +z, -z: the third is the top.
  const { start, count } = box.groups[2]!;
  const indices = Array.from(index.array);
  const part = (keep: (i: number) => boolean) => {
    const geometry = box.clone();
    geometry.clearGroups();
    geometry.setIndex(indices.filter((_, i) => keep(i)));
    return geometry;
  };
  return { top: part((i) => i >= start && i < start + count), rest: part((i) => i < start || i >= start + count) };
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

/** A copy of a model's geometry moved by `matrix` (mirrored too, if that is): its positions and normals only, indexed, so that all of them merge. */
export function bakedGeometry(source: THREE.BufferGeometry, matrix: THREE.Matrix4) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', source.getAttribute('position').clone());
  const normal = source.getAttribute('normal');
  if (normal) geometry.setAttribute('normal', normal.clone());
  const count = geometry.getAttribute('position').count;
  const index = source.index ? Array.from(source.index.array) : Array.from({ length: count }, (_, i) => i);
  // Mirrored, each triangle is gone round the other way, for its front to stay its front.
  if (matrix.determinant() < 0) for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1]!, index[i]!];
  geometry.setIndex(index);
  geometry.applyMatrix4(matrix);
  if (!normal) geometry.computeVertexNormals();
  return geometry;
}

/**
 * Each mesh of the part called `name` of `model` (from `file`), its shape moved by `placed` from the part's own frame (it
 * is laid out in the model to be seen: its pieces, if it has several, each on its own).
 */
export function bakedParts(model: GLTF, file: string, name: string, placed: THREE.Matrix4) {
  const part = childNamed(model.scene, name, file);
  model.scene.updateMatrixWorld(true);
  const { x, y, z } = part.position.lengthSq() === 0 && part.children[0] ? part.children[0].position : part.position;
  const own = placed.clone().multiply(new THREE.Matrix4().makeTranslation(-x, -y, -z));
  const found: { source: THREE.MeshStandardMaterial; geometry: THREE.BufferGeometry }[] = [];
  part.traverse((node) => {
    if (node instanceof THREE.Mesh) found.push({ source: node.material as THREE.MeshStandardMaterial, geometry: bakedGeometry(node.geometry, own.clone().multiply(node.matrixWorld)) });
  });
  return found;
}

/** A part of the scenery: what to add to the scene, and which of its meshes the camera must not look through. */
export interface SolidScenery {
  group: THREE.Group;
  obstacles: THREE.Object3D[];
}

/** How big a square of the City `bySquare` puts together (m). */
const SQUARE = 120;

/**
 * `items` strewn all over the City, those of each square of it together, to be one mesh a square and not one for them
 * all: a square out of sight is not drawn, and the camera's look for obstacles passes by those out of its reach.
 */
export function bySquare<T>(items: readonly T[], at: (item: T) => { x: number; z: number }): T[][] {
  const squares = new Map<string, T[]>();
  for (const item of items) {
    const { x, z } = at(item);
    const square = `${Math.floor(x / SQUARE)}:${Math.floor(z / SQUARE)}`;
    const there = squares.get(square);
    if (there) there.push(item);
    else squares.set(square, [item]);
  }
  return [...squares.values()];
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
