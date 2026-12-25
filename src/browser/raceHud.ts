import type { GameSnapshot, RaceSnapshot, Standing } from '../game/game';
import { LIVERIES } from './livery';
import { racerName, racerResult, raceTime } from './raceText';

/** What of the Race the Player reads on the screen. */
export interface RaceHud {
  update(snapshot: GameSnapshot): void;
}

/** What is called over the middle of the screen now, if anything. */
export function raceCall(race: RaceSnapshot): string {
  if (race.go) return 'СТАРТ!';
  if (race.called === 'false-start') return 'ФАЛЬСТАРТ';
  if (race.called === 'given-up') return 'ТИ ВИБУВ ІЗ ЗАЇЗДУ';
  if (race.lap?.wrongWay) return 'НЕ В ТОЙ БІК!';
  if (race.lap?.missed) return 'ЗРІЗАНО: повернись на трасу';
  return '';
}

/**
 * The Race on the screen: a panel with the Player's place, lap and times (or, driving round on their own, their laps'
 * times); the start's lamps; what is called; how to line up; and how a Race went. Only reads snapshots.
 */
export function createRaceHud(elements: {
  panel: HTMLElement;
  title: HTMLElement;
  place: HTMLElement;
  times: HTMLElement;
  order: HTMLElement;
  /** The five lamps, each a child. */
  lamps: HTMLElement;
  call: HTMLElement;
  hint: HTMLElement;
  results: HTMLElement;
  resultsTitle: HTMLElement;
  resultsList: HTMLElement;
}): RaceHud {
  /** Each element's text (or lines) as last shown: the page is only touched when it changes. */
  const shown = new Map<HTMLElement, string>();
  const changed = (element: HTMLElement, key: string) => {
    if (shown.get(element) === key) return false;
    shown.set(element, key);
    return true;
  };
  const text = (element: HTMLElement, value: string) => {
    if (!changed(element, value)) return;
    element.textContent = value;
    element.hidden = value === '';
  };
  const line = (tag: string, className: string, ...parts: string[]) => {
    const row = document.createElement(tag);
    row.className = className;
    row.append(...parts.map((part) => Object.assign(document.createElement('span'), { textContent: part })));
    return row;
  };
  const standings = (element: HTMLElement, order: readonly Standing[], results: boolean) => {
    element.hidden = order.length === 0;
    if (!changed(element, JSON.stringify(order.map(({ rival, time, out }) => [rival, time, out])))) return;
    element.replaceChildren(
      ...order.map((standing, i) => {
        const row = line('div', standing.rival === undefined ? 'race-line player' : 'race-line', String(i + 1), racerName(standing), results || standing.time !== undefined ? racerResult(standing) : '');
        const colour = document.createElement('i');
        if (standing.rival !== undefined) colour.style.setProperty('--livery', LIVERIES[standing.rival]!.body);
        row.insertBefore(colour, row.children[1]!);
        return row;
      }),
    );
  };

  return {
    update({ race, player }) {
      const none = !race || player.dead;
      elements.panel.hidden = none || !(race.taking || race.lap);
      elements.lamps.hidden = none || !(race.phase === 'lights' || race.go);
      elements.results.hidden = none || !race.showing;
      text(elements.call, none ? '' : raceCall(race));
      text(elements.hint, none ? '' : race.phase === 'lights' ? 'стій у рамці, доки червоні вогні не згаснуть' : race.mayLineUp ? 'стань у рожеву рамку на старті та зупинись — почнеться заїзд' : '');
      if (none) return;

      if (!elements.lamps.hidden) {
        elements.lamps.classList.toggle('go', race.go);
        [...elements.lamps.children].forEach((lamp, i) => lamp.classList.toggle('lit', i < race.lamps));
      }
      if (!elements.panel.hidden) {
        const place = race.standings.findIndex(({ rival }) => rival === undefined);
        const lap = Math.min(race.laps, (race.standings[place]?.laps ?? 0) + 1);
        text(elements.title, race.taking ? `Коло ${lap} / ${race.laps}` : 'Вільна їзда');
        elements.place.hidden = !race.taking;
        if (race.taking && changed(elements.place, `${place}`)) {
          elements.place.replaceChildren(`${place + 1}`, Object.assign(document.createElement('small'), { textContent: ` / ${race.standings.length} місце` }));
        }
        const times: [string, number | undefined][] = [
          ...(race.taking ? [['Заїзд', race.time] as [string, number]] : []),
          ['Коло', race.lap?.time],
          ['Останнє', race.last],
          ['Найкраще', race.best],
        ];
        const rows = times.flatMap(([name, time]) => (time === undefined ? [] : [[name, raceTime(time)] as const]));
        if (changed(elements.times, JSON.stringify(rows))) {
          elements.times.replaceChildren(
            ...rows.map(([name, time]) => {
              const row = document.createElement('div');
              row.append(name, Object.assign(document.createElement('b'), { textContent: time }));
              return row;
            }),
          );
        }
        standings(elements.order, race.taking ? race.standings : [], false);
      }
      if (race.showing) {
        const place = race.standings.findIndex(({ rival }) => rival === undefined) + 1;
        text(elements.resultsTitle, place === 1 ? 'ПЕРЕМОГА!' : `${place}-Е МІСЦЕ`);
        standings(elements.resultsList, race.standings, true);
      }
    },
  };
}
