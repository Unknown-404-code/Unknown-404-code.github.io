import { describe, expect, it } from 'vitest';
import { INK, PAPER, PHOTO_BORDER_COLOR, STOCKS } from '../src/book/stocks';
import { contrastRatio } from '../src/core/color';

describe('paper stocks', () => {
  it('keeps ink readable on every stock, the page and the photo border', () => {
    for (const paper of [...STOCKS.map((s) => s.paper), PAPER, PHOTO_BORDER_COLOR]) expect(contrastRatio(INK, paper)).toBeGreaterThanOrEqual(7);
  });

  it('offers five different stocks', () => expect(new Set(STOCKS.map((s) => s.paper)).size).toBe(5));
});
