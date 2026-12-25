import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bakedGeometry } from './scenery/helpers';

/**
 * Many small parts of plain colours joined into one mesh: every part drawn on its own costs the processor as much as a
 * whole building, however small it is. Each vertex keeps its part's colour and how metallic and how rough it is
 * (`surface`), so that one material draws them all as their own did.
 */

/** A part to be joined: its shape, moved by `matrix`, of a plain `material`. */
export interface Part {
  geometry: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
  material: THREE.MeshStandardMaterial;
}

/** Whether `material` is plain enough to be joined with others: a colour (of its own or its vertices'), no pictures, no glow, not clear. */
export function isPlain(material: THREE.Material | THREE.Material[]): material is THREE.MeshStandardMaterial {
  return (
    material instanceof THREE.MeshStandardMaterial &&
    !material.transparent &&
    !material.flatShading &&
    material.alphaTest === 0 &&
    material.side === THREE.FrontSide &&
    material.emissive.getHex() === 0 &&
    !material.map &&
    !material.emissiveMap &&
    !material.normalMap &&
    !material.roughnessMap &&
    !material.metalnessMap
  );
}

/** The `parts` as one geometry, for a material made by `joinedMaterial`. */
export function joinedGeometry(parts: readonly Part[]): THREE.BufferGeometry {
  return mergeGeometries(
    parts.map(({ geometry: source, matrix, material }) => {
      const geometry = bakedGeometry(source, matrix);
      const count = geometry.getAttribute('position').count;
      const own = material.vertexColors ? source.getAttribute('color') : undefined;
      const colours = new Float32Array(count * 3);
      const surfaces = new Float32Array(count * 2);
      const { r, g, b } = material.color;
      for (let i = 0; i < count; i++) {
        colours[i * 3] = r * (own ? own.getX(i) : 1);
        colours[i * 3 + 1] = g * (own ? own.getY(i) : 1);
        colours[i * 3 + 2] = b * (own ? own.getZ(i) : 1);
        surfaces[i * 2] = material.metalness;
        surfaces[i * 2 + 1] = material.roughness;
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
      geometry.setAttribute('surface', new THREE.BufferAttribute(surfaces, 2));
      return geometry;
    }),
  );
}

/**
 * A material for joined parts, each as metallic and as rough as it was; its own `roughness`, 0 at first, is the least
 * any of them has (a Vehicle burnt to a Wreck is dull all over). Copies of it (`clone`) draw the same way.
 */
export class JoinedMaterial extends THREE.MeshStandardMaterial {
  constructor() {
    super({ vertexColors: true, roughness: 0, metalness: 0 });
  }

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms, renderer: THREE.WebGLRenderer) {
    // What every material is given comes first (see lightEverythingIndoors).
    THREE.Material.prototype.onBeforeCompile.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 surface;\nvarying vec2 vSurface;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurface = surface;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSurface;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = max(roughness, vSurface.y);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vSurface.x;');
  }

  override customProgramCacheKey() {
    return 'joined';
  }
}

/**
 * Joins what stands still in `group`: its meshes of like materials (of the same colour, sheen and glow) become one mesh,
 * all but those `keep` keeps (what moves or changes). What has a picture on it, or is clear, stays as it is.
 */
export function joinAlike(group: THREE.Object3D, keep: (mesh: THREE.Mesh) => boolean = () => false): THREE.Group {
  group.updateMatrixWorld(true);
  const toGroup = group.matrixWorld.clone().invert();
  const alike = new Map<string, { material: THREE.MeshStandardMaterial; geometries: THREE.BufferGeometry[]; meshes: THREE.Mesh[] }>();
  group.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || node instanceof THREE.InstancedMesh || node instanceof THREE.SkinnedMesh || keep(node)) return;
    const { material } = node;
    if (!(material instanceof THREE.MeshStandardMaterial) || material.transparent || material.vertexColors || material.map || material.emissiveMap) return;
    const like = [material.color.getHex(), material.metalness, material.roughness, material.emissive.getHex(), material.emissiveIntensity, material.side, material.flatShading].join();
    const joined = alike.get(like) ?? alike.set(like, { material, geometries: [], meshes: [] }).get(like)!;
    joined.geometries.push(bakedGeometry(node.geometry, toGroup.clone().multiply(node.matrixWorld)));
    joined.meshes.push(node);
  });
  const into = new THREE.Group();
  for (const { material, geometries, meshes } of alike.values()) {
    if (meshes.length === 1) continue;
    for (const mesh of meshes) mesh.removeFromParent();
    into.add(new THREE.Mesh(mergeGeometries(geometries), material));
  }
  into.add(group);
  return into;
}
