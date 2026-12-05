import * as THREE from 'three';
import type { Daylight } from './daylight';
import { PALETTE } from './palette';

const SKY_RADIUS = 450;
const SUN = { radius: 22, glow: 3 };
const MOON = { radius: 11, glow: 1.6, colour: '#e6ecff' };

export interface Sky {
  object: THREE.Object3D;
  /** Paints the sky for the Time of Day. */
  update(daylight: Daylight): void;
}

/** A disc in the sky, bright enough for bloom, turned to face the middle. */
function disc(radius: number) {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 48),
    new THREE.MeshBasicMaterial({ toneMapped: false, fog: false, transparent: true, depthWrite: false }),
  );
  return mesh;
}

/** Sets a disc where `direction` points, its colour `colour` × `glow`, shown as much as `shown` says. */
function place(mesh: THREE.Mesh, direction: THREE.Vector3, colour: THREE.Color | string, glow: number, shown: number) {
  mesh.visible = shown > 0.001;
  if (!mesh.visible) return;
  mesh.position.copy(direction).multiplyScalar(SKY_RADIUS * 0.95);
  mesh.lookAt(0, 0, 0);
  const material = mesh.material as THREE.MeshBasicMaterial;
  material.color.set(colour).multiplyScalar(glow);
  material.opacity = shown;
}

/**
 * The sky dome with the sun by day and the moon and stars by night; also used to light reflections (environment map).
 * Starts as the sunset until the first update.
 */
export function createSky(): Sky {
  const object = new THREE.Group();
  const sunset = PALETTE.sky.sunset;
  const uniforms = {
    top: { value: new THREE.Color(sunset.skyTop) },
    middle: { value: new THREE.Color(sunset.skyMiddle) },
    low: { value: new THREE.Color(sunset.skyLow) },
    horizon: { value: new THREE.Color(sunset.horizon) },
    sunColor: { value: new THREE.Color(sunset.sun) },
    sunDirection: { value: new THREE.Vector3(1, 0.07, 0.25).normalize() },
    sunUp: { value: 1 },
    moonDirection: { value: new THREE.Vector3(-1, 0.3, 0).normalize() },
    night: { value: 0 },
  };

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(SKY_RADIUS, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vDirection;
        void main() {
          vDirection = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 top, middle, low, horizon, sunColor, sunDirection, moonDirection;
        uniform float sunUp, night;
        varying vec3 vDirection;
        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        void main() {
          float h = vDirection.y;
          vec3 color = mix(horizon, low, smoothstep(-0.02, 0.08, h));
          color = mix(color, middle, smoothstep(0.08, 0.3, h));
          color = mix(color, top, smoothstep(0.3, 0.75, h));
          float toSun = max(dot(vDirection, sunDirection), 0.0);
          color += sunColor * (pow(toSun, 12.0) * 0.55 + pow(toSun, 300.0) * 1.5) * sunUp;
          float toMoon = max(dot(vDirection, moonDirection), 0.0);
          color += sunColor * pow(toMoon, 60.0) * 0.25 * night;
          // Stars: a few cells of a fine grid over the sky, each lit at its middle; thinner low down.
          vec3 grid = vDirection * 260.0;
          vec3 cell = floor(grid);
          float star = step(0.993, hash(cell)) * (1.0 - smoothstep(0.08, 0.3, length(fract(grid) - 0.5)));
          color += vec3(0.85, 0.9, 1.0) * star * (0.5 + hash(cell + 7.0)) * night * smoothstep(0.03, 0.25, h);
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    }),
  );
  object.add(dome);

  const sun = disc(SUN.radius);
  const moon = disc(MOON.radius);
  object.add(sun, moon);
  place(sun, uniforms.sunDirection.value, sunset.sun, SUN.glow, 1);
  moon.visible = false;

  return {
    object,
    update(daylight) {
      uniforms.top.value.copy(daylight.skyTop);
      uniforms.middle.value.copy(daylight.skyMiddle);
      uniforms.low.value.copy(daylight.skyLow);
      uniforms.horizon.value.copy(daylight.horizon);
      uniforms.sunColor.value.copy(daylight.sun);
      uniforms.sunDirection.value.copy(daylight.sunDirection);
      uniforms.moonDirection.value.copy(daylight.moonDirection);
      uniforms.sunUp.value = daylight.sunUp;
      uniforms.night.value = daylight.night;
      place(sun, daylight.sunDirection, daylight.sun, SUN.glow, daylight.sunUp);
      place(moon, daylight.moonDirection, MOON.colour, MOON.glow, daylight.night);
    },
  };
}
