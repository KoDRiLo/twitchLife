import RAPIER from '@dimforge/rapier3d-compat';
import { groundDistance, type Vec3 } from './geometry';
import { HOME, type Home } from './home';
import type { Mansion } from './mansion';
import { STEP_SECONDS } from './model';

/**
 * The Home's garage door (m, s): it opens while the Player (on foot or driving) is within `reach` of it, on the ground
 * floor's level (no higher than `above` over it), and shuts once they are farther; it takes `seconds` to go all the
 * way up or down. It stays as it is while a Vehicle stands in the doorway (within `clear` of the wall, in or out). The
 * door itself is `thickness` thick, in the outer half of the wall.
 */
export const GARAGE_DOOR = { reach: 8, above: 2, seconds: 1.5, clear: 3, thickness: 0.05 };

/** A garage door's doorway: the middle of its foot, on the wall's outer face (it looks south), how wide and high. */
export interface GarageDoorway {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
}

/** The garage doors: each opens as the Player comes near and shuts as they go away; shut, it is solid. */
export interface GarageDoors {
  /** One step: `player` is where the Player is (or their Vehicle's seat), `vehicles` where every Vehicle is. */
  step(player: Vec3, vehicles: Vec3[]): void;
  /** How far each garage door is open, in the order of garageDoorways: 0 shut, 1 all the way up. */
  snapshot(): number[];
}

/** Where a Home's garage door is: the middle of its doorway along the front wall, at the floor, and the wall's outer face. */
export function garageDoorway({ garageDoor, floor, garage }: Home): GarageDoorway {
  const south = garage.center.z + garage.halfExtents.z;
  return { x: (garageDoor.from + garageDoor.to) / 2, y: floor, z: south, width: garageDoor.to - garageDoor.from, height: garageDoor.height };
}

/** Every garage door in the City, in order: each Home's, then each Mansion's from west to east. */
export const garageDoorways = ({ homes, mansions }: { homes: Home[]; mansions: Mansion[] }): GarageDoorway[] => [
  ...homes.map(garageDoorway),
  ...mansions.flatMap(({ garageDoors }) => garageDoors),
];

/** How far into its wall (m, from the outer face) a garage door hangs. */
export const GARAGE_DOOR_INSET = HOME.wall / 4;

/** The garage doors of `doorways` in `world`, all shut. */
export function createGarageDoors(world: RAPIER.World, doorways: GarageDoorway[]): GarageDoors {
  const doors = doorways.map((doorway) => {
    const z = doorway.z - GARAGE_DOOR_INSET;
    const collider = world.createCollider(
      RAPIER.ColliderDesc.cuboid(doorway.width / 2, doorway.height / 2, GARAGE_DOOR.thickness / 2).setTranslation(doorway.x, doorway.y + doorway.height / 2, z),
    );
    return { doorway, z, collider, open: 0 };
  });
  return {
    step(player, vehicles) {
      for (const door of doors) {
        const { doorway } = door;
        const near = groundDistance(player, doorway) < GARAGE_DOOR.reach && player.y < doorway.y + GARAGE_DOOR.above;
        const blocked = vehicles.some(
          ({ x, z }) => Math.abs(x - doorway.x) < doorway.width / 2 + 1 && Math.abs(z - doorway.z) < GARAGE_DOOR.clear,
        );
        if (!near && blocked) continue;
        const rate = STEP_SECONDS / GARAGE_DOOR.seconds;
        const open = near ? Math.min(1, door.open + rate) : Math.max(0, door.open - rate);
        if (open === door.open) continue;
        door.open = open;
        // Rolled up, its bottom edge rises: the solid goes up into the wall over the doorway, and away when all up.
        door.collider.setTranslation({ x: doorway.x, y: doorway.y + doorway.height / 2 + open * doorway.height, z: door.z });
        door.collider.setEnabled(open < 1);
      }
    },
    snapshot: () => doors.map(({ open }) => open),
  };
}
