import type { Signal } from './liveRadio';
import { RADIO_OFF, stationOf } from './stations';

/** What the Radio of the Vehicle the Player is in is doing. */
export interface RadioState {
  /** The Station's id, or RADIO_OFF. */
  station: string;
  signal: Signal;
}

/** The sign stays this long (ms) after the last news. */
const SHOWN = 3000;
const NOTES: Record<Signal, string> = { off: '', tuning: 'ловимо хвилю…', playing: 'в ефірі', lost: 'немає сигналу' };

/** The neon sign at the top of the screen: the Station's name, as the dial is turned to it or the Player gets in. */
export function createRadioDisplay(elements: { sign: HTMLElement; name: HTMLElement; note: HTMLElement }) {
  const { sign, name, note } = elements;
  let last: RadioState | undefined;
  let until = 0;
  return {
    /** `radio` is undefined while the Player is in no Vehicle, or the game stands still. */
    update(radio: RadioState | undefined, now = performance.now()) {
      const turned = radio?.station !== last?.station;
      if (!radio) until = 0;
      else if (turned ? last !== undefined || radio.station !== RADIO_OFF : radio.signal !== last?.signal || radio.signal === 'tuning') {
        until = now + SHOWN;
      }
      if (radio && (turned || radio.signal !== last?.signal)) {
        const station = stationOf(radio.station);
        name.textContent = station?.name ?? 'Радіо вимкнено';
        note.textContent = NOTES[radio.signal];
        sign.style.setProperty('--neon', station?.colour ?? '#8f86a8');
      }
      if (radio && turned) {
        // Flickers on afresh, as a neon sign does.
        name.style.animation = 'none';
        void name.offsetWidth;
        name.style.animation = '';
      }
      last = radio && { ...radio };
      sign.classList.toggle('shown', now < until);
    },
  };
}
