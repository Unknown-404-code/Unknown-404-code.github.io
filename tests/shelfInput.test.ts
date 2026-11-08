import { describe, expect, it } from 'vitest';
import { shouldHandleKey } from '../src/shelf/shelfInput';

describe('shouldHandleKey', () => {
  it('leaves Esc and arrows to the credits dialog while it is open', () => {
    expect(shouldHandleKey('Escape', true)).toBe(false);
    expect(shouldHandleKey('ArrowRight', true)).toBe(false);
    expect(shouldHandleKey('Enter', true)).toBe(false);
  });
  it('handles shelf keys otherwise', () => {
    for (const k of ['Escape', 'ArrowLeft', 'ArrowRight', 'Enter']) expect(shouldHandleKey(k, false)).toBe(true);
  });
  it('ignores unrelated keys', () => {
    expect(shouldHandleKey('a', false)).toBe(false);
  });
});
