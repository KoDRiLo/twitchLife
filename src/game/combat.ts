import type RAPIER from '@dimforge/rapier3d-compat';
import { createFists } from './fists';
import { along, type Vec3 } from './geometry';
import { WEAPONS, type GameEvent, type InputFrame, type Look, type PlayerSnapshot, type Weapon } from './model';
import { createPistol } from './pistol';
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
/** Fixed seed for hip-fire spread, so a game replays the same from the same inputs. */
const SPREAD_SEED = 1984;

/** The direction the Player looks in, as a unit vector. */
const lookDirection = ({ yaw, pitch }: Look): Vec3 => ({
  x: -Math.sin(yaw) * Math.cos(pitch),
  y: Math.sin(pitch),
  z: -Math.cos(yaw) * Math.cos(pitch),
});

/**
 * The combat layer, alongside movement: the current Weapon (Fists or Pistol), switching between them, punching,
 * aiming, shooting and Reloads.
 */
export function createCombat(world: RAPIER.World, player: PlayerBody, hittables: Hittables) {
  const fists = createFists(world, player, hittables);
  const pistol = createPistol(world, hittables, seededRandom(SPREAD_SEED));
  let weapon: Weapon = 'fists';
  /** The Weapons the Player has, in the mouse wheel's order: all of them, until Death takes the Pistol. */
  let weapons: Weapon[] = [...WEAPONS];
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
    pistol.cancelReload();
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

      aiming = canFight && weapon === 'pistol' && input.aim;
      if (aiming) player.face(look.yaw);
      if (!canFight) fists.stop();
      else if (weapon === 'fists' && attackPressed) fists.press(look.yaw);
      else if (weapon === 'pistol') {
        if (reloadPressed) pistol.reload(tick, emit);
        if (attackPressed) pistol.fire(aimFrom(look), lookDirection(look), aiming, tick, emit);
      }
      fists.step(tick, look.yaw, emit);
      pistol.step(tick, emit);
    },

    /** Death takes every Weapon but the Fists, and the Player is left holding those; the Pistol's Ammo goes with it. */
    loseWeapons() {
      switchTo('fists');
      weapons = ['fists'];
      pistol.empty();
    },

    /**
     * A Pistol Pickup's `rounds` of Ammo: with the Pistol, into its reserve; without it, the Pistol comes back loaded
     * with them (as many as its magazine takes, the rest in reserve).
     */
    takePistol(rounds: number) {
      if (weapons.includes('pistol')) return pistol.addAmmo(rounds);
      weapons = WEAPONS.filter((each) => each === 'pistol' || weapons.includes(each));
      pistol.load(rounds);
    },

    /** How fighting limits movement this step: slower, no running, and the body keeps facing the fight. */
    restrain(input: InputFrame): { input: InputFrame; turn: boolean } {
      const pace = fists.punching ? PUNCHING_PACE : aiming ? AIMING_PACE : 1;
      if (pace === 1) return { input, turn: true };
      return { input: { ...input, run: false, move: { x: input.move.x * pace, z: input.move.z * pace } }, turn: false };
    },

    snapshot: (look: Look): Pick<PlayerSnapshot, 'weapon' | 'weapons' | 'combat' | 'aiming' | 'aimFrom' | 'pistol'> => ({
      weapon,
      weapons: [...weapons],
      combat: fists.snapshot(),
      aiming,
      aimFrom: aimFrom(look),
      pistol: pistol.snapshot(),
    }),
  };
}
