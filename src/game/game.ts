import RAPIER from '@dimforge/rapier3d-compat';
import { angleBetween, lerpAngle } from './angles';
import { namedPlaces, playerRespawn, playerStart, vehicleParkings, type WorldLayout } from './district';
import { groundDistance, scaled, type Vec3 } from './geometry';
import { canFight, DEATH, FIREARM_KINDS, GRAVITY, NO_INPUT, STEP_SECONDS, type DamageCause, type Firearm, type GameEvent, type GameSnapshot, type InputFrame, type LandmarkName, type Look, type PickupKind } from './model';
import { clamp } from './numbers';
import { createPlayerBody } from './player';
import { createVehicleBody, type DriverControls, type VehicleBody } from './vehicle';
import { crashWear } from './vehicleHealth';
import { createVehicleSeat, type SeatVehicle } from './vehicleSeat';
import { VEHICLE_TYPES, type VehicleKind } from './vehicleTypes';
import { createTargets } from './targets';
import { hillMesh } from './island';
import { rockyShoreMesh } from './rockyShore';
import { addFixtures } from './fixtures';
import { createCombat } from './combat';
import { createVehicleRespawn } from './vehicleRespawn';
import { isOutOfDepth } from './water';
import { crashDamage, DROWNING_DAMAGE_PER_SECOND, fallDamage, sufferDamage } from './damage';
import { createTimeOfDay, TIME_OF_DAY } from './timeOfDay';
import { DESTINATION_REACHED } from './destination';
import { createPedestrians } from './pedestrians';
import { createTraffic } from './traffic';
import { createRace } from './race';
import { hittables, type Hittables } from './hits';
import { createPickups, PICKUP, type Give } from './pickups';
import { createGarageDoors, garageDoorways } from './garageDoor';
import { createDockWork } from './dockWork';
import { createWanted } from './wanted';
import { createPolice } from './police';
import { createRoadblock } from './roadblock';
import { BUSTED, createArrest } from './busted';
import { createOfficers, OFFICER_PISTOL } from './officers';
import { createAirStrike } from './airStrike';
import { BLAST, createBlasts } from './blast';
import { createTankGuns, PLAYER_TANK_GUN } from './tankGun';
import { inArea } from './designs';

export * from './model';
export { PLAYER_SHAPE, RUN_SPEED, WALK_SPEED } from './player';
export { MODEL_SCALE as VEHICLE_MODEL_SCALE, VEHICLE_KINDS, VEHICLE_TYPES, type VehicleKind, type VehicleType } from './vehicleTypes';
export { DUMMY_SHAPE, PROP_SHAPES, type PropShape } from './targets';
export type { PropKind } from './district';
export { FIXTURE_SHAPES, STREET_LAMP, fixtureRotation, type Fixture, type FixtureKind } from './fixtures';
export { FALLEN_LAMP } from './fallenLamps';
export type { Vec3 } from './geometry';
export { DROPPED, PICKUP } from './pickups';
export { GARAGE_DOOR } from './garageDoor';
export { craneWork, DOCK_WORK, stackCell, workingCranes, type CraneWorkPose, type WorkingCrane } from './dockWork';
export { AMMO, FIREARMS, PISTOL_DAMAGE, type FirearmSpec } from './firearms';
export { TRAFFIC, DRIVING, HONKING, TRAFFIC_KINDS, type TrafficSnapshot } from './traffic';
export type { HornTone, SirenTone } from './vehicleTypes';
export { FLEEING as PEDESTRIAN_FLEEING, PEDESTRIAN_SHAPE, WALKING as PEDESTRIAN_WALKING, type PedestrianSnapshot, type PedestrianState } from './pedestrians';
export { RAGDOLL_PARTS, type RagdollPart, type RagdollPose } from './ragdoll';
export { CRIME_POINTS, TOP_WANTED_LEVEL, WANTED, wantedLevelOf, type WantedLevelCause } from './wanted';
export { ARMY_TRUCK, POLICE, RAMMING_FROM, SWAT_VAN, TANK, type PoliceCarSnapshot } from './police';
export { BUSTED } from './busted';
export {
  ARMED,
  OFFICER_PISTOL,
  GARRISON,
  OFFICERS,
  officerAccuracy,
  SOLDIER_RIFLE,
  soldierAccuracy,
  SOLDIERS,
  SWAT,
  SWAT_PISTOL,
  swatAccuracy,
  type Force,
  type OfficerSnapshot,
  type OfficerState,
} from './officers';
export { BLAST, blastDamage, blastWear } from './blast';
export { CRASH_WEAR, crashWear, VEHICLE_HEALTH } from './vehicleHealth';
export { VEHICLE_HEALTHS } from './vehicleTypes';
export { PLAYER_TANK_GUN, TANK_GUN, type ShellSnapshot } from './tankGun';
export { RACE, RIVALS, type RacePhase, type RaceSnapshot, type RivalSnapshot, type Standing } from './race';
export { FIGHTER, type AirStrikeSnapshot, type FlyingSnapshot } from './airStrike';

