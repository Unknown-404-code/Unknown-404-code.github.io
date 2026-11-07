import { describe, expect, it } from 'vitest';
import { barrel, uvToCell, SCREEN_PAD } from '../src/screen/screenMapping';

describe('barrel', () => {
  it('keeps center fixed', () => {
    expect(barrel(0.5, 0.5, 0.06)).toEqual([0.5, 0.5]);
  });

  it('pushes corners outward', () => {
    const [u, v] = barrel(0.9, 0.9, 0.06);
    expect(u).toBeGreaterThan(0.9);
    expect(v).toBeGreaterThan(0.9);
  });

  it('is identity at k = 0', () => {
    expect(barrel(0.2, 0.7, 0)).toEqual([0.2, 0.7]);
  });
});

describe('uvToCell', () => {
  it('center maps to middle cell', () => {
    const cell = uvToCell(0.5, 0.5, 64, 22)!;
    expect(Math.abs(cell.col - 32)).toBeLessThanOrEqual(1);
    expect(Math.abs(cell.row - 11)).toBeLessThanOrEqual(1);
  });

  it('top-left inner corner maps to 0,0', () => {
    const e = 0.001;
    expect(uvToCell(SCREEN_PAD + e, 1 - SCREEN_PAD - e, 64, 22, 0)).toEqual({ col: 0, row: 0 });
  });

  it('bottom-right inner corner maps to last cell', () => {
    const e = 0.001;
    expect(uvToCell(1 - SCREEN_PAD - e, SCREEN_PAD + e, 64, 22, 0)).toEqual({ col: 63, row: 21 });
  });

  it('outside tube returns null', () => {
    expect(uvToCell(0.999, 0.999, 64, 22, 0.06)).toBeNull();
  });

  it('padding returns null', () => {
    expect(uvToCell(0.01, 0.5, 64, 22, 0)).toBeNull();
  });
});
