import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CityLayout } from '../../game/district';
import { GARAGE_DOOR, GARAGE_DOOR_INSET, garageDoorways, type GarageDoorway } from '../../game/garageDoor';
import { HOME } from '../../game/home';
import { PALETTE } from './palette';

/**
 * A garage door's look (m): how many sections it is made of, how wide the gap between them; how far over the doorway
 * its tracks run, and how far in from the wall's outer face they start.
 */
const LOOK = { sections: 6, gap: 0.03, track: 0.1, inside: HOME.wall };

/** Every garage door in the City (see garageDoorways); `update` rolls each as far open as the snapshot has it, in its order. */
export function createGarageDoors(city: CityLayout) {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: PALETTE.home.garageDoor, roughness: 0.6 });
  const doors = garageDoorways(city).map((doorway) => createGarageDoor(doorway, material));
  for (const door of doors) group.add(door.group);
  return { group, update: (open: number[]) => doors.forEach((door, index) => door.roll(open[index] ?? 0)) };
}

/**
 * A garage door: sections one over another across the doorway, in the outer part of the wall; its tracks along each side
 * of the doorway, back under the ceiling. Rolling up, each section runs up the doorway and, past its top, back along the
 * tracks lying flat: `roll(open)` puts them there for the door `open` of the way up (0 shut, 1 all the way).
 */
function createGarageDoor({ x, y, z: south, width, height }: GarageDoorway, material: THREE.Material) {
  const section = height / LOOK.sections;
  const geometry = new THREE.BoxGeometry(width - 0.04, section - LOOK.gap, GARAGE_DOOR.thickness);
  const group = new THREE.Group();
  const sections = Array.from({ length: LOOK.sections }, () => {
    const piece = new THREE.Mesh(geometry, material);
    group.add(piece);
    return piece;
  });
  const [top, inner] = [y + height, south - LOOK.inside];
  const trackTop = top + LOOK.track;
  const track = trackTop - 0.06 - GARAGE_DOOR.thickness;
  const rails = [x - width / 2, x + width / 2 - 0.05].map((x0) =>
    new THREE.BoxGeometry(0.05, 0.06, height + 0.1).translate(x0 + 0.025, trackTop - 0.03, inner - (height + 0.1) / 2),
  );
  group.add(new THREE.Mesh(mergeGeometries(rails), new THREE.MeshStandardMaterial({ color: PALETTE.home.metal, roughness: 0.4, metalness: 0.6 })));
  const roll = (open: number) => {
    sections.forEach((piece, index) => {
      // How far down the doorway this section's middle is from its top; less than nothing, back along the tracks.
      const down = (index + 0.5) * section - open * height;
      if (down >= 0) {
        piece.position.set(x, top - down, south - GARAGE_DOOR_INSET);
        piece.rotation.x = 0;
      } else {
        piece.position.set(x, track, inner + down);
        piece.rotation.x = Math.PI / 2;
      }
    });
  };
  roll(0);
  return { group, roll };
}
