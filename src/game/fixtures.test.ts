import { describe, expect, it } from 'vitest';
import { buildCity, buildDistrict, tileAt, type DistrictLayout } from './district';
import { FIXTURE_SHAPES, PALM_KINDS, type FixtureKind } from './fixtures';
import { coralBay } from './coralBay';
import { oceanStrip } from './districts/oceanStrip';
import { createGame, NO_INPUT, PLAYER_SHAPE, type InputFrame } from './game';
import { groundDistance } from './geometry';
import { flatLayout, hold } from './testing';

/** What kind of tile `point` is on, in `layout`. */
const tileKind = (layout: DistrictLayout, point: { x: number; z: number }) => {
  const { row, col } = tileAt(layout, point);
  return layout.grid.kinds[row]?.[col];
};

const forward: InputFrame = { ...NO_INPUT, move: { x: 0, z: 1 } };

describe('Fixtures', () => {
  it.each<FixtureKind>([...PALM_KINDS, 'street-lamp', 'boulder'])(
    'the Player cannot walk through a %s: walking straight at it, they stop against it or go round it',
    async (kind) => {
      const foot = { x: 0, y: 0, z: -3 };
      const game = await createGame(flatLayout({ fixtures: [{ kind, position: foot, yaw: 0, tilt: 0, scale: 1 }] }));
      hold(game, NO_INPUT, 0.5);

      let closest = Infinity;
      for (let tick = 0; tick < 150; tick++) {
        game.step({ ...forward, run: true });
        closest = Math.min(closest, groundDistance(game.snapshot().player.position, foot));
      }

      // Never closer than the trunk's (or pole's) radius plus the Player's own.
      expect(closest).toBeGreaterThan(FIXTURE_SHAPES[kind].radius + PLAYER_SHAPE.radius - 0.02);
    },
  );

  it('a leaning palm blocks the Player where its trunk leans, not just at its foot', async () => {
    // Leaning 0.3 rad towards +Z (the Player stands there): at chest height the trunk is ~0.4 m nearer the Player.
    const game = await createGame(
      flatLayout({
        start: { x: 0, y: 0, z: 0 },
        fixtures: [{ kind: 'royal-palm', position: { x: 0, y: 0, z: -2.5 }, yaw: 0, tilt: 0.3, scale: 1 }],
      }),
    );
    hold(game, NO_INPUT, 0.5);

    hold(game, forward, 2);

    expect(game.snapshot().player.position.z).toBeGreaterThan(-2.2);
  });

  it('the Vehicle cannot drive through a palm', async () => {
    const parking = { x: 0, y: 0, z: 0 };
    const game = await createGame(
      flatLayout({
        start: { x: 2.5, y: 0, z: 0 },
        parking,
        fixtures: [{ kind: 'coconut-palm', position: { x: 0, y: 0, z: -12 }, yaw: 0, tilt: 0, scale: 1 }],
      }),
    );
    hold(game, NO_INPUT, 1);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().player.mode).toBe('in-vehicle');

    hold(game, forward, 4);

    expect(game.snapshot().vehicles[0]!.position.z).toBeGreaterThan(-12);
  });

  it('the palms along the seafront grow on the sand beside the promenade, not on the promenade', () => {
    const layout = buildDistrict(oceanStrip);
    const palmsOn = PALM_KINDS.flatMap((kind) => layout.fixtures.filter((fixture) => fixture.kind === kind)).map(
      ({ position }) => {
        const { row, col } = tileAt(layout, position);
        return { kind: layout.grid.kinds[row]![col], besidePromenade: layout.grid.kinds[row]![col - 1] === 'promenade' };
      },
    );
    expect(palmsOn.filter(({ kind }) => kind === 'promenade')).toEqual([]);
    expect(palmsOn.filter(({ kind, besidePromenade }) => kind === 'beach' && besidePromenade).length).toBeGreaterThan(15);
  });

  it("Palm Grove's sidewalks have palms, standing at the yards' edge, clear of the way along the sidewalk", () => {
    const city = buildCity(coralBay);
    const layout = city.districts.find(({ name }) => name === 'Palm Grove')!;
    const onSidewalks = PALM_KINDS.flatMap((kind) => city.fixtures.filter((fixture) => fixture.kind === kind)).filter(
      ({ position }) => {
        const { row, col } = tileAt(layout, position);
        return layout.grid.kinds[row]?.[col] === 'sidewalk';
      },
    );
    expect(onSidewalks.length).toBeGreaterThan(20);
    for (const { position } of onSidewalks) {
      // Within a metre and a half of a yard (park) tile.
      const nearYard = [-1.5, 1.5].some(
        (d) =>
          tileKind(layout, { x: position.x + d, z: position.z }) === 'park' ||
          tileKind(layout, { x: position.x, z: position.z + d }) === 'park',
      );
      expect(nearYard).toBe(true);
    }
  });

  it('Ocean Strip has palms and street lamps, none standing where the Player, the Vehicle or a Target appears', () => {
    const layout = buildDistrict(oceanStrip);
    const count = (kind: FixtureKind): number => layout.fixtures.filter((fixture) => fixture.kind === kind).length;
    const palms = PALM_KINDS.map(count);
    expect(palms.reduce((a, b) => a + b)).toBeGreaterThan(10);
    for (const palmsOfAKind of palms) expect(palmsOfAKind).toBeGreaterThan(2); // every kind grows somewhere
    expect(count('street-lamp')).toBeGreaterThan(10);

    for (const { kind, position } of layout.landmarks) {
      if (kind === 'place') continue;
      // Room for the Player's body (or a Target's) beside a trunk, or the whole length of the Vehicle.
      const room = kind === 'vehicle-parking' ? 3 : 1;
      for (const fixture of layout.fixtures) expect(groundDistance(fixture.position, position)).toBeGreaterThan(room);
    }
  });
});
