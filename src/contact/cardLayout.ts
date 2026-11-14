/** Where the lines sit on the contact card, and which one a point is on. Pure: no DOM, no three.js. */

/** A 5 x 8 inch index card, in metres. */
export const CARD = { width: 0.203, height: 0.127 } as const;

/** The heading sits above this fraction of the card's height; the rows share what is left below. */
export const HEAD = 0.26;
const FOOT = 0.05;
/** A card with one or two lines keeps them this small. */
const TALLEST_ROW = 0.17;

export interface CardRow {
  top: number;
  bottom: number;
  /** Where the type stands, and where the printed rule runs. */
  baseline: number;
}

/** One row per contact line, as fractions of the card's height measured from its top edge. */
export function cardRows(count: number): CardRow[] {
  const height = Math.min(TALLEST_ROW, (1 - HEAD - FOOT) / Math.max(count, 1));
  return Array.from({ length: count }, (_, i) => {
    const top = HEAD + i * height;
    return { top, bottom: top + height, baseline: top + height * 0.74 };
  });
}

/** The row at `v` (0 at the card's top edge, 1 at its bottom), or -1. */
export function rowAt(v: number, count: number): number {
  return cardRows(count).findIndex((r) => v >= r.top && v < r.bottom);
}

/** The largest type size up to `start` at which a line `widthAt(size)` wide fits in `max`. */
export function fitText(widthAt: (size: number) => number, max: number, start: number): number {
  const width = widthAt(start);
  return width <= max ? start : (start * max) / width;
}
