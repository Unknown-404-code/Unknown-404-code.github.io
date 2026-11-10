import { describe, expect, it } from 'vitest';
import { marblingBlobs } from '../src/book/marbling';

describe('marblingBlobs', () => {
  it('plans the same blobs for the same seed, inside the sheet', () => {
    const blobs = marblingBlobs(200, 9);
    expect(blobs).toEqual(marblingBlobs(200, 9));
    expect(blobs).toHaveLength(200);
    for (const b of blobs) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x).toBeLessThanOrEqual(1);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeLessThanOrEqual(1);
      expect(b.r).toBeGreaterThan(0);
      expect(b.r).toBeLessThan(0.2);
    }
    expect(new Set(blobs.map((b) => b.color)).size).toBe(4);
  });

  it('lays big blobs first so small ones sit on top', () => {
    const blobs = marblingBlobs(100, 3);
    expect(blobs[0].r).toBeGreaterThan(blobs[99].r * 4);
  });

  it('changes with the seed', () => {
    expect(marblingBlobs(50, 1)).not.toEqual(marblingBlobs(50, 2));
  });
});