const PLAYER_MAX_HEALTH = 100;
/** Where the Player's chest is (m over their feet, or over their seat in a Vehicle): where a bullet strikes them. */
const STANDING_CHEST = 1.3;
const SEATED_CHEST = 0.8;
/** The most Armor the Player can have: what an Armor Pickup gives. */
export const PLAYER_MAX_ARMOR = 100;
/**
 * Drowning, the Player struggles this far (m) under the water's surface, measured to their feet: their head just
 * under it, their raised arms out of it. From deeper, they come straight up to it.
 */
const DROWNING_DEPTH = 1.5;
/** How fast (m/s) a Drowning Player sinks to DROWNING_DEPTH. */
const SINK_SPEED = 1.5;
const PITCH_MIN = -1.0;
const PITCH_MAX = 0.6;
/** At this ground speed (m/s) or more the Vehicle rams: it smashes through Breakable Props and knocks Target Dummies and Pedestrians down. */
const RAMMING_SPEED = 5;
/** Ramming looks this many steps ahead along the Vehicle's way, so it breaks what it hits before bumping into it. */
const RAMMING_LOOKAHEAD_STEPS = 2;
/** …and this far (m) around the chassis there. */
const RAMMING_MARGIN = 0.1;

/** The kinds of Vehicle of those who hunt the Player: blowing one up is a Crime. */
const HUNTERS_VEHICLES: readonly VehicleKind[] = ['police', 'swat-van', 'army-truck', 'army-jeep'];
/** A Driver jumps out of their Burning Vehicle beside its door, this far (m) out from its side: theirs first, then the other. */
const DRIVER_DOOR = { out: 0.6, ahead: -0.2 };

/** In a Vehicle the look swings back behind it once the mouse has been still this long (s)… */
const LOOK_RECENTRE_DELAY = 1;
/** …at this rate (1/s)… */
const LOOK_RECENTRE_RATE = 3;
/** …to this pitch: slightly down at the road. */
const VEHICLE_LOOK_PITCH = -0.15;

export interface Game {
  step(input: InputFrame): void;
  snapshot(): GameSnapshot;
  /** Returns every event since the last call, oldest first, and forgets them. */
  drainEvents(): GameEvent[];
  /** Sets the Time of Day, in minutes since midnight (for checks and the dev handle, not for the Player). */
  setTimeOfDay(minutes: number): void;
  /** Stops the Time of Day where it is, or lets it run on again. */
  freezeTimeOfDay(frozen: boolean): void;
  /** Makes the named place `place` the Destination, or clears it if it is the Destination already. */
  chooseDestination(place: LandmarkName): void;
  /** Puts the Player, on foot, with their feet at `feet` (for checks and the dev handle, not for the Player). */
  placePlayer(feet: Vec3): void;
  /**
   * Puts a Vehicle of `kind` in Traffic on the road lane nearest `at`, going at `speed`, and gives its id; with
   * `appearing` false, no other Traffic appears of itself (for checks and the dev handle, not for the Player).
   */
  placeTraffic(kind: VehicleKind, at: { x: number; z: number }, speed?: number): number | undefined;
  setTrafficAppearing(appearing: boolean): void;
  /** Sets the Player's Wanted Level to `stars` at once (for checks and the dev handle, not for the Player). */
  setWantedLevel(stars: number): void;
  /** Sets off a Blast at `at`, as a Tank's shell bursting there would (for checks and the dev handle, not for the Player). */
  blastAt(at: Vec3): void;
  /**
   * Wears the Vehicle nearest `near` (within 10 m) down by `amount` of Health, as the Player's bullets would; gives its
   * kind, if there was one (for checks and the dev handle, not for the Player).
   */
  wearVehicle(near: Vec3, amount: number): VehicleKind | undefined;
}

let rapierReady: Promise<void> | undefined;

function initRapier(): Promise<void> {
  rapierReady ??= RAPIER.init();
  return rapierReady;
}

/** Driver controls from an InputFrame: forward/back is throttle, left/right steers. */
const driverControls = (input: InputFrame): DriverControls => ({
  throttle: clamp(input.move.z, -1, 1),
  steer: clamp(-input.move.x, -1, 1),
  handbrake: input.handbrake,
});

/** The physics world of a layout, with everything solid in it: ground, buildings, hills, shores, fixtures. Call after RAPIER is ready. */
export function buildWorld(layout: WorldLayout): RAPIER.World {
  const world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
  world.timestep = STEP_SECONDS;
  // The solids merged into one compound collider per CHUNK-metre square of ground: a few dozen colliders, not
  // thousands, which Rapier steps far faster.
  const CHUNK = 64;
  const chunks = new Map<string, typeof layout.solids>();
  for (const solid of layout.solids) {
    const key = `${Math.floor(solid.box.center.x / CHUNK)},${Math.floor(solid.box.center.z / CHUNK)}`;
    const chunk = chunks.get(key);
    if (chunk) chunk.push(solid);
    else chunks.set(key, [solid]);
  }
  for (const solids of chunks.values()) {
    world.createCollider(
      RAPIER.ColliderDesc.compound(
        solids.map(({ box: { halfExtents: h } }) => new RAPIER.Cuboid(h.x, h.y, h.z)),
        solids.map(({ box: { center } }) => center),
        solids.map(({ rotation }) => rotation ?? { x: 0, y: 0, z: 0, w: 1 }),
      ),
    );
  }

  for (const hill of layout.hills) {
    const { vertices, indices } = hillMesh(hill);
    world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices));
  }
  for (const shore of layout.rockyShores) {
    const { vertices, indices } = rockyShoreMesh(shore);
    world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices));
  }

  addFixtures(world, layout);
  return world;
}

