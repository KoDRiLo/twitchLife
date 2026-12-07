import * as THREE from 'three';
import { MINUTES_PER_DAY } from '../game/timeOfDay';
import { createDaylight, daylightAt } from './scenery/daylight';
import { cityLightOf, indoorLampsOf } from './scenery/helpers';
import { createSky } from './scenery/sky';
import { updateIndoorLamps } from './scenery/indoorLight';

/** Reflections (water, glass) are taken from the sky again once it has moved on this many minutes of the day. */
const REFLECTIONS_EVERY = 3;
/** Vehicles' lights go on once the City's are this bright (half way from by day to full), and off below it. */
const VEHICLE_LIGHTS_FROM = 0.5;
/** The City's lights are set again once their brightness has changed by this much. */
const LIGHTS_STEP = 0.005;

/**
 * The scene as the Time of Day has it: the sky, the fog, the sun's (or the moon's) light and the sky's, the reflections,
 * and the City's lights, dim by day and bright by night (the lamps indoors with them).
 */
export function createDayAndNight(scene: THREE.Scene, webgl: THREE.WebGLRenderer, fog: THREE.Fog) {
  const sky = createSky();
  scene.add(sky.object);
  // A sky of its own to take the reflections from.
  const reflected = createSky();
  const skyOnly = new THREE.Scene();
  skyOnly.add(reflected.object);
  const pmrem = new THREE.PMREMGenerator(webgl);
  let reflections: THREE.WebGLRenderTarget | undefined;
  let reflectedAt = Infinity;

  const skyLight = new THREE.HemisphereLight();
  const sunLight = new THREE.DirectionalLight();
  scene.add(skyLight, sunLight);

  const glowing: { material: THREE.MeshBasicMaterial; color: THREE.Color }[] = [];
  const emissive: { material: THREE.MeshStandardMaterial; intensity: number }[] = [];
  const lamps: { uniform: { value: number }; full: number }[] = [];
  let lightsAt = -1;

  const daylight = createDaylight();

  return {
    /** Finds the City's lights among what the scene holds now. */
    collectCityLights() {
      const seen = new Set<THREE.Material>();
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          if (seen.has(material)) continue;
          seen.add(material);
          const indoors = indoorLampsOf(material);
          if (indoors) lamps.push(indoors);
          const light = cityLightOf(material);
          if (light?.color && material instanceof THREE.MeshBasicMaterial) {
            glowing.push({ material, color: new THREE.Color().fromArray(light.color) });
          } else if (light?.emissiveIntensity !== undefined && material instanceof THREE.MeshStandardMaterial) {
            emissive.push({ material, intensity: light.emissiveIntensity });
          }
        }
      });
      lightsAt = -1;
    },

    /** Whether it is dark enough for Vehicles' lights: from the sunset's middle to the dawn's. */
    vehicleLightsOn: () => daylight.cityLights > VEHICLE_LIGHTS_FROM,

    /** Sets it all for the Time of Day `minutes`, the sky round the camera at `camera`. */
    update(minutes: number, camera: THREE.Vector3) {
      daylightAt(minutes, daylight);
      // The sky follows the camera so its horizon never comes closer.
      sky.object.position.copy(camera);
      sky.update(daylight);
      fog.color.copy(daylight.fog);

      skyLight.color.copy(daylight.skyLight);
      skyLight.groundColor.copy(daylight.groundLight);
      skyLight.intensity = daylight.skyLightIntensity;
      // By day the sun lights the City, by night the moon; at the turn, neither is up for a while.
      const byMoon = daylight.sunUp === 0;
      sunLight.color.copy(daylight.sunLight);
      sunLight.intensity = daylight.sunLightIntensity * (byMoon ? daylight.night : daylight.sunUp);
      sunLight.position.copy(byMoon ? daylight.moonDirection : daylight.sunDirection).multiplyScalar(100);
      sunLight.position.y = Math.max(sunLight.position.y, 20);

      const sinceReflected = Math.abs(minutes - reflectedAt);
      if (Math.min(sinceReflected, MINUTES_PER_DAY - sinceReflected) >= REFLECTIONS_EVERY || reflectedAt === Infinity) {
        reflected.update(daylight);
        const previous = reflections;
        reflections = pmrem.fromScene(skyOnly, 0.02);
        scene.environment = reflections.texture;
        previous?.dispose();
        reflectedAt = minutes;
      }
      scene.environmentIntensity = daylight.reflections;

      if (Math.abs(daylight.cityLights - lightsAt) >= LIGHTS_STEP) {
        lightsAt = daylight.cityLights;
        for (const { material, color } of glowing) material.color.copy(color).multiplyScalar(lightsAt);
        for (const { material, intensity } of emissive) material.emissiveIntensity = intensity * lightsAt;
        for (const { uniform, full } of lamps) uniform.value = full * lightsAt;
        updateIndoorLamps();
      }
    },
  };
}
