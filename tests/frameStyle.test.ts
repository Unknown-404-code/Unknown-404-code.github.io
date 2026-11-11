import { describe, expect, it } from 'vitest';
import { frameStyle, MAX_TILT, MOULDINGS, WIDTHS } from '../src/world/frameStyle';

describe('frameStyle', () => {
  it('is the same on every call', () => {
    expect(frameStyle(3)).toEqual(frameStyle(3));
  });

  it('never gives neighbours the same moulding, and uses every moulding', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 12; i++) {
      expect(frameStyle(i).moulding).not.toBe(frameStyle(i + 1).moulding);
      seen.add(frameStyle(i).moulding);
    }
    expect(seen.size).toBe(MOULDINGS.length);
  });

  it('keeps width, wear, tilt and dust in range', () => {
    for (let i = 0; i < 20; i++) {
      const s = frameStyle(i);
      const [narrow, wide] = WIDTHS[s.moulding];
      expect(s.width).toBeGreaterThanOrEqual(narrow);
      expect(s.width).toBeLessThanOrEqual(wide);
      expect(s.wear).toBeGreaterThanOrEqual(0.25);
      expect(s.wear).toBeLessThanOrEqual(0.9);
      expect(Math.abs(s.tilt)).toBeLessThanOrEqual(MAX_TILT);
      expect(s.dust).toBeGreaterThanOrEqual(0.3);
      expect(s.dust).toBeLessThanOrEqual(1);
    }
  });

  it('always mounts a certificate in brass', () => {
    for (let i = 0; i < 10; i++) expect(frameStyle(i, { moulding: 'brass' }).mount).toBeGreaterThan(0);
  });

  it('lets anything be set by hand', () => {
    const s = frameStyle(0, { moulding: 'oak', mount: 0, wear: 0.1, tilt: 0 });
    expect(s).toMatchObject({ moulding: 'oak', mount: 0, wear: 0.1, tilt: 0 });
    const [narrow, wide] = WIDTHS.oak;
    expect(s.width).toBeGreaterThanOrEqual(narrow);
    expect(s.width).toBeLessThanOrEqual(wide);
  });
});
