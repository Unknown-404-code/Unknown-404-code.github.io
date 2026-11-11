/**
 * The shapes of a certificate frame: a moulding's cross-section swept round a rectangle with
 * mitred corners, and the card mount inside it. Pure geometry; origin at the centre of the frame
 * on the wall, facing +z.
 */
import * as THREE from 'three';
import type { Moulding } from './frameStyle';

/** A part of a moulding's cross-section that is painted in its own way. */
export type Zone = 'side' | 'face' | 'rope' | 'bead' | 'slip';

/**
 * One point of a cross-section. `d` is how far in from the frame's outer edge, `z` how far off the
 * wall. `zone` and `color` hold from this point on, until another point sets them.
 */
export interface ProfilePoint {
  d: number;
  z: number;
  zone?: Zone;
  color?: [number, number, number];
}

type Shape = { base: number; points: [number, number, Zone?][] };

/**
 * Cross-sections in units of the moulding's width, from the wall up the outer side, across the
 * face and down to the glass. `base` lifts everything but the first point clear of the wall, so
 * the last point is where the glass sits.
 */
const SHAPES: Record<Moulding, Shape> = {
  // A rope twist on the outer edge, a hollow, then a row of beads by the glass.
  gilt: {
    base: 0.2,
    points: [
      [0, 0, 'side'], [0, 0.5, 'rope'], [0.04, 0.61], [0.1, 0.65], [0.16, 0.61], [0.2, 0.5, 'face'],
      [0.32, 0.42], [0.46, 0.37], [0.6, 0.35], [0.64, 0.35, 'bead'], [0.67, 0.42], [0.72, 0.45], [0.77, 0.42],
      [0.8, 0.35, 'face'], [0.88, 0.35], [0.9, 0.3], [1, 0.26], [1, 0],
    ],
  },
  // A polished cushion falling to a gilt slip.
  ebonized: {
    base: 0.2,
    points: [
      [0, 0, 'side'], [0, 0.42, 'face'], [0.05, 0.55], [0.16, 0.62], [0.4, 0.64], [0.62, 0.58], [0.74, 0.46],
      [0.78, 0.36], [0.8, 0.36, 'slip'], [0.84, 0.4], [1, 0.3], [1, 0],
    ],
  },
  // Two steps down to the glass.
  walnut: {
    base: 0.2,
    points: [
      [0, 0, 'side'], [0, 0.56, 'face'], [0.03, 0.64], [0.08, 0.67], [0.3, 0.67], [0.34, 0.63], [0.36, 0.5],
      [0.6, 0.5], [0.64, 0.46], [0.66, 0.36], [0.88, 0.36], [1, 0.27], [1, 0],
    ],
  },
  // Wide and flat with a small chamfer.
  oak: {
    base: 0.2,
    points: [[0, 0, 'side'], [0, 0.26, 'face'], [0.025, 0.31], [0.86, 0.31], [0.9, 0.28], [1, 0.25], [1, 0]],
  },
  // A thin rounded edge, deeper than it is wide.
  brass: {
    base: 0.6,
    points: [[0, 0, 'side'], [0, 1.2, 'face'], [0.15, 1.45], [0.5, 1.55], [0.85, 1.45], [1, 1.2], [1, 0]],
  },
};

/** A moulding's cross-section in metres. */
export function mouldingProfile(moulding: Moulding, width: number): ProfilePoint[] {
  const { base, points } = SHAPES[moulding];
  return points.map(([t, z, zone], i) => ({ d: t * width, z: i === 0 ? 0 : (base + z) * width, zone }));
}

/** How far off the wall the glass sits. */
export function glassZ(moulding: Moulding, width: number): number {
  return SHAPES[moulding].base * width;
}

/** Each point's place along the cross-section, 0 at the wall to 1 at the glass: the texture's v. */
function arcFractions(profile: ProfilePoint[]): number[] {
  const at = [0];
  for (let i = 1; i < profile.length; i++) at.push(at[i - 1] + Math.hypot(profile[i].d - profile[i - 1].d, profile[i].z - profile[i - 1].z));
  return at.map((a) => a / at[at.length - 1]);
}

/** The stretches of v each zone covers. The same for every width of one moulding. */
export function mouldingZones(moulding: Moulding): { zone: Zone; v0: number; v1: number }[] {
  const profile = mouldingProfile(moulding, 1);
  const v = arcFractions(profile);
  const zones: { zone: Zone; v0: number; v1: number }[] = [];
  profile.forEach((point, i) => {
    if (!point.zone || i === profile.length - 1) return;
    if (zones.length) zones[zones.length - 1].v1 = v[i];
    zones.push({ zone: point.zone, v0: v[i], v1: 1 });
  });
  return zones;
}

/** Unit normal of segment i, in the (d, z) plane, pointing out of the wood. */
function segmentNormal(profile: ProfilePoint[], i: number): [number, number] {
  const dd = profile[i + 1].d - profile[i].d;
  const dz = profile[i + 1].z - profile[i].z;
  const length = Math.hypot(dd, dz) || 1;
  return [-dz / length, dd / length];
}

/**
 * Where the cross-section turns a corner: `convex` ones stick out and get rubbed, the others are
 * hollows where dirt gathers. `v` as in `mouldingZones`.
 */
export function mouldingEdges(moulding: Moulding): { v: number; convex: boolean }[] {
  const profile = mouldingProfile(moulding, 1);
  const v = arcFractions(profile);
  const edges: { v: number; convex: boolean }[] = [];
  for (let i = 1; i < profile.length - 1; i++) {
    const [ad, az] = segmentNormal(profile, i - 1);
    const [bd, bz] = segmentNormal(profile, i);
    const turn = ad * bz - az * bd;
    if (Math.abs(turn) > 0.4) edges.push({ v: v[i], convex: turn < 0 });
  }
  return edges;
}

