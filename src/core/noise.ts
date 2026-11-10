/** Height fields for generated textures. Pure. */
import { rng } from './random';

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * Value noise that tiles on both axes: `n × n` values in 0..1. `cells` is the lattice size of the
 * first octave; each further octave doubles it at half the strength.
 */
export function tilingNoise(n: number, cells: number, octaves: number, seed: number): Float32Array {
  const out = new Float32Array(n * n);
  const random = rng(seed);
  let amplitude = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const size = cells << o;
    const lattice = new Float32Array(size * size);
    for (let i = 0; i < lattice.length; i++) lattice[i] = random();
    for (let y = 0; y < n; y++) {
      const fy = (y / n) * size;
      const y0 = Math.floor(fy);
      const ty = smooth(fy - y0);
      const y1 = (y0 + 1) % size;
      for (let x = 0; x < n; x++) {
        const fx = (x / n) * size;
        const x0 = Math.floor(fx);
        const tx = smooth(fx - x0);
        const x1 = (x0 + 1) % size;
        const top = lattice[y0 * size + x0] + (lattice[y0 * size + x1] - lattice[y0 * size + x0]) * tx;
        const bottom = lattice[y1 * size + x0] + (lattice[y1 * size + x1] - lattice[y1 * size + x0]) * tx;
        out[y * n + x] += (top + (bottom - top) * ty) * amplitude;
      }
    }
    total += amplitude;
    amplitude /= 2;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

/**
 * A tangent-space normal map, as RGBA bytes, from a height field that wraps at its edges.
 * Row 0 is v = 0, so upload it unflipped.
 */
export function heightToNormal(height: Float32Array, n: number, strength: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) {
    const up = ((y + 1) % n) * n;
    const down = ((y + n - 1) % n) * n;
    for (let x = 0; x < n; x++) {
      const dx = (height[y * n + ((x + 1) % n)] - height[y * n + ((x + n - 1) % n)]) * strength;
      const dy = (height[up + x] - height[down + x]) * strength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const i = (y * n + x) * 4;
      out[i] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  }
  return out;
}
