/**
 * The shapes of a book: two boards, a spine and a block of pages. All in book space: x runs from
 * the spine (0) to the fore-edge, y is up, z is the book's thickness. Sizes in metres.
 */
import * as THREE from 'three';
import { rng } from '../core/random';

/** Leather grain repeats every this many metres. */
export const GRAIN_TILE = 0.045;

/** Collects vertices and triangles for one indexed geometry. */
class Builder {
  private positions: number[] = [];
  private uvs: number[] = [];
  private grain: number[] = [];
  private indices: number[] = [];

  /** `gu`, `gv` are metres along the surface, for the grain. */
  vertex(x: number, y: number, z: number, u: number, v: number, gu = 0, gv = 0): number {
    this.positions.push(x, y, z);
    this.uvs.push(u, v);
    this.grain.push(gu / GRAIN_TILE, gv / GRAIN_TILE);
    return this.positions.length / 3 - 1;
  }

  tri(a: number, b: number, c: number): void {
    this.indices.push(a, b, c);
  }

  /** Two triangles between rows `a` and `b` of equal length, wound a → b → next. */
  strip(a: number[], b: number[], closed: boolean): void {
    const n = a.length;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = (i + 1) % n;
      this.tri(a[i], b[i], b[j]);
      this.tri(a[i], b[j], a[j]);
    }
  }

  /** A fan over a convex loop. `flip` turns it to face the other way. */
  fan(loop: number[], flip: boolean): void {
    for (let i = 1; i < loop.length - 1; i++) {
      if (flip) this.tri(loop[0], loop[i + 1], loop[i]);
      else this.tri(loop[0], loop[i], loop[i + 1]);
    }
  }

  build(withGrain: boolean): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    if (withGrain) geo.setAttribute('uv1', new THREE.Float32BufferAttribute(this.grain, 2));
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    return geo;
  }
}

export interface BoardOptions {
  width: number;
  height: number;
  thickness: number;
  /** Corner radii: top and bottom at the fore-edge, then bottom and top at the spine. */
  corners: [number, number, number, number];
  bevel: number;
  /** +1 for the front board, whose outer face looks toward +z; −1 for the back. */
  outward: 1 | -1;
}

const CORNER_STEPS = 5;

/** A rounded rectangle, counter-clockwise seen from +z, drawn in by `inset` on every side. */
function outline(o: BoardOptions, inset: number): [number, number][] {
  const [foreTop, foreBottom, spineBottom, spineTop] = o.corners;
  const x0 = inset;
  const x1 = o.width - inset;
  const y0 = -o.height / 2 + inset;
  const y1 = o.height / 2 - inset;
  const corners: [number, number, number, number][] = [
    [x0, y0, spineBottom, Math.PI],
    [x1, y0, foreBottom, Math.PI * 1.5],
    [x1, y1, foreTop, 0],
    [x0, y1, spineTop, Math.PI / 2],
  ];
  const points: [number, number][] = [];
  for (const [cx, cy, radius, from] of corners) {
    const r = Math.max(radius - inset, 1e-5);
    const ox = cx + (cx === x0 ? r : -r);
    const oy = cy + (cy === y0 ? r : -r);
    for (let s = 0; s <= CORNER_STEPS; s++) {
      const a = from + (s / CORNER_STEPS) * (Math.PI / 2);
      points.push([ox + Math.cos(a) * r, oy + Math.sin(a) * r]);
    }
  }
  return points;
}

/**
 * One board. x from 0 at the spine edge to `width`, y and z centred. `uv` reads left to right as
 * seen from outside; `uv1` carries the leather grain.
 */
