import { createGame, type GameEvent, type InputFrame } from './game/game';
import { demoPlaza } from './game/districts';
import { startLoop } from './browser/loop';
import { createRenderer } from './browser/renderer';
import type { DebugBridge } from './browser/debug';

const NO_INPUT: InputFrame = {};

async function main() {
  const canvas = document.querySelector<HTMLCanvasElement>('#game');
  const status = document.querySelector<HTMLElement>('#status');
  if (!canvas || !status) throw new Error('Page is missing #game or #status');

  const game = await createGame(demoPlaza);
  const renderer = createRenderer(canvas, demoPlaza);

  let debug: DebugBridge | undefined;
  if (import.meta.env.DEV) {
    const { installDebugHandle } = await import('./browser/debug');
    debug = installDebugHandle(game);
  }

  const loop = startLoop(game, {
    readInput: () => debug?.nextQueuedInput() ?? NO_INPUT,
    render: (view) => renderer.render(view),
    onEvents: (events: GameEvent[]) => debug?.record(events),
  });
  debug?.attach(loop);

  status.remove();
}

main().catch((error: unknown) => {
  console.error(error);
  const status = document.querySelector<HTMLElement>('#status');
  if (status) status.textContent = 'Не вдалося запустити гру. Деталі в консолі.';
});
