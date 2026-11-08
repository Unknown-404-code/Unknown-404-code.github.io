import { describe, expect, it } from 'vitest';
import { acceptTurn, classifyPress, dragProgress, lastStep, releaseOutcome, singlePageView, stepAfter, stepForSpread, turnFor } from '../src/book/pageTurn';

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

describe('single-page reading', () => {
  it('steps left then right within a spread, then on to the next spread', () => {
    expect(singlePageView(0, 6)).toEqual({ spread: 6, side: 'left' });
    expect(singlePageView(1, 6)).toEqual({ spread: 6, side: 'right' });
    expect(singlePageView(2, 6)).toEqual({ spread: 7, side: 'left' });
  });
  it('moves one step and clamps at both ends', () => {
    expect(stepAfter(1, 1, 0, 5)).toBe(2);
    expect(stepAfter(1, -1, 0, 5)).toBe(0);
    expect(stepAfter(0, -1, 0, 5)).toBe(0);
    expect(stepAfter(5, 1, 0, 5)).toBe(5);
  });
  it('keeps the left face of the current spread when switching to single pages', () => {
    expect(stepForSpread(8, 6)).toBe(4);
    expect(singlePageView(stepForSpread(8, 6), 6)).toEqual({ spread: 8, side: 'left' });
  });
  it('has a last step on the right page of the last spread', () => {
    expect(lastStep(9, 6)).toBe(7);
    expect(singlePageView(lastStep(9, 6), 6)).toEqual({ spread: 9, side: 'right' });
  });
});
