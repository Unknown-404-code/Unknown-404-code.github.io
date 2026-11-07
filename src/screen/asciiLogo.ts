/**
 * Turns a name into block-character art for the terminal welcome.
 * Wide: 5×5 glyphs in █ with a ░ drop shadow (6 rows). Compact: 3×5 glyphs drawn with
 * half blocks ▀▄█ (3 rows). Picks the first layout that fits both maxCols and maxRows:
 * wide on one line → wide, one word per line → compact on one line → compact wrapped → plain text.
 */

type Font = Record<string, string[]>;

const WIDE: Font = {
  A: ['.###.', '#...#', '#####', '#...#', '#...#'],
  B: ['####.', '#...#', '####.', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '####.', '#....', '#####'],
  F: ['#####', '#....', '####.', '#....', '#....'],
  G: ['.####', '#....', '#..##', '#...#', '.###.'],
  H: ['#...#', '#...#', '#####', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '#####'],
  J: ['..###', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '###..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '####.', '#....', '#....'],
  Q: ['.###.', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '####.', '#..#.', '#...#'],
  S: ['.####', '#....', '.###.', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  Y: ['#...#', '.#.#.', '..#..', '..#..', '..#..'],
  Z: ['#####', '...#.', '..#..', '.#...', '#####'],
  '[': ['###..', '#....', '#....', '#....', '###..'],
  ']': ['..###', '....#', '....#', '....#', '..###'],
  '-': ['.....', '.....', '.###.', '.....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '..#..'],
  ' ': ['.....', '.....', '.....', '.....', '.....'],
};

const COMPACT: Font = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'],
  F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..#', '..#', '..#', '#.#', '.#.'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'],
  L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#.#', '###', '###', '#.#', '#.#'],
  N: ['##.', '#.#', '#.#', '#.#', '#.#'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
  P: ['##.', '#.#', '##.', '#..', '#..'],
  Q: ['.#.', '#.#', '#.#', '##.', '.##'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'],
  V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  W: ['#.#', '#.#', '###', '###', '#.#'],
  X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
  Z: ['###', '..#', '.#.', '#..', '###'],
  '[': ['##.', '#..', '#..', '#..', '##.'],
  ']': ['.##', '..#', '..#', '..#', '.##'],
  '-': ['...', '...', '###', '...', '...'],
  '.': ['...', '...', '...', '...', '.#.'],
  ' ': ['...', '...', '...', '...', '...'],
};

const supported = (text: string) => [...text].every((ch) => ch in WIDE);

/** Pixel grid for one line of text: rows × cols booleans, 1 blank column between glyphs. */
function bitmap(text: string, font: Font): boolean[][] {
  const glyphW = font.A[0].length;
  const rows = font.A.length;
  const width = text.length * (glyphW + 1) - 1;
  const grid = Array.from({ length: rows }, () => new Array<boolean>(Math.max(width, 0)).fill(false));
  [...text].forEach((ch, i) => {
    const g = font[ch];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < glyphW; c++) if (g[r][c] === '#') grid[r][i * (glyphW + 1) + c] = true;
    }
  });
  return grid;
}

function wideLines(text: string): string[] {
  const px = bitmap(text, WIDE);
  const h = px.length + 1;
  const w = (px[0]?.length ?? 0) + 1;
  const on = (r: number, c: number) => r >= 0 && r < px.length && c >= 0 && c < w - 1 && px[r][c];
  const out: string[] = [];
  for (let r = 0; r < h; r++) {
    let line = '';
    for (let c = 0; c < w; c++) line += on(r, c) ? '█' : on(r - 1, c - 1) ? '░' : ' ';
    out.push(line.trimEnd());
  }
  return out;
}

function compactLines(text: string): string[] {
  const px = bitmap(text, COMPACT);
  const w = px[0]?.length ?? 0;
  const out: string[] = [];
  for (let r = 0; r < px.length; r += 2) {
    let line = '';
    for (let c = 0; c < w; c++) {
      const top = px[r][c];
      const bottom = r + 1 < px.length && px[r + 1][c];
      line += top && bottom ? '█' : top ? '▀' : bottom ? '▄' : ' ';
    }
    out.push(line.trimEnd());
  }
  return out;
}

const fits = (lines: string[], maxCols: number, maxRows: number) =>
  lines.length <= maxRows && lines.every((l) => l.length <= maxCols);

/** One word per line. The wide font's shadow row already separates lines, so it needs no gap. */
function stacked(words: string[], render: (t: string) => string[], gap: boolean): string[] {
  const out: string[] = [];
  words.forEach((w, i) => {
    if (i > 0 && gap) out.push('');
    out.push(...render(w));
  });
  return out;
}

function wrapPlain(text: string, maxCols: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    let w = word;
    while (w.length > maxCols) {
      if (line) out.push(line), (line = '');
      out.push(w.slice(0, maxCols));
      w = w.slice(maxCols);
    }
    if (!line) line = w;
    else if (line.length + 1 + w.length <= maxCols) line += ' ' + w;
    else out.push(line), (line = w);
  }
  if (line) out.push(line);
  return out;
}

export function renderLogo(text: string, maxCols: number, maxRows = Infinity): string[] {
  const upper = text.trim().toUpperCase();
  const plain = wrapPlain(upper, maxCols);
  if (!upper || !supported(upper)) return plain;

  const words = upper.split(/\s+/);
  const candidates = [
    () => wideLines(upper),
    () => stacked(words, wideLines, false),
    () => compactLines(upper),
    () => stacked(words, compactLines, true),
  ];
  for (const make of candidates) {
    const lines = make();
    if (fits(lines, maxCols, maxRows)) return lines;
  }
  return plain;
}
