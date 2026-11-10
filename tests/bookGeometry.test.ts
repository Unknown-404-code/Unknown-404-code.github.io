import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { blockGeometry, boardGeometry, GRAIN_TILE, spineArcLength, spineGeometry } from '../src/book/bookGeometry';

const box = (g: THREE.BufferGeometry) => {
  g.computeBoundingBox();
  return g.boundingBox!;
};
const triangles = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
/** The vertex nearest a point. */
const nearest = (g: THREE.BufferGeometry, x: number, y: number, z: number) => {
  const pos = g.attributes.position;
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < pos.count; i++) {
    const d = Math.hypot(pos.getX(i) - x, pos.getY(i) - y, pos.getZ(i) - z);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
};

const board = {
  width: 0.2,
  height: 0.26,
  thickness: 0.004,
  corners: [0.004, 0.006, 0.003, 0.003] as [number, number, number, number],
  bevel: 0.0015,
};

describe('boardGeometry', () => {
  it('builds a board of the asked size', () => {
    const b = box(boardGeometry({ ...board, outward: 1 }));
    expect(b.min.x).toBeCloseTo(0, 5);
    expect(b.max.x).toBeCloseTo(0.2, 5);
    expect(b.min.y).toBeCloseTo(-0.13, 5);
    expect(b.max.y).toBeCloseTo(0.13, 5);
    expect(b.min.z).toBeCloseTo(-0.002, 5);
    expect(b.max.z).toBeCloseTo(0.002, 5);
  });

  it('keeps board UVs on the texture and adds grain UVs in metres', () => {
    const g = boardGeometry({ ...board, outward: 1 });
    const uv = Array.from(g.attributes.uv.array);
    expect(Math.min(...uv)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...uv)).toBeLessThanOrEqual(1);
    expect(g.attributes.uv1.count).toBe(g.attributes.uv.count);
    const grainU = Array.from({ length: g.attributes.uv1.count }, (_, i) => g.attributes.uv1.getX(i));
    expect(Math.max(...grainU) - Math.min(...grainU)).toBeCloseTo(0.2 / GRAIN_TILE, 1);
  });

  it('faces the front board toward +z with u running from the spine', () => {
    const g = boardGeometry({ ...board, outward: 1 });
    const mid = nearest(g, 0.1, 0, 0.002);
    expect(g.attributes.normal.getZ(mid)).toBeGreaterThan(0.9);
    expect(g.attributes.uv.getX(nearest(g, 0, 0, 0.002))).toBeLessThan(0.05);
  });

  it('faces the back board the other way and mirrors its u', () => {
    const g = boardGeometry({ ...board, outward: -1 });
    const mid = nearest(g, 0.1, 0, -0.002);
    expect(g.attributes.normal.getZ(mid)).toBeLessThan(-0.9);
    expect(g.attributes.uv.getX(nearest(g, 0, 0, -0.002))).toBeGreaterThan(0.95);
  });

  it('rounds a worn corner more than a sound one', () => {
    const g = boardGeometry({ ...board, corners: [0.012, 0.002, 0.002, 0.002], outward: 1 });
    const pos = g.attributes.position;
    // Nothing reaches into the worn corner's square; the sound corner is nearly filled.
    let worn = Infinity;
    let sound = Infinity;
    for (let i = 0; i < pos.count; i++) {
      worn = Math.min(worn, Math.hypot(pos.getX(i) - 0.2, pos.getY(i) - 0.13));
      sound = Math.min(sound, Math.hypot(pos.getX(i) - 0.2, pos.getY(i) + 0.13));
    }
    expect(worn).toBeGreaterThan(sound * 3);
  });
});

const spine = { height: 0.26, thickness: 0.06, bulge: 0.006, bands: [0.2, 0.5, 0.8], bandHeight: 0.006, bandRise: 0.0015 };

describe('spineGeometry', () => {
  it('bulges the spine and raises its bands, without rising past the boards', () => {
    const b = box(spineGeometry(spine));
    expect(b.min.x).toBeCloseTo(-0.0075, 3);
    expect(b.min.z).toBeCloseTo(-0.03, 4);
    expect(b.max.z).toBeCloseTo(0.03, 4);
    expect(b.max.y).toBeCloseTo(0.13, 4);
    expect(b.min.y).toBeCloseTo(-0.13, 4);
  });

  it('is higher on a band than between bands', () => {
    const g = spineGeometry(spine);
    const pos = g.attributes.position;
    const onBand = pos.getX(nearest(g, -0.0075, 0.13 - 0.2 * 0.26, 0));
    const between = pos.getX(nearest(g, -0.006, 0.13 - 0.35 * 0.26, 0));
    expect(onBand).toBeLessThan(between - 0.001);
  });

  it('maps u across the arc from −z to +z and v from tail to head', () => {
    const g = spineGeometry(spine);
    const uv = g.attributes.uv;
    expect(uv.getX(nearest(g, 0, 0, -0.03))).toBeLessThan(0.1);
    expect(uv.getX(nearest(g, 0, 0, 0.03))).toBeGreaterThan(0.9);
    expect(uv.getY(nearest(g, -0.006, 0.12, 0))).toBeGreaterThan(0.9);
    expect(g.attributes.uv1.count).toBe(uv.count);
  });

  it('reports an arc longer than the thickness', () => {
    expect(spineArcLength(0.06, 0.006)).toBeGreaterThan(0.06);
    expect(spineArcLength(0.06, 0.006)).toBeLessThan(0.066);
  });
});

