import type { GameSnapshot, Weapon } from '../game/game';

const WEAPON_LABELS: Record<Weapon, string> = { fists: '✊ Кулаки', pistol: '🔫 Пістолет' };

export interface Hud {
  update(snapshot: GameSnapshot): void;
}

/** The key hint for what F would do now, if anything. */
function interactHint({ player }: GameSnapshot): string {
  if (player.canEnterVehicle) return 'F — сісти';
  if (player.mode === 'in-vehicle') return 'F — вийти';
  return '';
}

/** Heads-up display; only reads snapshots. */
/** "magazine / ∞" for the Pistol, with the Reload's progress; nothing for Fists. */
function ammoText({ player }: GameSnapshot): string {
  if (player.weapon !== 'pistol') return '';
  const { magazine, reloading } = player.pistol;
  return reloading === null ? `${magazine} / ∞` : `перезарядка ${Math.round(reloading * 100)}%`;
}

export function createHud(elements: {
  health: HTMLElement;
  hint: HTMLElement;
  weapon: HTMLElement;
  ammo: HTMLElement;
  crosshair: HTMLElement;
}): Hud {
  let shownAmmo: string | undefined;
  let shownAiming: boolean | undefined;
  let shownHealth: number | undefined;
  let shownHint: string | undefined;
  let shownWeapon: Weapon | undefined;
  return {
    update(snapshot) {
      if (snapshot.player.health !== shownHealth) {
        shownHealth = snapshot.player.health;
        elements.health.textContent = `♥ ${Math.round(shownHealth)}`;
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
