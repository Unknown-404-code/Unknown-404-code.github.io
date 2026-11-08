import { describe, expect, it } from 'vitest';
import { plankUVs } from '../src/world/plankUVs';

/** Four corners of one axis-aligned face; `axis` is the normal's axis. */
function face(axis: 0 | 1 | 2, a: [number, number], b: [number, number], at: number) {
  const [i, j] = [0, 1, 2].filter((n) => n !== axis);
  const corners = [
    [a[0], b[0]],
    [a[1], b[0]],
    [a[0], b[1]],
    [a[1], b[1]],
  ];
  const pos = new Float32Array(12);
  const normal = new Float32Array(12);
  corners.forEach(([u, v], k) => {
    pos[k * 3 + axis] = at;
    pos[k * 3 + i] = u;
    pos[k * 3 + j] = v;
    normal[k * 3 + axis] = 1;
  });
  return { pos, normal };
}

const span = (uv: Float32Array, c: 0 | 1) => {
  const values = Array.from(uv).filter((_, i) => i % 2 === c);
  return Math.max(...values) - Math.min(...values);
};

describe('plankUVs', () => {
  it('runs one plank along the desk top width and three across its depth', () => {
    const { pos, normal } = face(1, [-0.7, 0.7], [-0.35, 0.35], 0.75);
    const uv = plankUVs(pos, normal, 0, 1.4, 0.7 / 3);
    expect(span(uv, 0)).toBeCloseTo(1);
    expect(span(uv, 1)).toBeCloseTo(3);
  });

  it('runs the grain up a leg', () => {
    // Leg side: normal along Z, x across, y up.
    const { pos, normal } = face(2, [-0.025, 0.025], [0, 0.71], 0.025);
    const uv = plankUVs(pos, normal, 1, 1.4, 0.7 / 3);
    expect(span(uv, 0)).toBeCloseTo(0.71 / 1.4, 2);
    expect(span(uv, 1)).toBeCloseTo(0.05 / (0.7 / 3), 2);
  });

  it('gives end-grain faces finite UVs', () => {
    const { pos, normal } = face(0, [0, 0.04], [-0.35, 0.35], 0.7);
    const uv = plankUVs(pos, normal, 0, 1.4, 0.7 / 3);
    expect(Array.from(uv).every(Number.isFinite)).toBe(true);
    expect(span(uv, 1)).toBeGreaterThan(0);
  });
});
