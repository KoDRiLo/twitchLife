import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CHECKPOINT, type Checkpoint, type CityLayout } from '../../game/district';
import { inArea } from '../../game/militaryBase';
import { canvasTexture, glowMaterial, projectUVs, type SolidScenery } from './helpers';
import { PALETTE } from './palette';

/**
 * The chain-link fence (m): its posts, so far apart and so thick; a rail along its top and bottom; the mesh, one
 * repeat of its diamonds covering so many metres; the arms leaning out over the Field at the top of each post, with
 * strands of barbed wire along them.
 */
const FENCE = { postEvery: 3, post: 0.06, rail: 0.035, meshMetres: 0.3, arm: { length: 0.55, lean: Math.PI / 4, strands: 3, wire: 0.012 } };
/**
 * A barrier (m, rad): its arm (how thick, how far it reaches back past the post, how far it stops short of the far
 * side of the opening, one red and one white stripe every so many metres), raised this far from lying flat; the
 * counterweight on its short end; the warning lamp on top of its post.
 */
const BARRIER = { arm: 0.11, tail: 0.5, short: 0.6, stripe: 0.5, raised: (78 * Math.PI) / 180, weight: 0.3, lamp: 0.09 };
/**
 * A guard booth's look (m), besides its walls, doorway and desk (see CHECKPOINT): the walls up to the windows, the
 * pillars, the roof's overhang; the door's height; inside, the chair at the desk, the monitor on it; the lit sign on
 * its roof.
 */
const BOOTH = {
  sill: 1,
  pillar: 0.12,
  roof: { overhang: 0.3 },
  door: { height: 2.1 },
  chair: { seat: 0.45, height: 0.47, back: 0.5 },
  monitor: { width: 0.5, height: 0.32 },
  sign: { width: 1.8, height: 0.42, depth: 0.1 },
};
/** How far (m) the booth's trim stands out of its walls. */
const PROUD = 0.012;

/** Each Checkpoint's barrier, raised, and guard booth; and every chain-link fence, the mesh between galvanised posts. */
export function createCheckpoints(city: CityLayout): SolidScenery {
  const group = new THREE.Group();
  const fences = city.solids.filter(({ kind }) => kind === 'chain-link-fence');
  /** Out of the Military Base it runs round; the docks' leans out over the Field, to the north. */
  const outOf = ({ x, z }: THREE.Vector3Like, alongX: boolean): -1 | 1 => {
    const base = city.militaryBases.find(({ area }) => inArea(area, { x, z }, 1));
    if (!base) return -1;
    const { west, east, north, south } = base.area;
    return (alongX ? z > (north + south) / 2 : x > (west + east) / 2) ? 1 : -1;
  };
  if (fences.length > 0) group.add(...createFences(fences.map(({ box }) => ({ ...box, out: outOf(box.center, box.halfExtents.x >= box.halfExtents.z) }))));
  const booths: THREE.Object3D[] = [];
  for (const checkpoint of city.checkpoints) {
    group.add(createBarrier(checkpoint));
    const booth = createBooth(checkpoint);
    group.add(booth.group);
    booths.push(...booth.obstacles);
  }
  return { group, obstacles: booths };
}

/**
 * The fences: posts and rails of galvanised steel, the see-through mesh between them, barbed wire on arms that lean out
 * the way each one's `out` looks (along x: north, -1, or south, 1; along z: west, -1, or east, 1).
 */
