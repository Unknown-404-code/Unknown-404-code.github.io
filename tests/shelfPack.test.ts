import { describe, expect, it } from 'vitest';
import { packBytes, unpackBytes } from '../src/world/shelfPack';

describe('shelfPack', () => {
  it('round-trips bytes', () => {
    const b = Uint8Array.from({ length: 1000 }, (_, i) => i % 251);
    expect(unpackBytes(packBytes(b))).toEqual(b);
  });
  it('hides the glTF magic behind its own header', () => {
    const p = packBytes(new TextEncoder().encode('glTF....rest'));
    expect(new TextDecoder().decode(p.subarray(0, 4))).toBe('SHLF');
    expect(new TextDecoder().decode(p.subarray(4, 8))).not.toBe('glTF');
  });
  it('rejects a file without the header', () => {
    expect(() => unpackBytes(new Uint8Array(16))).toThrow();
  });
});
