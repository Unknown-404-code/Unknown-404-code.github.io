/** Paints a binding's parts: spine, boards, pastedown and page edges, each to its own canvas. */
import type { Project } from '../config/projects';
import { mixHex } from '../core/color';
import { rng } from '../core/random';
import { makeCanvas } from '../core/textures';
import type { BookStyle, Edges, Tool } from './bookStyle';
import { blindLine, createPainter, gilt, paint, paintCloth, paintLeather, paintScratches, paintWear, TITLE_FONT, within, type Painter, type PartArt } from './leather';
import { drawMarbling } from './marbling';
import { BAND_SHARE, type SpineLayout } from './spineLayout';

/** A book's sizes in metres, and the device's texture scale. */
export interface CoverSizes {
  height: number;
  width: number;
  thickness: number;
  /** Width of the leather round the spine. */
  arc: number;
  scale: number;
}

/** Letter spacing of gilt titles, in em. */
const TRACKING = 0.08;

function titleFont(ctx: CanvasRenderingContext2D, px: number): void {
  ctx.font = `${px}px ${TITLE_FONT}`;
  ctx.letterSpacing = `${px * TRACKING}px`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
}

let ruler: CanvasRenderingContext2D | null = null;
/** Width of a spine title in em, as it will be drawn: capitals, spaced. */
export function measureTitle(text: string): number {
  ruler ??= makeCanvas(1, 1).getContext('2d')!;
  titleFont(ruler, 100);
  return ruler.measureText(text.toUpperCase()).width / 100;
}

/** One finishing tool's impression, centred on x, y and about `s` in radius. */
function stamp(ctx: CanvasRenderingContext2D, tool: Tool, x: number, y: number, s: number): void {
  const dot = (cx: number, cy: number, r: number) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = s * 0.1;
  if (tool === 'lozenge') {
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.7, 0);
    ctx.lineTo(0, s);
    ctx.lineTo(-s * 0.7, 0);
    ctx.closePath();
    ctx.stroke();
    dot(0, 0, s * 0.18);
  } else if (tool === 'fleuron') {
    for (let k = 0; k < 4; k++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.ellipse(0, -s * 0.56, s * 0.2, s * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    dot(0, 0, s * 0.14);
  } else if (tool === 'star') {
    ctx.beginPath();
    for (let k = 0; k < 12; k++) {
      const r = k % 2 ? s * 0.45 : s;
      ctx.lineTo(Math.sin((k * Math.PI) / 6) * r, -Math.cos((k * Math.PI) / 6) * r);
    }
    ctx.closePath();
    ctx.fill();
  } else if (tool === 'rosette') {
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2);
    ctx.stroke();
    dot(0, 0, s * 0.15);
    for (let k = 0; k < 8; k++) dot(Math.sin((k * Math.PI) / 4) * s * 0.8, Math.cos((k * Math.PI) / 4) * s * 0.8, s * 0.13);
  }
  ctx.restore();
}

/** Colour-only shading: a soft band of `style` between two heights. */
function shade(p: Painter, y0: number, y1: number, from: string, to: string): void {
  const fade = p.color.createLinearGradient(0, y0, 0, y1);
  fade.addColorStop(0, from);
  fade.addColorStop(1, to);
  p.color.fillStyle = fade;
  p.color.fillRect(0, Math.min(y0, y1), p.w, Math.abs(y1 - y0));
}

/** Hairline cracks where the leather has flexed, running roughly down a strip. */
function cracks(p: Painter, x: number, width: number, amount: number): void {
  p.color.save();
  p.color.strokeStyle = 'rgba(18, 9, 4, 0.55)';
  p.color.lineWidth = Math.max(p.h / 900, 0.6);
  for (let i = 0; i < Math.round(amount * 7); i++) {
    let cx = x + p.random() * width;
    let cy = p.random() * p.h;
    p.color.beginPath();
    p.color.moveTo(cx, cy);
    for (let step = 0; step < 5; step++) {
      cx += (p.random() - 0.5) * width * 0.6;
      cy += p.h * (0.008 + p.random() * 0.02);
      p.color.lineTo(cx, cy);
    }
    p.color.stroke();
  }
  p.color.restore();
}

