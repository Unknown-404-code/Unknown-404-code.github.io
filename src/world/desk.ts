/** The desk: a slab with a softened edge on apron rails and tapered legs, with one drawer. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { plankUVs } from './plankUVs';

export const DESK = { width: 1.4, depth: 0.82, topY: 0.75, thickness: 0.04 } as const;

/** One crop of wood, repeated mirrored across the desk's depth, reads as three planks. */
const PLANK = { length: DESK.width, width: DESK.depth / 3 };
const RAIL = { height: 0.08, thickness: 0.02, inset: 0.045 };
const DRAWER = { width: 0.46, height: 0.062, thickness: 0.012, proud: 0.004 };
const LEG = { top: 0.055, foot: 0.034, inset: 0.05 };
const KNOB = { radius: 0.011, flatten: 0.7, stem: 0.008 };

/** Where the drawer front's face is, in front of the desk's centre. */
const DRAWER_FACE_Z = DESK.depth / 2 - RAIL.inset + DRAWER.proud;
const RAIL_Y = DESK.topY - DESK.thickness - RAIL.height / 2;

/** Moves a part into place, then gives it plank UVs from where it now is. */
function part(geo: THREE.BufferGeometry, x: number, y: number, z: number, grainAxis: 0 | 1 | 2): THREE.BufferGeometry {
  const placed = (geo.index ? geo.toNonIndexed() : geo).translate(x, y, z);
  const uv = plankUVs(placed.attributes.position.array, placed.attributes.normal.array, grainAxis, PLANK.length, PLANK.width);
  placed.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return placed;
}

/** Every wooden part in one geometry with plank UVs. Origin at the desk's centre on the floor. */
export function deskGeometry(): THREE.BufferGeometry {
  const { width: W, depth: D, topY, thickness: T } = DESK;
  const under = topY - T;
  const parts = [part(new RoundedBoxGeometry(W, T, D, 2, 0.006), 0, topY - T / 2, 0, 0)];

  const railX = W - LEG.inset * 2;
  const railZ = D - LEG.inset * 2;
  const railAt = { x: W / 2 - RAIL.inset - RAIL.thickness / 2, z: D / 2 - RAIL.inset - RAIL.thickness / 2 };
  for (const side of [-1, 1]) {
    parts.push(part(new THREE.BoxGeometry(railX, RAIL.height, RAIL.thickness), 0, RAIL_Y, side * railAt.z, 0));
    parts.push(part(new THREE.BoxGeometry(RAIL.thickness, RAIL.height, railZ), side * railAt.x, RAIL_Y, 0, 2));
  }
  parts.push(part(new THREE.BoxGeometry(DRAWER.width, DRAWER.height, DRAWER.thickness), 0, RAIL_Y, DRAWER_FACE_Z - DRAWER.thickness / 2, 0));

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.BoxGeometry(LEG.top, under, LEG.top);
      const p = leg.attributes.position;
      // Narrow the foot.
      for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setXYZ(i, (p.getX(i) * LEG.foot) / LEG.top, p.getY(i), (p.getZ(i) * LEG.foot) / LEG.top);
      parts.push(part(leg, sx * (W / 2 - LEG.inset), under / 2, sz * (D / 2 - LEG.inset), 1));
    }
  }
  return mergeGeometries(parts, false);
}

/** A brass knob on a short stem, pointing along +z from the origin. */
function knobGeometry(): THREE.BufferGeometry {
  const stem = new THREE.CylinderGeometry(0.004, 0.005, KNOB.stem, 10).rotateX(Math.PI / 2).translate(0, 0, KNOB.stem / 2);
  const head = new THREE.SphereGeometry(KNOB.radius, 14, 10).scale(1, 1, KNOB.flatten).translate(0, 0, KNOB.stem + KNOB.radius * KNOB.flatten * 0.7);
  return mergeGeometries([stem, head], false);
}

export function createDesk(): { object3D: THREE.Group; wood: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  group.name = 'desk';
  const wood = new THREE.MeshStandardMaterial({ color: '#3a2618', roughness: 0.55, metalness: 0 });
  const body = new THREE.Mesh(deskGeometry(), wood);
  body.castShadow = body.receiveShadow = true;
  const knob = new THREE.Mesh(knobGeometry(), new THREE.MeshStandardMaterial({ color: '#8a6a2f', roughness: 0.4, metalness: 1 }));
  knob.position.set(0, RAIL_Y, DRAWER_FACE_Z);
  group.add(body, knob);
  return { object3D: group, wood };
}
