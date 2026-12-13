import { DEATH, type GameEvent } from '../game/game';

/**
 * Death and Busted on screen: the screen fades to black, «ВІДКИНУВСЯ» (or «ЗАТРИМАНО») shows on it, and after the
 * Player's Respawn it all fades back.
 */
export function createFade(elements: { fade: HTMLElement; caption: HTMLElement }) {
  const show = (element: HTMLElement, opacity: number, seconds: number, delay = 0) => {
    element.style.transition = `opacity ${seconds}s ease-in-out ${delay}s`;
    element.style.opacity = String(opacity);
  };
  return {
    handle(events: GameEvent[]) {
      for (const event of events) {
        if (event.type === 'player-died' || event.type === 'player-busted') {
          elements.caption.textContent = event.type === 'player-died' ? 'ВІДКИНУВСЯ' : 'ЗАТРИМАНО';
          show(elements.fade, 1, DEATH.fadeOut);
          show(elements.caption, 1, 0.25, DEATH.fadeOut);
        }
        if (event.type === 'respawn' && event.subject === 'player') {
          show(elements.caption, 0, 0.3);
          show(elements.fade, 0, 0.8, 0.2);
        }
      }
    },
  };
}
