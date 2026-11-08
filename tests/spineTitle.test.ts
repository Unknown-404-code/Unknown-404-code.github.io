import { describe, expect, it } from 'vitest';
import { spineFontPx } from '../src/book/spineTitle';

const widthOf = (r: { px: number; text: string }) => r.px * 0.62 * r.text.length;

describe('spineFontPx', () => {
  it('gives short titles a large size', () => {
    expect(spineFontPx('Atlas', 1024, 220).px).toBeGreaterThan(100);
  });
  it('shrinks a long title until it fits', () => {
    expect(widthOf(spineFontPx('A Very Long Project Title That Goes On', 1024, 220))).toBeLessThanOrEqual(1024);
  });
  it('ellipsises an absurd title at the minimum size', () => {
    const r = spineFontPx('x'.repeat(500), 1024, 220);
    expect(r.text.endsWith('…')).toBe(true);
    expect(widthOf(r)).toBeLessThanOrEqual(1024);
  });
  it('never overflows the spine width', () => {
    expect(spineFontPx('I', 1024, 220).px).toBeLessThanOrEqual(220);
  });
});
