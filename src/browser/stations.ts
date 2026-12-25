/**
 * The Stations the Radio plays: the five most listened-to in Ukraine (weekly reach, 18-65, towns of 50,000 and more:
 * Kantar Ukraine, Radio Research 2026, first wave), live from their own streams.
 */
export interface Station {
  id: string;
  name: string;
  /** Its neon. */
  colour: string;
  /** Where it streams live (MP3 or AAC). */
  stream: string;
}

export const STATIONS: readonly Station[] = [
  { id: 'hit-fm', name: 'Хіт FM', colour: '#ff2e88', stream: 'https://online.hitfm.ua/HitFM' },
  { id: 'lux-fm', name: 'Люкс FM', colour: '#b45cff', stream: 'https://icecastdc.luxnet.ua/lux_mp3_128' },
  { id: 'radio-roks', name: 'Radio ROKS', colour: '#ff3b30', stream: 'https://online.radioroks.ua/RadioROKS' },
  { id: 'nashe-radio', name: 'Наше Радіо', colour: '#ffb020', stream: 'https://online.nasheradio.ua/NasheRadio' },
  { id: 'radio-relax', name: 'Радіо Relax', colour: '#2ee6a6', stream: 'https://online.radiorelax.ua/RadioRelax' },
];

/** What the dial stands at with the Radio off: past the last Station, before the first. */
export const RADIO_OFF = 'off';

export const stationOf = (id: string): Station | undefined => STATIONS.find((station) => station.id === id);

/** Where the dial stands, turned one notch on (1) or back (-1) from `id`: round all the Stations and off. */
export function turnedDial(id: string, way: 1 | -1): string {
  const dial = [...STATIONS.map((station) => station.id), RADIO_OFF];
  return dial[(dial.indexOf(id) + way + dial.length) % dial.length]!;
}
