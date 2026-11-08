import { describe, expect, it } from 'vitest';
import { computeReadingPose, shelfSlots } from '../src/book/bookPose';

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

const TAN20 = Math.tan((20 * Math.PI) / 180);

describe('computeReadingPose', () => {
  it('fills 85% of the height on a landscape spread', () => {
    const p = computeReadingPose(1.6, 40, 0.2, 0.26);
    expect(p.singlePage).toBe(false);
    expect(p.distance).toBeCloseTo(0.26 / 0.85 / 2 / TAN20, 2);
  });
  it('is limited by the spread width on narrow landscape viewports', () => {
    const p = computeReadingPose(1.1, 40, 0.2, 0.26);
    expect(p.singlePage).toBe(false);
    expect(p.distance).toBeCloseTo(0.4 / 0.85 / 2 / (TAN20 * 1.1), 2);
  });
  it('shows one page on portrait, width-limited', () => {
    const p = computeReadingPose(0.46, 40, 0.2, 0.26);
    expect(p.singlePage).toBe(true);
    expect(p.distance).toBeCloseTo(0.2 / 0.85 / 2 / (TAN20 * 0.46), 2);
  });
  it('stays beyond the camera near plane', () => {
    expect(computeReadingPose(3, 40, 0.2, 0.26).distance).toBeGreaterThan(0.05);
  });
});
