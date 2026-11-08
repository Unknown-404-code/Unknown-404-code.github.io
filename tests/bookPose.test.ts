import { describe, expect, it } from 'vitest';
import { shelfSlots } from '../src/book/bookPose';

describe('shelfSlots', () => {
  it('fits inside the free shelf width, in order, without overlap', () => {
    const s = shelfSlots([0.06, 0.05, 0.07, 0.06, 0.055], 1.24, 1.706);
    s.forEach((slot, i) => {
      if (i) expect(Math.abs(slot.x - s[i - 1].x)).toBeGreaterThanOrEqual((slot.thickness + s[i - 1].thickness) / 2);
    });
    const edges = s.flatMap((b) => [b.x - b.thickness / 2, b.x + b.thickness / 2]);
    expect(Math.min(...edges)).toBeGreaterThanOrEqual(1.24);
    expect(Math.max(...edges)).toBeLessThanOrEqual(1.706);
  });
  it('slims more books than fit uniformly to stay inside', () => {
    const s = shelfSlots(Array(14).fill(0.07), 1.24, 1.706);
    const edges = s.flatMap((b) => [b.x - b.thickness / 2, b.x + b.thickness / 2]);
    expect(Math.min(...edges)).toBeGreaterThanOrEqual(1.24 - 1e-9);
    expect(Math.max(...edges)).toBeLessThanOrEqual(1.706 + 1e-9);
    expect(s[0].thickness).toBeLessThan(0.07);
  });
  it('gives no slots for no books', () => {
    expect(shelfSlots([], 1.24, 1.706)).toEqual([]);
  });
});