function createFences(pieces: { center: THREE.Vector3Like; halfExtents: THREE.Vector3Like; out: -1 | 1 }[]): THREE.Object3D[] {
  const steel: THREE.BufferGeometry[] = [];
  const mesh: THREE.BufferGeometry[] = [];
  const { arm } = FENCE;
  for (const { center, halfExtents: half, out } of pieces) {
    const alongX = half.x >= half.z;
    const length = 2 * (alongX ? half.x : half.z);
    const height = half.y * 2;
    // Made along x about the middle of its foot, leaning out to the north, and then turned and put in its place.
    const turn = alongX ? (out < 0 ? 0 : Math.PI) : out < 0 ? Math.PI / 2 : -Math.PI / 2;
    const place = (geometry: THREE.BufferGeometry) => geometry.rotateY(turn).translate(center.x, center.y - half.y, center.z);
    const posts = Math.max(1, Math.round(length / FENCE.postEvery));
    for (let i = 0; i <= posts; i++) {
      const x = -length / 2 + (length * i) / posts;
      steel.push(place(new THREE.CylinderGeometry(FENCE.post, FENCE.post, height, 8).translate(x, height / 2, 0)));
      steel.push(
        place(
          new THREE.BoxGeometry(0.04, arm.length, 0.04)
            .translate(0, arm.length / 2, 0)
            .rotateX(-arm.lean)
            .translate(x, height, 0),
        ),
      );
    }
    for (const y of [0.05, height - FENCE.rail]) {
      steel.push(place(new THREE.CylinderGeometry(FENCE.rail, FENCE.rail, length, 6).rotateZ(Math.PI / 2).translate(0, y, 0)));
    }
    for (let i = 1; i <= arm.strands; i++) {
      const reach = (arm.length * i) / arm.strands;
      steel.push(
        place(
          new THREE.CylinderGeometry(arm.wire, arm.wire, length, 4)
            .rotateZ(Math.PI / 2)
            .translate(0, height + reach * Math.cos(arm.lean), -reach * Math.sin(arm.lean)),
        ),
      );
    }
    mesh.push(place(new THREE.PlaneGeometry(length, height - 0.05).translate(0, height / 2, 0)));
  }
  const meshGeometry = mergeGeometries(mesh);
  projectUVs(meshGeometry, FENCE.meshMetres);
  return [
    new THREE.Mesh(mergeGeometries(steel), new THREE.MeshStandardMaterial({ color: PALETTE.checkpoint.steel, roughness: 0.4, metalness: 0.7 })),
    new THREE.Mesh(
      meshGeometry,
      new THREE.MeshStandardMaterial({
        map: chainLinkTexture(),
        color: PALETTE.checkpoint.mesh,
        roughness: 0.45,
        metalness: 0.6,
        alphaTest: 0.4,
        alphaToCoverage: true,
        side: THREE.DoubleSide,
      }),
    ),
  ];
}

/** The barrier: its post, the arm raised on top of it (red and white), the counterweight on its tail, the lamp. */
function createBarrier({ post, west, east, side }: Checkpoint): THREE.Group {
  const group = new THREE.Group();
  const { center, halfExtents: half } = post;
  const top = center.y + half.y;
  group.add(
    new THREE.Mesh(
      new THREE.BoxGeometry(half.x * 2, half.y * 2, half.z * 2).translate(center.x, center.y, center.z),
      new THREE.MeshStandardMaterial({ color: PALETTE.checkpoint.barrierPost, roughness: 0.5, metalness: 0.3 }),
    ),
  );
  // Lowered, the arm would reach across the opening from the post's side; raised, it stands up off its hinge on the
  // post's top.
  const reach = (side > 0 ? center.x - west : east - center.x) - BARRIER.short;
  const stripes = canvasTexture(64, 16, (context) => {
    context.fillStyle = PALETTE.checkpoint.armWhite;
    context.fillRect(0, 0, 64, 16);
    context.fillStyle = PALETTE.checkpoint.armRed;
    context.fillRect(0, 0, 32, 16);
  });
  stripes.repeat.set((reach + BARRIER.tail) / (BARRIER.stripe * 2), 1);
  const hinge = new THREE.Group();
  hinge.position.set(center.x, top + BARRIER.arm / 2, center.z);
  // Turned to face across the road first (Euler XYZ turns about z, then about y), then raised.
  hinge.rotation.set(0, side > 0 ? Math.PI : 0, BARRIER.raised);
  hinge.add(
    new THREE.Mesh(
      new THREE.BoxGeometry(reach + BARRIER.tail, BARRIER.arm, BARRIER.arm).translate((reach - BARRIER.tail) / 2, 0, 0),
      new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.5 }),
    ),
    new THREE.Mesh(
      new THREE.BoxGeometry(BARRIER.weight, BARRIER.weight, BARRIER.weight * 1.4).translate(-BARRIER.tail + BARRIER.weight / 2, 0, 0),
      new THREE.MeshStandardMaterial({ color: PALETTE.checkpoint.barrierPost, roughness: 0.5 }),
    ),
  );
  group.add(hinge);
  group.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(BARRIER.lamp, 10, 8).translate(center.x, top + BARRIER.lamp, center.z - half.z - BARRIER.lamp),
      glowMaterial(PALETTE.checkpoint.lamp, 2.2),
    ),
  );
  return group;
}

/**
 * The guard booth, hollow, to walk into: walls up to the sill, glass above them on the north, the south and towards
 * the road; its back wall whole; the doorway in its south wall, the door standing wide open outwards; pillars at its
 * corners and either side of the doorway, a flat roof. Inside, empty for now: a floor, the desk under the window to
 * the road, a chair at it, a monitor glowing on it and a warm light over it. On its roof a lit sign facing the road
 * and the north.
 */
