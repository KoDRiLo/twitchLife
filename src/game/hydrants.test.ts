import { describe, expect, it } from 'vitest';
import { coralBay } from './coralBay';
import { buildCity, tileKindAt } from './district';
import { createGame, NO_INPUT, PROP_SHAPES } from './game';
import { groundDistance } from './geometry';
import { hold } from './testing';

const city = buildCity(coralBay);
const hydrants = city.landmarks.filter(({ prop }) => prop === 'hydrant');

describe('Fire hydrants', () => {
  it('stand in every District, a good way apart', () => {
    for (const district of city.districts) {
      const own = district.landmarks.filter(({ prop }) => prop === 'hydrant');
      // Sunset Hills has only its one short street, past the Mansion; Fort Heron and Flamingo Key only their round-abouts.
      expect(own.length, district.name).toBeGreaterThan(['Sunset Hills', 'Fort Heron', 'Flamingo Key'].includes(district.name) ? 2 : 8);
    }
    for (const hydrant of hydrants) {
      for (const other of hydrants) if (other !== hydrant) expect(groundDistance(other.position, hydrant.position)).toBeGreaterThan(30);
    }
  });

  it('each on a sidewalk at the kerb, a road right beside it; none on the beach or the promenade', () => {
    for (const { name, position } of hydrants) {
      expect(tileKindAt(city, position), name).toBe('sidewalk');
      const roadBeside = [
        [1.5, 0],
        [-1.5, 0],
        [0, 1.5],
        [0, -1.5],
      ].some(([dx, dz]) => tileKindAt(city, { x: position.x + dx!, z: position.z + dz! }) === 'road');
      expect(roadBeside, name).toBe(true);
    }
  });

  it('none stands in anything: a building, a fence, a parked Vehicle', () => {
    const shape = PROP_SHAPES.hydrant as { radius: number; height: number };
    const parkings = city.landmarks.filter(({ kind }) => kind === 'vehicle-parking');
    for (const { name, position: { x, y, z } } of hydrants) {
      const inTheWay = city.solids.filter(
        ({ box: { center, halfExtents: h } }) =>
          Math.abs(center.x - x) < h.x + shape.radius &&
          Math.abs(center.z - z) < h.z + shape.radius &&
          center.y + h.y > y + 0.05 &&
          center.y - h.y < y + shape.height,
      );
      expect(inTheWay.map(({ kind }) => kind), name).toEqual([]);
      for (const parking of parkings) expect(groundDistance(parking.position, { x, y, z }), `${name} by ${parking.name}`).toBeGreaterThan(6);
    }
  });

  it('every one is a Breakable Prop in the game, whole to begin with', async () => {
    const game = await createGame(city);
    hold(game, NO_INPUT, 0.5);
    const props = game.snapshot().props;
    for (const { name } of hydrants) expect(props.find(({ id }) => id === name)?.state, name).toBe('intact');
  });
});
