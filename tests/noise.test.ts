import { describe, expect, it } from 'vitest';
import { heightToNormal, tilingNoise } from '../src/core/noise';

describe('tilingNoise', () => {
  it('is deterministic and in range', () => {
    const a = tilingNoise(64, 4, 3, 5);
    expect(a).toEqual(tilingNoise(64, 4, 3, 5));
    expect(a).toHaveLength(64 * 64);
    expect(Math.min(...a)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...a)).toBeLessThanOrEqual(1);
  });
  it('changes with the seed and is not flat', () => {
    const a = tilingNoise(32, 4, 2, 1);
    expect(a).not.toEqual(tilingNoise(32, 4, 2, 2));
    expect(Math.max(...a) - Math.min(...a)).toBeGreaterThan(0.2);
  });
  it('tiles: the wrap step is no bigger than the largest interior step', () => {
    const n = 64;
    const h = tilingNoise(n, 4, 3, 9);
    let interior = 0;
    let wrap = 0;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n - 1; x++) {
        interior = Math.max(interior, Math.abs(h[y * n + x] - h[y * n + x + 1]), Math.abs(h[x * n + y] - h[(x + 1) * n + y]));
      }
      wrap = Math.max(wrap, Math.abs(h[y * n] - h[y * n + n - 1]), Math.abs(h[y] - h[(n - 1) * n + y]));
    }
    expect(wrap).toBeLessThanOrEqual(interior * 1.01);
  });
});

describe('heightToNormal', () => {
  it('turns a flat field into a flat normal', () => {
    const n = heightToNormal(new Float32Array(16 * 16).fill(0.5), 16, 2);
    expect(n).toHaveLength(16 * 16 * 4);
    expect([n[0], n[1], n[2], n[3]]).toEqual([128, 128, 255, 255]);
  });
  it('tilts the normal against a slope in x', () => {
    const size = 16;
    const h = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = x / size;
    const n = heightToNormal(h, size, 4);
    for (let y = 0; y < size; y++) {
      for (let x = 1; x < size - 1; x++) {
        expect(n[(y * size + x) * 4]).toBeLessThan(128);
        expect(n[(y * size + x) * 4 + 1]).toBe(128);
      }
    }
  });
});
