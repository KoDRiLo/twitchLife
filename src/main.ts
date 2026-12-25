import { createGame, NO_INPUT, type GameEvent } from './game/game';
import { buildCity } from './game/district';
import { coralBay } from './game/coralBay';
import { startLoop } from './browser/loop';
import { createRenderer } from './browser/renderer';
import { createKeyboardMouseInput } from './browser/input';
import { connectScreens } from './browser/screens';
import { createHud } from './browser/hud';
import { createRaceHud } from './browser/raceHud';
import { createMinimap } from './browser/minimap';
import { connectMapScreen } from './browser/mapScreen';
import { createFade } from './browser/fade';
import { createDamageScreen } from './browser/damageScreen';
import { createAudio } from './browser/audio';
import { loadAssets } from './browser/assets';
import { createRadioDisplay } from './browser/radioDisplay';
import { connectSoundSettings } from './browser/soundSettings';
import type { DebugBridge } from './browser/debug';

function element<T extends HTMLElement>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Page is missing ${selector}`);
  return found;
}

/** At most this many steps the game takes on its own at the start, for the Player to stand on the ground. */
const SETTLE_STEPS = 60;

/** How far the loading bar is once every file has come: the rest of it is readying them to be drawn. */
const LOADED = 0.8;

async function main() {
  const canvas = element<HTMLCanvasElement>('#game');
  const status = element('#status');

  const city = buildCity(coralBay);
  const [game, assets] = await Promise.all([createGame(city), loadAssets((fraction) => showLoading(fraction * LOADED))]);
  // Before the game shows, the Player stands on the ground: at the start, before a step, they would be in the air.
  for (let step = 0; step < SETTLE_STEPS && !game.snapshot().player.onGround; step++) game.step(NO_INPUT);
  const renderer = createRenderer(canvas, city, game.snapshot(), assets);
  await renderer.prepare((fraction) => showLoading(LOADED + (1 - LOADED) * fraction));
  const input = createKeyboardMouseInput(canvas);
  const hud = createHud({
    clock: element('#hud-clock'),
    health: element('#hud-health'),
    heart: element('#hud-heart'),
    healthValue: element('#hud-health-value'),
    armor: element('#hud-armor'),
    armorValue: element('#hud-armor-value'),
    hint: element('#hud-hint'),
    weapon: element('#hud-weapon'),
    ammo: element('#hud-ammo'),
    crosshair: element('#crosshair'),
    wanted: element('#hud-wanted'),
    stars: [...document.querySelectorAll<HTMLElement>('#hud-wanted .hud-star')],
  });
  const raceHud = createRaceHud({
    panel: element('#race'),
    title: element('#race-title'),
    place: element('#race-place'),
    times: element('#race-times'),
    order: element('#race-order'),
    lamps: element('#race-lamps'),
    call: element('#race-call'),
    hint: element('#race-hint'),
    results: element('#race-results'),
    resultsTitle: element('#race-results-title'),
    resultsList: element('#race-results-list'),
  });
  const minimap = createMinimap(element<HTMLCanvasElement>('#minimap'), element('#minimap-destination'), city);
  const fade = createFade({ fade: element('#fade'), caption: element('#death') });
  const damageScreen = createDamageScreen(element('#damage'));
  const audio = createAudio(city);
  const radioDisplay = createRadioDisplay({ sign: element('#radio-sign'), name: element('#radio-name'), note: element('#radio-note') });
  const soundSettings = connectSoundSettings(audio, {
    panel: element('#sound-settings'),
    volume: element<HTMLInputElement>('#volume'),
    mute: element<HTMLInputElement>('#mute'),
    radioVolume: element<HTMLInputElement>('#radio-volume'),
    station: element<HTMLSelectElement>('#radio-station'),
  });

  let debug: DebugBridge | undefined;
  if (import.meta.env.DEV) {
    const { installDebugHandle } = await import('./browser/debug');
    debug = installDebugHandle(game);
    window.__audio = audio;
  }

  const loop = startLoop(game, {
    readInput: () => {
      const frame = debug?.nextQueuedInput() ?? input.read();
      // In a Vehicle the wheel turns the Radio's dial, not through the Weapons.
      if (frame.cycleWeapon === 0 || game.snapshot().player.vehicle === undefined) return frame;
      audio.turnDial(frame.cycleWeapon);
      return { ...frame, cycleWeapon: 0 };
    },
    render: (view) => {
      renderer.render(view);
      hud.update(view.current);
      raceHud.update(view.current);
      damageScreen.update(view.current);
      minimap.update(view.current);
      audio.update(view.current);
      radioDisplay.update(audio.radio());
    },
    onEvents: (events: GameEvent[]) => {
      fade.handle(events);
      damageScreen.handle(events);
      renderer.handle(events);
      audio.handle(events);
      debug?.record(events);
    },
  });
  debug?.attach(loop);

  /** What stops and starts with play, whichever screen (pause or the Map Screen) stopped it. */
  const stopPlay = () => {
    input.reset();
    audio.pause();
    soundSettings.show();
    minimap.show(false);
  };
  const startPlay = () => {
    audio.resume();
    minimap.show(true);
  };
  let mapScreen: { isOpen(): boolean } | undefined;
  const screens = connectScreens({
    canvas,
    mapOpen: () => mapScreen?.isOpen() ?? false,
    overlay: element('#overlay'),
    title: element('#overlay-title'),
    loop,
    onPause: stopPlay,
    onResume: startPlay,
  });

  element('#map-title').textContent = city.name;
  mapScreen = connectMapScreen({
    canvas,
    screen: element('#map-screen'),
    plan: element<HTMLCanvasElement>('#map-plan'),
    list: element('#map-places'),
    city,
    snapshot: () => game.snapshot(),
    choose: (place) => game.chooseDestination(place),
    onOpen: () => {
      loop.pause();
      stopPlay();
    },
    onClose: (resume) => {
      input.reset();
      // Play goes on once the pointer is locked again (see connectScreens).
      if (resume) screens.play();
      else screens.pause();
    },
  });

  // The loading screen fades away over the game.
  status.classList.add('done');
  status.addEventListener('transitionend', () => status.remove(), { once: true });
}

/** How far loading has come (0..1): the palm on the loading screen is in colour up to there, from the ground up. */
function showLoading(fraction: number) {
  const percent = Math.round(fraction * 100);
  element('#loading-grown').style.clipPath = `inset(${100 - percent}% 0 0 0)`;
  element('#loading-palm').classList.toggle('full', percent >= 100);
  element('#loading-text').textContent = percent >= 100 ? 'Готово!' : `Завантаження… ${percent}%`;
}

main().catch((error: unknown) => {
  console.error(error);
  const status = document.querySelector<HTMLElement>('#status');
  if (status) status.textContent = 'Не вдалося запустити гру. Деталі в консолі.';
});
