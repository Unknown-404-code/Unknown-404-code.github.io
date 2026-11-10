import { describe, expect, it } from 'vitest';
import { DESK, deskGeometry } from '../src/world/desk';

describe('deskGeometry', () => {
  it('fills exactly the desk’s footprint and height', () => {
    const g = deskGeometry();
    g.computeBoundingBox();
    const b = g.boundingBox!;
    expect(b.min.x).toBeCloseTo(-DESK.width / 2, 4);
    expect(b.max.x).toBeCloseTo(DESK.width / 2, 4);
    expect(b.min.y).toBeCloseTo(0, 4);
    expect(b.max.y).toBeCloseTo(DESK.topY, 4);
    expect(b.min.z).toBeCloseTo(-DESK.depth / 2, 4);
    // The drawer front stands proud of its rail, not of the top.
    expect(b.max.z).toBeCloseTo(DESK.depth / 2, 4);
  });

  it('is one drawable piece with UVs and normals', () => {
    const g = deskGeometry();
    expect(g.groups.length).toBeLessThanOrEqual(1);
    expect(g.attributes.uv.count).toBe(g.attributes.position.count);
    expect(g.attributes.normal).toBeDefined();
  });

  it('stays under 900 triangles', () => {
    const g = deskGeometry();
    expect((g.index ? g.index.count : g.attributes.position.count) / 3).toBeLessThan(900);
  });

  it('tapers the legs toward the floor', () => {
    const p = deskGeometry().attributes.position;
    const reach = (y: number) => {
      let max = 0;
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - y) < 1e-4) max = Math.max(max, Math.abs(p.getX(i)));
      return max;
    };
    // The outer face of a leg is nearer the middle at the floor than under the top.
    expect(reach(0)).toBeLessThan(reach(DESK.topY - DESK.thickness) - 0.005);
  });
});
