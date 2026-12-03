import type { GameSnapshot } from '../game/game';

export interface Hud {
  update(snapshot: GameSnapshot): void;
}

/** Heads-up display; only reads snapshots. */
export function createHud(health: HTMLElement): Hud {
  let shownHealth: number | undefined;
  return {
    update(snapshot) {
      if (snapshot.player.health === shownHealth) return;
      shownHealth = snapshot.player.health;
      health.textContent = `♥ ${Math.round(shownHealth)}`;
    },
  };
}
