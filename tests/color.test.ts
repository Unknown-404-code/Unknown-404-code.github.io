import { describe, expect, it } from 'vitest';
import { colorDistance, contrastRatio, mixHex, parseHex } from '../src/core/color';

describe('color', () => {
  it('parses six-digit hex', () => expect(parseHex('#6b1f1f')).toEqual([107, 31, 31]));
  it('black on white is 21:1', () => expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0));
  it('contrast does not depend on order', () => expect(contrastRatio('#2a231a', '#dccb9f')).toBeCloseTo(contrastRatio('#dccb9f', '#2a231a')));
  it('distance is zero for equal colours', () => expect(colorDistance('#6b1f1f', '#6b1f1f')).toBe(0));
  it('distance between black and white is the cube diagonal', () => expect(colorDistance('#000000', '#ffffff')).toBeCloseTo(441.67, 1));
  it('mixes halfway', () => expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080'));
  it('mixing clamps to its ends', () => {
    expect(mixHex('#102030', '#ffffff', 0)).toBe('#102030');
    expect(mixHex('#102030', '#ffffff', 1)).toBe('#ffffff');
  });
});
