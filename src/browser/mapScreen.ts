import type { CityLayout, GroundPoint, Landmark } from '../game/district';
import type { GameSnapshot, LandmarkName } from '../game/game';
import { MAP_KEYS } from './input';
import { drawPlaceIcon, placeIcon, type IconState, type PlaceIcon } from './placeIcons';
import { drawCityPlan, drawPlayerArrow, pixelRatio, planPixel, playerOnPlan } from './planImage';
import { PALETTE } from './scenery/palette';

/** The share of its part of the screen the City's plan may fill. */
const FILL = 0.86;
/** The named places' icons on the plan: as they are, under the pointer, the Destination (radius, CSS pixels). */
const ICON: Record<IconState, number> = { plain: 13, hovered: 17, destination: 17 };
/** The icons in the list beside it (radius, CSS pixels). */
const LIST_ICON = 12;

/** A named place with an icon, as the Map Screen shows it. */
type Place = Landmark & { label: string; icon: PlaceIcon };

/**
 * The Map Screen: M (while playing) shows the whole City's plan, north up, with the Player and the named places on it
 * by their icons, and lists them beside it by District; it pauses the game, and frees the pointer to choose the
 * Destination with (clicking a place's icon or its row; again to clear it). M closes it and play goes on; Esc closes
 * it and leaves the game paused.
 */
export function connectMapScreen(options: {
  canvas: HTMLCanvasElement;
  screen: HTMLElement;
  plan: HTMLCanvasElement;
  list: HTMLElement;
  city: CityLayout;
  snapshot(): GameSnapshot;
  choose(place: LandmarkName): void;
  onOpen(): void;
  /** `resume`: whether play goes on (M), or stays paused for the pause screen (Esc). */
  onClose(resume: boolean): void;
}) {
  const { canvas, screen, plan: target, list, city, snapshot, choose, onOpen, onClose } = options;
  const plan = drawCityPlan(city);
  const places: Place[] = city.landmarks.flatMap((landmark) => {
    const icon = placeIcon(landmark.name);
    return landmark.label !== undefined && icon ? [{ ...landmark, label: landmark.label, icon }] : [];
  });
  const isOpen = () => !screen.hidden;
  let hovered: LandmarkName | undefined;
  /** Where each place's icon was last drawn on the plan (CSS pixels), to find the one under the pointer. */
  let drawn: { name: LandmarkName; x: number; y: number; radius: number }[] = [];
  const rows = buildList(list, city, places, {
    choose: (name) => {
      choose(name);
      refresh();
    },
    hover: (name) => {
      hovered = name;
      refresh();
    },
  });

  const refresh = () => {
    const { destination } = snapshot();
    for (const [name, row] of rows) {
      row.classList.toggle('destination', name === destination);
      row.classList.toggle('hovered', name === hovered);
    }
    drawn = draw(target, plan, city, places, snapshot(), hovered);
    target.style.cursor = hovered ? 'pointer' : 'default';
  };
  const placeAt = (event: MouseEvent) =>
    drawn.find(({ x, y, radius }) => Math.hypot(event.offsetX - x, event.offsetY - y) <= radius)?.name;

  target.addEventListener('mousemove', (event) => {
    const under = placeAt(event);
    if (under === hovered) return;
    hovered = under;
    refresh();
  });
  target.addEventListener('mouseleave', () => {
    hovered = undefined;
    refresh();
  });
  target.addEventListener('click', (event) => {
    const under = placeAt(event);
    if (!under) return;
    choose(under);
    refresh();
  });

  const close = (resume: boolean) => {
    screen.hidden = true;
    hovered = undefined;
    onClose(resume);
  };
  window.addEventListener('keydown', (event) => {
    if (isOpen()) {
      if (MAP_KEYS.includes(event.code) && !event.repeat) close(true);
      else if (event.code === 'Escape') close(false);
      return;
    }
    if (!MAP_KEYS.includes(event.code) || event.repeat || document.pointerLockElement !== canvas) return;
    screen.hidden = false;
    onOpen();
    // The pointer is free to choose the Destination with.
    document.exitPointerLock();
    refresh();
  });
  window.addEventListener('resize', () => {
    if (isOpen()) refresh();
  });

  return { isOpen };
}

