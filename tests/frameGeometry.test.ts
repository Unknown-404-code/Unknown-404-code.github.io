import { describe, expect, it } from 'vitest';
import { glassZ, mountGeometry, mouldingEdges, mouldingProfile, mouldingZones, sweep, UNDER_LIP } from '../src/world/frameGeometry';
import { MOULDINGS } from '../src/world/frameStyle';

const OUTER = { width: 0.4, height: 0.3 };
const triangles = (g: ReturnType<typeof sweep>) => g.index!.count / 3;

describe('sweep', () => {
  for (const moulding of MOULDINGS) {
    it(`${moulding}: fills its outer size, touches the wall and leaves the sight open`, () => {
      const width = 0.03;
      const g = sweep(mouldingProfile(moulding, width), OUTER, { mitreShade: 0.6 });
      g.computeBoundingBox();
      const b = g.boundingBox!;
      expect(b.min.x).toBeCloseTo(-0.2, 5);
      expect(b.max.x).toBeCloseTo(0.2, 5);
      expect(b.min.y).toBeCloseTo(-0.15, 5);
      expect(b.max.y).toBeCloseTo(0.15, 5);
      expect(b.min.z).toBe(0);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const inSight = Math.abs(p.getX(i)) < 0.2 - width - 1e-6 && Math.abs(p.getY(i)) < 0.15 - width - 1e-6;
        expect(inSight).toBe(false);
      }
      expect(triangles(g)).toBeLessThan(450);
    });
  }

  it('faces outward: every triangle winds the way its normals point', () => {
    const g = sweep(mouldingProfile('walnut', 0.04), OUTER, { mitreShade: 0.6 });
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    const index = g.index!.array;
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
      const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
      const v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
      const face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      expect(face[0] * n[a] + face[1] * n[a + 1] + face[2] * n[a + 2]).toBeGreaterThan(0);
    }
  });

  it('closes the mitres: the two sides at a corner share their end points', () => {
    const g = sweep(mouldingProfile('gilt', 0.03), OUTER, { mitreShade: 0.6, chips: [0.004, 0, 0.002, 0], chipReach: 0.01 });
    const p = g.attributes.position;
    // Every vertex on a corner's diagonal must be matched by one from the neighbouring side.
    const onDiagonal = new Map<string, number>();
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(Math.abs(p.getX(i)) - 0.2 - (Math.abs(p.getY(i)) - 0.15)) > 1e-6) continue;
      const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(5)).join();
      onDiagonal.set(key, (onDiagonal.get(key) ?? 0) + 1);
    }
    expect(onDiagonal.size).toBeGreaterThan(0);
    for (const count of onDiagonal.values()) expect(count % 2).toBe(0);
  });

  it('knocks a chipped corner in and leaves the others square', () => {
    const profile = mouldingProfile('oak', 0.045);
    const g = sweep(profile, OUTER, { mitreShade: 0.6, chips: [0.005, 0, 0, 0], chipReach: 0.015 });
    const p = g.attributes.position;
    let bottomLeft = Infinity;
    let topRight = -Infinity;
    for (let i = 0; i < p.count; i++) {
      bottomLeft = Math.min(bottomLeft, p.getX(i) + p.getY(i));
      topRight = Math.max(topRight, p.getX(i) + p.getY(i));
    }
    expect(bottomLeft).toBeCloseTo(-0.35 + 0.01, 5);
    expect(topRight).toBeCloseTo(0.35, 5);
  });
});

describe('moulding cross-sections', () => {
  it('give every moulding zones that cover v from 0 to 1 in order', () => {
    for (const moulding of MOULDINGS) {
      const zones = mouldingZones(moulding);
      expect(zones[0].v0).toBe(0);
      expect(zones[zones.length - 1].v1).toBe(1);
      for (let i = 1; i < zones.length; i++) expect(zones[i].v0).toBeCloseTo(zones[i - 1].v1, 9);
    }
  });

  it('find the outer top edge of every moulding as something that gets rubbed', () => {
    for (const moulding of MOULDINGS) expect(mouldingEdges(moulding).some((e) => e.convex)).toBe(true);
  });

  it('seat the glass off the wall with room behind it for card and paper', () => {
    for (const moulding of MOULDINGS) expect(glassZ(moulding, moulding === 'brass' ? 0.009 : 0.026)).toBeGreaterThan(0.005);
  });
});

describe('mountGeometry', () => {
  it('runs from under the lip to a window the size of the border', () => {
    const sight = { width: 0.3, height: 0.2 };
    const g = mountGeometry(sight, 0.04);
    g.computeBoundingBox();
    expect(g.boundingBox!.max.x).toBeCloseTo(0.15 + UNDER_LIP, 6);
    expect(g.boundingBox!.max.z).toBe(0);
    const p = g.attributes.position;
    let inner = Infinity;
    for (let i = 0; i < p.count; i++) inner = Math.min(inner, Math.abs(p.getX(i)));
    expect(inner).toBeCloseTo(0.15 - 0.04, 6);
  });
});
