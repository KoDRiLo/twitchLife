import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FIXTURE_SHAPES } from '../../game/fixtures';
import { pick, seededRandom } from '../../game/random';
import { tinted } from './helpers';
import { PALETTE } from './palette';

/**
 * A big broadleaf shade tree's crown (m, at scale 1): so many clumps of leaves round its middle, this high over the
 * ground, spread so far, each so big; and the boughs from the top of its trunk up into it.
 */
const CROWN = { clumps: 11, middle: 6.6, spread: 2.6, rise: 1.6, size: [1.7, 2.5] };
const BOUGHS = 4;

/**
 * A shade tree, made in code: a thick tapering trunk as tall as its solid (FIXTURE_SHAPES), boughs forking from its
 * top, and a broad crown of leafy clumps, flat-shaded and coloured per vertex; its foot at the origin.
 */
export function shadeTreeGeometry(): THREE.BufferGeometry {
  const random = seededRandom(31);
  const { height, radius } = FIXTURE_SHAPES['shade-tree'];
  const colours = PALETTE.shadeTree;
  const parts: THREE.BufferGeometry[] = [
    tinted(new THREE.CylinderGeometry(radius * 0.75, radius * 1.25, height + 0.3, 9).translate(0, (height + 0.3) / 2, 0), colours.trunk),
    // Roots flaring into the ground.
    tinted(new THREE.CylinderGeometry(radius * 1.2, radius * 1.8, 0.5, 9).translate(0, 0.2, 0), colours.trunk),
  ];
  for (let i = 0; i < BOUGHS; i++) {
    const turn = (i / BOUGHS) * Math.PI * 2 + random() * 0.6;
    const length = 2.6 + random() * 0.8;
    parts.push(
      tinted(
        new THREE.CylinderGeometry(0.12, 0.24, length, 6)
          .translate(0, length / 2, 0)
          .rotateZ(0.55 + random() * 0.25)
          .rotateY(turn)
          .translate(0, height - 0.2, 0),
        colours.trunk,
      ),
    );
  }
  for (let i = 0; i < CROWN.clumps; i++) {
    const turn = random() * Math.PI * 2;
    const out = i === 0 ? 0 : CROWN.spread * (0.45 + random() * 0.55);
    const size = CROWN.size[0]! + random() * (CROWN.size[1]! - CROWN.size[0]!);
    const y = CROWN.middle + (random() - 0.35) * CROWN.rise * 2 + (i === 0 ? 1 : 0);
    parts.push(
      tinted(
        new THREE.IcosahedronGeometry(size, 1).scale(1, 0.82, 1).translate(Math.cos(turn) * out, y, Math.sin(turn) * out),
        pick(random, colours.leaves),
      ),
    );
  }
  // Cylinders come indexed and the clumps do not: all unindexed, to merge.
  return mergeGeometries(parts.map((part) => (part.index ? part.toNonIndexed() : part)));
}
