import type { GameSnapshot, Weapon } from '../game/game';
import { clockText } from '../game/timeOfDay';

const WEAPON_LABELS: Record<Weapon, string> = { fists: '✊ Кулаки', pistol: '🔫 Пістолет' };
/** Below this much Health the heart turns red and beats. */
const LOW_HEALTH = 20;

export interface Hud {
  update(snapshot: GameSnapshot): void;
}

/** The key hint for what F would do now, if anything. */
function interactHint({ player }: GameSnapshot): string {
  if (player.canEnterVehicle) return 'F — сісти';
  if (player.mode === 'in-vehicle') return 'F — вийти';
  return '';
}

/** "magazine / reserve" for the Pistol's Ammo, with the Reload's progress while reloading; nothing for Fists. */
function ammoText({ player }: GameSnapshot): string {
  if (player.weapon !== 'pistol') return '';
  const { magazine, reserve, reloading } = player.pistol;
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
  weapon: HTMLElement;
  ammo: HTMLElement;
  crosshair: HTMLElement;
}): Hud {
  let shownAmmo: string | undefined;
  let shownAiming: boolean | undefined;
  let shownHealth: number | undefined;
  let shownArmor: number | undefined;
  let shownHint: string | undefined;
  let shownWeapon: Weapon | undefined;
  let shownClock: string | undefined;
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
        elements.weapon.textContent = WEAPON_LABELS[shownWeapon];
      }
      const ammo = ammoText(snapshot);
      if (ammo !== shownAmmo) {
        shownAmmo = ammo;
        elements.ammo.textContent = ammo;
      }
      if (snapshot.player.aiming !== shownAiming) {
        shownAiming = snapshot.player.aiming;
        elements.crosshair.hidden = !shownAiming;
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
