/**
 * Planar UVs for the CRT glass: projects each vertex onto two position axes and normalises
 * them to 0..1 over the vertex bounds. Replaces the model's UVs, which were authored for the
 * baked code texture (rotated and tiled), so the terminal canvas maps 1:1 onto the glass.
 */
export function planarUVs(
  positions: ArrayLike<number>,
  uAxis: 0 | 1 | 2,
  vAxis: 0 | 1 | 2,
  flipU: boolean,
  flipV: boolean,
): Float32Array {
  const count = Math.floor(positions.length / 3);
  let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
  for (let i = 0; i < count; i++) {
    const u = positions[i * 3 + uAxis];
    const v = positions[i * 3 + vAxis];
    if (u < uMin) uMin = u;
    if (u > uMax) uMax = u;
    if (v < vMin) vMin = v;
    if (v > vMax) vMax = v;
  }
  const norm = (x: number, min: number, max: number, flip: boolean) => {
    if (max - min < 1e-9) return 0.5;
    const t = (x - min) / (max - min);
    return flip ? 1 - t : t;
  };
  const out = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    out[i * 2] = norm(positions[i * 3 + uAxis], uMin, uMax, flipU);
    out[i * 2 + 1] = norm(positions[i * 3 + vAxis], vMin, vMax, flipV);
  }
  return out;
}

/** Copies an attribute's xyz into a tightly packed array (handles interleaved glTF buffers). */
export function flatPositions(attr: {
  count: number;
  getX(i: number): number;
  getY(i: number): number;
  getZ(i: number): number;
}): Float32Array {
  const out = new Float32Array(attr.count * 3);
  for (let i = 0; i < attr.count; i++) {
    out[i * 3] = attr.getX(i);
    out[i * 3 + 1] = attr.getY(i);
    out[i * 3 + 2] = attr.getZ(i);
  }
  return out;
}