function createBooth({ booth, side, door, desk: deskBox }: Checkpoint): SolidScenery {
  const { center, halfExtents: half } = booth;
  const [z0, z1] = [center.z - half.z, center.z + half.z];
  const bottom = center.y - half.y;
  const top = center.y + half.y;
  // Across the booth, `a` metres from its middle towards the road (the road lies on the other side from the post's).
  const toRoad = -side;
  const across = (a: number) => center.x + toRoad * a;
  const aOf = (x: number) => (x - center.x) * toRoad;
  const hx = half.x;
  const { sill, pillar, roof, chair, monitor, sign } = BOOTH;
  const wall = CHECKPOINT.booth.wall;
  const [doorA0, doorA1] = [aOf(door.west), aOf(door.east)].sort((p, q) => p - q) as [number, number];
  const shell: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  /** A box from `a0` to `a1` across the booth, from `y0` to `y1`, from `za` to `zb`. */
  const box = (into: THREE.BufferGeometry[], a0: number, a1: number, y0: number, y1: number, za: number, zb: number) => {
    const [xa, xb] = [across(a0), across(a1)].sort((p, q) => p - q) as [number, number];
    into.push(new THREE.BoxGeometry(xb - xa, y1 - y0, zb - za).translate((xa + xb) / 2, (y0 + y1) / 2, (za + zb) / 2));
  };
  const band = top - 0.22;
  /**
   * A piece of trim: as `box`, but standing PROUD out of the walls on every side and over their tops (the sills'
   * stripes end where the walls under the windows do), so none of its faces lies in the same plane as a wall's, where
   * the two would flicker through each other in stripes. At the top it reaches into the roof, which hides it.
   */
  const trimBox = (a0: number, a1: number, y0: number, y1: number, za: number, zb: number) =>
    box(trim, a0 - PROUD, a1 + PROUD, y0, y1 + PROUD, za - PROUD, zb + PROUD);

  // The walls under the windows (but the doorway), and the whole of the back wall.
  box(shell, -hx, hx, bottom, bottom + sill, z0, z0 + wall);
  box(shell, hx - wall, hx, bottom, bottom + sill, z0, z1);
  box(shell, -hx, -hx + wall, bottom, top, z0, z1);
  box(shell, -hx, doorA0, bottom, top, z1 - wall, z1);
  box(shell, doorA1, hx, bottom, bottom + sill, z1 - wall, z1);
  // The band under the roof, round the windows and over the doorway; the pillars; a stripe along the sills.
  trimBox(-hx, hx, band, top, z0, z0 + wall);
  trimBox(-hx, hx, band, top, z1 - wall, z1);
  trimBox(hx - wall, hx, band, top, z0, z1);
  trimBox(doorA0, doorA1, bottom + BOOTH.door.height, band, z1 - wall, z1);
  for (const a of [-hx, hx - pillar]) for (const z of [z0, z1 - pillar]) trimBox(a, a + pillar, bottom, top, z, z + pillar);
  for (const a of [doorA0, doorA1 - pillar]) trimBox(a, a + pillar, bottom, top, z1 - pillar, z1);
  trimBox(-hx, hx, bottom + sill - 0.12, bottom + sill, z0, z0 + wall);
  trimBox(hx - wall, hx, bottom + sill - 0.12, bottom + sill, z0, z1);
  trimBox(doorA1, hx, bottom + sill - 0.12, bottom + sill, z1 - wall, z1);
  const roofSlab = new THREE.BoxGeometry(hx * 2 + roof.overhang * 2, CHECKPOINT.booth.roof, z1 - z0 + roof.overhang * 2).translate(
    center.x,
    top + CHECKPOINT.booth.roof / 2,
    center.z,
  );

  // The door, standing open outwards off its hinge at the doorway's back edge, with a window and a handle.
  const leaf: THREE.BufferGeometry[] = [];
  const doorWidth = doorA1 - doorA0;
  const doorHeight = BOOTH.door.height;
  const opened = (100 * Math.PI) / 180;
  // Shut, it would reach from the hinge towards the road; open, it is swung out to the south.
  const [dx, dz] = [toRoad * Math.cos(opened), Math.sin(opened)];
  const turn = Math.atan2(-dz, dx);
  const hinge = { x: across(doorA0), z: z1 };
  const onLeaf = (geometry: THREE.BufferGeometry, along: number, y: number) =>
    geometry.translate(along, y, 0).rotateY(turn).translate(hinge.x, 0, hinge.z);
  leaf.push(onLeaf(new THREE.BoxGeometry(doorWidth - 0.02, doorHeight, 0.05), doorWidth / 2, bottom + doorHeight / 2));
  const handle = onLeaf(new THREE.BoxGeometry(0.14, 0.04, 0.12), doorWidth - 0.12, bottom + 1.05);
  const doorGlass = onLeaf(new THREE.PlaneGeometry(doorWidth * 0.6, 0.7), doorWidth / 2, bottom + 1.55).translate(0, 0, 0);

  // Glass on the north, towards the road, and on the south beside the doorway, from the sill up to the band.
  const glassHeight = band - (bottom + sill);
  const glassMiddle = (band + bottom + sill) / 2;
  const southGlass = hx - doorA1;
  const glass = [
    new THREE.PlaneGeometry(hx * 2, glassHeight).translate(center.x, glassMiddle, z0 + wall / 2),
    new THREE.PlaneGeometry(southGlass, glassHeight).translate(across(doorA1 + southGlass / 2), glassMiddle, z1 - wall / 2),
    new THREE.PlaneGeometry(z1 - z0, glassHeight).rotateY(Math.PI / 2).translate(across(hx - wall / 2), glassMiddle, center.z),
    doorGlass,
  ];

  // Inside: the floor, the desk (as solid as the walls), the chair at it facing the road, the monitor on the desk.
  const floor = new THREE.PlaneGeometry(hx * 2 - wall * 2, z1 - z0 - wall * 2).rotateX(-Math.PI / 2).translate(center.x, bottom + 0.012, center.z);
  const furniture: THREE.BufferGeometry[] = [];
  const deskTop = deskBox.center.y + deskBox.halfExtents.y;
  const [deskA0, deskOuter] = [aOf(deskBox.center.x - deskBox.halfExtents.x), aOf(deskBox.center.x + deskBox.halfExtents.x)].sort((p, q) => p - q) as [number, number];
  // Its solid runs into the wall; drawn, it stops at the wall's inside, so it shows on neither face of it.
  const deskA1 = Math.min(deskOuter, hx - wall);
  const [deskZ0, deskZ1] = [deskBox.center.z - deskBox.halfExtents.z, deskBox.center.z + deskBox.halfExtents.z];
  box(furniture, deskA0, deskA1, deskTop - 0.05, deskTop, deskZ0, deskZ1);
  box(furniture, deskA0 + 0.03, deskA1 - 0.03, bottom, deskTop - 0.05, deskZ0, deskZ0 + 0.5);
  box(furniture, deskA0 + 0.03, deskA1 - 0.03, bottom, deskTop - 0.05, deskZ1 - 0.5, deskZ1);
  const chairA = deskA0 - chair.seat / 2 - 0.1;
  const chairZ = center.z - 0.2;
  const [seatZ0, seatZ1] = [chairZ - chair.seat / 2, chairZ + chair.seat / 2];
  box(furniture, chairA - chair.seat / 2, chairA + chair.seat / 2, bottom + chair.height - 0.035, bottom + chair.height + 0.035, seatZ0, seatZ1);
  box(furniture, chairA - chair.seat / 2 - 0.07, chairA - chair.seat / 2, bottom + chair.height, bottom + chair.height + chair.back, seatZ0, seatZ1);
  furniture.push(
    new THREE.CylinderGeometry(0.03, 0.03, chair.height, 6).translate(across(chairA), bottom + chair.height / 2, chairZ),
    new THREE.CylinderGeometry(0.25, 0.25, 0.04, 10).translate(across(chairA), bottom + 0.02, chairZ),
  );
  const monitorA = (deskA0 + deskA1) / 2 + 0.1;
  const monitorY = deskTop + monitor.height / 2 + 0.06;
  box(furniture, monitorA - 0.03, monitorA + 0.03, monitorY - monitor.height / 2, monitorY + monitor.height / 2, chairZ - monitor.width / 2, chairZ + monitor.width / 2);
  box(furniture, monitorA - 0.08, monitorA + 0.08, deskTop, monitorY - monitor.height / 2, chairZ - 0.08, chairZ + 0.08);
  // The screen faces the chair, away from the road.
  const screen = new THREE.PlaneGeometry(monitor.width - 0.06, monitor.height - 0.06)
    .rotateY((-toRoad * Math.PI) / 2)
    .translate(across(monitorA - 0.035), monitorY, chairZ);
  const ceilingLight = new THREE.BoxGeometry(0.6, 0.04, 0.6).translate(center.x, top - 0.04, center.z);

  // The sign on the roof: one face to the road, one to the north, where the roads come in from.
  const roofTop = top + CHECKPOINT.booth.roof;
  const signY = roofTop + sign.height / 2 + 0.05;
  const signBox: THREE.BufferGeometry[] = [new THREE.BoxGeometry(sign.width, sign.height, sign.depth).translate(center.x, signY, z0 + sign.depth / 2)];
  box(signBox, hx - sign.depth, hx, signY - sign.height / 2, signY + sign.height / 2, center.z - sign.width / 2, center.z + sign.width / 2);
  const signFaces = [
    new THREE.PlaneGeometry(sign.width - 0.08, sign.height - 0.08).rotateY((toRoad * Math.PI) / 2).translate(across(hx + 0.005), signY, center.z),
    new THREE.PlaneGeometry(sign.width - 0.08, sign.height - 0.08).rotateY(Math.PI).translate(center.x, signY, z0 - 0.005),
  ];

  const walls = new THREE.Mesh(mergeGeometries(shell), new THREE.MeshStandardMaterial({ color: PALETTE.checkpoint.booth, roughness: 0.7 }));
  const roofMesh = new THREE.Mesh(roofSlab, new THREE.MeshStandardMaterial({ color: PALETTE.checkpoint.roof, roughness: 0.8 }));
  const trimMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.checkpoint.boothTrim, roughness: 0.6 });
  const signTexture = boothSignTexture();
  const group = new THREE.Group();
  group.add(
    walls,
    roofMesh,
    new THREE.Mesh(mergeGeometries(trim), trimMaterial),
    new THREE.Mesh(mergeGeometries(leaf), trimMaterial),
    new THREE.Mesh(handle, new THREE.MeshStandardMaterial({ color: PALETTE.checkpoint.steel, roughness: 0.3, metalness: 0.8 })),
    new THREE.Mesh(floor, new THREE.MeshStandardMaterial({ color: PALETTE.checkpoint.floor, roughness: 0.85 })),
    new THREE.Mesh(
      mergeGeometries(glass),
      new THREE.MeshStandardMaterial({ color: PALETTE.checkpoint.glass, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }),
    ),
    new THREE.Mesh(mergeGeometries(furniture), new THREE.MeshStandardMaterial({ color: PALETTE.checkpoint.furniture, roughness: 0.7 })),
    new THREE.Mesh(screen, glowMaterial(PALETTE.checkpoint.screen, 1.4)),
    new THREE.Mesh(ceilingLight, glowMaterial(PALETTE.checkpoint.light, 1.6)),
    new THREE.Mesh(mergeGeometries(signBox), new THREE.MeshStandardMaterial({ color: PALETTE.checkpoint.roof, roughness: 0.6 })),
    new THREE.Mesh(
      mergeGeometries(signFaces),
      new THREE.MeshStandardMaterial({ map: signTexture, emissiveMap: signTexture, emissive: '#ffffff', emissiveIntensity: 0.9, roughness: 0.5 }),
    ),
  );
  // The camera keeps under the roof and inside the walls, so it follows the Player in.
  return { group, obstacles: [walls, roofMesh] };
}

