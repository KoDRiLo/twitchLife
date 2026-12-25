import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BLAST,
  isFirearm,
  isSeated,
  PLAYER_TANK_GUN,
  VEHICLE_KINDS,
  VEHICLE_TYPES,
  type GameEvent,
  type GameSnapshot,
  type Look,
  type OfficerSnapshot,
  type PoliceCarSnapshot,
  type RivalSnapshot,
  type TrafficSnapshot,
  type Weapon,
} from '../game/game';
import { type CityLayout, type SolidKind, type WorldLayout } from '../game/district';
import { lerpAngle } from '../game/angles';
import { ON_FOOT_FRAMING, ThirdPersonCamera, type Framing } from './camera';
import { createVehicleFires } from './vehicleFire';
import { createVehicleModel } from './vehicleModel';
import { LIVERIES, painted } from './livery';
import { setHeadlights, type Headlight } from './headlights';
import { createSharedLights } from './sharedLights';
import { warmUp } from './warmUp';
import { createPlayerModel } from './playerModel';
import type { Assets } from './assets';
import { createDummyModels } from './dummyModels';
import { createOfficerModels, createPedestrianModels, createSoldierModels, createSwatModels } from './pedestrianModels';
import { createPropModels } from './propModels';
import { createEffects } from './effects';
import { createShotEffects } from './shotEffects';
import { createAirStrikeEffects } from './airStrikeEffects';
import { createBlastEffects } from './blastEffects';
import { toVector } from './vectors';
import type { FrameView } from './loop';
import { createOcean } from './scenery/ocean';
import { seabedHeight } from '../game/water';
import { createBuildings } from './scenery/buildings';
import { createMalls } from './scenery/mall';
import { createHomes } from './scenery/home';
import { createMansions } from './scenery/mansion';
import { createMilitaryBases } from './scenery/militaryBase';
import { createGreatBridge } from './scenery/greatBridge';
import { createSpeedway } from './scenery/speedway';
import { createBeyondFog } from './scenery/beyondFog';
import { createGarageDoors } from './scenery/garageDoors';
import { createDayAndNight } from './dayAndNight';
import { lightEverythingIndoors } from './scenery/indoorLight';
import { createParkingGarages } from './scenery/parkingGarage';
import { createHospitals } from './scenery/hospital';
import { createStreetDressing } from './scenery/streetDressing';
import { createBridgeAndFountains } from './scenery/bridgeAndFountain';
import { createWoodenFences } from './scenery/woodenFences';
import { createCornfields } from './scenery/cornfields';
import { createPierPosts } from './scenery/pier';
import { createIsland } from './scenery/island';
import { createClubs } from './scenery/club';
import { createPoliceStations } from './scenery/policeStation';
import { createTownBuildings } from './scenery/townBuildings';
import { createPickupModels } from './pickupModels';
import { createHarbour } from './scenery/harbour';
import { createGroveHouses } from './scenery/groveHouses';
import { PAVING_METRES, pavingTexture } from './scenery/paving';
import { GRANITE_METRES, graniteTexture, PLAZA_TILE_METRES, plazaTilesTexture } from './scenery/plazaTiles';
import { SAND_METRES, sandTexture } from './scenery/sand';
import { BOARDWALK_METRES, PLANK_METRES, boardwalkTexture, planksTexture } from './scenery/wood';
import { GRASS_METRES, grassTexture } from './scenery/grass';
import { CONCRETE_METRES, concreteTexture } from './scenery/concrete';
import { createHangarYard } from './scenery/hangarYard';
import { createBoulders } from './scenery/boulders';
import { createSeaRocks } from './scenery/seaRocks';
import { createRockyShores } from './scenery/rockyShore';
import { createQuaysides } from './scenery/quayside';
import { createCheckpoints } from './scenery/checkpoint';
import { createParkFurniture } from './scenery/parkFurniture';
import { createBeachLife } from './scenery/beachLife';
import { createContainerShips } from './scenery/containerShip';
import { PALETTE } from './scenery/palette';
import { addTo, projectUVs, solidFaces, solidGeometry } from './scenery/helpers';

