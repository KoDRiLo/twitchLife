import type { InputFrame } from '../game/game';

/** Radians of look rotation per pixel of mouse movement. */
const MOUSE_SENSITIVITY = 0.0025;

const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'Space']);

export interface KeyboardMouseInput {
  /** Builds the InputFrame for the next step and consumes the mouse movement gathered so far. */
  read(): InputFrame;
  /** Forgets held keys and pending mouse movement (e.g. when the game pauses or loses focus). */
  reset(): void;
}

/** Turns keyboard and pointer-locked mouse into InputFrames. Mouse look only counts while `canvas` holds the pointer lock. */
export function createKeyboardMouseInput(canvas: HTMLCanvasElement): KeyboardMouseInput {
  const held = new Set<string>();
  let mouseX = 0;
  let mouseY = 0;

  window.addEventListener('keydown', (event) => {
    if (!GAME_KEYS.has(event.code)) return;
    held.add(event.code);
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());
  window.addEventListener('mousemove', (event) => {
    if (document.pointerLockElement !== canvas) return;
    mouseX += event.movementX;
    mouseY += event.movementY;
  });

  const axis = (positive: string, negative: string) =>
    (held.has(positive) ? 1 : 0) - (held.has(negative) ? 1 : 0);

  return {
    read() {
      const frame: InputFrame = {
        move: { x: axis('KeyD', 'KeyA'), z: axis('KeyW', 'KeyS') },
        run: held.has('ShiftLeft') || held.has('ShiftRight'),
        jump: held.has('Space'),
        look: { yaw: -mouseX * MOUSE_SENSITIVITY, pitch: -mouseY * MOUSE_SENSITIVITY },
      };
      mouseX = 0;
      mouseY = 0;
      return frame;
    },
    reset() {
      held.clear();
      mouseX = 0;
      mouseY = 0;
    },
  };
}
