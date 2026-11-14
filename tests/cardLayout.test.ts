import { describe, expect, it } from 'vitest';
import { cardRows, fitText, HEAD, rowAt } from '../src/contact/cardLayout';

describe('contact card layout', () => {
  it.each([1, 4, 9])('keeps %i rows in order, apart and on the card', (count) => {
    const rows = cardRows(count);
    expect(rows).toHaveLength(count);
    rows.forEach((r, i) => {
      expect(r.top).toBeGreaterThanOrEqual(i ? rows[i - 1].bottom - 1e-9 : HEAD);
      expect(r.baseline).toBeGreaterThan(r.top);
      expect(r.baseline).toBeLessThan(r.bottom);
      expect(r.bottom).toBeLessThanOrEqual(1);
    });
  });

  it('finds the row under a point', () => {
    cardRows(4).forEach((r, i) => expect(rowAt((r.top + r.bottom) / 2, 4)).toBe(i));
    expect(rowAt(0.01, 4)).toBe(-1);
    expect(rowAt(0.99, 4)).toBe(-1);
    expect(rowAt(0.5, 0)).toBe(-1);
  });

  it('shrinks a line that is too wide and leaves one that fits', () => {
    const widthAt = (size: number) => size * 10;
    expect(fitText(widthAt, 100, 20)).toBe(10);
    expect(fitText(widthAt, 300, 20)).toBe(20);
  });
});
