import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { isSeated, PLAYER_SHAPE, type CombatSnapshot, type GameEvent, type GameSnapshot, type Look } from '../game/game';
import type { DistrictLayout, SurfaceKind } from '../game/district';
import { lerpAngle } from '../game/angles';
import { ON_FOOT_FRAMING, ThirdPersonCamera, type Framing } from './camera';
import { createVehicleModel } from './vehicleModel';
import { createDummyModels } from './dummyModels';
import { createPropModels } from './propModels';
import { createEffects } from './effects';
import { createShotEffects } from './shotEffects';
import type { FrameView } from './loop';
import { createSky, SUN_DIRECTION } from './scenery/sky';
import { createOcean } from './scenery/ocean';
import { createBuildings } from './scenery/buildings';
import { createStreetDressing } from './scenery/streetDressing';
import { PALETTE } from './scenery/palette';
import { addTo, boxGeometry } from './scenery/helpers';

/** Below this camera distance the Player turns see-through instead of filling the screen. */
const SEE_THROUGH_DISTANCE = 1.2;

/** Height of the facing marker on the placeholder Player, roughly at the face. */
const NOSE_HEIGHT = 1.45;

/** Aiming: the camera sits close behind the aim point over the Player's shoulder, zoomed in. */
const AIM_DISTANCE = 2.6;
const FIELD_OF_VIEW = 60;
const AIM_FIELD_OF_VIEW = 42;
/** How fast the camera moves into and out of the aiming view (1/s). */
const AIM_BLEND_RATE = 10;
/** Where the Pistol sits in the right hand, relative to the Player's feet: lowered, and raised to the eye when aiming. */
const PISTOL_LOWERED = new THREE.Vector3(PLAYER_SHAPE.radius + 0.08, 1.0, -0.15);
const PISTOL_RAISED = new THREE.Vector3(0.3, 1.45, -0.55);

/** In a Vehicle the camera sits further back, behind it. */
const VEHICLE_FRAMING: Framing = { pivotHeight: 1.3, distance: 7.5 };

const FOG_NEAR = 70;
const FOG_FAR = 380;

export interface Renderer {
  render(view: FrameView): void;
  /** Starts the visual reactions to what just happened (hits, knock-downs, Respawns). */
  handle(events: GameEvent[]): void;
}

/** Shoulder height of the placeholder Player's punching arm. */
const ARM_HEIGHT = 1.25;
const ARM_REACH = 0.55;

/** How far the punching arm is thrust out, 0..1, over a punch: quick out, slower back. */
function jab({ state, progress }: CombatSnapshot) {
  if (state !== 'punching') return 0;
  return progress < 0.35 ? progress / 0.35 : 1 - (progress - 0.35) / 0.65;
}

/** Ground surfaces (roads, sidewalks, beach, seabed…), one merged mesh per kind of surface. */
function createGround(district: DistrictLayout) {
  const ground = new THREE.Group();
  const slabsByKind = new Map<SurfaceKind, THREE.BufferGeometry[]>();
  for (const { kind, box } of district.solids) {
    if (kind !== 'edge' && kind !== 'building') addTo(slabsByKind, kind, boxGeometry(box));
  }
  for (const [kind, slabs] of slabsByKind) {
    ground.add(
      new THREE.Mesh(
        mergeGeometries(slabs),
        new THREE.MeshStandardMaterial({ color: PALETTE.surfaces[kind], flatShading: true, roughness: 0.9 }),
      ),
    );
  }
  return ground;
}

