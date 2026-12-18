import type { GameAudio } from './audio';

export interface SoundSettings {
  /** 0..1. */
  volume: number;
  muted: boolean;
  radioMuted: boolean;
}

const DEFAULT_SETTINGS: SoundSettings = { volume: 0.7, muted: false, radioMuted: false };
const SETTINGS_KEY = 'coral-bay.sound';

/** The player's sound settings from the last visit, or the defaults. */
export function loadSoundSettings(): SoundSettings {
  try {
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null') as Partial<SoundSettings> | null;
    return { ...DEFAULT_SETTINGS, ...stored };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSoundSettings(settings: SoundSettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

/** The pause screen's volume slider and mute switch. Clicking them must not resume the game. */
export function connectSoundSettings(
  audio: GameAudio,
  elements: { panel: HTMLElement; volume: HTMLInputElement; mute: HTMLInputElement; radioMute: HTMLInputElement },
) {
  const { panel, volume, mute, radioMute } = elements;
  const show = () => {
    const settings = audio.settings();
    volume.value = String(Math.round(settings.volume * 100));
    mute.checked = settings.muted;
    volume.disabled = settings.muted;
    radioMute.checked = settings.radioMuted;
    radioMute.disabled = settings.muted;
  };
  // Keep clicks on the panel from reaching the overlay, which would capture the pointer and resume.
  panel.addEventListener('click', (event) => event.stopPropagation());
  volume.addEventListener('input', () => audio.changeSettings({ volume: Number(volume.value) / 100 }));
  mute.addEventListener('change', () => {
    audio.changeSettings({ muted: mute.checked });
    show();
  });
  radioMute.addEventListener('change', () => {
    audio.changeSettings({ radioMuted: radioMute.checked });
    show();
  });
  show();
}
