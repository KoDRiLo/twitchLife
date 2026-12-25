/** The dev-only sound page (sounds.html): plays each of the game's sounds next to CC0 recordings to compare. */
import { createSoundboard, type SoundboardEffect } from './browser/audio';
import type { VehicleKind } from './game/game';

const board = createSoundboard();

type Row = { label: string; search: string } & (
  | { effects: { label: string; effect: SoundboardEffect }[] }
  | { engine: VehicleKind }
  | { waves: true }
  | { horn: true }
  | { siren: true }
);

const ROWS: Row[] = [
  { label: 'Постріл з пістолета', search: 'pistol shot', effects: [{ label: '▶', effect: 'shot' }] },
  { label: 'Постріл з дробовика (і помпа)', search: 'pump shotgun shot', effects: [{ label: '▶', effect: 'shotgun' }] },
  { label: 'Постріл з пістолета-кулемета', search: 'submachine gun shot', effects: [{ label: '▶', effect: 'smg' }] },
  { label: 'Зброя падає на землю', search: 'gun drop metal clatter', effects: [{ label: '▶', effect: 'clatter' }] },
  { label: 'Рикошет', search: 'bullet ricochet', effects: [{ label: '▶', effect: 'ricochet' }] },
  { label: 'Перезарядка: початок', search: 'pistol magazine reload', effects: [{ label: '▶', effect: 'reloadStarted' }] },
  { label: 'Перезарядка: кінець (затвор)', search: 'pistol slide rack', effects: [{ label: '▶', effect: 'reloadFinished' }] },
  { label: 'Замах кулаком (повз)', search: 'punch whoosh swing', effects: [{ label: '▶', effect: 'whoosh' }] },
  {
    label: 'Удар кулаком',
    search: 'punch hit',
    effects: [
      { label: '▶ звичайний', effect: 'punchHit' },
      { label: '▶ фінальний у комбо', effect: 'punchHitHeavy' },
    ],
  },
  { label: 'Куля влучає в ціль', search: 'bullet impact', effects: [{ label: '▶', effect: 'bulletHit' }] },
  { label: 'Манекен падає', search: 'body fall thud', effects: [{ label: '▶', effect: 'knockedDown' }] },
  {
    label: 'Руйнування предмета',
    search: 'wood crate break',
    effects: [
      { label: '▶ ящик', effect: 'destroyed:crate' },
      { label: '▶ гідрант', effect: 'destroyed:hydrant' },
      { label: '▶ ліхтар', effect: 'destroyed:lamp-post' },
    ],
  },
  { label: 'Двері машини', search: 'car door open', effects: [{ label: '▶', effect: 'door' }] },
  { label: 'Сплеск (падіння у воду)', search: 'water splash', effects: [{ label: '▶', effect: 'splash' }] },
  { label: 'Гравець отримує шкоду', search: 'body hit punch impact', effects: [{ label: '▶', effect: 'damage' }] },
  { label: 'Потопає: сплески й булькання', search: 'drowning splash bubbles', effects: [{ label: '▶', effect: 'struggle' }] },
  {
    label: 'Розшук',
    search: 'police alert chirp',
    effects: [
      { label: '▶ росте', effect: 'wantedUp' },
      { label: '▶ спадає', effect: 'wantedDown' },
    ],
  },
  { label: 'Автомат (солдата й гравця)', search: 'assault rifle shot', effects: [{ label: '▶', effect: 'rifle' }] },
  { label: 'Гармата танка', search: 'tank cannon fire', effects: [{ label: '▶', effect: 'cannon' }] },
  { label: 'Вибух', search: 'explosion', effects: [{ label: '▶', effect: 'blast' }] },
  {
    label: 'Ракета винищувача',
    search: 'missile launch incoming',
    effects: [
      { label: '▶ пуск', effect: 'launch' },
      { label: '▶ летить', effect: 'incoming' },
    ],
  },
  { label: 'Двигун', search: 'car engine loop', engine: 'sedan' },
  { label: 'Двигун класичного седана (з гаража)', search: 'car interior engine loop', engine: 'sedan-classic' },
  { label: 'Двигун трактора', search: 'tractor engine loop', engine: 'tractor' },
  { label: 'Двигун джипа', search: 'suv engine loop', engine: 'suv' },
  { label: 'Двигун великих машин (спецназ, фургони, вантажівки)', search: 'truck engine loop', engine: 'swat-van' },
  { label: 'Двигун гоночного GT (і суперників)', search: 'gt race car engine loop', engine: 'race-gt' },
  { label: 'Двигун гоночних болідів', search: 'race car engine loop', engine: 'race' },
  { label: 'Двигун спортивних машин', search: 'v8 sports car engine loop', engine: 'coupe-sports' },
  { label: 'Море', search: 'ocean waves', waves: true },
  { label: 'Клаксон', search: 'car horn', horn: true },
  { label: 'Сирена', search: 'ambulance siren', siren: true },
];

const freesound = (search: string) =>
  `https://freesound.org/search/?q=${encodeURIComponent(search)}&f=${encodeURIComponent('license:"Creative Commons 0"')}`;

const button = (label: string, onClick: () => void) => {
  const element = document.createElement('button');
  element.textContent = label;
  element.addEventListener('click', onClick);
  return element;
};

const table = document.querySelector('#sounds')!;
for (const row of ROWS) {
  const tr = document.createElement('tr');
  const name = document.createElement('td');
  name.textContent = row.label;
  const play = document.createElement('td');
  if ('effects' in row) {
    for (const { label, effect } of row.effects) play.append(button(label, () => board.play(effect)));
  } else if ('engine' in row) {
    play.append(
      button('▶ на місці', () => board.engine(row.engine)),
      button('▶ 15 м/с', () => board.engine(row.engine, 15)),
      button('▶ максимум', () => board.engine(row.engine, 32)),
      button('■ стоп', () => board.engine(null)),
    );
  } else if ('horn' in row) {
    play.append(
      button('▶ легкова', () => board.horn('high')),
      button('▶ вантажна', () => board.horn('low')),
      button('■ стоп', () => board.horn(null)),
    );
  } else if ('siren' in row) {
    play.append(
      button('▶ швидка', () => board.siren('wail')),
      button('▶ поліція', () => board.siren('yelp')),
      button('■ стоп', () => board.siren(null)),
    );
  } else {
    play.append(button('▶', () => board.waves(true)), button('■ стоп', () => board.waves(false)));
  }
  const link = document.createElement('td');
  const a = document.createElement('a');
  a.href = freesound(row.search);
  a.target = '_blank';
  a.rel = 'noopener';
  a.textContent = `CC0 на Freesound: «${row.search}»`;
  link.append(a);
  tr.append(name, play, link);
  table.append(tr);
}
