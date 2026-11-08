import { describe, expect, it } from 'vitest';
import { keepMask } from '../scripts/shelfIslands';

const island = (tris: number, minX: number, maxX: number, centerY: number) => ({ tris, minX, maxX, centerY });

describe('keepMask', () => {
  it('keeps the frame and trim wherever they are', () => {
    expect(keepMask([island(748, -0.49, 0.49, 1.1), island(528, -0.4, 0.4, 2.0)])).toEqual([true, true]);
  });
  it('keeps the project shelf board', () => {
    expect(keepMask([island(10, -0.406, 0.407, 1.17)])).toEqual([true]);
  });
  it('removes books on the project shelf only', () => {
    expect(
      keepMask([island(68, 0, 0.04, 1.31), island(6, 0, 0.03, 1.31), island(68, 0, 0.04, 1.63), island(68, 0, 0.04, 0.98)]),
    ).toEqual([false, false, true, true]);
  });
  it('keeps loose papers on the lowest shelf', () => {
    expect(keepMask([island(32, 0, 0.3, 0.24)])).toEqual([true]);
  });
});
