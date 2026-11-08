import { describe, expect, it } from 'vitest';
import { acceptTurn, classifyPress, dragProgress, releaseOutcome, turnFor } from '../src/book/pageTurn';

describe('pageTurn', () => {
  it('treats the outer 18% of a page as its corner zone', () => {
    expect(classifyPress(0.19, 0.2)).toBe('corner');
    expect(classifyPress(-0.19, 0.2)).toBe('corner');
    expect(classifyPress(0.1, 0.2)).toBe('side');
    expect(classifyPress(-0.1, 0.2)).toBe('side');
  });
  it('calls anything beyond the page off the book', () => {
    expect(classifyPress(0.25, 0.2)).toBe('off');
    expect(classifyPress(-0.25, 0.2)).toBe('off');
  });
  it('maps pointer position to progress and clamps', () => {
    expect(dragProgress(0.2, 0.2)).toBe(0);
    expect(dragProgress(0, 0.2)).toBeCloseTo(0.5);
    expect(dragProgress(-0.2, 0.2)).toBe(1);
    expect(dragProgress(-0.5, 0.2)).toBe(1);
    expect(dragProgress(0.5, 0.2)).toBe(0);
  });
  it('finishes past halfway and falls back before it', () => {
    expect(releaseOutcome(0.6, 0)).toBe('finish');
    expect(releaseOutcome(0.4, 0)).toBe('fallback');
  });
  it('lets a flick override position', () => {
    expect(releaseOutcome(0.2, 1.5)).toBe('finish');
    expect(releaseOutcome(0.8, -1.5)).toBe('fallback');
  });
  it('turns forward on the right and back on the left', () => {
    expect(turnFor(0.1, 7, 6, 9)).toBe(1);
    expect(turnFor(-0.1, 7, 6, 9)).toBe(-1);
  });
  it('stops at both ends', () => {
    expect(turnFor(-0.1, 6, 6, 9)).toBe(0);
    expect(turnFor(0.1, 9, 6, 9)).toBe(0);
  });
  it('drops a turn request while busy instead of queueing it', () => {
    expect(acceptTurn(true, 1)).toBe(false);
    expect(acceptTurn(false, 1)).toBe(true);
    expect(acceptTurn(false, 0)).toBe(false);
  });
});
