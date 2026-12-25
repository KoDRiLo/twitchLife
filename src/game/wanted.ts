import { STEP_SECONDS, type GameEvent } from './model';

/**
 * The Wanted Level (see GLOSSARY.md): the Crime points each of its six stars takes, from the first to the last; below
 * the last, a star falls away after `fallAwaySeconds` with no police seeing the Player.
 */
export const WANTED = { stars: [1, 16, 32, 64, 128, 256], fallAwaySeconds: 25 } as const;

/** The highest Wanted Level: nothing takes a star off it, and nothing falls away from it. */
export const TOP_WANTED_LEVEL = WANTED.stars.length;

/** Who a Crime harms: a Pedestrian, or those who hunt the Player (a Police Officer, SWAT or a Soldier, or their Vehicle). */
export type CrimeVictim = 'pedestrian' | 'hunter';
/** How badly: a hit they stand, or one that knocks them down; or blowing up their Vehicle, or stealing it off a Military Base (a hunter's only). */
export type Harm = 'hit' | 'knocked-down' | 'blown-up' | 'stolen';

/**
 * The Crime points each Crime adds: knocking someone down counts in place of the hit that does it; blowing up a police
 * car, the SWAT's van or the army's truck, as knocking down two of them; stealing one off a Military Base is two stars at once.
 */
export const CRIME_POINTS: { pedestrian: Record<Exclude<Harm, 'blown-up' | 'stolen'>, number>; hunter: Record<Harm, number> } = {
  pedestrian: { hit: 1, 'knocked-down': 3 },
  hunter: { hit: 5, 'knocked-down': 10, 'blown-up': 20, stolen: 16 },
};

/** Why the Wanted Level changed. */
export type WantedLevelCause = 'crime' | 'fell-away' | 'star-pickup' | 'death' | 'busted';

/** A Crime, as told to the Wanted Level: who it harms, how badly, when; and where to tell of a change of level. */
type Crime =
  | [victim: 'pedestrian', harm: Exclude<Harm, 'blown-up' | 'stolen'>, tick: number, emit: (event: GameEvent) => void]
  | [victim: 'hunter', harm: Harm, tick: number, emit: (event: GameEvent) => void];

/** The Wanted Level `points` Crime points make: 0 to TOP_WANTED_LEVEL stars. */
export const wantedLevelOf = (points: number) => WANTED.stars.filter((from) => points >= from).length;

/** The fewest Crime points that make `level` stars (none for none). */
const pointsFor = (level: number) => (level <= 0 ? 0 : WANTED.stars[Math.min(level, TOP_WANTED_LEVEL) - 1]!);

/**
 * The Player's Wanted Level: their Crime points, raised by Crimes, lowered a star at a time as it falls away or by a
 * Star Pickup, cleared by Death. Every change of level is told as a `wanted-level-changed` event.
 */
export function createWanted() {
  let points = 0;
  /** How long no police have seen the Player since the last change. */
  let unseen = 0;
  const level = () => wantedLevelOf(points);
  /** Makes the Crime points `next`, telling of any change of level. */
  const become = (next: number, cause: WantedLevelCause, tick: number, emit: (event: GameEvent) => void) => {
    const from = level();
    points = next;
    unseen = 0;
    const to = level();
    if (to !== from) emit({ type: 'wanted-level-changed', tick, from, to, cause });
  };

  return {
    level,
    points: () => points,
    /** A Crime: its points, up to the top star's, past which nothing more counts. */
    crime(...[victim, harm, tick, emit]: Crime) {
      if (level() === TOP_WANTED_LEVEL) return;
      const added = victim === 'hunter' ? CRIME_POINTS.hunter[harm] : CRIME_POINTS.pedestrian[harm];
      become(Math.min(points + added, pointsFor(TOP_WANTED_LEVEL)), 'crime', tick, emit);
    },
    /** A Star Pickup: takes one star off, down to the fewest points of the one below; whether it took one (never at none, nor at the top). */
    starOff(tick: number, emit: (event: GameEvent) => void) {
      const stars = level();
      if (stars === 0 || stars === TOP_WANTED_LEVEL) return false;
      become(pointsFor(stars - 1), 'star-pickup', tick, emit);
      return true;
    },
    /** Death, or Busted: nothing left. */
    clear(cause: Extract<WantedLevelCause, 'death' | 'busted'>, tick: number, emit: (event: GameEvent) => void) {
      become(0, cause, tick, emit);
    },
    /** Sets it to `stars` at once, with the fewest points they take (for checks and the dev handle, not for the Player). */
    set(stars: number) {
      points = pointsFor(Math.max(0, Math.min(TOP_WANTED_LEVEL, Math.round(stars))));
      unseen = 0;
    },
    /** One step: below the top star, with no police seeing the Player (`seen` false), a star falls away now and then. */
    step(seen: boolean, tick: number, emit: (event: GameEvent) => void) {
      const stars = level();
      if (stars === 0 || stars === TOP_WANTED_LEVEL || seen) {
        unseen = 0;
        return;
      }
      unseen += STEP_SECONDS;
      if (unseen >= WANTED.fallAwaySeconds - 1e-9) become(pointsFor(stars - 1), 'fell-away', tick, emit);
    },
  };
}

export type Wanted = ReturnType<typeof createWanted>;
