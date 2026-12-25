import { RIVALS, type Standing } from '../game/game';

/** A lap's or a Race's time as a stopwatch shows it: 1:07.4. */
export function raceTime(seconds: number): string {
  const tenths = Math.round(seconds * 10);
  const minutes = Math.floor(tenths / 600);
  return `${minutes}:${String(Math.floor((tenths % 600) / 10)).padStart(2, '0')}.${tenths % 10}`;
}

/** Who a line of the standings is: a Rival by name, or the Player. */
export const racerName = ({ rival }: Standing): string => (rival === undefined ? 'Ти' : RIVALS[rival]!.name);

/** What a line of the standings says at its end: the Race's time, once finished; out of it. */
export const racerResult = ({ time, out }: Standing): string => (out ? 'вибув' : time !== undefined ? raceTime(time) : '');
