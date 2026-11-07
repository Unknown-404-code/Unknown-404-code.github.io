import { describe, expect, it } from 'vitest';
import { safeGet, safeSet } from '../src/core/storage';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, String(v)),
  };
}

function throwingStorage(): Storage {
  const boom = () => {
    throw new DOMException('denied', 'SecurityError');
  };
  return { length: 0, clear: boom, getItem: boom, key: boom, removeItem: boom, setItem: boom };
}

describe('storage', () => {
  it('returns stored value', () => {
    const s = memoryStorage();
    s.setItem('k', 'v');
    expect(safeGet('k', null, s)).toBe('v');
  });

  it('returns fallback when key missing', () => {
    expect(safeGet('missing', 'fb', memoryStorage())).toBe('fb');
  });

  it('returns fallback when storage throws', () => {
    expect(safeGet('k', 'fb', throwingStorage())).toBe('fb');
  });

  it('safeSet returns false when storage throws', () => {
    expect(safeSet('k', 'v', throwingStorage())).toBe(false);
  });

  it('safeSet writes and returns true', () => {
    const s = memoryStorage();
    expect(safeSet('k', 'v', s)).toBe(true);
    expect(s.getItem('k')).toBe('v');
  });
});
