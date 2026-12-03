import type { GameSnapshot, Weapon } from '../game/game';

const WEAPON_LABELS: Record<Weapon, string> = { fists: '✊ Кулаки' };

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
export function createHud(elements: { health: HTMLElement; hint: HTMLElement; weapon: HTMLElement }): Hud {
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
      const hint = interactHint(snapshot);
      if (hint !== shownHint) {
        shownHint = hint;
        elements.hint.textContent = hint;
        elements.hint.hidden = hint === '';
      }
    },
  };
}