/** Below this camera distance the Player turns see-through instead of filling the screen. */
const SEE_THROUGH_DISTANCE = 1.2;
/** Drowning, the camera turns about a point this far (m) over the water's surface. */
const DROWNING_PIVOT_ABOVE_WATER = 0.6;

/** Aiming: the camera sits close behind the aim point over the Player's shoulder, zoomed in. */
const AIM_DISTANCE = 2.6;
const FIELD_OF_VIEW = 60;
const AIM_FIELD_OF_VIEW = 42;
/** How fast the camera moves into and out of the aiming view (1/s). */
const AIM_BLEND_RATE = 10;
/**
 * The camera shaking (m, s): as hard as `blast` at a Blast right by the Player, `gun` at the Tank's gun firing right by
 * them, less and less further off, not at all `reach` off (a Blast reaching further than a shell's, as much further);
 * dying away to a third every `dies`.
 */
const CAMERA_SHAKE = { blast: 0.35, gun: 0.12, reach: 45, dies: 0.35 };
/** A fallen street lamp's globe smashes into `count` shards, flying on along the ground at `carry` of its speed. */
const GLOBE_SHARDS = { count: 12, carry: 0.4 };

/** In a Vehicle the camera sits further back, behind it: further still behind a long one. */
const VEHICLE_FRAMING: Framing = { pivotHeight: 1.3, distance: 7.5 };
/** The Vehicle length VEHICLE_FRAMING suits (m); longer or shorter ones move the camera back or in by as much. */
const FRAMED_LENGTH = 4.2;
const framingFor = (length: number): Framing => ({
  pivotHeight: VEHICLE_FRAMING.pivotHeight + Math.max(0, length - FRAMED_LENGTH) * 0.3,
  distance: VEHICLE_FRAMING.distance + (length - FRAMED_LENGTH),
});

const FOG_NEAR = 70;
const FOG_FAR = 380;
/** How near the camera Pickups are drawn (m). */
const PICKUPS_WITHIN = 170;

export interface Renderer {
  /** Readies all that may ever be drawn, so that nothing holds play up as it first comes into sight; `onProgress` gets 0..1. */
  prepare(onProgress: (fraction: number) => void): Promise<void>;
  render(view: FrameView): void;
  /** Starts the visual reactions to what just happened (hits, knock-downs, Respawns). */
  handle(events: GameEvent[]): void;
}

/** The colour of each kind of ground: the surfaces, and the Bridge's roadway, sidewalks and embankment. */
const GROUND_COLOURS: Partial<Record<SolidKind, string>> = {
  ...PALETTE.surfaces,
  'bridge-road': PALETTE.bridge.road,
  'bridge-sidewalk': PALETTE.bridge.sidewalk,
  embankment: PALETTE.bridge.embankment,
};

/**
 * Ground with a texture, each repeat covering so many metres, tinted by its colour (white keeps the texture's own):
 * paving stones on the sidewalks, tiles on the plazas, light granite on a terrace's steps, sand on the beach and the shelf under the shallows, boards on the piers, big ones across the promenade, grass on the parks and Fields, concrete in the Hangar Yard, on a Military Base's apron and on the quays (there on top only: see TOP_ONLY).
 */
