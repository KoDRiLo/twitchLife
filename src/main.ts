import { createGame, type GameEvent } from './game/game';
import { buildDistrict } from './game/district';
import { oceanStrip } from './game/districts/oceanStrip';
import { startLoop } from './browser/loop';
import { createRenderer } from './browser/renderer';
import { createKeyboardMouseInput } from './browser/input';
import { connectScreens } from './browser/screens';
import { createHud } from './browser/hud';
import { createMinimap } from './browser/minimap';
import { connectMapScreen } from './browser/mapScreen';
import { createFade } from './browser/fade';
import { createAudio } from './browser/audio';
import { loadAssets } from './browser/assets';
import { connectSoundSettings } from './browser/soundSettings';
import type { DebugBridge } from './browser/debug';

function element<T extends HTMLElement>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Page is missing ${selector}`);
  return found;
}

async function main() {
  const canvas = element<HTMLCanvasElement>('#game');
  const status = element('#status');

  const loadingFill = element('#loading-fill');
  const district = buildDistrict(oceanStrip);
  const [game, assets] = await Promise.all([
    createGame(district),
    loadAssets((fraction) => (loadingFill.style.width = `${Math.round(fraction * 100)}%`)),
  ]);
  const renderer = createRenderer(canvas, district, game.snapshot(), assets);
  const input = createKeyboardMouseInput(canvas);
  const hud = createHud({
    health: element('#hud-health'),
    hint: element('#hud-hint'),
    weapon: element('#hud-weapon'),
    ammo: element('#hud-ammo'),
    crosshair: element('#crosshair'),
  });
  const minimap = createMinimap(element<HTMLCanvasElement>('#minimap'), district);
  const fade = createFade(element('#fade'));
  const audio = createAudio(district);
  connectSoundSettings(audio, {
    panel: element('#sound-settings'),
    volume: element<HTMLInputElement>('#volume'),
    mute: element<HTMLInputElement>('#mute'),
  });

  let debug: DebugBridge | undefined;
  if (import.meta.env.DEV) {
    const { installDebugHandle } = await import('./browser/debug');
    debug = installDebugHandle(game);
    window.__audio = audio;
  }

  let lastFrame = performance.now();
  const loop = startLoop(game, {
    readInput: () => debug?.nextQueuedInput() ?? input.read(),
    render: (view) => {
      const now = performance.now();
      renderer.render(view);
      hud.update(view.current);
      minimap.update(view.current, view.current.look, (now - lastFrame) / 1000);
      lastFrame = now;
      audio.update(view.current);
    },
    onEvents: (events: GameEvent[]) => {
      fade.handle(events);
      renderer.handle(events);
      audio.handle(events);
      debug?.record(events);
    },
  });
  debug?.attach(loop);

  connectScreens({
    canvas,
    overlay: element('#overlay'),
    title: element('#overlay-title'),
    loop,
    onPause: () => {
      input.reset();
      audio.pause();
      minimap.show(false);
    },
    onResume: () => {
      audio.resume();
      minimap.show(true);
    },
  });

  element('#map-title').textContent = district.name;
  connectMapScreen({
    canvas,
    screen: element('#map-screen'),
    plan: element<HTMLCanvasElement>('#map-plan'),
    district,
    snapshot: () => game.snapshot(),
    onOpen: () => {
      loop.pause();
      input.reset();
      audio.pause();
      minimap.show(false);
    },
    onClose: (resume) => {
      input.reset();
      if (!resume) return;
      loop.resume();
      audio.resume();
      minimap.show(true);
    },
  });

  status.remove();
}

main().catch((error: unknown) => {
  console.error(error);
  const status = document.querySelector<HTMLElement>('#status');
  if (status) status.textContent = 'Не вдалося запустити гру. Деталі в консолі.';
});