/** Chain-link: galvanised wire woven into diamonds, the gaps between clear. */
function chainLinkTexture(): THREE.Texture {
  const pixels = 64;
  return canvasTexture(pixels, pixels, (context) => {
    context.clearRect(0, 0, pixels, pixels);
    context.strokeStyle = '#ffffff';
    context.lineWidth = 5;
    context.beginPath();
    // Two diagonals each way: across the tile they meet the next tile's, making the diamonds.
    for (const offset of [-pixels, 0, pixels]) {
      context.moveTo(offset, 0);
      context.lineTo(offset + pixels, pixels);
      context.moveTo(offset + pixels, 0);
      context.lineTo(offset, pixels);
    }
    context.stroke();
  });
}

/** "ОХОРОНА" in white on blue, with a white border: the sign on each guard booth. */
function boothSignTexture(): THREE.Texture {
  return canvasTexture(256, 64, (context) => {
    context.fillStyle = PALETTE.checkpoint.sign;
    context.fillRect(0, 0, 256, 64);
    context.strokeStyle = '#ffffff';
    context.lineWidth = 4;
    context.strokeRect(4, 4, 248, 56);
    context.fillStyle = '#ffffff';
    context.font = '800 36px system-ui, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('ОХОРОНА', 128, 34);
  });
}
