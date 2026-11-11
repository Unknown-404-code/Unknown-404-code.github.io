import { describe, expect, it } from 'vitest';
import { hangFrames } from '../src/wall/wallLayout';

const SIZES = [
  { width: 0.45, height: 0.36 },
  { width: 0.28, height: 0.37 },
  { width: 0.4, height: 0.33 },
  { width: 0.3, height: 0.25 },
  { width: 0.45, height: 0.36 },
];

describe('hangFrames', () => {
  it('keeps every frame inside the bounds and centres the group', () => {
    const { places, width, height } = hangFrames(SIZES);
    let [left, right, bottom, top] = [Infinity, -Infinity, Infinity, -Infinity];
    places.forEach((p, i) => {
      left = Math.min(left, p.u - SIZES[i].width / 2);
      right = Math.max(right, p.u + SIZES[i].width / 2);
      bottom = Math.min(bottom, p.y - SIZES[i].height / 2);
      top = Math.max(top, p.y + SIZES[i].height / 2);
    });
    expect(left).toBeCloseTo(-width / 2, 9);
    expect(right).toBeCloseTo(width / 2, 9);
    expect(top).toBeCloseTo(height / 2, 9);
    expect(bottom).toBeGreaterThanOrEqual(-height / 2 - 1e-9);
  });

  it('never lets two frames touch', () => {
    const { places } = hangFrames(SIZES);
    for (let i = 0; i < SIZES.length; i++)
      for (let j = i + 1; j < SIZES.length; j++) {
        const apartU = Math.abs(places[i].u - places[j].u) - (SIZES[i].width + SIZES[j].width) / 2;
        const apartY = Math.abs(places[i].y - places[j].y) - (SIZES[i].height + SIZES[j].height) / 2;
        expect(Math.max(apartU, apartY)).toBeGreaterThan(0.09);
      }
  });

  it('reads left to right, then down', () => {
    const { places } = hangFrames(SIZES);
    expect(places[0].u).toBeLessThan(places[1].u);
    expect(places[1].u).toBeLessThan(places[2].u);
    expect(places[3].y).toBeLessThan(places[0].y);
  });

  it('hangs nothing without complaint', () => {
    expect(hangFrames([])).toEqual({ places: [], width: 0, height: 0 });
  });
});
