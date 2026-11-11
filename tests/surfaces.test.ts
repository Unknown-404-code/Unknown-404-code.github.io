import { describe, expect, it } from 'vitest';
import { skirtingGeometry, wallShade, wallsGeometry } from '../src/world/surfaces';

const room = { width: 4, height: 2.6, depth: 4 };

describe('wallShade', () => {
  it('darkens corners and the floor line more than the middle of a wall', () => {
    expect(wallShade(0.5, 0.5, 0)).toBeLessThan(0.08);
    expect(wallShade(0.01, 0.01, 0)).toBeGreaterThan(0.3);
    expect(wallShade(0.5, 0.01, 0)).toBeGreaterThan(wallShade(0.5, 0.5, 0));
  });

  it('stays between 0 and 1', () => {
    for (let w = 0; w < 4; w++)
      for (let a = 0; a <= 1; a += 0.1)
        for (let u = 0; u <= 1; u += 0.1) {
          const s = wallShade(a, u, w);
          expect(s).toBeGreaterThanOrEqual(0);
          expect(s).toBeLessThanOrEqual(1);
        }
  });

  it('meets itself at every corner of the room', () => {
    for (let w = 0; w < 4; w++) expect(wallShade(1, 0.4, w)).toBeCloseTo(wallShade(0, 0.4, (w + 1) % 4), 5);
  });
});

describe('wallsGeometry', () => {
  it('builds four walls that fill the room and face inward', () => {
    const g = wallsGeometry(room);
    g.computeBoundingBox();
    expect(g.boundingBox!.min.toArray()).toEqual([-2, 0, -2]);
    // 2.6 has no exact 32-bit float.
    expect(g.boundingBox!.max.x).toBe(2);
    expect(g.boundingBox!.max.y).toBeCloseTo(2.6);
    expect(g.boundingBox!.max.z).toBe(2);
    const { position, normal } = g.attributes;
    for (let i = 0; i < position.count; i++) {
      // Every normal points from its wall toward the middle of the room.
      const toward = -(position.getX(i) * normal.getX(i) + position.getZ(i) * normal.getZ(i));
      expect(toward).toBeCloseTo(2);
    }
    expect(g.attributes.color).toBeDefined();
    expect(g.attributes.uv).toBeDefined();
  });

  it('paints the certificate wall lighter than the others', () => {
    const { position, normal, color } = wallsGeometry(room).attributes;
    const mid = (left: boolean) => {
      for (let i = 0; i < position.count; i++) {
        const onLeft = normal.getX(i) > 0.5;
        if (onLeft === left && Math.abs(position.getY(i) - 1.3) < 0.01 && Math.abs(position.getX(i) + position.getZ(i)) > 1.9) return color.getX(i);
      }
      return NaN;
    };
    expect(mid(true)).toBeGreaterThan(mid(false) * 2);
  });

  it('winds its triangles to match its normals', () => {
    const g = wallsGeometry(room).toNonIndexed();
    const p = g.attributes.position;
    const n = g.attributes.normal;
    for (let i = 0; i < p.count; i += 3) {
      const ax = p.getX(i + 1) - p.getX(i), ay = p.getY(i + 1) - p.getY(i), az = p.getZ(i + 1) - p.getZ(i);
      const bx = p.getX(i + 2) - p.getX(i), by = p.getY(i + 2) - p.getY(i), bz = p.getZ(i + 2) - p.getZ(i);
      const facing = (ay * bz - az * by) * n.getX(i) + (az * bx - ax * bz) * n.getY(i) + (ax * by - ay * bx) * n.getZ(i);
      expect(facing).toBeGreaterThan(0);
    }
  });
});

describe('skirtingGeometry', () => {
  it('runs the skirting round the room at floor level', () => {
    const g = skirtingGeometry(room);
    g.computeBoundingBox();
    expect(g.boundingBox!.min.y).toBeCloseTo(0);
    expect(g.boundingBox!.max.y).toBeCloseTo(0.11);
    expect(g.boundingBox!.min.x).toBeCloseTo(-2);
    expect(g.boundingBox!.max.z).toBeCloseTo(2);
  });
});
