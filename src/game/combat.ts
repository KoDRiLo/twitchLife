import type RAPIER from '@dimforge/rapier3d-compat';
import { createFists } from './fists';
import { along, type Vec3 } from './geometry';
import { FIREARM_KINDS, isFirearm, WEAPONS, type Firearm, type GameEvent, type InputFrame, type Look, type PlayerSnapshot, type Weapon } from './model';
import { AMMO, createFirearm } from './firearms';
import type { PlayerBody } from './player';
import { seededRandom } from './random';
import type { Hittables } from './hits';

/**
 * The point the Player aims from: over their right shoulder. Shots start here and fly along the look direction; the
 * renderer puts the aiming camera on the same line, so the crosshair in the middle of the screen is where shots go.
 */
const SHOULDER = { right: 0.5, height: 1.6 } as const;

/** Gap kept between the aim point and a wall at the shoulder. */
const WALL_MARGIN = 0.05;
/** While punching the Player still moves, at this fraction of walking speed. */
const PUNCHING_PACE = 0.4;
/** While aiming the Player walks (never runs), at this fraction of walking speed. */
const AIMING_PACE = 0.7;
/** Fixed seed for the spread of shots, so a game replays the same from the same inputs. */
const SPREAD_SEED = 1984;

/** The direction the Player looks in, as a unit vector. */
const lookDirection = ({ yaw, pitch }: Look): Vec3 => ({
  x: -Math.sin(yaw) * Math.cos(pitch),
  y: Math.sin(pitch),
  z: -Math.cos(yaw) * Math.cos(pitch),
});

/** What the Player starts with: their Fists, and the Pistol (loaded as AMMO has it). */
const START: readonly Weapon[] = ['fists', 'pistol'];

/**
 * The combat layer, alongside movement: the current Weapon (Fists or a Firearm), switching between them, punching,
 * aiming, shooting and Reloads.
 */
export function createCombat(world: RAPIER.World, player: PlayerBody, hittables: Hittables) {
  const fists = createFists(world, player, hittables);
  const random = seededRandom(SPREAD_SEED);
  const firearms = Object.fromEntries(FIREARM_KINDS.map((kind) => [kind, createFirearm(kind, world, hittables, random)])) as {
    [kind in Firearm]: ReturnType<typeof createFirearm>;
  };
  firearms.pistol.load(AMMO.start.magazine + AMMO.start.reserve);
  let weapon: Weapon = 'fists';
  /** The Weapons the Player has, in the mouse wheel's order: a Firearm is gone once its Ammo is spent, and Death takes all but the Fists. */
  let weapons: Weapon[] = [...START];
  let attackHeld = false;
  let reloadHeld = false;
  let aiming = false;

  /** Over the right shoulder, from the middle of the head; pulled in when a wall is at the shoulder. */
  const aimFrom = (look: Look): Vec3 => {
    const head = along(player.feet(), { x: 0, y: 1, z: 0 }, SHOULDER.height);
    const right = { x: Math.cos(look.yaw), y: 0, z: -Math.sin(look.yaw) };
    return player.clearPoint(head, along(head, right, SHOULDER.right), WALL_MARGIN);
  };

  const switchTo = (next: Weapon) => {
    if (next === weapon || !weapons.includes(next)) return;
    weapon = next;
    fists.stop();
    for (const firearm of Object.values(firearms)) firearm.cancelReload();
  };

  return {
    /** One step of combat; `canFight` is false when the Player may not attack (in the Vehicle, Drowning…). */
    step(input: InputFrame, canFight: boolean, look: Look, tick: number, emit: (event: GameEvent) => void) {
      if (input.selectWeapon) switchTo(input.selectWeapon);
      else if (input.cycleWeapon !== 0) {
        const index = weapons.indexOf(weapon) + Math.sign(input.cycleWeapon);
        switchTo(weapons[(index + weapons.length) % weapons.length]!);
      }

      const attackPressed = input.attack && !attackHeld;
      attackHeld = input.attack;
      const reloadPressed = input.reload && !reloadHeld;
      reloadHeld = input.reload;

      aiming = canFight && isFirearm(weapon) && input.aim;
      if (aiming) player.face(look.yaw);
      if (!canFight) fists.stop();
      else if (weapon === 'fists' && attackPressed) fists.press(look.yaw);
      else if (isFirearm(weapon)) {
        const firearm = firearms[weapon];
        if (reloadPressed) firearm.reload(tick, emit);
        // An automatic fires for as long as the trigger is held; the others once a pull.
        if (attackPressed || (firearm.automatic && input.attack)) firearm.fire(aimFrom(look), lookDirection(look), aiming, tick, emit);
        // Its last round fired, none left in reserve: the Firearm is gone, and the Player is left with their Fists.
        if (firearm.spent()) {
          switchTo('fists');
          weapons = weapons.filter((each) => each !== firearm.kind);
          aiming = false;
        }
      }
      fists.step(tick, look.yaw, emit);
      for (const firearm of Object.values(firearms)) firearm.step(tick, emit);
    },

    /** Death takes every Weapon but the Fists, and the Player is left holding those; each Firearm's Ammo goes with it. */
    loseWeapons() {
      switchTo('fists');
      weapons = ['fists'];
      for (const firearm of Object.values(firearms)) firearm.empty();
    },

    /**
     * `rounds` of Ammo for `kind` (from a Pickup): with that Firearm, into its reserve; without it, it comes (back)
     * loaded with them (as many as its magazine takes, the rest in reserve), and the Player takes it in hand.
     */
    takeFirearm(kind: Firearm, rounds: number) {
      if (weapons.includes(kind)) return firearms[kind].addAmmo(rounds);
      weapons = WEAPONS.filter((each) => each === kind || weapons.includes(each));
      firearms[kind].load(rounds);
      switchTo(kind);
    },

    /** How fighting limits movement this step: slower, no running, and the body keeps facing the fight. */
    restrain(input: InputFrame): { input: InputFrame; turn: boolean } {
      const pace = fists.punching ? PUNCHING_PACE : aiming ? AIMING_PACE : 1;
      if (pace === 1) return { input, turn: true };
      return { input: { ...input, run: false, move: { x: input.move.x * pace, z: input.move.z * pace } }, turn: false };
    },

    snapshot: (look: Look): Pick<PlayerSnapshot, 'weapon' | 'weapons' | 'combat' | 'aiming' | 'aimFrom' | 'firearms'> => ({
      weapon,
      weapons: [...weapons],
      combat: fists.snapshot(),
      aiming,
      aimFrom: aimFrom(look),
      firearms: {
        pistol: firearms.pistol.snapshot(),
        shotgun: firearms.shotgun.snapshot(),
        smg: firearms.smg.snapshot(),
        rifle: firearms.rifle.snapshot(),
      },
    }),
  };
}
