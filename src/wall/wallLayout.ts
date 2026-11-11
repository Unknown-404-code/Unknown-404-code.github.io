/** Where each frame hangs on the wall. Pure. */

export interface Size {
  width: number;
  height: number;
}

export interface Hanging {
  /** Centre of each frame, in metres from the centre of the group: `u` to the viewer's right, `y` up. */
  places: { u: number; y: number }[];
  width: number;
  height: number;
}

/** Rows read left to right from the top; each row is centred, and a frame sits mid-height in its row. */
export function hangFrames(sizes: Size[], perRow = 3, gap = 0.1): Hanging {
  const rows: Size[][] = [];
  for (let i = 0; i < sizes.length; i += perRow) rows.push(sizes.slice(i, i + perRow));
  const rowWidth = (row: Size[]) => row.reduce((sum, s) => sum + s.width, 0) + gap * (row.length - 1);
  const rowHeight = (row: Size[]) => Math.max(...row.map((s) => s.height));
  const width = Math.max(0, ...rows.map(rowWidth));
  const height = rows.reduce((sum, row) => sum + rowHeight(row), 0) + gap * Math.max(0, rows.length - 1);

  const places: Hanging['places'] = [];
  let top = height / 2;
  for (const row of rows) {
    const tall = rowHeight(row);
    let left = -rowWidth(row) / 2;
    for (const s of row) {
      places.push({ u: left + s.width / 2, y: top - tall / 2 });
      left += s.width + gap;
    }
    top -= tall + gap;
  }
  return { places, width, height };
}

/** Most rows the wall shows; past that, frames go in more columns. */
export const MAX_ROWS = 3;

/** Frames per row: at least `least`, and wide enough that no more than MAX_ROWS rows are needed. */
export function framesPerRow(count: number, least: number): number {
  return Math.max(least, Math.ceil(count / MAX_ROWS));
}

/** Where along the wall the group's middle goes: `preferred`, slid along so it stays inside ±`half`. */
export function groupCentre(width: number, preferred: number, half: number): number {
  if (width >= half * 2) return 0;
  return Math.min(Math.max(preferred, -half + width / 2), half - width / 2);
}

/** How far the view may slide either way so it can reach both ends of a group wider than itself. */
export function panLimit(groupWidth: number, viewHalfWidth: number): number {
  return Math.max(0, groupWidth / 2 - viewHalfWidth);
}
