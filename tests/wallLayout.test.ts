import { describe, expect, it } from 'vitest';
import { framesPerRow, groupCentre, hangFrames, panLimit } from '../src/wall/wallLayout';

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

describe('framesPerRow', () => {
  it('keeps the usual width for a few frames', () => {
    expect(framesPerRow(6, 3)).toBe(3);
    expect(framesPerRow(4, 2)).toBe(2);
  });
  it('adds columns instead of a fourth row', () => {
    expect(framesPerRow(9, 3)).toBe(3);
    expect(framesPerRow(10, 3)).toBe(4);
    expect(framesPerRow(21, 3)).toBe(7);
    expect(framesPerRow(12, 2)).toBe(4);
  });
});

describe('groupCentre', () => {
  it('stays where it was while the group fits beside it', () => {
    expect(groupCentre(1.4, -0.9, 1.75)).toBe(-0.9);
  });
  it('slides along so a wide group stays on the wall', () => {
    expect(groupCentre(3, -0.9, 1.75)).toBeCloseTo(-0.25);
  });
  it('centres a group wider than the wall', () => {
    expect(groupCentre(4, -0.9, 1.75)).toBe(0);
  });
});

describe('panLimit', () => {
  it('needs no pan when the view holds the whole group', () => {
    expect(panLimit(1.4, 1)).toBe(0);
  });
  it('lets the view reach both ends of a wider group', () => {
    expect(panLimit(3, 1)).toBeCloseTo(0.5);
  });
});
