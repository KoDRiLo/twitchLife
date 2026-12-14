import type { InputFrame, Weapon } from '../game/game';

/** Radians of look rotation per pixel of mouse movement. */
const MOUSE_SENSITIVITY = 0.0025;

/** Key bindings, by KeyboardEvent.code. */
const BINDINGS = {
  forward: ['KeyW'],
  back: ['KeyS'],
  left: ['KeyA'],
  right: ['KeyD'],
  /** Shift is running on foot and the Horn in a Vehicle. */
  run: ['ShiftLeft', 'ShiftRight'],
  /** Space is jump on foot and the handbrake in a Vehicle. */
  jump: ['Space'],
  interact: ['KeyF'],
  /** Switches a Vehicle's Beacons (an ambulance's, a police car's) on and off. */
  beacons: ['KeyQ'],
  /** Mouse buttons count only while the game holds the pointer. */
  attack: ['Mouse0'],
  aim: ['Mouse2'],
  reload: ['KeyR'],
  fists: ['Digit1'],
  pistol: ['Digit2'],
  shotgun: ['Digit3'],
  smg: ['Digit4'],
  rifle: ['Digit5'],
  /** Opens and closes the Map Screen, which listens for it itself: it must work while the game is paused. */
  map: ['KeyM'],
} as const satisfies Record<string, readonly string[]>;

/** The keys that open and close the Map Screen (KeyboardEvent.code). */
export const MAP_KEYS: readonly string[] = BINDINGS.map;

type Action = keyof typeof BINDINGS;

/** The keys that pick a Weapon directly, by Weapon. */
const WEAPON_KEYS = ['fists', 'pistol', 'shotgun', 'smg', 'rifle'] as const satisfies readonly (Action & Weapon)[];

const ACTION_BY_CODE = new Map<string, Action>(
  Object.entries(BINDINGS).flatMap(([action, codes]) =>
    codes.map((code): [string, Action] => [code, action as Action]),
  ),
);

export interface KeyboardMouseInput {
  /** Builds the InputFrame for the next step and consumes the mouse movement and key taps gathered so far. */
  read(): InputFrame;
  /** Forgets held keys and pending mouse movement (e.g. when the game pauses or loses focus). */
  reset(): void;
}

/** Turns keyboard and pointer-locked mouse into InputFrames. Mouse look only counts while `canvas` holds the pointer lock. */
export function createKeyboardMouseInput(canvas: HTMLCanvasElement): KeyboardMouseInput {
  const heldCodes = new Set<string>();
  /** Actions pressed since the last read, so a tap shorter than a frame is still seen once. */
  const tapped = new Set<Action>();
  let mouseX = 0;
  let mouseY = 0;
  /** Mouse wheel notches since the last read: positive scrolls down (next Weapon). */
  let wheel = 0;

  window.addEventListener('keydown', (event) => {
    const action = ACTION_BY_CODE.get(event.code);
    if (!action) return;
    event.preventDefault();
    if (event.repeat) return;
    heldCodes.add(event.code);
    tapped.add(action);
  });
  window.addEventListener('keyup', (event) => heldCodes.delete(event.code));
  // Mouse buttons count only while the game holds the pointer, so the click that captures it does not attack.
  window.addEventListener('mousedown', (event) => {
    const action = ACTION_BY_CODE.get(`Mouse${event.button}`);
    if (!action || document.pointerLockElement !== canvas) return;
    heldCodes.add(`Mouse${event.button}`);
    tapped.add(action);
  });
  window.addEventListener('mouseup', (event) => heldCodes.delete(`Mouse${event.button}`));
  window.addEventListener('blur', () => heldCodes.clear());
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  window.addEventListener(
    'wheel',
    (event) => {
      if (document.pointerLockElement !== canvas || event.deltaY === 0) return;
      wheel += Math.sign(event.deltaY);
    },
    { passive: true },
  );
  window.addEventListener('mousemove', (event) => {
    if (document.pointerLockElement !== canvas) return;
    mouseX += event.movementX;
    mouseY += event.movementY;
  });

  const active = (action: Action) =>
    tapped.has(action) || BINDINGS[action].some((code) => heldCodes.has(code));
  const axis = (positive: Action, negative: Action) =>
    (active(positive) ? 1 : 0) - (active(negative) ? 1 : 0);

  const reset = () => {
    heldCodes.clear();
    tapped.clear();
    mouseX = 0;
    mouseY = 0;
    wheel = 0;
  };

  return {
    read() {
      const frame: InputFrame = {
        move: { x: axis('right', 'left'), z: axis('forward', 'back') },
        run: active('run'),
        jump: active('jump'),
        interact: active('interact'),
        handbrake: active('jump'),
        horn: active('run'),
        beacons: active('beacons'),
        attack: active('attack'),
        aim: active('aim'),
        reload: active('reload'),
        selectWeapon: WEAPON_KEYS.find((weapon) => tapped.has(weapon)) ?? null,
        cycleWeapon: wheel > 0 ? 1 : wheel < 0 ? -1 : 0,
        look: { yaw: -mouseX * MOUSE_SENSITIVITY, pitch: -mouseY * MOUSE_SENSITIVITY },
      };
      tapped.clear();
      mouseX = 0;
      mouseY = 0;
      wheel = 0;
      return frame;
    },
    reset,
  };
}
