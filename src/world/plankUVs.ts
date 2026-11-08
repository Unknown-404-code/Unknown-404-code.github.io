/**
 * UVs for a box cut from a long plank: u runs along the grain and v across it, in plank lengths and
 * widths, so a repeating strip of wood texture keeps its real scale on any face. Pure.
 */
export function plankUVs(
  pos: ArrayLike<number>,
  normal: ArrayLike<number>,
  grainAxis: 0 | 1 | 2,
  plankLength: number,
  plankWidth: number,
): Float32Array {
  const count = pos.length / 3;
  const uv = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const n = [0, 1, 2].reduce((best, a) => (Math.abs(normal[i * 3 + a]) > Math.abs(normal[i * 3 + best]) ? a : best), 0);
    // A face looking along the grain is end grain: it has no grain axis of its own.
    const [along, across] = n === grainAxis
      ? [0, 1, 2].filter((a) => a !== n)
      : [grainAxis, [0, 1, 2].find((a) => a !== n && a !== grainAxis)!];
    uv[i * 2] = pos[i * 3 + along] / plankLength;
    uv[i * 2 + 1] = pos[i * 3 + across] / plankWidth;
  }
  return uv;
}
