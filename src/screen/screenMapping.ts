/**
 * Shared geometry of the CRT screen image. The shader samples the terminal canvas at
 * barrel(uv), so a pointer hit at mesh uv shows canvas pixel barrel(uv): the same function
 * maps clicks to terminal cells.
 */

/** Barrel distortion strength. Subtle: the glass mesh is already physically curved. */
export const CURVATURE = 0.06;
/** Fraction of the canvas left blank on each side around the text grid. */
export const SCREEN_PAD = 0.04;

export function barrel(u: number, v: number, k: number): [number, number] {
  const x = u * 2 - 1;
  const y = v * 2 - 1;
  const f = 1 + k * (x * x + y * y);
  return [(x * f) * 0.5 + 0.5, (y * f) * 0.5 + 0.5];
}

/** Mesh uv (v = 1 at the top) → terminal cell, or null outside the tube or in the padding. */
export function uvToCell(
  u: number,
  v: number,
  cols: number,
  rows: number,
  k = CURVATURE,
  pad = SCREEN_PAD,
): { col: number; row: number } | null {
  const [tu, tv] = barrel(u, v, k);
  if (tu < 0 || tu > 1 || tv < 0 || tv > 1) return null;
  const x = (tu - pad) / (1 - 2 * pad);
  const y = (1 - tv - pad) / (1 - 2 * pad);
  if (x < 0 || x >= 1 || y < 0 || y >= 1) return null;
  return { col: Math.floor(x * cols), row: Math.floor(y * rows) };
}
