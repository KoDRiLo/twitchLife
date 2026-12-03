import type { GameEvent } from '../game/game';

/** Fades the screen to black while the Player is Drowning, and back after their Respawn. */
export function createFade(element: HTMLElement) {
  const fadeTo = (opacity: number, seconds: number) => {
    element.style.transition = `opacity ${seconds}s ease-in-out`;
    element.style.opacity = String(opacity);
  };
  return {
    handle(events: GameEvent[]) {
      for (const event of events) {
        if (event.type === 'player-drowning') fadeTo(1, 0.9);
        if (event.type === 'respawn' && event.subject === 'player') fadeTo(0, 0.6);
      }
    },
  };
}
