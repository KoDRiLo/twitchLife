import { createGame, type GameEvent } from './game/game';
import { placeholderDistrict } from './game/districts';
import { startLoop } from './browser/loop';
import { createRenderer } from './browser/renderer';
import { createKeyboardMouseInput } from './browser/input';
import { connectScreens } from './browser/screens';
import type { DebugBridge } from './browser/debug';

function element<T extends HTMLElement>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Page is missing ${selector}`);
  return found;
}

async function main() {
  const canvas = element<HTMLCanvasElement>('#game');
  const status = element('#status');

  const game = await createGame(placeholderDistrict);
  const renderer = createRenderer(canvas, placeholderDistrict);
  const input = createKeyboardMouseInput(canvas);

  let debug: DebugBridge | undefined;
  if (import.meta.env.DEV) {
    const { installDebugHandle } = await import('./browser/debug');
    debug = installDebugHandle(game);
  }

  let screens: ReturnType<typeof connectScreens> | undefined;
  const loop = startLoop(game, {
    readInput: () => debug?.nextQueuedInput() ?? input.read(),
    render: (view) => {
      renderer.render(view);
      screens?.updateHud(view.current);
    },
    onEvents: (events: GameEvent[]) => debug?.record(events),
  });
  debug?.attach(loop);

  screens = connectScreens({
    canvas,
    overlay: element('#overlay'),
    title: element('#overlay-title'),
    health: element('#hud-health'),
    loop,
    onPause: () => input.reset(),
  });

  status.remove();
}

main().catch((error: unknown) => {
  console.error(error);
  const status = document.querySelector<HTMLElement>('#status');
  if (status) status.textContent = 'Не вдалося запустити гру. Деталі в консолі.';
});
