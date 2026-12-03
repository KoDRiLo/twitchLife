import type { Loop } from './loop';

/**
 * The overlay screens around play: "click to play" and pause (Esc) with the controls hint.
 * The browser releases pointer lock on Esc, so losing the lock is what pauses the game.
 */
export function connectScreens(options: {
  canvas: HTMLCanvasElement;
  overlay: HTMLElement;
  title: HTMLElement;
  loop: Loop;
  onPause(): void;
  onResume(): void;
}) {
  const { canvas, overlay, title, loop, onPause, onResume } = options;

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
      onResume();
    } else {
      loop.pause();
      onPause();
      showOverlay('Пауза — клікни, щоб продовжити');
    }
  });

  loop.pause();
  showOverlay('Клікни, щоб грати');
}
