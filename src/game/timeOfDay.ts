/** Minutes in a whole day: the Time of Day runs from 0 (midnight) up to, never reaching, this. */
export const MINUTES_PER_DAY = 24 * 60;

/**
 * The Time of Day (see GLOSSARY.md), in minutes since midnight: where every game starts (18:00), how many minutes of
 * the day pass in a second of play (so a whole day takes 24 minutes), and how far it jumps when the Player Respawns
 * after Death.
 */
export const TIME_OF_DAY = { start: 18 * 60, minutesPerSecond: 1, afterDeath: 4 * 60 };

/** `minutes` brought round into one day, 0 up to MINUTES_PER_DAY. */
export const wrapDay = (minutes: number) => ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;

/** The Time of Day as the clock on the screen shows it: 24 hours, "HH:MM". */
export function clockText(minutes: number) {
  const whole = Math.floor(wrapDay(minutes));
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(Math.floor(whole / 60))}:${pad(whole % 60)}`;
}

/** The Time of Day as the game keeps it: running on with each step, unless frozen. */
export function createTimeOfDay() {
  let minutes: number = TIME_OF_DAY.start;
  let frozen = false;
  return {
    get minutes() {
      return minutes;
    },
    /** Moves it on by `seconds` of play. */
    pass(seconds: number) {
      if (!frozen) minutes = wrapDay(minutes + seconds * TIME_OF_DAY.minutesPerSecond);
    },
    /** Jumps it on by `by` minutes, frozen or not. */
    jump(by: number) {
      minutes = wrapDay(minutes + by);
    },
    set(to: number) {
      minutes = wrapDay(to);
    },
    freeze(frozenNow: boolean) {
      frozen = frozenNow;
    },
  };
}