const TEXTURED_GROUND: Partial<Record<SolidKind, { texture: 'paving' | 'tiles' | 'granite' | 'sand' | 'planks' | 'boardwalk' | 'grass' | 'concrete'; colour: string }>> = {
  sidewalk: { texture: 'paving', colour: '#ffffff' },
  plaza: { texture: 'tiles', colour: '#ffffff' },
  'terrace-steps': { texture: 'granite', colour: PALETTE.flowerBed.granite[0]! },
  'bridge-sidewalk': { texture: 'paving', colour: '#ffffff' },
  beach: { texture: 'sand', colour: PALETTE.surfaces.beach },
  'shallow-water': { texture: 'sand', colour: PALETTE.surfaces['shallow-water'] },
  pier: { texture: 'planks', colour: '#ffffff' },
  promenade: { texture: 'boardwalk', colour: '#ffffff' },
  park: { texture: 'grass', colour: PALETTE.surfaces.park },
  lawn: { texture: 'grass', colour: PALETTE.surfaces.lawn },
  pool: { texture: 'tiles', colour: PALETTE.surfaces.pool },
  concrete: { texture: 'concrete', colour: PALETTE.surfaces.concrete },
  apron: { texture: 'concrete', colour: PALETTE.surfaces.apron },
  quay: { texture: 'concrete', colour: PALETTE.surfaces.quay },
  field: { texture: 'grass', colour: PALETTE.surfaces.field },
  cornfield: { texture: 'sand', colour: PALETTE.surfaces.cornfield },
};
const TEXTURES = {
  paving: { make: pavingTexture, metres: PAVING_METRES },
  tiles: { make: plazaTilesTexture, metres: PLAZA_TILE_METRES },
  granite: { make: graniteTexture, metres: GRANITE_METRES },
  sand: { make: sandTexture, metres: SAND_METRES },
  planks: { make: planksTexture, metres: PLANK_METRES },
  boardwalk: { make: boardwalkTexture, metres: BOARDWALK_METRES },
  grass: { make: grassTexture, metres: GRASS_METRES },
  concrete: { make: concreteTexture, metres: CONCRETE_METRES },
};

/** What a Bridge is built of: its roadway and sidewalks only on top, concrete under and round them and the embankment. */
const BRIDGE_STRUCTURE: ReadonlySet<SolidKind> = new Set(['bridge-road', 'bridge-sidewalk', 'embankment']);
/** Ground whose texture is only on top: its sides, along the water, plain (the quaysides' walls are drawn over them). */
const TOP_ONLY: ReadonlySet<SolidKind> = new Set(['quay', 'concrete']);

/**
 * Ground surfaces (roads, sidewalks, beach, seabed, the Bridge…), one merged mesh per kind of ground; the Bridge's
 * concrete (the undersides and edges of its deck and ramps, and the embankment under them) in one more.
 */
function createGround(world: WorldLayout) {
  const ground = new THREE.Group();
  const slabsByColour = new Map<string, THREE.BufferGeometry[]>();
  const slabsByKind = new Map<SolidKind, THREE.BufferGeometry[]>();
  const bridgeConcrete: THREE.BufferGeometry[] = [];
  for (const solid of world.solids) {
    // The rocks' floor lies under their uneven ground, which is drawn instead (see createRockyShores).
    if (solid.kind === 'rocks') continue;
    const colour = GROUND_COLOURS[solid.kind];
    let surface: THREE.BufferGeometry = solidGeometry(solid);
    if (BRIDGE_STRUCTURE.has(solid.kind)) {
      const { top, rest } = solidFaces(solid);
      bridgeConcrete.push(rest);
      if (solid.kind === 'embankment') continue;
      surface = top;
    } else if (TOP_ONLY.has(solid.kind)) {
      const { top, rest } = solidFaces(solid);
      addTo(slabsByColour, PALETTE.quayside.wall, rest);
      surface = top;
    }
    if (TEXTURED_GROUND[solid.kind]) addTo(slabsByKind, solid.kind, surface);
    else if (colour) addTo(slabsByColour, colour, surface);
  }
  if (bridgeConcrete.length > 0) {
    const geometry = mergeGeometries(bridgeConcrete);
    projectUVs(geometry, CONCRETE_METRES);
    ground.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: concreteTexture(), color: PALETTE.bridge.concrete, roughness: 0.9 })));
  }
  for (const [colour, slabs] of slabsByColour) {
    ground.add(
      new THREE.Mesh(mergeGeometries(slabs), new THREE.MeshStandardMaterial({ color: colour, flatShading: true, roughness: 0.9 })),
    );
  }
  const textures = new Map<keyof typeof TEXTURES, THREE.Texture>();
  for (const [kind, slabs] of slabsByKind) {
    const { texture, colour } = TEXTURED_GROUND[kind]!;
    const { make, metres } = TEXTURES[texture];
    if (!textures.has(texture)) textures.set(texture, make());
    const geometry = mergeGeometries(slabs);
    projectUVs(geometry, metres);
    ground.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: textures.get(texture)!, color: colour, roughness: 0.9 })));
  }
  return ground;
}

