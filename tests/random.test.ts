import { describe, expect, it } from 'vitest';
import { hashString, rng } from '../src/core/random';

describe('rng', () => {
  it('repeats for the same seed', () => {
    const a = rng(7);
    const b = rng(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
  it('stays in [0, 1)', () => {
    const r = rng(123);
    for (let i = 0; i < 1000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
  it('accepts zero and negative seeds', () => {
    expect(rng(0)()).toBeGreaterThanOrEqual(0);
    expect(rng(-5)()).toBe(rng(5)());
  });
  it('gives different seeds different sequences', () => {
    expect(rng(1)()).not.toBe(rng(2)());
  });
});

describe('hashString', () => {
  it('hashes strings to stable unsigned ints', () => {
    expect(hashString('lantern')).toBe(hashString('lantern'));
    expect(hashString('lantern')).not.toBe(hashString('orchard'));
    expect(hashString('')).toBeGreaterThanOrEqual(0);
    expect(Number.isInteger(hashString('lantern'))).toBe(true);
  });
});