export function boardGeometry(o: BoardOptions): THREE.BufferGeometry {
  const b = new Builder();
  const half = o.thickness / 2;
  const side = o.outward;
  const ring = (inset: number, z: number) =>
    outline(o, inset).map(([x, y]) => {
      const u = x / o.width;
      return b.vertex(x, y, z * side, side === 1 ? u : 1 - u, y / o.height + 0.5, x, y);
    });
  // From the middle of the outer face, over the edge, to the middle of the inner face.
  const rings = [
    ring(o.bevel * 3, half),
    ring(o.bevel, half),
    ring(0, half - o.bevel),
    ring(0, -half + o.bevel),
    ring(o.bevel, -half),
    ring(o.bevel * 3, -half),
  ];
  // Mirroring z for the back board turns every triangle inside out, so wind them the other way.
  const forward = side === 1;
  for (let i = 0; i < rings.length - 1; i++) {
    if (forward) b.strip(rings[i], rings[i + 1], true);
    else b.strip(rings[i + 1], rings[i], true);
  }
  b.fan(rings[0], !forward);
  b.fan(rings[rings.length - 1], forward);
  return b.build(true);
}

export interface SpineOptions {
  height: number;
  thickness: number;
  bulge: number;
  /** Band centres, as fractions of the height from the top. */
  bands: number[];
  bandHeight: number;
  bandRise: number;
}

const ARC_COLUMNS = 9;
const FLARE = { length: 0.004, rise: 0.001 };
const CAP_SINK = 0.0015;

/** The circle a spine's cross-section is cut from. */
function arc(thickness: number, bulge: number): { radius: number; halfAngle: number } {
  const radius = (thickness * thickness) / 4 / (2 * bulge) + bulge / 2;
  return { radius, halfAngle: Math.asin(thickness / 2 / radius) };
}

export function spineArcLength(thickness: number, bulge: number): number {
  const { radius, halfAngle } = arc(thickness, bulge);
  return 2 * radius * halfAngle;
}

/**
 * The leather over the back of the book: an arc from z = −T/2 through x = −bulge to z = +T/2, with
 * raised bands and a slight flare at head and tail. `uv.x` runs 0 to 1 from −z to +z and `uv.y`
 * from 0 at the tail to 1 at the head.
 */
export function spineGeometry(o: SpineOptions): THREE.BufferGeometry {
  const b = new Builder();
  const { radius, halfAngle } = arc(o.thickness, o.bulge);
  const length = 2 * radius * halfAngle;
  const top = o.height / 2;

  // Rows: closer together where the surface rises.
  const ys = new Set<number>();
  const add = (y: number) => ys.add(Math.round(Math.min(Math.max(y, -top), top) * 1e6) / 1e6);
  for (const d of [0, FLARE.length / 2, FLARE.length]) {
    add(-top + d);
    add(top - d);
  }
  const centres = o.bands.map((f) => top - f * o.height);
  for (const c of centres) for (const k of [-0.5, -0.25, 0, 0.25, 0.5]) add(c + k * o.bandHeight);
  const rows = [...ys].sort((p, q) => p - q);

  const riseAt = (y: number) => {
    let rise = 0;
    for (const c of centres) {
      const d = Math.abs(y - c) / (o.bandHeight / 2);
      if (d < 1) rise = Math.max(rise, o.bandRise * 0.5 * (1 + Math.cos(Math.PI * d)));
    }
    const fromEnd = top - Math.abs(y);
    if (fromEnd < FLARE.length) rise = Math.max(rise, FLARE.rise * (1 - fromEnd / FLARE.length));
    return rise;
  };
  /** Rises fade out toward the joints, so nothing stands proud of the boards. */
  const across = (s: number) => {
    const t = Math.min(Math.max((Math.abs(s) - 0.7) / 0.3, 0), 1);
    return 1 - t * t * (3 - 2 * t);
  };
  const point = (s: number, rise: number): [number, number] => {
    const a = s * halfAngle;
    const r = radius + rise * across(s);
    return [radius - o.bulge - r * Math.cos(a), r * Math.sin(a)];
  };

  const grid = rows.map((y) =>
    Array.from({ length: ARC_COLUMNS }, (_, j) => {
      const s = -1 + (2 * j) / (ARC_COLUMNS - 1);
      const [x, z] = point(s, riseAt(y));
      const u = (s + 1) / 2;
      return b.vertex(x, y, z, u, (y + top) / o.height, u * length, y);
    }),
  );
  for (let r = 0; r < grid.length - 1; r++) {
    for (let j = 0; j < ARC_COLUMNS - 1; j++) {
      b.tri(grid[r][j], grid[r][j + 1], grid[r + 1][j + 1]);
      b.tri(grid[r][j], grid[r + 1][j + 1], grid[r + 1][j]);
    }
  }

  // A flat cap just inside each end closes the hollow behind the leather.
  for (const end of [1, -1]) {
    const y = end * (top - CAP_SINK);
    const loop = Array.from({ length: ARC_COLUMNS }, (_, j) => {
      const s = -1 + (2 * j) / (ARC_COLUMNS - 1);
      const [x, z] = point(s, 0);
      return b.vertex(x, y, z, (s + 1) / 2, end === 1 ? 1 : 0, ((s + 1) / 2) * length, y);
    });
    // The loop runs from −z to +z through −x: clockwise seen from above.
    b.fan(loop, end === 1);
  }
  return b.build(true);
}

