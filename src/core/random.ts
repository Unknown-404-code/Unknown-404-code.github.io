/** Seeded randomness, so everything generated looks the same on every visit. Pure. */

/** Park–Miller generator: values in [0, 1). */
export function rng(seed: number): () => number {
  let state = Math.floor(Math.abs(seed)) % 2147483646 || 1;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

/** FNV-1a, as an unsigned 32-bit integer. */
export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
