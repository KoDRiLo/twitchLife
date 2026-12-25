import { isFirearm, type GameSnapshot, type Weapon } from '../game/game';
import { clockText } from '../game/timeOfDay';

/** Below this much Health the heart turns red and beats. */
const LOW_HEALTH = 20;

export interface Hud {
  update(snapshot: GameSnapshot): void;
}

/** The key hint for what F would do now, if anything. */
function interactHint({ player }: GameSnapshot): string {
  if (player.canEnterVehicle) return 'F — сісти';
  if (player.mode === 'in-vehicle') return player.tankGun ? 'ЛКМ — постріл · F — вийти' : 'F — вийти';
  return '';
}

/** "magazine / reserve" for the Firearm in hand's Ammo, with the Reload's progress while reloading; the Tank's shell, driving one; nothing for Fists. */
function ammoText({ player }: GameSnapshot): string {
  if (player.tankGun) {
    const { reloading } = player.tankGun;
    return reloading === null ? 'снаряд' : `снаряд  ⟳ ${Math.round(reloading * 100)}%`;
  }
  if (!isFirearm(player.weapon)) return '';
  const { magazine, reserve, reloading } = player.firearms[player.weapon];
  const ammo = `${magazine} / ${reserve}`;
  return reloading === null ? ammo : `${ammo}  ⟳ ${Math.round(reloading * 100)}%`;
}

/** Heads-up display; only reads snapshots. */
export function createHud(elements: {
  clock: HTMLElement;
  health: HTMLElement;
  heart: HTMLElement;
  healthValue: HTMLElement;
  /** Armor, left of Health, shown only while there is some; and its number. */
  armor: HTMLElement;
  armorValue: HTMLElement;
  hint: HTMLElement;
  /** Holds an icon for each Weapon; shows the one named by its `data-weapon`. */
  weapon: HTMLElement;
  ammo: HTMLElement;
  crosshair: HTMLElement;
  /** The Wanted Level, shown only while there is one; and its stars, one for each it may have. */
  wanted: HTMLElement;
  stars: HTMLElement[];
}): Hud {
  let shownAmmo: string | undefined;
  let shownAiming: boolean | undefined;
  let shownHealth: number | undefined;
  let shownArmor: number | undefined;
  let shownHint: string | undefined;
  let shownWeapon: Weapon | undefined;
  let shownClock: string | undefined;
  let shownWanted = 0;
  /** Whether the stars blink red: the Fighter coming. */
  let shownAlarm = false;
  /** Plays a star's `animation` (a class) again from its start. */
  const replay = (star: HTMLElement, animation: 'flare' | 'lost') => {
    star.classList.remove('flare', 'lost');
    void star.offsetWidth; // to play it again
    star.classList.add(animation);
  };
  return {
    update(snapshot) {
      const clock = clockText(snapshot.timeOfDay);
      if (clock !== shownClock) {
        shownClock = clock;
        elements.clock.textContent = clock;
      }
      const { health, movement } = snapshot.player;
      if (health !== shownHealth) {
        // A blow makes the heart jump (Drowning's steady loss does not).
        if (shownHealth !== undefined && health < shownHealth && movement !== 'drowning') {
          elements.heart.classList.remove('hit');
          void elements.heart.offsetWidth; // to play it again
          elements.heart.classList.add('hit');
        }
        shownHealth = health;
        elements.healthValue.textContent = String(Math.round(health));
        elements.health.classList.toggle('low', health < LOW_HEALTH);
      }
      const armor = Math.round(snapshot.player.armor);
      if (armor !== shownArmor) {
        shownArmor = armor;
        elements.armor.hidden = armor <= 0;
        elements.armorValue.textContent = String(armor);
      }
      if (snapshot.player.weapon !== shownWeapon) {
        shownWeapon = snapshot.player.weapon;
        elements.weapon.dataset.weapon = shownWeapon;
      }
      const ammo = ammoText(snapshot);
      if (ammo !== shownAmmo) {
        shownAmmo = ammo;
        elements.ammo.textContent = ammo;
      }
      const aiming = snapshot.player.aiming || snapshot.player.tankGun !== undefined;
      if (aiming !== shownAiming) {
        shownAiming = aiming;
        elements.crosshair.hidden = !shownAiming;
      }
      const { wantedLevel } = snapshot.player;
      if (wantedLevel !== shownWanted) {
        // The stars lit now flare up; those lost fade out.
        elements.stars.forEach((star, index) => {
          star.classList.toggle('lit', index < wantedLevel);
          if (index >= shownWanted && index < wantedLevel) replay(star, 'flare');
          if (index < shownWanted && index >= wantedLevel) replay(star, 'lost');
        });
        elements.wanted.hidden = wantedLevel === 0;
        shownWanted = wantedLevel;
      }
      // At six stars, the Fighter coming: the stars blink red until its missile strikes.
      const alarm = snapshot.strike !== undefined && !snapshot.player.dead;
      if (alarm !== shownAlarm) {
        shownAlarm = alarm;
        elements.wanted.classList.toggle('alarm', alarm);
      }
      const hint = interactHint(snapshot);
      if (hint !== shownHint) {
        shownHint = hint;
        elements.hint.textContent = hint;
        elements.hint.hidden = hint === '';
      }
    },
  };
}