export function spineArt(style: BookStyle, layout: SpineLayout, size: CoverSizes, metalGilt: boolean): PartArt {
  const h = Math.round(1024 * size.scale);
  const w = Math.round((h * size.arc) / size.height);
  const u = h / 1024;
  const p = createPainter(w, h, style.seed + 1, metalGilt);
  const band = BAND_SHARE * h;

  paintLeather(p, style.leather);
  // Faded by the light toward the head; darkened by hands in the middle.
  const sunned = mixHex(style.leather, '#b79c78', 0.8);
  const alpha = Math.round(Math.min(style.fade * 1.7, 0.6) * 255).toString(16).padStart(2, '0');
  shade(p, 0, h * 0.62, `${sunned}${alpha}`, `${sunned}00`);
  shade(p, h * 0.3, h * 0.55, 'rgba(0,0,0,0)', 'rgba(0,0,0,0.16)');
  shade(p, h * 0.55, h * 0.8, 'rgba(0,0,0,0.16)', 'rgba(0,0,0,0)');
  // Each raised band throws a little shade either side and catches light on top.
  for (const at of layout.bands) {
    const y = at * h;
    shade(p, y - band * 1.5, y - band * 0.5, 'rgba(0,0,0,0)', 'rgba(0,0,0,0.3)');
    shade(p, y + band * 0.5, y + band * 1.5, 'rgba(0,0,0,0.3)', 'rgba(0,0,0,0)');
    shade(p, y - band * 0.4, y + band * 0.4, 'rgba(255,228,190,0.1)', 'rgba(255,228,190,0.04)');
  }

  // Gilt rules in pairs: beside each band, or close together on a smooth spine.
  const gap = layout.bands.length ? BAND_SHARE * 0.85 : 0.005;
  gilt(p, style.wear, (ctx) => {
    for (const at of layout.rules) for (const side of [-1, 1]) ctx.fillRect(w * 0.04, (at + side * gap) * h - 1.5 * u, w * 0.92, 3 * u);
  });

  // The title: on a label of other leather, or straight onto the spine inside a gilt frame.
  const box = { x: w * 0.07, y: layout.titleBox.top * h + 3 * u, w: w * 0.86, h: (layout.titleBox.bottom - layout.titleBox.top) * h - 6 * u };
  if (layout.title.lines.length) {
    if (style.label) within(p, (ctx) => ctx.rect(box.x, box.y, box.w, box.h), () => paintLeather(p, style.label!));
    gilt(p, style.wear * 0.8, (ctx) => {
      ctx.lineWidth = 2.5 * u;
      ctx.strokeRect(box.x + 4 * u, box.y + 4 * u, box.w - 8 * u, box.h - 8 * u);
    });
    const { mode, lines, px } = layout.title;
    gilt(p, style.wear * 0.45, (ctx) => {
      titleFont(ctx, px);
      const midY = box.y + box.h / 2;
      if (mode === 'across') {
        lines.forEach((line, i) => ctx.fillText(line.toUpperCase(), w / 2, midY + (i - (lines.length - 1) / 2) * px * 1.05));
      } else {
        ctx.translate(w / 2, midY);
        ctx.rotate(Math.PI / 2); // reads top to bottom, as English spines do
        ctx.fillText(lines[0].toUpperCase(), 0, 0);
      }
    });
  }
  if (style.tool !== 'none') {
    gilt(p, style.wear, (ctx) => {
      for (const [top, bottom] of layout.toolBoxes) stamp(ctx, style.tool, w / 2, ((top + bottom) / 2) * h, Math.min(w * 0.2, (bottom - top) * h * 0.3));
    });
  }

  // Rubbed where it is pulled from the shelf, on every band, and along both joints.
  paintWear(p, style.leather, style.wear, [
    { x: 0, y: 0, w, h: h * 0.035 },
    { x: 0, y: h * 0.965, w, h: h * 0.035 },
    ...layout.bands.map((at) => ({ x: 0, y: at * h - band / 2, w, h: band })),
    { x: 0, y: 0, w: w * 0.07, h },
    { x: w * 0.93, y: 0, w: w * 0.07, h },
  ]);
  paintScratches(p, style.leather, style.wear);
  cracks(p, 0, w * 0.1, style.wear);
  cracks(p, w * 0.9, w * 0.1, style.wear);
  return p.art;
}

/**
 * One board, drawn with the spine at the left. The back board is mirrored, so its spine edge lands
 * on the right, where its geometry expects it.
 */