export function createRenderer(
  canvas: HTMLCanvasElement,
  city: CityLayout,
  initial: GameSnapshot,
  assets: Assets,
): Renderer {
  // The composer renders into its own targets, so the canvas's own antialiasing would only cost time.
  const webgl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  webgl.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  // Asking after each shader's faults waits for the card to be done with it: over a second as the game loads.
  webgl.debug.checkShaderErrors = import.meta.env.DEV;
  webgl.toneMapping = THREE.ACESFilmicToneMapping;
  webgl.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const fog = new THREE.Fog('#000000', FOG_NEAR, FOG_FAR);
  scene.fog = fog;
  // The sky, its light and the City's lights, all as the Time of Day has them.
  lightEverythingIndoors(); // before anything is drawn: Vehicles and people indoors are lit by the lamps there
  const dayAndNight = createDayAndNight(scene, webgl, fog);
  const shareLights = createSharedLights(webgl);

  const ground = createGround(city);
  const buildings = createBuildings(city);
  const ocean = createOcean(city.waterLevel, city.bounds, (point) => seabedHeight(city, point), ({ x, z }) =>
    city.districts.some(({ centre, width, depth }) => Math.abs(x - centre.x) <= width / 2 && Math.abs(z - centre.z) <= depth / 2),
  );
  const harbour = createHarbour(city);
  const houses = createGroveHouses(city, assets.palmGrove);
  const island = createIsland(city);
  const boulders = createBoulders(city);
  const seaRocks = createSeaRocks(city, assets.seaRocks);
  const rockyShores = createRockyShores(city);
  const quaysides = createQuaysides(city);
  const ships = createContainerShips(city, assets.anchor);
  const yard = createHangarYard(city);
  const checkpoints = createCheckpoints(city);
  const malls = createMalls(city, assets.mall, assets['race-future']);
  const hospitals = createHospitals(city, { building: assets.hospital, props: assets.hospitalProps });
  const homes = createHomes(city);
  const mansions = createMansions(city, assets.mansionProps);
  const garageDoors = createGarageDoors(city);
  scene.add(mansions.group, garageDoors.group);
  const clubs = createClubs(city, assets.clubProps);
  const policeStations = createPoliceStations(city, { building: assets.policeStation, props: assets.policeStationProps });
  const townBuildings = createTownBuildings(city, assets);
  const militaryBases = createMilitaryBases(city, assets.militaryBase, assets.fighter);
  const greatBridge = createGreatBridge(city, assets.greatBridge);
  const speedway = createSpeedway(city, assets.speedway);
  scene.add(policeStations.group, townBuildings.group, militaryBases.group, greatBridge.group, speedway.group);
  const parkingGarages = createParkingGarages(city);
  const streetDressing = createStreetDressing(city);
  scene.add(ground, buildings.group, ocean.object, streetDressing.group, createBridgeAndFountains(city), createWoodenFences(city), createPierPosts(city), harbour.group, houses.group, island.group, rockyShores.group, quaysides.group, boulders.group, seaRocks.group, ships.group, yard.group, checkpoints.group, hospitals.group, homes.group, clubs.group, malls.group, parkingGarages.group, createParkFurniture(city), createBeachLife(city), createCornfields(city));
  /** What may be left out beyond the fog: not the sea, which reaches to the horizon, nor the ships, whose containers move. */
  const scenery = scene.children.filter((object) => object !== ocean.object && object !== ships.group);

  // The Player: an animated character with its origin at the feet, facing -Z.
  const player = new THREE.Group();
  const character = createPlayerModel(assets.player, assets.playerMoves, { weapons: assets.weapons, armyGear: assets.armyGear });
  player.add(character.object);
  scene.add(player);

  const muzzle = new THREE.Vector3();

  const pedestrians = createPedestrianModels({ male: assets.pedestrianMale, female: assets.pedestrianFemale }, assets.playerMoves);
  const officers = createOfficerModels({ male: assets.pedestrianMale, female: assets.pedestrianFemale }, assets.playerMoves, assets.policeCap);
  const swat = createSwatModels({ male: assets.pedestrianMale, female: assets.pedestrianFemale }, assets.playerMoves, assets.swatGear);
  const soldiers = createSoldierModels({ male: assets.pedestrianMale, female: assets.pedestrianFemale }, assets.playerMoves, assets.armyGear, assets.swatGear);
  scene.add(pedestrians.object, officers.object, swat.object, soldiers.object);

  const dummies = createDummyModels(initial.dummies);
  const props = createPropModels(initial.props);
  const pickups = createPickupModels(assets.pickups, { weapons: assets.weapons, armyGear: assets.armyGear });
  /** The Weapon in the Player's hand when last drawn: their shots leave its muzzle. */
  let latestWeapon: Weapon | undefined;
  scene.add(pickups.object);
  const effects = createEffects();
  const shots = createShotEffects();
  const blasts = createBlastEffects(assets.armyGear);
  const airStrike = createAirStrikeEffects(assets.fighter, (at) => blasts.trail(at));
  const fires = createVehicleFires();
  scene.add(dummies.object, props.object, effects.object, shots.object, blasts.object, airStrike.object, fires.object);
  const beyondFog = createBeyondFog(scenery, FOG_FAR);
  /** How far off `point` is (m) from the camera, where it was last frame. */
  const fromCamera = (point: { x: number; z: number }) => Math.hypot(point.x - thirdPerson.camera.position.x, point.z - thirdPerson.camera.position.z);
  /** Whether what stands at `point` is near enough to the camera (where it was last frame) to show through the fog. */
  const showing = (point: { x: number; z: number }) => fromCamera(point) < FOG_FAR + 10;
  /** A Pickup is too small to be made out from further off. */
  const pickupShowing = (point: { x: number; z: number }) => fromCamera(point) < PICKUPS_WITHIN;
  /** How hard the camera shakes now (m), from a Blast or the Tank's gun near the Player; it dies away. */
  let shaking = 0;
  const shake = new THREE.Vector3();

  // Every Vehicle, in the snapshot's order (it never changes).
  const vehicles = initial.vehicles.map(({ kind }) => createVehicleModel(assets[kind], VEHICLE_TYPES[kind]));
  for (const vehicle of vehicles) scene.add(vehicle.object);
  /** The Vehicles in Traffic, the police cars and the Rivals', by `traffic:<id>`, `police:<id>` or `rival:<id>`: each made as it appears, and taken away as it goes. */
  const traffic = new Map<string, ReturnType<typeof createVehicleModel>>();
  /** The GT racer in each Rival's livery. */
  const rivalCars = city.speedway ? LIVERIES.map((livery) => painted(assets['race-gt'], livery)) : [];
  /** One of everything that comes only in play (see warmUp), kept for as long as the game runs. */
  const samples: THREE.Object3D[] = [];
  const headlights: Headlight[] = [];
  dayAndNight.collectCityLights();
  dayAndNight.update(initial.timeOfDay, new THREE.Vector3());

  const thirdPerson = new ThirdPersonCamera(new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 1000), [
    ...ground.children,
    ...buildings.obstacles,
    ...malls.obstacles,
    ...harbour.obstacles,
    ...houses.obstacles,
    ...island.obstacles,
    ...boulders.obstacles,
    ...seaRocks.obstacles,
    ...rockyShores.obstacles,
    ...quaysides.obstacles,
    ...ships.obstacles,
    ...yard.obstacles,
    ...checkpoints.obstacles,
    ...hospitals.obstacles,
    ...homes.obstacles,
    ...mansions.obstacles,
    ...clubs.obstacles,
    ...policeStations.obstacles,
    ...townBuildings.obstacles,
    ...militaryBases.obstacles,
    ...greatBridge.obstacles,
    ...speedway.obstacles,
    ...parkingGarages.obstacles,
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
    async prepare(onProgress) {
      const cars = [...VEHICLE_KINDS.map((kind) => createVehicleModel(assets[kind], VEHICLE_TYPES[kind])), ...rivalCars.map((car) => createVehicleModel(car, VEHICLE_TYPES['race-gt']))];
      samples.push(
        ...cars.map(({ object }) => object),
        ...[pedestrians, officers, swat, soldiers].flatMap((crowd) => crowd.samples()),
        // The smoke of Blasts and fires, and a shot's streak.
        new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false })),
        new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]), new THREE.LineBasicMaterial({ transparent: true })),
      );
      shareLights();
      await warmUp(webgl, scene, thirdPerson.camera, composer.renderTarget1, samples, onProgress);
      // And once as every frame is, with the glow over it.
      composer.render();
    },

    handle(events) {
      character.handle(events);
      dummies.handle(events);
      pedestrians.handle(events);
      officers.handle(events);
      swat.handle(events);
      soldiers.handle(events);
      props.handle(events);
      blasts.handle(events);
      for (const event of events) {
        // A Blast near the Player shakes the camera, the nearer the harder; the Tank's gun firing near them, a little.
        if (event.type === 'blast') {
          const reach = (CAMERA_SHAKE.reach * event.radius) / BLAST.radius;
          shaking = Math.max(shaking, CAMERA_SHAKE.blast * Math.max(0, 1 - player.position.distanceTo(toVector(event.at)) / reach));
        }
        if (event.type === 'tank-fired') shaking = Math.max(shaking, CAMERA_SHAKE.gun * Math.max(0, 1 - player.position.distanceTo(toVector(event.from)) / CAMERA_SHAKE.reach));
        if (event.type === 'street-lamp-knocked-down') streetDressing.knockDown(event.lamp);
        // Its shards fly on the way the globe went, along the ground: what it struck stopped it going down.
        if (event.type === 'street-lamp-globe-smashed') {
          const { at, velocity, ground } = event;
          props.shards(at, { x: velocity.x * GLOBE_SHARDS.carry, y: 0, z: velocity.z * GLOBE_SHARDS.carry }, streetDressing.globeGlass, GLOBE_SHARDS.count, ground);
        }
        if (event.type === 'respawn' && event.subject === 'street-lamp') streetDressing.standUp(event.landmark);
      }
      effects.handle(events);
      // A shot leaves the muzzle of the Firearm in hand (the Pistol's, with none).
      const held = latestWeapon && isFirearm(latestWeapon) ? latestWeapon : 'pistol';
      shots.handle(events, character.firearms[held].muzzle.getWorldPosition(muzzle));
    },

    render({ previous, current, alpha }) {
      from.copy(previous.player.position);
      to.copy(current.player.position);
      player.position.lerpVectors(from, to, alpha);
      player.rotation.y = lerpAngle(previous.player.facing, current.player.facing, alpha);

      const now = performance.now();
      const seconds = Math.min(0.1, (now - lastFrame) / 1000);
      lastFrame = now;
      dummies.update(current.dummies, seconds);
      pedestrians.update(previous.pedestrians, current.pedestrians, alpha, seconds);
      // The Police Officers in uniform, the SWAT in armour and the Soldiers in camouflage, each drawn as they look.
      const inUniform = (officer: OfficerSnapshot) => officer.force === 'police';
      const inArmour = (officer: OfficerSnapshot) => officer.force === 'swat';
      const inCamouflage = (officer: OfficerSnapshot) => officer.force === 'army';
      officers.update(previous.officers.filter(inUniform), current.officers.filter(inUniform), alpha, seconds);
      swat.update(previous.officers.filter(inArmour), current.officers.filter(inArmour), alpha, seconds);
      soldiers.update(previous.officers.filter(inCamouflage), current.officers.filter(inCamouflage), alpha, seconds);
      props.update(current.props, seconds);
      streetDressing.update(previous.fallenLamps, current.fallenLamps, alpha);
      pickups.update(current.pickups, seconds, pickupShowing);
      garageDoors.update(current.garageDoors);
      effects.update(seconds);
      shots.update(seconds);
      // The camera where it was last frame: near enough.
      blasts.update(seconds, previous.shells, current.shells, alpha, thirdPerson.camera.position);
      airStrike.update(previous.strike, current.strike, alpha);

      const aiming = current.player.aiming;
      character.hold(current.player.weapon);
      latestWeapon = current.player.weapon;
      aimBlend += ((aiming ? 1 : 0) - aimBlend) * Math.min(1, AIM_BLEND_RATE * seconds);

      look.yaw = lerpAngle(previous.look.yaw, current.look.yaw, alpha);
      look.pitch = previous.look.pitch + (current.look.pitch - previous.look.pitch) * alpha;

      // After dark, a Vehicle's lights are on while someone is at its wheel (a Driver in Traffic always is).
      const dark = dayAndNight.vehicleLightsOn();
      vehicles.forEach((vehicle, index) => {
        const parked = current.vehicles[index]!;
        vehicle.update(previous.vehicles[index]!, parked, alpha);
        vehicle.object.visible = showing(parked.position);
        vehicle.setCondition(parked.condition, seconds);
        vehicle.setLights(dark && parked.occupied);
        vehicle.setDriver(parked.occupied);
        vehicle.setBeacons(parked.beacons, now / 1000);
        if (parked.turret !== undefined) vehicle.setTurret(lerpAngle(previous.vehicles[index]!.turret ?? parked.turret, parked.turret, alpha));
        vehicle.seenFrom(fromCamera(vehicle.object.position));
        fires.show(vehicle.object, VEHICLE_TYPES[parked.kind], parked.condition);
      });
      // The police cars hunting the Player flash their Beacons, as a parked one with its Beacons on does.
      const byDriver: { key: string; car: PoliceCarSnapshot | TrafficSnapshot | RivalSnapshot; beacons: boolean }[] = [
        ...current.traffic.map((car) => ({ key: `traffic:${car.id}`, car, beacons: false })),
        ...current.police.map((car) => ({ key: `police:${car.id}`, car, beacons: car.beacons })),
        ...(current.race?.rivals ?? []).map((car) => ({ key: `rival:${car.id}`, car, beacons: false })),
      ];
      const drivenBefore = new Map<string, PoliceCarSnapshot | TrafficSnapshot | RivalSnapshot>([
        ...previous.traffic.map((car) => [`traffic:${car.id}`, car] as const),
        ...previous.police.map((car) => [`police:${car.id}`, car] as const),
        ...(previous.race?.rivals ?? []).map((car) => [`rival:${car.id}`, car] as const),
      ]);
      for (const { key, car, beacons } of byDriver) {
        let model = traffic.get(key);
        if (!model) {
          model = createVehicleModel('rival' in car ? rivalCars[car.rival]! : assets[car.kind], VEHICLE_TYPES[car.kind]);
          model.setDriver(true);
          scene.add(model.object);
          traffic.set(key, model);
        }
        const before = drivenBefore.get(key) ?? car;
        model.update(before, car, alpha);
        model.setCondition(car.condition, seconds);
        model.setLights(dark);
        model.setBeacons(beacons, now / 1000);
        model.seenFrom(fromCamera(model.object.position));
        fires.show(model.object, VEHICLE_TYPES[car.kind], car.condition);
        // A Tank's turret turns to the Player.
        if ('turret' in car && car.turret !== undefined) model.setTurret(lerpAngle(('turret' in before && before.turret) || car.turret, car.turret, alpha));
      }
      for (const [key, model] of traffic) {
        if (byDriver.some((each) => each.key === key)) continue;
        scene.remove(model.object);
        traffic.delete(key);
      }
      fires.update(seconds, thirdPerson.camera.position);
      // The headlights that are on light the City round them.
      let lit = 0;
      for (const model of [...vehicles, ...traffic.values()]) {
        headlights[lit] ??= { origin: new THREE.Vector3(), forward: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3() };
        if (model.headlight(headlights[lit]!)) lit += 1;
      }
      setHeadlights(headlights.slice(0, lit), thirdPerson.camera.position);
      const driven = vehicles[current.vehicles.findIndex(({ id }) => id === current.player.vehicle)];
      const seated = isSeated(current.player.mode);
      player.visible = !seated;
      character.update(current.player, look.pitch, seconds, seated);

      let cameraDistance: number;
      if (seated && driven) {
        const framing = framingFor(driven.length);
        // Driving a Tank, about the point its gun is aimed from: what is in the middle of the screen is what it fires at.
        if (current.player.tankGun) framing.pivotHeight = PLAYER_TANK_GUN.sight;
        cameraDistance = thirdPerson.update(driven.object.position, look, framing);
      }
      else {
        // Between the usual orbit and the aiming view, whose centre is exactly the line shots fly along.
        onFootPivot.copy(player.position).y += ON_FOOT_FRAMING.pivotHeight;
        // Drowning, the Player is held under the surface: the camera stays above it, looking at their arms.
        if (current.player.movement === 'drowning') onFootPivot.y = Math.max(onFootPivot.y, city.waterLevel + DROWNING_PIVOT_ABOVE_WATER);
        aimPivot.lerpVectors(from.copy(previous.player.aimFrom), to.copy(current.player.aimFrom), alpha);
        cameraDistance = thirdPerson.update(onFootPivot.lerp(aimPivot, aimBlend), look, {
          pivotHeight: 0,
          distance: ON_FOOT_FRAMING.distance + (AIM_DISTANCE - ON_FOOT_FRAMING.distance) * aimBlend,
        });
      }
      if (shaking > 0.001) {
        thirdPerson.camera.position.add(shake.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(2 * shaking));
        shaking *= Math.exp(-seconds / CAMERA_SHAKE.dies);
      }
      const fov = FIELD_OF_VIEW + (AIM_FIELD_OF_VIEW - FIELD_OF_VIEW) * aimBlend;
      if (Math.abs(thirdPerson.camera.fov - fov) > 0.01) {
        thirdPerson.camera.fov = fov;
        thirdPerson.camera.updateProjectionMatrix();
      }
      const opacity = cameraDistance < SEE_THROUGH_DISTANCE ? 0.25 : 1;
      character.setOpacity(opacity);

      dayAndNight.update(current.timeOfDay, thirdPerson.camera.position);
      beyondFog.update(thirdPerson.camera.position);
      const sinceStart = (performance.now() - startTime) / 1000;
      ocean.update(sinceStart);
      island.update(sinceStart);
      clubs.update(sinceStart, thirdPerson.camera.position);
      malls.update(sinceStart);
      militaryBases.update(sinceStart);
      speedway.update(current.race, sinceStart, thirdPerson.camera.position);
      const people = [player.position, ...current.officers.map(({ position }) => position), ...current.pedestrians.map(({ position }) => position)];
      hospitals.update(seconds, thirdPerson.camera.position, people);
      policeStations.update(seconds, thirdPerson.camera.position, people);
      ships.update(current.dockWork.map((clock, index) => {
        const before = previous.dockWork[index] ?? clock;
        return before + (clock - before) * alpha;
      }));
      shareLights();
      composer.render();
    },
  };
}
