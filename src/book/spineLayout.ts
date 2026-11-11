/**
 * Where a spine's raised bands, gilt rules, title and ornaments go. Pure: text is measured by a
 * function handed in, so any typeface, or a fallback for a script the typeface lacks, still fits.
 */
import type { Bands } from './bookStyle';

export interface SpineInput {
  heightPx: number;
  widthPx: number;
  bands: Bands;
  title: string;
  /** Width of `text` in em at the title's font. */
  measure: (text: string) => number;
  /** Smallest font size, in px, at which a title may run across. */
  minAcrossPx: number;
  force?: 'across' | 'along';
}

export interface SpineLayout {
  /** Raised band centres, as fractions of the height from the top. Empty for a smooth spine. */
  bands: number[];
  /** Where pairs of gilt rules go: beside each band, or in their place on a smooth spine. */
  rules: number[];
  /** The label or panel the title sits in, as fractions of the height. */
  titleBox: { top: number; bottom: number };
  title: { mode: 'across' | 'along'; lines: string[]; px: number };
  /** Free compartments for a stamped ornament: [top, bottom] fractions. */
  toolBoxes: [number, number][];
}

/** A band's height as a share of the spine's. */
export const BAND_SHARE = 0.022;
/** The tail compartment is this much taller than the others, as binders make it. */
const TAIL = 1.3;
/** A smooth spine is ruled where this many bands would sit. */
const SMOOTH_RULES = 4;
const MIN_ALONG_SHARE = 0.024;
const MAX_TOOLS = 3;

function marks(count: number): number[] {
  const unit = 1 / (count + TAIL);
  return Array.from({ length: count }, (_, i) => (i + 1) * unit);
}

/** The gaps between head, marks and tail, each kept clear of the band or rules at its ends. */
function compartments(at: number[]): [number, number][] {
  const edges = [0, ...at, 1];
  return edges.slice(0, -1).map((top, i): [number, number] => [
    top + (i === 0 ? BAND_SHARE / 2 : BAND_SHARE),
    edges[i + 1] - (i === edges.length - 2 ? BAND_SHARE / 2 : BAND_SHARE),
  ]);
}

/** One line, or two when the title has a space to break at: the one nearest its middle. */
function titleLines(title: string): string[] {
  const text = title.trim().replace(/\s+/g, ' ');
  if (!text) return [];
  const spaces = Array.from(text.matchAll(/ /g), (m) => m.index);
  if (!spaces.length) return [text];
  const cut = spaces.reduce((best, i) => (Math.abs(i - text.length / 2) < Math.abs(best - text.length / 2) ? i : best));
  return [text.slice(0, cut), text.slice(cut + 1)];
}

export function spineLayout(input: SpineInput): SpineLayout {
  const { heightPx, widthPx, measure, minAcrossPx, force } = input;
  const at = marks(input.bands || SMOOTH_RULES);
  const text = input.title.trim().replace(/\s+/g, ' ');

  // Across: in the second compartment, as a binder letters a label.
  const boxes = compartments(at);
  const [top, bottom] = boxes[1];
  const lines = titleLines(text);
  const widest = Math.max(0, ...lines.map(measure));
  const boxPx = (bottom - top) * heightPx;
  const acrossPx = lines.length ? Math.min((0.8 * widthPx) / widest, (0.7 * boxPx) / lines.length) : 0;
  if (force !== 'along' && (force === 'across' || !lines.length || acrossPx >= minAcrossPx)) {
    const tools = [...boxes.slice(2), boxes[0]].slice(0, MAX_TOOLS);
    return {
      bands: input.bands ? at : [],
      rules: at,
      titleBox: { top, bottom },
      title: { mode: 'across', lines, px: acrossPx },
      toolBoxes: tools,
    };
  }

  // Along: one long panel between a band at the head and a band at the tail.
  const ends = [at[0], at[at.length - 1]];
  const [head, panel, tail] = compartments(ends);
  const panelPx = (panel[1] - panel[0]) * heightPx * 0.9;
  const minPx = MIN_ALONG_SHARE * heightPx;
  let shown = text;
  let px = Math.min(panelPx / measure(text), 0.62 * widthPx);
  if (px < minPx) {
    px = minPx;
    // Longest opening of the title that fits with an ellipsis after it.
    // Whole characters, so an emoji is never cut in half.
    const chars = Array.from(text);
    const opening = (count: number) => `${chars.slice(0, count).join('').trimEnd()}…`;
    let lo = 0;
    let hi = chars.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (measure(opening(mid)) * px <= panelPx) lo = mid;
      else hi = mid - 1;
    }
    shown = opening(lo);
  }
  return {
    bands: input.bands ? ends : [],
    rules: ends,
    titleBox: { top: panel[0], bottom: panel[1] },
    title: { mode: 'along', lines: [shown], px },
    toolBoxes: [head, tail],
  };
}
