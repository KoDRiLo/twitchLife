import type { Loop } from './loop';

/**
 * The overlay screens around play: "click to play" and pause (Esc) with the controls hint.
 * The browser releases pointer lock on Esc, so losing the lock is what pauses the game, unless the Map Screen let it
 * go (it pauses the game itself, and hands over to the pause screen with `pause`). Getting it back resumes play.
 */
export function connectScreens(options: {
  canvas: HTMLCanvasElement;
  overlay: HTMLElement;
  title: HTMLElement;
  loop: Loop;
  onPause(): void;
  onResume(): void;
  /** Whether the Map Screen is open (it frees the pointer). */
  mapOpen(): boolean;
}) {
  const { canvas, overlay, title, loop, onPause, onResume, mapOpen } = options;
  const pause = () => {
    loop.pause();
    onPause();
    showOverlay('Пауза — клікни, щоб продовжити');
  };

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
    } else if (!mapOpen()) {
      pause();
    }
  });

  // Some browsers refuse pointer lock only by this event: back from the Map Screen, the pause screen then.
  document.addEventListener('pointerlockerror', () => {
    if (overlay.hidden && !mapOpen()) pause();
  });

  loop.pause();
  showOverlay('Клікни, щоб грати');
  return {
    pause,
    /** Back to play with the pointer locked again; the pause screen if the browser refuses it. */
    play() {
      const refused = (error?: unknown) => {
        if (error) console.warn('Pointer lock was refused; click to play.', error);
        pause();
      };
      try {
        canvas.requestPointerLock()?.catch(refused);
      } catch (error) {
        refused(error);
      }
    },
  };
}
