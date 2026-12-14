import { STEP_SECONDS } from './model';

/**
 * Busted (s, m/s, m): at a Wanted Level from one up to `upTo` stars, the Player held still `seconds` on end with the
 * police by them is caught. Still is slower than `stillOnFoot` on foot, their Vehicle slower than `stillDriving` at its
 * wheel (getting in or out counts as still). By them is a police car slower than `carStill` with its bodywork within
 * `carWithin` of them (of their Vehicle's, at its wheel), or a Police Officer within `officerWithin`, either on their
 * level: not on a Parking Garage's storey over or under them, nor down below a roof they are on. Caught, the screen
 * fades out and «ЗАТРИМАНО» shows on black as long as after Death (DEATH), and then they are brought out before a Police
 * Station.
 */
export const BUSTED = { upTo: 3, seconds: 2, stillOnFoot: 0.5, stillDriving: 1, carStill: 1, carWithin: 4, officerWithin: 2 };

/** How long the Player has been held still with the police by them, and whether that is long enough: Busted. */
export function createArrest() {
  let heldFor = 0;
  return {
    /**
     * One step at Wanted Level `level`, the Player `still` or not, and the police `by` them or not: whether they are
     * Busted now. Moving off, or the police leaving them, the count starts again.
     */
    step(level: number, still: boolean, by: boolean): boolean {
      const held = level >= 1 && level <= BUSTED.upTo && still && by;
      heldFor = held ? heldFor + STEP_SECONDS : 0;
      if (heldFor < BUSTED.seconds - STEP_SECONDS / 2) return false;
      heldFor = 0;
      return true;
    },
    /** How long they have been held so far (s). */
    held: () => heldFor,
  };
}
