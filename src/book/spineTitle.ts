/** Fits a title along a book spine. Pure. Widths assume a monospace face, about 0.62 em per character. */

const CHAR_EM = 0.62;
const MIN_PX = 34;

export function spineFontPx(title: string, spineLenPx: number, spineWidthPx: number): { px: number; text: string } {
  const fit = spineLenPx / (CHAR_EM * Math.max(title.length, 1));
  const px = Math.min(fit, spineWidthPx * 0.7);
  if (px >= MIN_PX) return { px, text: title };
  const chars = Math.floor(spineLenPx / (CHAR_EM * MIN_PX));
  return { px: MIN_PX, text: `${title.slice(0, Math.max(chars - 1, 0)).trimEnd()}…` };
}
