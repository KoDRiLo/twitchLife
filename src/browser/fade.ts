import type { GameEvent } from '../game/game';

/** Fades the screen to black while the Player goes under in deep water, and back after the Respawn. */
export function createFade(element: HTMLElement) {
  const fadeTo = (opacity: number, seconds: number) => {
    element.style.transition = `opacity ${seconds}s ease-in-out`;
    element.style.opacity = String(opacity);
  };
  return {
    handle(events: GameEvent[]) {
      for (const event of events) {
        if (event.type === 'player-in-deep-water') fadeTo(1, 0.9);
        if (event.type === 'player-respawned') fadeTo(0, 0.6);
      }
    },
  };
}
