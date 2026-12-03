import type { GameSnapshot } from '../game/game';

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
export function createHud(elements: { health: HTMLElement; hint: HTMLElement }): Hud {
  let shownHealth: number | undefined;
  let shownHint: string | undefined;
  return {
    update(snapshot) {
      if (snapshot.player.health !== shownHealth) {
        shownHealth = snapshot.player.health;
        elements.health.textContent = `♥ ${Math.round(shownHealth)}`;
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
