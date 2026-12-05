import { describe, expect, it } from 'vitest';
import { distanceText } from './destination';
import { createGame, NO_INPUT } from './game';
import { groundDistance } from './geometry';
import { driving, flatLayout, hold, NORTH, SOUTH, travel, walking, where } from './testing';

/** Two named places on flat ground, well away from the Player at the middle. */
const places = [
  { name: 'pier', label: 'Пірс', at: { x: 0, y: 0, z: -40 } },
  { name: 'park', label: 'Парк', at: { x: -40, y: 0, z: 0 } },
];

describe('Destination', () => {
  it('none at first; choosing a named place makes it the Destination, choosing it again clears it', async () => {
    const game = await createGame(flatLayout({ places }));
    expect(game.snapshot().destination).toBeUndefined();
    game.chooseDestination('pier');
    expect(game.snapshot().destination).toBe('pier');
    game.chooseDestination('pier');
    expect(game.snapshot().destination).toBeUndefined();
  });

  it('there is only one: choosing another place takes its place', async () => {
    const game = await createGame(flatLayout({ places }));
    game.chooseDestination('pier');
    game.chooseDestination('park');
    expect(game.snapshot().destination).toBe('park');
  });

  it('only a named place can be the Destination: anything else is refused, and the Destination stays as it was', async () => {
    const game = await createGame(flatLayout({ places }));
    game.chooseDestination('nowhere');
    expect(game.snapshot().destination).toBeUndefined();
    // A Landmark, but not a named place.
    game.chooseDestination('parking');
    expect(game.snapshot().destination).toBeUndefined();
    game.chooseDestination('pier');
    game.chooseDestination('start');
    expect(game.snapshot().destination).toBe('pier');
  });

  it('clears itself once the Player, on foot, is within 15 m of it; until then it stays', async () => {
    const game = await createGame(flatLayout({ places }));
    hold(game, NO_INPUT, 0.5);
    game.chooseDestination('pier');
    const pier = places[0]!.at;
    travel(game, NORTH, walking, (at) => groundDistance(at, pier) < 16, 10);
    expect(game.snapshot().destination).toBe('pier');
    travel(game, NORTH, walking, (at) => groundDistance(at, pier) < 14.5, 10);
    expect(groundDistance(where(game), pier)).toBeGreaterThan(14);
    expect(game.snapshot().destination).toBeUndefined();
  });

  it('clears itself too when the Player drives to within 15 m of it', async () => {
    // A sedan parked beside the Player at the middle, facing north towards the pier.
    const game = await createGame(flatLayout({ places, parking: { x: 2, y: 0, z: 0 } }));
    hold(game, NO_INPUT, 1);
    game.step({ ...NO_INPUT, interact: true });
    hold(game, NO_INPUT, 1.5);
    expect(game.snapshot().player.mode).toBe('in-vehicle');
    game.chooseDestination('pier');
    travel(game, NORTH, driving, (at) => groundDistance(at, places[0]!.at) < 14.5, 10);
    expect(game.snapshot().destination).toBeUndefined();
  });

  it('outlasts Death: the Player Respawns still going there', async () => {
    // On a block 15 m tall, a long enough drop for Death; the park well off the way the Player falls.
    const game = await createGame(
      flatLayout({
        places,
        start: { x: 0, y: 15, z: 0 },
        solids: [{ center: { x: 0, y: 7.5, z: 0 }, halfExtents: { x: 4, y: 7.5, z: 2 } }],
      }),
    );
    hold(game, NO_INPUT, 0.5);
    game.chooseDestination('park');
    travel(game, NORTH, walking, ({ z }) => z < -3, 3);
    hold(game, NO_INPUT, 6);
    expect(game.drainEvents().some((event) => event.type === 'respawn' && event.subject === 'player')).toBe(true);
    expect(game.snapshot().destination).toBe('park');
  });

  it('how far it is reads in metres, to the nearest 10, and from a kilometre on in kilometres to one decimal', () => {
    expect(distanceText(0)).toBe('0 м');
    expect(distanceText(14)).toBe('10 м');
    expect(distanceText(236)).toBe('240 м');
    expect(distanceText(994)).toBe('990 м');
    expect(distanceText(996)).toBe('1,0 км');
    expect(distanceText(1234)).toBe('1,2 км');
    expect(distanceText(12_960)).toBe('13,0 км');
  });

  it('Respawning beside it does not count as getting there: it stays until the Player leaves it and comes back', async () => {
    // Along the top of a block 15 m tall, a long enough drop for Death; the Player Respawns where they started, at the
    // clinic, the Destination.
    const clinic = { x: 0, y: 0, z: 15 };
    const game = await createGame(
      flatLayout({
        places: [{ name: 'clinic', label: 'Клініка', at: clinic }],
        start: { x: 0, y: 15, z: 15 },
        solids: [{ center: { x: 0, y: 7.5, z: 0 }, halfExtents: { x: 4, y: 7.5, z: 20 } }],
      }),
    );
    hold(game, NO_INPUT, 0.5);
    travel(game, NORTH, walking, ({ z }) => z < -1, 5);
    game.chooseDestination('clinic');
    travel(game, NORTH, walking, ({ z }) => z < -22, 5);
    hold(game, NO_INPUT, 6);
    expect(game.drainEvents().some((event) => event.type === 'respawn' && event.subject === 'player')).toBe(true);
    expect(groundDistance(where(game), clinic)).toBeLessThan(15);
    hold(game, NO_INPUT, 1);
    expect(game.snapshot().destination).toBe('clinic');

    // Off out of reach of it, and back.
    travel(game, NORTH, walking, ({ z }) => z < -1, 5);
    expect(game.snapshot().destination).toBe('clinic');
    travel(game, SOUTH, walking, (at) => groundDistance(at, clinic) < 10, 5);
    expect(game.snapshot().destination).toBeUndefined();
  });
});
