import { describe, expect, it } from 'vitest';
import { planarUVs } from '../src/world/screenUV';

// Four corners of a quad lying in the YZ plane (x is depth), y ∈ [-2, 2], z ∈ [10, 14].
const quad = [0, -2, 10, 0, 2, 10, 0, -2, 14, 0, 2, 14];

describe('planarUVs', () => {
  it('maps min/max to 0/1', () => {
    const uv = planarUVs(quad, 1, 2, false, false);
    expect(Array.from(uv)).toEqual([0, 0, 1, 0, 0, 1, 1, 1]);
  });

  it('flipU reverses u', () => {
    const uv = planarUVs(quad, 1, 2, true, false);
    expect(Array.from(uv)).toEqual([1, 0, 0, 0, 1, 1, 0, 1]);
  });

  it('flipV reverses v', () => {
    const uv = planarUVs(quad, 1, 2, false, true);
    expect(Array.from(uv)).toEqual([0, 1, 1, 1, 0, 0, 1, 0]);
  });

  it('degenerate axis returns 0.5', () => {
    const uv = planarUVs(quad, 0, 1, false, false); // x is constant
    expect(uv[0]).toBe(0.5);
    expect(uv.every((n) => Number.isFinite(n))).toBe(true);
  });
});

describe('flatPositions', () => {
  it('reads interleaved attributes through getX/getY/getZ', async () => {
    const { flatPositions } = await import('../src/world/screenUV');
    // stride 6: x y z nx ny nz
    const data = [1, 2, 3, 9, 9, 9, 4, 5, 6, 9, 9, 9];
    const attr = {
      count: 2,
      getX: (i: number) => data[i * 6],
      getY: (i: number) => data[i * 6 + 1],
      getZ: (i: number) => data[i * 6 + 2],
    };
    expect(Array.from(flatPositions(attr))).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