/** Starts a simulation of a built City (or one District on its own); the Player starts on its player-start Landmark. */
export async function createGame(layout: WorldLayout): Promise<Game> {
  await initRapier();

  const world = buildWorld(layout);

  const start = playerStart(layout);
  const player = createPlayerBody(world, start.position);
  player.face(start.heading ?? 0);
  /** Every Vehicle, parked on its Landmark (its id), with its Respawn there. */
  const vehicles = vehicleParkings(layout).map((parking) => {
    const body = createVehicleBody(world, VEHICLE_TYPES[parking.vehicle], parking.position, parking.heading);
    /** It lies in water too deep to drive out of. */
    const sunk = () => isOutOfDepth(layout, body.position());
    /** Its Beacons are on: switched on by its driver, they stay on until switched off or it Respawns. */
    const beacons: boolean = false;
    /** Nobody gets into one sunk, or blown up. */
    const usable = () => !sunk() && body.health.condition() !== 'wreck';
    /** One of a Military Base's: its garrison does not let the Player have it. */
    const guarded = layout.militaryBases.some(({ area }) => inArea(area, parking.position));
    return { id: parking.name, guarded, body, sunk, usable, respawn: createVehicleRespawn(body, parking, sunk), beacons };
  });
  /** The Player starts looking the way they face. */
  const look: Look = { yaw: start.heading ?? 0, pitch: 0 };
  let health = PLAYER_MAX_HEALTH;
  /** The Player starts without Armor. */
  let armor = 0;
  let tick = 0;
  let events: GameEvent[] = [];
  /** The events since the Pedestrians last heard: what may scare them. */
  let unheard: GameEvent[] = [];
  const emit = (event: GameEvent) => {
    events.push(event);
    unheard.push(event);
  };
  /** Set once the Player's Health runs out: how long until their Respawn. */
  let death: { secondsLeft: number } | undefined;
  /** Set once the police catch the Player: how long until they are brought out before a Police Station. */
  let busted: { secondsLeft: number } | undefined;
  /** The Player's Wanted Level, from their Crimes. */
  const wanted = createWanted();
  /** A Crime of the Player's; dead or Busted they do none, whatever of their doing goes on without them (a Blast, say). */
  const crime: typeof wanted.crime = (...args) => {
    if (!death && !busted) wanted.crime(...args);
  };
  /** How long the Player has been held still with the police by them. */
  const arrest = createArrest();
  /** Where the Player's feet were the step before: how fast they go on foot. */
  let lastFeet = player.feet();
  /**
   * Takes `amount` of Damage: from a fall or a crash Armor takes what it can first, and Health the rest; Drowning takes
   * Health only. At no Health left, Death.
   */
  const takeDamage = (amount: number, cause: DamageCause) => {
    if (amount <= 0 || death || busted) return;
    const { absorbed, taken, ...left } = sufferDamage(amount, cause, { armor, health });
    ({ armor, health } = left);
    emit({ type: 'player-damaged', tick: tick + 1, amount: taken, ...(absorbed > 0 && { absorbed }), cause });
    if (health <= 0) {
      death = { secondsLeft: DEATH.fadeOut + DEATH.caption };
      combat.loseWeapons();
      armor = 0;
      emit({ type: 'player-died', tick: tick + 1, cause });
      wanted.clear('death', tick + 1, emit);
    }
  };
  /** Points round a Vehicle's bodywork: its corners and the middles of its sides, at its middle's height. */
  const outline = (body: VehicleBody) => {
    const { halfWidth, halfLength } = body.type;
    return [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((z) => (x === 0 && z === 0 ? [] : [body.toWorld({ x: x * halfWidth, y: 0, z: z * halfLength })])));
  };
  /** Busted: the Player loses every Weapon but their Fists, and their Armor; their Wanted Level is cleared. */
  const bust = () => {
    busted = { secondsLeft: DEATH.fadeOut + DEATH.caption };
    combat.loseWeapons();
    armor = 0;
    emit({ type: 'player-busted', tick: tick + 1 });
    wanted.clear('busted', tick + 1, emit);
  };
  const timeOfDay = createTimeOfDay();
  let destination: LandmarkName | undefined;
  /** Whether the Player has been out of reach of the Destination since they last Respawned: only then does coming within it count as getting there. */
  let awayFromDestination = true;
  /** The named places, any of which may be the Destination. */
  const places = new Map(namedPlaces(layout).map((place) => [place.name, place]));
  /**
   * After Death, the Player stands up again at the nearest player-respawn Landmark (by a Hospital), with full Health;
   * after Busted, they are brought out at the nearest player-busted Landmark (before a Police Station), as they were.
   */
  const respawn = (after: 'death' | 'busted') => {
    // Out of the Vehicle they were in, which stays where it is.
    seat.forceExit(tick + 1);
    const spot = playerRespawn(layout, player.feet(), after === 'death' ? 'player-respawn' : 'player-busted');
    player.teleport(spot.position);
    player.face(spot.heading);
    look.yaw = spot.heading;
    look.pitch = 0;
    if (after === 'death') health = PLAYER_MAX_HEALTH;
    drowning = false;
    drowningFeetY = undefined;
    death = undefined;
    busted = undefined;
    fallingFrom = undefined;
    lastFeet = spot.position;
    // What they did before is behind them: a Vehicle they had set Burning blows up as no Crime of theirs.
    for (const body of everyVehicle()) body.health.forgive();
    // Time has passed while they were away: the Time of Day jumps on.
    timeOfDay.jump(TIME_OF_DAY.afterDeath);
    awayFromDestination = false;
    emit({ type: 'respawn', tick: tick + 1, subject: 'player', landmark: spot.name });
  };
  /** The highest the Player's feet have been since they last stood on the ground (where they stood, if higher). */
  let fallingFrom: number | undefined;
  let interactHeld = false;
  let attackHeld = false;
  let beaconsHeld = false;
  let secondsSinceLook = 0;
  /** The Player is Drowning: out of their depth, losing Health until Death. */
  let drowning = false;
  /** Drowning, the height (m) their feet are held at, sinking towards DROWNING_DEPTH under the surface. */
  let drowningFeetY: number | undefined;
  const seat = createVehicleSeat({
    player,
    vehicles: vehicles satisfies SeatVehicle[],
    canStandAt: (feet) => !isOutOfDepth(layout, feet),
    emit,
  });
  const standing = () => !drowning && player.onGround;
  const targets = createTargets(world, layout);
  const pedestrians = createPedestrians(world, layout);
  const traffic = createTraffic(world, layout);
  /** The police cars that hunt the Player while they are wanted, and those of a Roadblock, numbered alike. */
  let lastCarId = 0;
  const carId = () => ++lastCarId;
  const police = createPolice(world, layout, { graph: traffic.graph, ids: carId });
  /** The Race at the Speedway, if the City has one. */
  const race = layout.speedway && createRace(world, layout.speedway);
  const rivals = () => race?.bodies() ?? [];
  const roadblock = createRoadblock(world, traffic.graph, carId);
  /** The Pickups, and the Dropped Weapons. */
  const pickups = createPickups(layout);
  /** The Police Officers out of the police cars: knocked down, their Firearm falls where they were. */
  const officers = createOfficers(world, { bases: layout.militaryBases, disarmed: (weapon, at, rounds, now, emit) => pickups.drop(weapon, at, rounds, now, emit) });
  /** What Fists, the Firearms and Ramming hit: the Targets, the Pedestrians and the Police Officers. */
  const struck = hittables(targets, pedestrians, officers);
  /** The Tanks' guns, and their shells in flight. */
  const guns = createTankGuns(world);
  const airStrike = createAirStrike();
  /**
   * The same, struck by the Player (their Weapon, the Vehicle they drive, or the Blast of one they set Burning): harm to a
   * Pedestrian is a Crime, and more of one to a Police Officer, who hunts them.
   */
  const struckByPlayer: Hittables = {
    ...struck,
    damage(hit, blow, now, emit) {
      if ('target' in hit) return struck.damage(hit, blow, now, emit);
      let knockedDown = false;
      struck.damage(hit, blow, now, (event) => {
        if (event.type === 'pedestrian-knocked-down' || event.type === 'officer-knocked-down') knockedDown = true;
        emit(event);
      });
      if ('officer' in hit) officers.harmed(hit.officer);
      crime('pedestrian' in hit ? 'pedestrian' : 'hunter', knockedDown ? 'knocked-down' : 'hit', now, emit);
    },
  };
  /**
   * The Blasts where the Tanks' shells and the Fighter's missile burst, no one's Crime, and where Vehicles blow up: the
   * Player's doing if they set the Vehicle Burning.
   */
  const blasts = createBlasts(world, struck, struckByPlayer);
  const combat = createCombat(world, player, struckByPlayer);
  const garageDoors = createGarageDoors(world, garageDoorways(layout));
  const dockWork = createDockWork(world, layout);
  /** What a Pickup gives the Player, if it gives them anything: a Health Pack nothing at full Health. */
  const give: Give = (kind: PickupKind, rounds: number) => {
    if (kind === 'star') return wanted.starOff(tick + 1, emit);
    if ((FIREARM_KINDS as readonly PickupKind[]).includes(kind)) {
      combat.takeFirearm(kind as Firearm, rounds);
      return true;
    }
    if (kind === 'armor') {
      if (armor >= PLAYER_MAX_ARMOR) return false;
      armor = PLAYER_MAX_ARMOR;
      return true;
    }
    if (health >= PLAYER_MAX_HEALTH) return false;
    health = Math.min(PLAYER_MAX_HEALTH, health + PICKUP.health);
    return true;
  };
  /** The Tank the Player sits in, if they do: they aim and fire its gun. */
  const tankDriven = () => (seat.seated() && seat.vehicle?.body.type.kind === 'tank' ? seat.vehicle : undefined);
  /** The Player has got into a Vehicle: a Military Base's own, still on the base, is stolen, and alarms its garrison. */
  const stealing = ({ id, body }: SeatVehicle) => {
    const at = body.position();
    if (officers.alarmed() || !vehicles.some((vehicle) => vehicle.id === id && vehicle.guarded)) return;
    if (!layout.militaryBases.some(({ area }) => inArea(area, at))) return;
    crime('hunter', 'stolen', tick + 1, emit);
    officers.alarm(at);
  };
  const updateLook = (input: InputFrame) => {
    look.yaw = angleBetween(0, look.yaw + input.look.yaw);
    look.pitch = clamp(look.pitch + input.look.pitch, PITCH_MIN, PITCH_MAX);
    const looked = input.look.yaw !== 0 || input.look.pitch !== 0;
    secondsSinceLook = looked ? 0 : secondsSinceLook + STEP_SECONDS;
    const driven = seat.vehicle;
    // Not in a Tank, whose gun follows the look.
    if (driven && seat.seated() && !tankDriven() && secondsSinceLook >= LOOK_RECENTRE_DELAY) {
      const alpha = LOOK_RECENTRE_RATE * STEP_SECONDS;
      look.yaw = angleBetween(0, lerpAngle(look.yaw, driven.body.heading(), alpha));
      look.pitch += (VEHICLE_LOOK_PITCH - look.pitch) * alpha;
    }
  };

  const stepOnFoot = (input: InputFrame) => {
    if (drowning) takeDamage(DROWNING_DAMAGE_PER_SECOND * STEP_SECONDS, 'drowning');

    const stand = drowning || death || busted || seat.mode === 'entering';
    const fighting = combat.restrain(input);
    const { landed } = player.step(stand ? NO_INPUT : fighting.input, look.yaw, fighting.turn);
    if (drowning) {
      // Held just under the surface, whatever the seabed does.
      const feet = player.feet();
      const struggling = layout.waterLevel - DROWNING_DEPTH;
      drowningFeetY = Math.max(struggling, (drowningFeetY ?? feet.y) - SINK_SPEED * STEP_SECONDS);
      player.teleport({ ...feet, y: drowningFeetY });
    }
    // Sinking onto the seabed while Drowning is not a landing worth telling anyone about.
    if (landed && !drowning) {
      emit({ type: 'player-landed', tick: tick + 1 });
      // Into water too deep to stand in, the fall does no harm (Drowning does).
      if (fallingFrom !== undefined && !isOutOfDepth(layout, player.feet())) takeDamage(fallDamage(fallingFrom - player.feet().y), 'fall');
    }
    // From where they last stood, or the highest they got since.
    fallingFrom = player.onGround ? player.feet().y : Math.max(fallingFrom ?? -Infinity, player.feet().y);

    if (!drowning && !death && !busted && isOutOfDepth(layout, player.feet())) {
      drowning = true;
      seat.cancelEntering();
      emit({ type: 'player-drowning', tick: tick + 1 });
    }
  };

  /**
   * At speed a Vehicle breaks the targets and knocks down the Pedestrians it is about to hit, so it goes straight through
   * them: struck by the Player, if they drive it.
   */
  const ram = (vehicle: (typeof vehicles)[number]['body'], hittable: Hittables) => {
    const velocity = vehicle.velocity();
    if (Math.hypot(velocity.x, velocity.z) < RAMMING_SPEED) return;
    vehicle.touching(scaled(velocity, STEP_SECONDS * RAMMING_LOOKAHEAD_STEPS), RAMMING_MARGIN, (collider) => {
      const hit = hittable.at(collider);
      if (hit) hittable.damage(hit, { damage: Infinity, push: velocity, byVehicle: true, from: vehicle.position() }, tick + 1, emit);
    });
  };

  /** Whether the Player is sounding their Vehicle's Horn: in its driver's seat, holding it. */
  let honking = false;

  /** The Player as a Blast finds them: on foot or in their seat, its Damage taken as a Blast's. */
  const blastVictim = () => ({
    feet: seat.seated() ? seat.seatPosition() : player.feet(),
    hurt: (damage: number) => takeDamage(tankDriven() ? damage * PLAYER_TANK_GUN.blast : damage, 'blast'),
  });

  /** Every Vehicle there is now: the parked ones, the Traffic, the Pursuit's, a Roadblock's and the Rivals'. */
  const everyVehicle = () => [...vehicles.map(({ body }) => body), ...traffic.bodies(), ...police.bodies(), ...roadblock.bodies(), ...rivals()];

  /** Whether Vehicles `a` and `b` touched in the world's last step. */
  const touched = (a: VehicleBody, b: VehicleBody) => {
    let contact = false;
    world.contactPair(a.chassis.collider(0), b.chassis.collider(0), (manifold) => {
      if (manifold.numContacts() > 0) contact = true;
    });
    return contact;
  };

  /**
   * A Burning Vehicle blows up: a Blast at its middle, bigger than a shell's, the Player's doing if they set it Burning
   * (and then, for a police car, the SWAT's van or the army's truck, a Crime); the Player still in it: Death, whatever
   * their Health and Armor.
   */
  const blowUp = (body: VehicleBody) => {
    const at = body.position();
    const byPlayer = body.health.byPlayer();
    emit({ type: 'vehicle-blown-up', tick: tick + 1, kind: body.type.kind, at });
    if (byPlayer && HUNTERS_VEHICLES.includes(body.type.kind)) {
      crime('hunter', 'blown-up', tick + 1, emit);
      if (vehicles.some((vehicle) => vehicle.guarded && vehicle.body === body)) officers.alarm(at);
    }
    if (seat.seated() && seat.vehicle?.body === body) takeDamage(Infinity, 'blown-up');
    blasts.burst(at, blastVictim(), tick + 1, emit, { byPlayer, size: BLAST.vehicle });
  };

  /** A Vehicle catches fire: a Driver in it jumps out, a Pedestrian from then on, Fleeing it (a police crew jump out of themselves). */
  const catchFire = (body: VehicleBody) => {
    const at = body.position();
    emit({ type: 'vehicle-caught-fire', tick: tick + 1, kind: body.type.kind, at });
    if (!traffic.bodies().includes(body)) return;
    const doors = [-1, 1].map((side) => body.toWorld({ x: side * (body.type.halfWidth + DRIVER_DOOR.out), y: 0, z: DRIVER_DOOR.ahead }));
    pedestrians.flee(doors, angleBetween(0, body.heading() + Math.PI / 2), at);
  };

  /** Only the driver drives their Vehicle; while Exiting (and with nobody in it) a Vehicle brakes. */
  const driving = (input: InputFrame, vehicle: SeatVehicle) =>
    seat.mode === 'in-vehicle' && seat.vehicle === vehicle ? driverControls(input) : undefined;

  return {
    step(input) {
      timeOfDay.pass(STEP_SECONDS);
      const away = death ?? busted;
      if (away) {
        away.secondsLeft -= STEP_SECONDS;
        if (away.secondsLeft <= 0) respawn(death ? 'death' : 'busted');
        // Dead or Busted, the Player does nothing: as if no control were touched.
        input = NO_INPUT;
      }
      const wasSeated = seat.seated();
      updateLook(input);
      honking = seat.mode === 'in-vehicle' && input.horn;

      const interactPressed = input.interact && !interactHeld;
      interactHeld = input.interact;
      if (interactPressed) seat.interact(standing());
      // The driver switches their Vehicle's Beacons on or off, if it has them.
      const beaconsPressed = input.beacons && !beaconsHeld;
      beaconsHeld = input.beacons;
      const atTheWheel = seat.mode === 'in-vehicle' ? vehicles.find((vehicle) => vehicle === seat.vehicle) : undefined;
      if (beaconsPressed && atTheWheel?.body.type.beacons) atTheWheel.beacons = !atTheWheel.beacons;
      seat.step(tick + 1);
      // Just sat down: the look swings behind the Vehicle straight away.
      if (seat.seated() && !wasSeated) {
        secondsSinceLook = LOOK_RECENTRE_DELAY;
        if (seat.vehicle) stealing(seat.vehicle);
      }

      // Fighting is for the Player on foot only: not while Drowning, Entering or in the Vehicle.
      combat.step(input, canFight(seat.mode, drowning ? 'drowning' : player.locomotion), look, tick + 1, emit);

      // Driven into deep water: the Player is thrown out into the sea (and Drowns).
      const occupied = vehicles.find((vehicle) => vehicle === seat.vehicle);
      if (occupied?.sunk()) {
        seat.forceExit(tick + 1);
        occupied.respawn.driverLeftInWater();
      }
      if (!seat.seated()) stepOnFoot(input);
      // A fall counts from where they stood on foot, never from before they got into a Vehicle.
      else fallingFrom = undefined;
      for (const vehicle of vehicles) {
        vehicle.respawn.step(tick + 1, { inVehicle: seat.vehicle === vehicle, feet: player.feet() }, (event) => {
          // Back on its Landmark, it stands with its Beacons off.
          if (event.type === 'respawn') {
            vehicle.beacons = false;
            guns.reset(vehicle.id);
          }
          emit(event);
        });
      }
      targets.step(tick + 1, emit);
      // Only on foot, alive, free and not Drowning does the Player take a Pickup they walk into.
      const takes = seat.mode === 'on-foot' && !death && !busted && !drowning;
      pickups.step(tick + 1, takes ? player.feet() : undefined, give, emit);
      pedestrians.step(
        { feet: seat.seated() ? seat.seatPosition() : player.feet(), look, ...(!seat.seated() && { collider: player.collider }) },
        timeOfDay.minutes,
        {
          heard: unheard,
          speeding: [...vehicles.map(({ body }) => body), ...traffic.bodies(), ...police.bodies(), ...rivals()].flatMap((body) => {
            const { x, z } = body.velocity();
            return Math.hypot(x, z) >= RAMMING_SPEED ? [body.position()] : [];
          }),
          burning: everyVehicle().flatMap((body) => (body.health.condition() === 'burning' ? [body.position()] : [])),
        },
      );
      unheard = [];
      garageDoors.step(seat.seated() ? seat.seatPosition() : player.feet(), vehicles.map(({ body }) => body.position()));
      // The cranes wait for anyone on foot and any Vehicle at the stack they are about to set a container on or take one off.
      dockWork.step(
        [...(seat.seated() ? [] : [player.feet()]), ...pedestrians.snapshot().map(({ position }) => position), ...officers.feet()],
        [...vehicles.map(({ body }) => body), ...traffic.bodies(), ...police.bodies(), ...roadblock.bodies()].map((body) => body.position()),
      );
      for (const vehicle of vehicles) {
        vehicle.body.step(driving(input, vehicle));
        ram(vehicle.body, seat.seated() && seat.vehicle === vehicle ? struckByPlayer : struck);
      }
      // Traffic stops for the Vehicles (the police's and a Roadblock's too), the Player on foot, the Pedestrians and the Police Officers in its way.
      const onlooker = { feet: seat.seated() ? seat.seatPosition() : player.feet(), look, ...(!seat.seated() && { collider: player.collider }) };
      const passersBy = pedestrians.snapshot().flatMap(({ position, state }) => (state === 'down' ? [] : [position]));
      const people = [...(seat.seated() ? [] : [player.feet()]), ...passersBy, ...officers.feet()];
      traffic.step(onlooker, timeOfDay.minutes, { vehicles: [...vehicles.map(({ body }) => body), ...police.bodies(), ...roadblock.bodies()], people }, tick + 1, emit);
      // The police go after the Player, as many as their Wanted Level calls for: the cars, and out of them the officers;
      // from three stars a Roadblock stands on the road ahead of them; from four a SWAT van comes too, with its SWAT; from
      // five the army, a truck with its Soldiers and a Tank, whose shells burst in Blasts.
      const atTheWheelOf = seat.seated() ? seat.vehicle?.body : undefined;
      const quarry = { position: onlooker.feet, ...(atTheWheelOf && { vehicle: atTheWheelOf }), ...(!seat.seated() && { collider: player.collider }) };
      const others = [...vehicles.map(({ body }) => body), ...traffic.bodies(), ...rivals()];
      police.step(wanted.level(), quarry, onlooker, { vehicles: [...others, ...roadblock.bodies()], people }, officers.waiting, officers.spent);
      roadblock.step(
        wanted.level(),
        onlooker.feet,
        atTheWheelOf && seat.mode === 'in-vehicle' ? { velocity: atTheWheelOf.velocity(), steering: atTheWheelOf.steering } : undefined,
        onlooker,
        { vehicles: [...others, ...police.bodies()], people },
        (car) => officers.crewUnseen(car, onlooker),
      );
      race?.step({
        onlooker,
        ...(atTheWheelOf && seat.mode === 'in-vehicle' && { driving: atTheWheelOf }),
        away: death !== undefined || busted !== undefined,
        vehicles: [...vehicles.map(({ body }) => body), ...police.bodies(), ...roadblock.bodies()],
        people,
      });
      const chest = { ...onlooker.feet, y: onlooker.feet.y + (seat.seated() ? SEATED_CHEST : STANDING_CHEST) };
      officers.step(
        wanted.level(),
        { ...quarry, chest, fast: atTheWheelOf ? Math.abs(atTheWheelOf.speed()) > OFFICER_PISTOL.fast : player.locomotion === 'run' },
        onlooker,
        [...police.cars(), ...roadblock.cars()],
        passersBy,
        // No bullet gets through a Tank's armour.
        (damage) => tankDriven() || takeDamage(damage, 'bullet'),
        tick + 1,
        emit,
      );
      const victim = blastVictim();
      const trigger = input.attack && !attackHeld && seat.mode === 'in-vehicle';
      attackHeld = input.attack;
      guns.drive(tankDriven(), look, trigger, tick + 1, emit);
      guns.step(
        police.tanks(),
        death || busted ? undefined : { chest, ...(!seat.seated() && { collider: player.collider }) },
        (at, byPlayer) => blasts.burst(at, victim, tick + 1, emit, { byPlayer }),
        tick + 1,
        emit,
      );
      // At the top Wanted Level the Fighter comes: its missile kills the Player wherever they are, a Blast there.
      airStrike.step(
        wanted.level(),
        death || busted ? undefined : chest,
        look.yaw,
        (at) => {
          takeDamage(Infinity, 'missile');
          blasts.burst(at, victim, tick + 1, emit);
        },
        tick + 1,
        emit,
      );

      // A crash: a Vehicle's velocity changes all at once, by how much it had and lost (bouncing back too). It is worn
      // down, by the Player if they drive it or it is the one they crash into; and its driver, the Player, is harmed.
      const driven = seat.seated() ? seat.vehicle?.body : undefined;
      const moving = everyVehicle();
      const before = moving.map((body) => body.velocity());
      world.step();
      moving.forEach((body, i) => {
        const after = body.velocity();
        const change = Math.hypot(after.x - before[i]!.x, after.y - before[i]!.y, after.z - before[i]!.z);
        if (body === driven) takeDamage(crashDamage(change), 'crash');
        const wear = crashWear(change);
        if (wear > 0) body.health.wear(wear, driven !== undefined && (body === driven || touched(body, driven)));
      });
      // What wearing down comes to: worn to nothing (or long on its side or roof) a Vehicle catches fire, and Burning a
      // while it blows up; in deep water its fire goes out.
      for (const body of everyVehicle()) {
        const change = body.health.step({ flipped: body.flipped(), sunk: isOutOfDepth(layout, body.position()) });
        if (change === 'caught-fire') catchFire(body);
        if (change === 'blew-up') blowUp(body);
      }
      // Held still with the police by them, at up to three stars, the Player is Busted.
      const feet = player.feet();
      const onFoot = groundDistance(feet, lastFeet) / STEP_SECONDS;
      lastFeet = feet;
      if (!death && !busted && !drowning) {
        const atTheWheel = seat.mode === 'in-vehicle' ? seat.vehicle : undefined;
        const gettingInOrOut = seat.mode === 'entering' || seat.mode === 'exiting';
        const still = gettingInOrOut || (atTheWheel ? Math.abs(atTheWheel.body.speed()) < BUSTED.stillDriving : onFoot < BUSTED.stillOnFoot);
        // From the bodywork of the Vehicle they drive, or from them.
        const from = atTheWheel ? outline(atTheWheel.body) : [seat.seated() ? seat.seatPosition() : feet];
        const by =
          police.standingBy(from, BUSTED.carWithin, BUSTED.carStill) ||
          roadblock.standingBy(from, BUSTED.carWithin) ||
          officers.standingBy(from, BUSTED.officerWithin);
        if (arrest.step(wanted.level(), still, by)) bust();
      }
      // While no police see the Player (in their cars or on foot), their Wanted Level falls away.
      wanted.step(police.seesPlayer() || officers.seesPlayer(), tick + 1, emit);
      // Got there (not just Respawned there): the Destination clears itself.
      const place = destination && places.get(destination);
      if (place && !death && !busted) {
        const within = groundDistance(seat.seated() ? seat.seatPosition() : player.feet(), place.position) < DESTINATION_REACHED;
        if (!within) awayFromDestination = true;
        else if (awayFromDestination) destination = undefined;
      }
      tick++;
    },

    drainEvents() {
      const drained = events;
      events = [];
      return drained;
    },

    snapshot() {
      const seated = seat.seated();
      const strike = airStrike.snapshot();
      const raceNow = race?.snapshot();
      return {
        tick,
        player: {
          position: seated ? seat.seatPosition() : player.feet(),
          facing: seated && seat.vehicle ? seat.vehicle.body.heading() : player.facing,
          onGround: seated ? false : player.onGround,
          movement: drowning ? 'drowning' : seated ? 'idle' : player.locomotion,
          mode: seat.mode,
          canEnterVehicle: seat.canEnter(standing()),
          ...(seat.vehicle && { vehicle: seat.vehicle.id }),
          health,
          armor,
          dead: death !== undefined,
          busted: busted !== undefined,
          wantedLevel: wanted.level(),
          crimePoints: wanted.points(),
          ...combat.snapshot(look),
          ...(tankDriven() && { tankGun: { reloading: guns.reloading(seat.vehicle!.id) } }),
        },
        vehicles: vehicles.map((vehicle) => ({
          id: vehicle.id,
          kind: vehicle.body.type.kind,
          position: vehicle.body.position(),
          rotation: vehicle.body.rotation(),
          heading: vehicle.body.heading(),
          speed: vehicle.body.speed(),
          steering: vehicle.body.steering,
          wheelSpin: vehicle.body.wheelSpin(),
          ...(vehicle.body.type.kind === 'tank' && { turret: guns.drivenTurret(vehicle.id) }),
          occupied: seat.vehicle === vehicle,
          flipped: vehicle.body.flipped(),
          horn: honking && seat.vehicle === vehicle,
          beacons: vehicle.beacons,
          condition: vehicle.body.health.condition(),
          health: vehicle.body.health.left(),
        })),
        dummies: targets.dummies(),
        props: targets.props(),
        fallenLamps: targets.fallenLamps(),
        pickups: pickups.snapshot(),
        garageDoors: garageDoors.snapshot(),
        dockWork: dockWork.snapshot(),
        pedestrians: pedestrians.snapshot(),
        officers: officers.snapshot(),
        traffic: traffic.snapshot(),
        police: [...police.snapshot().map((car) => (car.kind === 'tank' ? { ...car, turret: guns.turret(car.id) } : car)), ...roadblock.snapshot()],
        shells: guns.shells(),
        ...(strike && { strike }),
        ...(raceNow && { race: raceNow }),
        look: { ...look },
        timeOfDay: timeOfDay.minutes,
        ...(destination && { destination }),
      };
    },

    setTimeOfDay: (minutes) => timeOfDay.set(minutes),
    freezeTimeOfDay: (frozen) => timeOfDay.freeze(frozen),
    placePlayer(feet) {
      seat.forceExit(tick + 1);
      player.teleport(feet);
    },
    placeTraffic: (kind, at, speed) => traffic.placeNear(kind, at, speed),
    setTrafficAppearing: (appearing) => traffic.setAppearing(appearing),
    setWantedLevel: (stars) => wanted.set(stars),
    blastAt: (at) => blasts.burst(at, blastVictim(), tick + 1, emit),
    wearVehicle(near, amount) {
      const nearest = everyVehicle()
        .map((body) => ({ body, metres: body.distanceTo(near) }))
        .filter(({ metres }) => metres <= 10)
        .sort((a, b) => a.metres - b.metres)[0]?.body;
      nearest?.health.wear(amount, true);
      return nearest?.type.kind;
    },
    chooseDestination(place) {
      if (!places.has(place)) return;
      destination = place === destination ? undefined : place;
    },
  };
}
