import type { GameAudio } from './audio';

/** The pause screen's volume slider and mute switch. Clicking them must not resume the game. */
export function connectSoundSettings(audio: GameAudio, elements: { panel: HTMLElement; volume: HTMLInputElement; mute: HTMLInputElement }) {
  const { panel, volume, mute } = elements;
  const show = () => {
    const settings = audio.settings();
    volume.value = String(Math.round(settings.volume * 100));
    mute.checked = settings.muted;
    volume.disabled = settings.muted;
  };
  // Keep clicks on the panel from reaching the overlay, which would capture the pointer and resume.
  panel.addEventListener('click', (event) => event.stopPropagation());
  volume.addEventListener('input', () => audio.changeSettings({ volume: Number(volume.value) / 100 }));
  mute.addEventListener('change', () => {
    audio.changeSettings({ muted: mute.checked });
    show();
  });
  show();
}
