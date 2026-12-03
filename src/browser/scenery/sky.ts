import * as THREE from 'three';
import { PALETTE } from './palette';

/** Where the sun sits: low over the ocean, east of the city (+X). */
export const SUN_DIRECTION = new THREE.Vector3(1, 0.07, 0.25).normalize();

const SKY_RADIUS = 450;

/** Sunset sky dome with a glowing sun; also used to light reflections (environment map). */
export function createSky(): THREE.Object3D {
  const sky = new THREE.Group();

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(SKY_RADIUS, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(PALETTE.skyTop) },
        middle: { value: new THREE.Color(PALETTE.skyMiddle) },
        low: { value: new THREE.Color(PALETTE.skyLow) },
        horizon: { value: new THREE.Color(PALETTE.horizon) },
        sunColor: { value: new THREE.Color(PALETTE.sun) },
        sunDirection: { value: SUN_DIRECTION },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDirection;
        void main() {
          vDirection = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 top, middle, low, horizon, sunColor, sunDirection;
        varying vec3 vDirection;
        void main() {
          float h = vDirection.y;
          vec3 color = mix(horizon, low, smoothstep(-0.02, 0.08, h));
          color = mix(color, middle, smoothstep(0.08, 0.3, h));
          color = mix(color, top, smoothstep(0.3, 0.75, h));
          float toSun = max(dot(vDirection, sunDirection), 0.0);
          color += sunColor * (pow(toSun, 12.0) * 0.55 + pow(toSun, 300.0) * 1.5);
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    }),
  );
  sky.add(dome);

  // The sun disc itself, bright enough for bloom.
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(22, 48),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.sun).multiplyScalar(3), fog: false, toneMapped: false }),
  );
  sun.position.copy(SUN_DIRECTION).multiplyScalar(SKY_RADIUS * 0.95);
  sun.lookAt(0, 0, 0);
  sky.add(sun);

  return sky;
}