/** Segments meeting at less than this share a normal, so curves shade smoothly and steps stay crisp. */
const CREASE = Math.cos((50 * Math.PI) / 180);
/** How far from each mitre the extra cross-section is cut, in metres. */
const JOINT = 0.012;

export interface SweepOptions {
  /** Cut an extra cross-section near each mitre and darken the mitre to this shade, as dirt in the joint. */
  mitreShade?: number;
  /** How far each corner is knocked in, in metres: bottom-left, bottom-right, top-right, top-left. Needs `mitreShade`. */
  chips?: number[];
  /** Chips reach this far in from the outer edge. */
  chipReach?: number;
  /** Shifts u on each side, so the four sides show different stretches of the texture. */
  uOffsets?: number[];
  /** v in metres along the cross-section, not 0 to 1. */
  metres?: boolean;
  /** Every segment keeps its own normal: cut card, not turned wood. */
  flat?: boolean;
}

/**
 * Sweeps a cross-section round a rectangle of `outer` size, mitred at the corners. `uv.x` runs
 * along each side in metres. Sides go bottom, right, top, left.
 */
export function sweep(profile: ProfilePoint[], outer: { width: number; height: number }, o: SweepOptions = {}): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const fractions = arcFractions(profile);
  const total = profile.reduce((sum, p, i) => (i ? sum + Math.hypot(p.d - profile[i - 1].d, p.z - profile[i - 1].z) : 0), 0);
  const vAt = (i: number) => fractions[i] * (o.metres ? total : 1);
  const joints = o.mitreShade !== undefined;
  const reach = o.chipReach ?? 0;

  // Each segment end's normal: shared with its neighbour unless they meet at a crease.
  const segments = profile.length - 1;
  const flat = Array.from({ length: segments }, (_, i) => segmentNormal(profile, i));
  const blend = (i: number, j: number): [number, number] => {
    if (o.flat || j < 0 || j >= segments || flat[i][0] * flat[j][0] + flat[i][1] * flat[j][1] < CREASE) return flat[i];
    const d = flat[i][0] + flat[j][0];
    const z = flat[i][1] + flat[j][1];
    const length = Math.hypot(d, z);
    return [d / length, z / length];
  };

  for (let side = 0; side < 4; side++) {
    const length = side % 2 ? outer.height : outer.width;
    const across = side % 2 ? outer.width : outer.height;
    const cos = [1, 0, -1, 0][side];
    const sin = [0, 1, 0, -1][side];
    const chip = [o.chips?.[side] ?? 0, o.chips?.[(side + 1) % 4] ?? 0];

    /** A vertex of the bottom side, turned to its own side. `station` runs 0..3 along it, 0 and 3 on the mitres. */
    const push = (i: number, station: number, normal: [number, number], color: [number, number, number]) => {
      const { d, z } = profile[i];
      const end = station > 1 ? 1 : -1;
      const mitre = station === 0 || station === 3;
      let x = end * (length / 2 - d - (mitre ? 0 : JOINT));
      let y = -across / 2 + d;
      let zz = z;
      const knock = mitre && d < reach ? chip[station ? 1 : 0] * (1 - d / reach) : 0;
      if (knock) {
        x -= end * knock;
        y += knock;
        if (i > 0) zz = Math.max(z - knock * 0.6, 0);
      }
      positions.push(x * cos - y * sin, x * sin + y * cos, zz);
      normals.push(-normal[0] * sin, normal[0] * cos, normal[1]);
      uvs.push(x + (o.uOffsets?.[side] ?? 0), vAt(i));
      const shade = mitre && joints ? o.mitreShade! : 1;
      colors.push(color[0] * shade, color[1] * shade, color[2] * shade);
    };

    let color: [number, number, number] = [1, 1, 1];
    const stations = joints ? [0, 1, 2, 3] : [0, 3];
    for (let i = 0; i < segments; i++) {
      color = profile[i].color ?? color;
      const near = blend(i, i - 1);
      const far = blend(i, i + 1);
      for (let s = 0; s < stations.length - 1; s++) {
        const first = positions.length / 3;
        push(i, stations[s], near, color);
        push(i, stations[s + 1], near, color);
        push(i + 1, stations[s + 1], far, color);
        push(i + 1, stations[s], far, color);
        indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

/** Thickness of the mount card, and so the depth of its bevel. */
export const MOUNT_THICKNESS = 0.0015;
/** How far the mount and the glass reach under the moulding's lip. */
export const UNDER_LIP = 0.002;
const CARD: [number, number, number] = [0.86, 0.82, 0.72];
const BEVEL: [number, number, number] = [1, 0.98, 0.93];

/**
 * A card mount: a flat ring from just under the moulding's lip to a window, whose cut edge slopes
 * down to the certificate. Its face is at z = 0. `uv` is in metres.
 */
export function mountGeometry(sight: { width: number; height: number }, border: number): THREE.BufferGeometry {
  const flat = UNDER_LIP + border - MOUNT_THICKNESS;
  return sweep(
    [
      { d: 0, z: 0, color: CARD },
      { d: flat, z: 0, color: BEVEL },
      { d: flat + MOUNT_THICKNESS, z: -MOUNT_THICKNESS },
    ],
    { width: sight.width + UNDER_LIP * 2, height: sight.height + UNDER_LIP * 2 },
    { metres: true, flat: true },
  );
}