export function createRenderer(
  canvas: HTMLCanvasElement,
  district: DistrictLayout,
  initial: GameSnapshot,
): Renderer {
  // The composer renders into its own targets, so the canvas's own antialiasing would only cost time.
  const webgl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  webgl.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  webgl.toneMapping = THREE.ACESFilmicToneMapping;
  webgl.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(PALETTE.fog, FOG_NEAR, FOG_FAR);

  const sky = createSky();
  scene.add(sky);
  // Reflections (water, glass) come from the sky itself.
  const pmrem = new THREE.PMREMGenerator(webgl);
  const skyOnly = new THREE.Scene();
  skyOnly.add(createSky());
  scene.environment = pmrem.fromScene(skyOnly, 0.02).texture;
  scene.environmentIntensity = 0.6;
  pmrem.dispose();

  scene.add(new THREE.HemisphereLight(PALETTE.skyLight, PALETTE.groundLight, 1.1));
  const sunLight = new THREE.DirectionalLight(PALETTE.sunLight, 2.4);
  sunLight.position.copy(SUN_DIRECTION).multiplyScalar(100).setY(45);
  scene.add(sunLight);

  const ground = createGround(district);
  const buildings = createBuildings(district);
  const ocean = createOcean(district.waterLevel);
  scene.add(ground, buildings.group, ocean.object, createStreetDressing(district));

  // Placeholder Player: the simulation capsule with its origin at the feet, plus a "nose" showing where it faces.
  const player = new THREE.Group();
  const bodyGeometry = new THREE.CapsuleGeometry(PLAYER_SHAPE.radius, PLAYER_SHAPE.halfHeight * 2, 4, 12);
  bodyGeometry.translate(0, PLAYER_SHAPE.feetToCentre, 0);
  const bodyMaterial = new THREE.MeshStandardMaterial({ color: '#25d9e6', flatShading: true, transparent: true });
  const noseMaterial = new THREE.MeshStandardMaterial({ color: '#ff3d8b', transparent: true });
  player.add(new THREE.Mesh(bodyGeometry, bodyMaterial));
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.15, 0.3), noseMaterial);
  nose.position.set(0, NOSE_HEIGHT, -PLAYER_SHAPE.radius);
  player.add(nose);
  // Two fists, thrown as the snapshot's combat says.
  const fists = [-1, 1].map((side) => {
    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.2), noseMaterial);
    fist.position.set(side * (PLAYER_SHAPE.radius + 0.05), ARM_HEIGHT, -0.1);
    player.add(fist);
    return { fist, side };
  });
  scene.add(player);

  const pistolModel = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.16, 0.3),
    new THREE.MeshStandardMaterial({ color: PALETTE.pistol.body, metalness: 0.7, roughness: 0.3 }),
  );
  player.add(pistolModel);
  const muzzle = new THREE.Vector3();

  const dummies = createDummyModels(initial.dummies);
  const props = createPropModels(initial.props);
  const effects = createEffects();
  const shots = createShotEffects();
  scene.add(dummies.object, props.object, effects.object, shots.object);

  const vehicle = createVehicleModel();
  scene.add(vehicle.object);

  const thirdPerson = new ThirdPersonCamera(new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 1000), [
    ...ground.children,
    ...buildings.obstacles,
  ]);

  // 4x MSAA on the scene pass keeps edges clean without a separate antialiasing pass.
  const composer = new EffectComposer(
    webgl,
    new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }),
  );
  composer.addPass(new RenderPass(scene, thirdPerson.camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.75, 0.55, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    webgl.setSize(width, height, false);
    composer.setSize(width, height);
    thirdPerson.setAspect(width / height);
  };
  window.addEventListener('resize', resize);
  resize();

  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const look: Look = { yaw: 0, pitch: 0 };
  const startTime = performance.now();
  let lastFrame = startTime;
  /** 0 = normal view … 1 = fully in the aiming view. */
  let aimBlend = 0;
  const onFootPivot = new THREE.Vector3();
  const aimPivot = new THREE.Vector3();

  return {
    handle(events) {
      dummies.handle(events);
      props.handle(events);
      effects.handle(events);
      shots.handle(events, pistolModel.getWorldPosition(muzzle));
    },

    render({ previous, current, alpha }) {
      from.copy(previous.player.position);
      to.copy(current.player.position);
      player.position.lerpVectors(from, to, alpha);
      player.rotation.y = lerpAngle(previous.player.facing, current.player.facing, alpha);
      const { combat } = current.player;
      const thrust = jab(combat);
      for (const { fist, side } of fists) {
        const thrown = combat.hand === 'both' || combat.hand === (side > 0 ? 'right' : 'left');
        fist.position.z = -0.1 - (thrown ? thrust * ARM_REACH : 0);
      }

      const now = performance.now();
      const seconds = Math.min(0.1, (now - lastFrame) / 1000);
      lastFrame = now;
      dummies.update(current.dummies, seconds);
      props.update(current.props, seconds);
      effects.update(seconds);
      shots.update(seconds);

      const aiming = current.player.aiming;
      pistolModel.visible = current.player.weapon === 'pistol';
      pistolModel.position.copy(aiming ? PISTOL_RAISED : PISTOL_LOWERED);
      aimBlend += ((aiming ? 1 : 0) - aimBlend) * Math.min(1, AIM_BLEND_RATE * seconds);

      look.yaw = lerpAngle(previous.look.yaw, current.look.yaw, alpha);
      look.pitch = previous.look.pitch + (current.look.pitch - previous.look.pitch) * alpha;

      vehicle.update(previous.vehicle, current.vehicle, alpha);
      const seated = isSeated(current.player.mode);
      player.visible = !seated;

      let cameraDistance: number;
      if (seated) cameraDistance = thirdPerson.update(vehicle.object.position, look, VEHICLE_FRAMING);
      else {
        // Between the usual orbit and the aiming view, whose centre is exactly the line shots fly along.
        onFootPivot.copy(player.position).y += ON_FOOT_FRAMING.pivotHeight;
        aimPivot.lerpVectors(from.copy(previous.player.aimFrom), to.copy(current.player.aimFrom), alpha);
        cameraDistance = thirdPerson.update(onFootPivot.lerp(aimPivot, aimBlend), look, {
          pivotHeight: 0,
          distance: ON_FOOT_FRAMING.distance + (AIM_DISTANCE - ON_FOOT_FRAMING.distance) * aimBlend,
        });
      }
      const fov = FIELD_OF_VIEW + (AIM_FIELD_OF_VIEW - FIELD_OF_VIEW) * aimBlend;
      if (Math.abs(thirdPerson.camera.fov - fov) > 0.01) {
        thirdPerson.camera.fov = fov;
        thirdPerson.camera.updateProjectionMatrix();
      }
      const opacity = cameraDistance < SEE_THROUGH_DISTANCE ? 0.25 : 1;
      bodyMaterial.opacity = opacity;
      noseMaterial.opacity = opacity;

      // The sky follows the camera so its horizon never comes closer.
      sky.position.copy(thirdPerson.camera.position);
      ocean.update((performance.now() - startTime) / 1000);
      composer.render();
    },
  };
}