/**
 * The list of the named places beside the plan, by District: a row each, its icon and name, that chooses it as the
 * Destination when clicked and picks out its icon on the plan under the pointer. Returns each place's row.
 */
function buildList(
  list: HTMLElement,
  city: CityLayout,
  places: Place[],
  on: { choose(name: LandmarkName): void; hover(name: LandmarkName | undefined): void },
) {
  const rows = new Map<LandmarkName, HTMLElement>();
  const size = Math.round(LIST_ICON * 2 * pixelRatio());
  for (const district of city.districts) {
    const inDistrict = places.filter(({ name }) => district.landmarks.some((landmark) => landmark.name === name));
    if (inDistrict.length === 0) continue;
    const heading = document.createElement('h3');
    heading.textContent = district.name;
    list.append(heading);
    for (const place of inDistrict) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'map-place';
      const icon = document.createElement('canvas');
      icon.width = icon.height = size;
      drawPlaceIcon(icon.getContext('2d')!, place.icon, size / 2, size / 2, size / 2 - 2 * pixelRatio());
      const label = document.createElement('span');
      label.textContent = place.label;
      row.append(icon, label);
      row.addEventListener('click', () => on.choose(place.name));
      row.addEventListener('mouseenter', () => on.hover(place.name));
      row.addEventListener('mouseleave', () => on.hover(undefined));
      list.append(row);
      rows.set(place.name, row);
    }
  }
  return rows;
}

/** Draws the plan, the places' icons and the Player's arrow; returns where each icon is (CSS pixels). */
function draw(
  target: HTMLCanvasElement,
  plan: HTMLCanvasElement,
  city: CityLayout,
  places: Place[],
  snapshot: GameSnapshot,
  hovered: LandmarkName | undefined,
) {
  const ratio = pixelRatio();
  target.width = Math.round(target.clientWidth * ratio);
  target.height = Math.round(target.clientHeight * ratio);
  const context = target.getContext('2d')!;
  const scale = Math.min((target.width * FILL) / plan.width, (target.height * FILL) / plan.height);
  const left = (target.width - plan.width * scale) / 2;
  const top = (target.height - plan.height * scale) / 2;
  const onScreen = (point: GroundPoint) => {
    const pixel = planPixel(city, point);
    return { x: left + pixel.x * scale, y: top + pixel.y * scale };
  };

  context.clearRect(0, 0, target.width, target.height);
  context.save();
  context.shadowColor = PALETTE.plan.glow;
  context.shadowBlur = 24 * ratio;
  context.strokeStyle = PALETTE.plan.frame;
  context.lineWidth = 4 * ratio;
  context.strokeRect(left, top, plan.width * scale, plan.height * scale);
  context.restore();
  context.drawImage(plan, left, top, plan.width * scale, plan.height * scale);

  // The named places by their icons: the one under the pointer, then the Destination, over the rest.
  const state = ({ name }: Place): IconState =>
    name === snapshot.destination ? 'destination' : name === hovered ? 'hovered' : 'plain';
  const order: Record<IconState, number> = { plain: 0, hovered: 1, destination: 2 };
  const drawn = [...places]
    .sort((a, b) => order[state(a)] - order[state(b)])
    .map((place) => {
      const { x, y } = onScreen(place.position);
      const radius = ICON[state(place)] * ratio;
      drawPlaceIcon(context, place.icon, x, y, radius, state(place));
      return { name: place.name, x: x / ratio, y: y / ratio, radius: radius / ratio };
    });

  // North is up, so the arrow turns by the facing alone (positive yaw turns left: anticlockwise on screen).
  const { position, facing } = playerOnPlan(snapshot);
  const player = onScreen(position);
  drawPlayerArrow(context, player.x, player.y, -facing, 22 * ratio);
  // The topmost icon first, for the pointer.
  return drawn.reverse();
}
