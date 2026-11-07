import { describe, expect, it } from 'vitest';
import { chooseGrid, detectQuality } from '../src/config/quality';

const desktop = { dpr: 1, coarsePointer: false, minSide: 900, reducedMotion: false };

describe('detectQuality', () => {
  it('desktop is high', () => {
    const q = detectQuality(desktop);
    expect(q).toMatchObject({ tier: 'high', pixelRatio: 1, shadows: true, dustCount: 400, bloomStrength: 0.6 });
  });

  it('phone is low', () => {
    const q = detectQuality({ dpr: 3, coarsePointer: true, minSide: 375, reducedMotion: false });
    expect(q).toMatchObject({ tier: 'low', pixelRatio: 1.5, shadows: false, dustCount: 150, bloomStrength: 0.45 });
  });

  it('low memory forces low', () => {
    expect(detectQuality({ ...desktop, deviceMemory: 2 }).tier).toBe('low');
  });

  it('reduced motion disables parallax', () => {
    const q = detectQuality({ ...desktop, reducedMotion: true });
    expect(q.reducedMotion).toBe(true);
    expect(q.parallax).toBe(false);
  });

  it('high caps pixelRatio at 2', () => {
    expect(detectQuality({ dpr: 3, coarsePointer: false, minSide: 1000, reducedMotion: false }).pixelRatio).toBe(2);
  });

  it('touch-only phones get no parallax', () => {
    expect(detectQuality({ dpr: 3, coarsePointer: true, minSide: 375, reducedMotion: false }).parallax).toBe(false);
  });
});

describe('chooseGrid', () => {
  it('wide viewport → 64×22', () => {
    expect(chooseGrid(1440, 900, 1.21)).toEqual({ cols: 64, rows: 22 });
  });

  it('narrow → 40×18', () => {
    expect(chooseGrid(375, 812, 1.21)).toEqual({ cols: 40, rows: 18 });
  });

  it('short landscape phone → 40×18', () => {
    expect(chooseGrid(812, 375, 1.21)).toEqual({ cols: 40, rows: 18 });
  });
});
