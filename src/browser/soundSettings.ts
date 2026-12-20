import type { GameAudio } from './audio';
import { RADIO_OFF, stationOf, STATIONS } from './stations';

export interface SoundSettings {
  /** 0..1. */
  volume: number;
  muted: boolean;
  /** The Radio's own volume, 0..1, under the volume of everything. */
  radioVolume: number;
  /** The Station the Radio is tuned to, or RADIO_OFF. */
  station: string;
}

const DEFAULT_SETTINGS: SoundSettings = { volume: 0.7, muted: false, radioVolume: 0.7, station: STATIONS[0]!.id };
const SETTINGS_KEY = 'coral-bay.sound';

/** The player's sound settings from the last visit, or the defaults. */
export function loadSoundSettings(): SoundSettings {
  try {
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null') as (Partial<SoundSettings> & { radioMuted?: boolean }) | null;
    // Before there were Stations, the Radio was only switched off or not.
    const { radioMuted, ...kept } = stored ?? {};
    const settings = { ...DEFAULT_SETTINGS, ...(radioMuted ? { station: RADIO_OFF } : {}), ...kept };
    return settings.station === RADIO_OFF || stationOf(settings.station) ? settings : { ...settings, station: DEFAULT_SETTINGS.station };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSoundSettings(settings: SoundSettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

/**
 * The pause screen's volume sliders, mute switch and choice of Station; `show` brings them up to date (the dial is turned
 * in play too). Clicking them must not resume the game.
 */
export function connectSoundSettings(
  audio: GameAudio,
  elements: { panel: HTMLElement; volume: HTMLInputElement; mute: HTMLInputElement; radioVolume: HTMLInputElement; station: HTMLSelectElement },
) {
  const { panel, volume, mute, radioVolume, station } = elements;
  station.append(...STATIONS.map(({ id, name }) => new Option(name, id)), new Option('Вимкнено', RADIO_OFF));
  const show = () => {
    const settings = audio.settings();
    volume.value = String(Math.round(settings.volume * 100));
    mute.checked = settings.muted;
    volume.disabled = settings.muted;
    radioVolume.value = String(Math.round(settings.radioVolume * 100));
    radioVolume.disabled = settings.muted || settings.station === RADIO_OFF;
    station.value = settings.station;
  };
  // Keep clicks on the panel from reaching the overlay, which would capture the pointer and resume.
  panel.addEventListener('click', (event) => event.stopPropagation());
  volume.addEventListener('input', () => audio.changeSettings({ volume: Number(volume.value) / 100 }));
  mute.addEventListener('change', () => {
    audio.changeSettings({ muted: mute.checked });
    show();
  });
  radioVolume.addEventListener('input', () => audio.changeSettings({ radioVolume: Number(radioVolume.value) / 100 }));
  station.addEventListener('change', () => {
    audio.changeSettings({ station: station.value });
    show();
  });
  show();
  return { show };
}
