import type { GameSnapshot } from '../game/game';
import type { Loop } from './loop';

/**
 * The overlay screens around play: "click to play", pause (Esc) with the controls hint, and the HUD.
 * The browser releases pointer lock on Esc, so losing the lock is what pauses the game.
 */
export function connectScreens(options: {
  canvas: HTMLCanvasElement;
  overlay: HTMLElement;
  title: HTMLElement;
  health: HTMLElement;
  loop: Loop;
  onPause(): void;
}) {
  const { canvas, overlay, title, health, loop, onPause } = options;

  const showOverlay = (text: string) => {
    title.textContent = text;
    overlay.hidden = false;
  };

  overlay.addEventListener('click', () => {
    // Browsers refuse pointer lock right after Esc, or without a real user gesture; the overlay simply stays up.
    canvas.requestPointerLock()?.catch((error: unknown) => {
      console.warn('Pointer lock was refused; click again to play.', error);
    });
  });

  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === canvas) {
      overlay.hidden = true;
      loop.resume();
    } else {
      loop.pause();
      onPause();
      showOverlay('Пауза — клікни, щоб продовжити');
    }
  });

  loop.pause();
  showOverlay('Клікни, щоб грати');

  let shownHealth: number | undefined;
  return {
    updateHud(snapshot: GameSnapshot) {
      if (snapshot.player.health === shownHealth) return;
      shownHealth = snapshot.player.health;
      health.textContent = `♥ ${Math.round(shownHealth)}`;
    },
  };
}