export function boardArt(side: 'front' | 'back', project: Project, style: BookStyle, size: CoverSizes, metalGilt: boolean): PartArt {
  const w = Math.round((side === 'front' ? 512 : 256) * size.scale);
  const h = Math.round((w * size.height) / size.width);
  const u = w / 512;
  const p = createPainter(w, h, style.seed + (side === 'front' ? 2 : 3), metalGilt);
  if (side === 'back') {
    for (const ctx of [p.color, p.data]) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
  }
  const strip = w * 0.2;
  const tip = w * 0.25;

  if (style.binding === 'full') {
    paintLeather(p, style.leather);
    // A panel: two blind fillets, a gilt one inside them, a tool at each corner.
    const a = w * 0.065;
    for (const inset of [a, a + 6 * u]) {
      blindLine(p, inset, inset, w - inset, inset, 2.5 * u);
      blindLine(p, inset, h - inset, w - inset, h - inset, 2.5 * u);
      blindLine(p, inset, inset, inset, h - inset, 2.5 * u);
      blindLine(p, w - inset, inset, w - inset, h - inset, 2.5 * u);
    }
    const g = a + 16 * u;
    gilt(p, style.wear, (ctx) => {
      ctx.lineWidth = 2.5 * u;
      ctx.strokeRect(g, g, w - g * 2, h - g * 2);
      if (style.tool !== 'none') {
        for (const [x, y] of [[g, g], [w - g, g], [g, h - g], [w - g, h - g]]) stamp(ctx, style.tool, x + (x < w / 2 ? 22 : -22) * u, y + (y < h / 2 ? 22 : -22) * u, 13 * u);
      }
    });
    if (side === 'front' && project.title.trim()) {
      gilt(p, style.wear * 0.5, (ctx) => {
        const px = Math.min(46 * u, (w * 0.56) / Math.max(measureTitle(project.title), 0.01));
        titleFont(ctx, px);
        ctx.fillText(project.title, w / 2, h * 0.3);
        ctx.fillRect(w * 0.36, h * 0.3 - px * 0.95, w * 0.28, 2 * u);
        ctx.fillRect(w * 0.36, h * 0.3 + px * 0.85, w * 0.28, 2 * u);
      });
    }
  } else {
    if (style.binding === 'half') {
      paint(p, '#000000', 0.8, 0, (ctx) => ctx.fillRect(0, 0, w, h));
      drawMarbling(p.color, w, h, style.marbling, style.seed);
    } else {
      paintCloth(p, style.cloth);
    }
    // Leather over the spine edge, and on a half binding over the two outer corners.
    const leather = (ctx: CanvasRenderingContext2D) => {
      ctx.rect(0, 0, strip, h);
      if (style.binding !== 'half') return;
      for (const y of [0, h]) {
        ctx.moveTo(w - tip, y);
        ctx.lineTo(w, y);
        ctx.lineTo(w, y === 0 ? tip : h - tip);
        ctx.closePath();
      }
    };
    within(p, leather, () => paintLeather(p, style.leather));
    blindLine(p, strip, 0, strip, h, 3 * u);
    if (style.binding === 'half') {
      blindLine(p, w - tip, 0, w, tip, 3 * u);
      blindLine(p, w - tip, h, w, h - tip, 3 * u);
    }
    gilt(p, style.wear, (ctx) => ctx.fillRect(strip - 7 * u, 0, 2.5 * u, h));
  }

  const corner = w * 0.13;
  paintWear(p, style.leather, style.wear, [
    { x: w - corner, y: 0, w: corner, h: corner },
    { x: w - corner, y: h - corner, w: corner, h: corner },
    { x: 0, y: 0, w, h: h * 0.022 },
    { x: 0, y: h * 0.978, w, h: h * 0.022 },
    { x: w * 0.972, y: 0, w: w * 0.028, h },
    { x: 0, y: 0, w: w * 0.04, h },
  ]);
  paintScratches(p, style.leather, style.wear);
  cracks(p, 0, w * 0.05, style.wear);
  return p.art;
}

/** The marbled paper pasted inside a board. */
export function pastedownArt(style: BookStyle, size: CoverSizes): HTMLCanvasElement {
  const w = Math.round(256 * size.scale);
  const canvas = makeCanvas(w, (w * size.height) / size.width);
  drawMarbling(canvas.getContext('2d')!, canvas.width, canvas.height, style.marbling, style.seed + 7);
  return canvas;
}

const EDGE_TONES: Record<Edges, [string, string]> = {
  plain: ['#d6c59a', '#a8936a'],
  sprinkled: ['#d2bf96', '#a48f68'],
  gilt: ['#b99a4e', '#7d6630'],
};
const edgeCanvases = new Map<Edges, HTMLCanvasElement>();

/**
 * The cut edges of the pages: leaf lines over the upper three quarters, plain paper below, where
 * the page block's top face takes its colour.
 */
export function edgeArt(edges: Edges): HTMLCanvasElement {
  const cached = edgeCanvases.get(edges);
  if (cached) return cached;
  const canvas = makeCanvas(64, 128);
  const ctx = canvas.getContext('2d')!;
  const random = rng(edges.length);
  const [light, dark] = EDGE_TONES[edges];
  for (let y = 0; y < 96; ) {
    const rows = 1 + Math.floor(random() * 3);
    ctx.fillStyle = mixHex(light, dark, random() ** 1.6);
    ctx.fillRect(0, y, 64, rows);
    y += rows;
  }
  if (edges === 'sprinkled') {
    ctx.fillStyle = 'rgba(132, 44, 34, 0.75)';
    for (let i = 0; i < 150; i++) ctx.fillRect(random() * 64, random() * 96, 1 + random() * 1.5, 1 + random());
  }
  ctx.fillStyle = '#dccb9f';
  ctx.fillRect(0, 96, 64, 32);
  edgeCanvases.set(edges, canvas);
  return canvas;
}