const BLOCK_ROWS = 11;
/** How far a leaf may sit in from the block's edge. */
const LEAF = { fore: 0.0008, headTail: 0.0006 };
/** The edge texture keeps plain paper below this and leaf lines above it. */
const PLAIN_V = 0.25;

/**
 * One side's stack of pages, one unit thick so it can be scaled to any depth: x from 0 to `width`,
 * y centred, z from 0 to 1. Each row of leaves sits a little differently. One material: the three
 * outer edges take the lined part of the edge texture, the other faces its plain part.
 */
export function blockGeometry(width: number, height: number, seed: number): THREE.BufferGeometry {
  const b = new Builder();
  const random = rng(seed);
  const rows = Array.from({ length: BLOCK_ROWS }, (_, k) => {
    const inner = k > 0 && k < BLOCK_ROWS - 1;
    return {
      z: k / (BLOCK_ROWS - 1),
      x: width - (inner ? random() * LEAF.fore : 0),
      top: height / 2 - (inner ? random() * LEAF.headTail : 0),
      bottom: -height / 2 + (inner ? random() * LEAF.headTail : 0),
    };
  });
  const lined = (z: number) => PLAIN_V + (1 - PLAIN_V) * z;

  // Fore-edge, looking toward +x.
  const foreBottom = rows.map((r) => b.vertex(r.x, r.bottom, r.z, 0, lined(r.z)));
  const foreTop = rows.map((r) => b.vertex(r.x, r.top, r.z, 1, lined(r.z)));
  b.strip(foreBottom, foreTop, false);
  // Head, looking toward +y.
  const headSpine = rows.map((r) => b.vertex(0, r.top, r.z, 0, lined(r.z)));
  const headFore = rows.map((r) => b.vertex(r.x, r.top, r.z, 1, lined(r.z)));
  b.strip(headFore, headSpine, false);
  // Tail, looking toward −y.
  const tailSpine = rows.map((r) => b.vertex(0, r.bottom, r.z, 0, lined(r.z)));
  const tailFore = rows.map((r) => b.vertex(r.x, r.bottom, r.z, 1, lined(r.z)));
  b.strip(tailSpine, tailFore, false);

  const plain = (x: number, y: number, z: number) => b.vertex(x, y, z, 0.1 + (0.8 * x) / width, 0.02 + 0.2 * (y / height + 0.5));
  const quad = (z: number) => [plain(0, -height / 2, z), plain(width, -height / 2, z), plain(width, height / 2, z), plain(0, height / 2, z)];
  b.fan(quad(1), false); // top sheet
  b.fan(quad(0), true); // underside
  const spineSide = [plain(0, -height / 2, 0), plain(0, -height / 2, 1), plain(0, height / 2, 1), plain(0, height / 2, 0)];
  b.fan(spineSide, false);
  return b.build(false);
}
