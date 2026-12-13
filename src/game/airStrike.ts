import { distance, unit, type Vec3 } from './geometry';
import { STEP_SECONDS, type GameEvent } from './model';
import { TOP_WANTED_LEVEL } from './wanted';

/**
 * The Fighter (s, m, m/s): once the Wanted Level reaches the top, `warning` passes; then the Fighter launches its
 * missile at the Player, which strikes them `flight` after wherever they are, nothing stopping it (no roof, no bridge):
 * it kills them, a Blast. The Fighter shows `shows` before its launch, far off straight ahead of where the Player looks
 * then, flying straight and level at them at `speed`, `height` over where they stood (clear of the City's tallest
 * towers), so as to pass right over them just as its missile strikes; it is gone `gone` after that.
 */
export const FIGHTER = { warning: 8, flight: 1, speed: 180, height: 100, shows: 2.5, gone: 3 };

/** The missile leaves from under the Fighter's belly (m). */
const UNDER_BELLY = 1.5;

/** A Fighter or its missile in flight: where it is, the way its nose points. */
export interface FlyingSnapshot {
  position: Vec3;
  direction: Vec3;
}

/** An air strike under way: how long until the missile is launched (0 once it is), the Fighter and the missile if seen. */
export interface AirStrikeSnapshot {
  warning: number;
  fighter?: FlyingSnapshot;
  missile?: FlyingSnapshot;
}

interface Strike {
  /** Seconds since the warning began. */
  elapsed: number;
  /** The way the Fighter flies, level, once it shows. */
  way?: Vec3;
  /** Whether the missile is still to come: not once the Player is gone first (Death), nor once it has struck. */
  armed: boolean;
  /** The point the Fighter passes over just as its missile strikes, fixed once it shows. */
  over?: Vec3;
  /** Where the missile left the Fighter, once launched, and where it is now. */
  launched?: Vec3;
  missile?: Vec3;
  /** Where the missile goes: the Player, where they are (or were last). */
  aim?: Vec3;
}

/** The air strike at the top Wanted Level: its warning, its Fighter, its missile. */
export function createAirStrike() {
  let strike: Strike | undefined;

  /** Where the Fighter is `elapsed` into the strike: right over its point as its missile strikes. */
  const fighterAt = ({ over, way }: Strike, elapsed: number) => {
    const past = (elapsed - FIGHTER.warning - FIGHTER.flight) * FIGHTER.speed;
    return { x: over!.x + way!.x * past, y: over!.y, z: over!.z + way!.z * past };
  };

  return {
    /**
     * At Wanted Level `level`, with the Player at `target` (their chest; none once they are dead) looking `yaw` (0 along
     * -z), a step on: the warning begins at the top level; once it is over the missile is launched at them, and
     * `struck(at)` where it strikes them. The warning is called off if they are gone first: the Fighter, if it shows,
     * flies on without launching.
     */
    step(level: number, target: Vec3 | undefined, yaw: number, struck: (at: Vec3) => void, tick: number, emit: (event: GameEvent) => void) {
      if (!strike) {
        if (level < TOP_WANTED_LEVEL || !target) return;
        strike = { elapsed: 0, armed: true, aim: { ...target } };
        emit({ type: 'fighter-warning', tick, seconds: FIGHTER.warning });
        return;
      }
      strike.elapsed += STEP_SECONDS;
      const { elapsed } = strike;
      if (target) strike.aim = { ...target };
      // Gone before the launch: no missile.
      if (strike.armed && !strike.launched && (level < TOP_WANTED_LEVEL || !target)) strike.armed = false;
      if (!strike.armed && !strike.over && !strike.launched) {
        strike = undefined;
        return;
      }
      // It shows ahead of the Player, coming at them.
      if (!strike.over && elapsed >= FIGHTER.warning - FIGHTER.shows) {
        strike.over = { x: strike.aim!.x, y: strike.aim!.y + FIGHTER.height, z: strike.aim!.z };
        strike.way = { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) };
      }
      if (strike.armed && !strike.launched && elapsed >= FIGHTER.warning) {
        const fighter = fighterAt(strike, elapsed);
        strike.launched = { ...fighter, y: fighter.y - UNDER_BELLY };
        strike.missile = strike.launched;
        emit({ type: 'missile-launched', tick, from: strike.launched, direction: unit({ x: strike.aim!.x - fighter.x, y: strike.aim!.y - fighter.y, z: strike.aim!.z - fighter.z }) });
      }
      // The missile homes in on the Player, through anything, and strikes them a `flight` after its launch.
      if (strike.armed && strike.launched) {
        const along = Math.min(1, (elapsed - FIGHTER.warning) / FIGHTER.flight);
        const { launched, aim } = strike;
        strike.missile = { x: launched.x + (aim!.x - launched.x) * along, y: launched.y + (aim!.y - launched.y) * along, z: launched.z + (aim!.z - launched.z) * along };
        if (along >= 1) {
          strike.armed = false;
          strike.missile = undefined;
          emit({ type: 'missile-struck', tick, at: aim! });
          struck(aim!);
        }
      }
      if (elapsed >= FIGHTER.warning + FIGHTER.flight + FIGHTER.gone) strike = undefined;
    },

    snapshot(): AirStrikeSnapshot | undefined {
      if (!strike) return undefined;
      const { elapsed, over, way, missile, aim } = strike;
      return {
        warning: Math.max(0, FIGHTER.warning - elapsed),
        ...(over && way && { fighter: { position: fighterAt(strike, elapsed), direction: way } }),
        ...(missile && aim && { missile: { position: missile, direction: distance(aim, missile) > 0.01 ? unit({ x: aim.x - missile.x, y: aim.y - missile.y, z: aim.z - missile.z }) : { x: 0, y: -1, z: 0 } } }),
      };
    },
  };
}

export type AirStrike = ReturnType<typeof createAirStrike>;
