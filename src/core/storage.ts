/** localStorage access that never throws (private mode, blocked site data, previews). */

function defaultStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export function safeGet(key: string, fallback: string | null = null, storage?: Storage): string | null {
  try {
    const value = (storage ?? defaultStorage())?.getItem(key);
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

export function safeSet(key: string, value: string, storage?: Storage): boolean {
  try {
    const s = storage ?? defaultStorage();
    if (!s) return false;
    s.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