describe('blockGeometry', () => {
  it('builds a unit-thick block in one piece', () => {
    const g = blockGeometry(0.193, 0.246, 3);
    const b = box(g);
    expect(b.min.z).toBeCloseTo(0);
    expect(b.max.z).toBeCloseTo(1);
    expect(b.min.x).toBeCloseTo(0);
    expect(b.max.x).toBeLessThanOrEqual(0.1935);
    expect(b.max.x).toBeGreaterThan(0.192);
    expect(g.groups).toHaveLength(0);
  });

  it('keeps the top face on the plain part of the edge texture and the edges on the lined part', () => {
    const g = blockGeometry(0.193, 0.246, 3);
    const { normal, uv } = g.attributes;
    for (let i = 0; i < normal.count; i++) {
      if (normal.getZ(i) > 0.9) expect(uv.getY(i)).toBeLessThan(0.25);
      if (normal.getX(i) > 0.9) expect(uv.getY(i)).toBeGreaterThanOrEqual(0.25);
    }
  });

  it('ends the top sheet exactly at the paper size, so a page sits flush', () => {
    const g = blockGeometry(0.193, 0.246, 3);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getZ(i) - 1) < 1e-6) {
        expect(pos.getX(i)).toBeLessThanOrEqual(0.193 + 1e-6);
        expect(Math.abs(pos.getY(i))).toBeLessThanOrEqual(0.123 + 1e-6);
      }
    }
  });

  it('differs leaf by leaf with the seed', () => {
    expect(Array.from(blockGeometry(0.193, 0.246, 3).attributes.position.array)).not.toEqual(
      Array.from(blockGeometry(0.193, 0.246, 4).attributes.position.array),
    );
  });
});

describe('triangle budgets', () => {
  it('keeps every part cheap', () => {
    expect(triangles(boardGeometry({ ...board, outward: 1 }))).toBeLessThanOrEqual(320);
    expect(triangles(spineGeometry({ ...spine, bands: [0.16, 0.32, 0.48, 0.64, 0.8] }))).toBeLessThanOrEqual(600);
    expect(triangles(blockGeometry(0.193, 0.246, 3))).toBeLessThanOrEqual(140);
  });
});

describe('facing', () => {
  const normalAt = (g: THREE.BufferGeometry, x: number, y: number, z: number) => {
    const i = nearest(g, x, y, z);
    return [g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i)];
  };

  it('faces the spine away from the pages', () => {
    const g = spineGeometry(spine);
    expect(normalAt(g, -0.006, 0.04, 0)[0]).toBeLessThan(-0.9);
  });

  it('caps the spine at head and tail, facing out of the book', () => {
    const g = spineGeometry(spine);
    const { position, normal } = g.attributes;
    let up = 0;
    let down = 0;
    for (let i = 0; i < position.count; i++) {
      if (normal.getY(i) > 0.99) up++;
      if (normal.getY(i) < -0.99) down++;
    }
    expect(up).toBeGreaterThanOrEqual(9);
    expect(down).toBeGreaterThanOrEqual(9);
  });

  it('faces every side of the page block outward', () => {
    const g = blockGeometry(0.193, 0.246, 3);
    const count = (pick: (n: number[]) => boolean) => {
      let hits = 0;
      for (let i = 0; i < g.attributes.normal.count; i++) {
        if (pick([g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i)])) hits++;
      }
      return hits;
    };
    expect(count((n) => n[0] > 0.9)).toBe(22); // fore-edge
    expect(count((n) => n[1] > 0.9)).toBe(22); // head
    expect(count((n) => n[1] < -0.9)).toBe(22); // tail
    expect(count((n) => n[2] > 0.9)).toBe(4); // top sheet
    expect(count((n) => n[2] < -0.9)).toBe(4); // underside
    expect(count((n) => n[0] < -0.9)).toBe(4); // spine side
  });

  it('faces the board’s edge outward at the fore-edge', () => {
    const g = boardGeometry({ ...board, outward: 1 });
    expect(normalAt(g, 0.2, 0, 0)[0]).toBeGreaterThan(0.5);
    const back = boardGeometry({ ...board, outward: -1 });
    expect(normalAt(back, 0.2, 0, 0)[0]).toBeGreaterThan(0.5);
  });
});
