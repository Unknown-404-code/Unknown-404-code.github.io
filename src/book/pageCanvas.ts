import type { Project } from '../config/projects';
import { mixHex } from '../core/color';
import { rng } from '../core/random';
import { BOOK_FONT } from './bookMesh';
import type { Face } from './bookPages';
import type { ImageSource } from './imageCache';
import { LINE_EM, PAD_EM, photoWindow, wrapLines, type Placed } from './pageLayout';
import { drawPaper } from './paper';
import { INK, PHOTO_BORDER_COLOR, STOCKS, type Stock } from './stocks';

type Point = [number, number];
/** The width of one typed character, in em. The layout assumes the same. */
const CHAR_EM = 0.6;

/** The points along one edge of a scrap: a straight cut, or a tear that wanders. */
function edge(from: Point, to: Point, torn: boolean, bite: number, random: () => number): Point[] {
  if (!torn) return [to];
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy);
  const steps = Math.max(Math.round(length / (bite * 2.5)), 6);
  const points: Point[] = [];
  let drift = 0;
  for (let i = 1; i < steps; i++) {
    drift = drift * 0.6 + (random() - 0.5) * bite;
    const off = drift + (random() - 0.5) * bite * 0.5;
    points.push([from[0] + (dx * i) / steps - (dy / length) * off, from[1] + (dy * i) / steps + (dx / length) * off]);
  }
  points.push(to);
  return points;
}

/** A scrap's outline. Two of its edges were torn from a bigger sheet and two were cut. */
function scrapOutline(w: number, h: number, bite: number, random: () => number): { path: Path2D; torn: Path2D } {
  const corners: Point[] = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  const first = Math.floor(random() * 4);
  // The second tear is a neighbouring edge or the opposite one.
  const second = (first + 1 + Math.floor(random() * 2)) % 4;
  const path = new Path2D();
  const torn = new Path2D();
  path.moveTo(...corners[0]);
  corners.forEach((from, i) => {
    const isTorn = i === first || i === second;
    if (isTorn) torn.moveTo(...from);
    for (const point of edge(from, corners[(i + 1) % 4], isTorn, bite, random)) {
      path.lineTo(...point);
      if (isTorn) torn.lineTo(...point);
    }
  });
  path.closePath();
  return { path, torn };
}

/** What the stationer printed on the sheet, and the fibres of the cheaper papers. */
function printStock(ctx: CanvasRenderingContext2D, stock: Stock, w: number, h: number, fontPx: number, random: () => number) {
  const pad = fontPx * PAD_EM;
  const hair = Math.max(fontPx * 0.035, 1);
  if (stock.name === 'ledger') {
    ctx.fillStyle = stock.rule!;
    ctx.globalAlpha = 0.55;
    for (let y = -h / 2 + pad + fontPx * 1.12; y < h / 2; y += fontPx * LINE_EM) ctx.fillRect(-w / 2, y, w, hair);
    ctx.fillStyle = '#a8483c';
    ctx.fillRect(-w / 2 + pad * 0.55, -h / 2, hair, h);
  } else if (stock.name === 'graph') {
    ctx.fillStyle = stock.rule!;
    const pitch = (fontPx * LINE_EM) / 2;
    for (let i = 0, x = -w / 2 + pitch * 0.4; x < w / 2; x += pitch, i++) {
      ctx.globalAlpha = i % 4 ? 0.3 : 0.55;
      ctx.fillRect(x, -h / 2, hair, h);
    }
    for (let i = 0, y = -h / 2 + pitch * 0.4; y < h / 2; y += pitch, i++) {
      ctx.globalAlpha = i % 4 ? 0.3 : 0.55;
      ctx.fillRect(-w / 2, y, w, hair);
    }
  } else if (stock.name === 'kraft') {
    for (let i = 0; i < 60; i++) {
      ctx.globalAlpha = 0.05 + random() * 0.09;
      ctx.fillStyle = random() < 0.6 ? '#5a3c1c' : '#f2dfb8';
      ctx.fillRect((random() - 0.5) * w, (random() - 0.5) * h, fontPx * (0.2 + random() * 0.8), hair);
    }
  }
  ctx.globalAlpha = 1;
}

/** Browned edges, old folds and the odd ring left by a cup. */
function ageScrap(ctx: CanvasRenderingContext2D, stock: Stock, path: Path2D, w: number, h: number, fontPx: number, random: () => number) {
  ctx.strokeStyle = `rgba(120, 80, 30, ${stock.name === 'yellowed' ? 0.2 : 0.1})`;
  ctx.lineWidth = fontPx * 1.3;
  ctx.stroke(path);
  const hair = Math.max(fontPx * 0.035, 1);
  const folds = Math.floor(random() * 2.4);
  for (let i = 0; i < folds; i++) {
    const upright = random() < 0.5;
    const at = (random() - 0.5) * 0.5 * (upright ? w : h);
    for (const [style, shift] of [['rgba(60, 40, 15, 0.17)', 0], ['rgba(255, 250, 235, 0.4)', hair]] as const) {
      ctx.fillStyle = style;
      if (upright) ctx.fillRect(at + shift, -h / 2, hair, h);
      else ctx.fillRect(-w / 2, at + shift, w, hair);
    }
  }
  if (random() < 0.25) {
    ctx.beginPath();
    ctx.arc((random() - 0.5) * w * 0.7, (random() - 0.5) * h * 0.7, fontPx * (1.2 + random()), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(120, 80, 35, 0.04)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 80, 35, 0.14)';
    ctx.lineWidth = fontPx * 0.12;
    ctx.stroke();
  }
}

/** Typewriter type: each letter struck a little harder or softer, and a little high or low. */
function typeLine(ctx: CanvasRenderingContext2D, line: string, x: number, y: number, fontPx: number, random: () => number) {
  // Scripts that join their letters must be drawn whole.
  if (/[^ -ɏ]/.test(line)) {
    ctx.fillText(line, x, y);
    return;
  }
  for (let i = 0; i < line.length; i++) {
    if (line[i] === ' ') continue;
    ctx.globalAlpha = 0.78 + random() * 0.22;
    ctx.fillText(line[i], x + i * fontPx * CHAR_EM, y + (random() - 0.5) * 0.04 * fontPx);
  }
  ctx.globalAlpha = 1;
}

const TAPES = {
  /** Clear tape, long since yellowed. */
  clear: { fill: 'rgba(214, 186, 110, 0.6)', edge: 'rgba(140, 105, 45, 0.4)' },
  /** Gummed paper tape. */
  paper: { fill: 'rgba(228, 216, 184, 0.94)', edge: 'rgba(120, 95, 55, 0.28)' },
};

function tape(ctx: CanvasRenderingContext2D, x: number, y: number, length: number, rot: number, kind: keyof typeof TAPES) {
  const half = length * 0.17;
  const teeth = 10;
  const tooth = half * 0.16;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  // Both ends were pulled across the dispenser's teeth.
  ctx.beginPath();
  ctx.moveTo(-length / 2, -half);
  for (let i = 0; i <= teeth; i++) ctx.lineTo(length / 2 + (i % 2 ? tooth : 0), -half + (half * 2 * i) / teeth);
  for (let i = teeth; i >= 0; i--) ctx.lineTo(-length / 2 - (i % 2 ? tooth : 0), -half + (half * 2 * i) / teeth);
  ctx.closePath();
  ctx.fillStyle = TAPES[kind].fill;
  ctx.fill();
  // Tape darkens most along its edges, where the glue dried out first.
  ctx.fillStyle = TAPES[kind].edge;
  ctx.fillRect(-length / 2, -half, length, half * 0.2);
  ctx.fillRect(-length / 2, half * 0.8, length, half * 0.2);
  ctx.restore();
}

/** A pin gone to rust, and the stain it left in the paper. */
function pin(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const stain = ctx.createRadialGradient(x, y + r, 0, x, y + r, r * 4);
  stain.addColorStop(0, 'rgba(130, 62, 22, 0.42)');
  stain.addColorStop(1, 'rgba(130, 62, 22, 0)');
  ctx.fillStyle = stain;
  ctx.fillRect(x - r * 4, y - r * 3, r * 8, r * 8);
  ctx.strokeStyle = '#4a3528';
  ctx.lineWidth = r * 0.35;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + r * 3.2, y + r * 1.6);
  ctx.stroke();
  const head = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  head.addColorStop(0, '#b08a6a');
  head.addColorStop(0.5, '#6e4630');
  head.addColorStop(1, '#2e1e16');
  ctx.fillStyle = head;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function softShadow(ctx: CanvasRenderingContext2D, W: number) {
  ctx.shadowColor = 'rgba(30,20,8,0.42)';
  ctx.shadowBlur = W * 0.012;
  ctx.shadowOffsetX = W * 0.002;
  ctx.shadowOffsetY = W * 0.004;
}

function drawScrap(ctx: CanvasRenderingContext2D, p: Placed, W: number, H: number, random: () => number) {
  const w = p.w * W;
  const h = p.h * H;
  const fontPx = p.fontPx!;
  const pad = fontPx * PAD_EM;
  const stock = STOCKS[Math.floor(random() * STOCKS.length)];
  const { path, torn } = scrapOutline(w, h, fontPx * 0.22, random);
  ctx.save();
  ctx.translate(p.x * W, p.y * H);
  ctx.rotate((p.rot * Math.PI) / 180);
  softShadow(ctx, W);
  ctx.fillStyle = stock.paper;
  ctx.fill(path);
  ctx.shadowColor = 'transparent';

  ctx.save();
  ctx.clip(path);
  printStock(ctx, stock, w, h, fontPx, random);
  ageScrap(ctx, stock, path, w, h, fontPx, random);
  // The pale, fibrous lip a tear leaves: ragged outside, solid nearer the edge.
  ctx.strokeStyle = mixHex(stock.paper, '#fffaf0', 0.75);
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = fontPx * 0.42;
  ctx.setLineDash([fontPx * 0.09, fontPx * 0.06]);
  ctx.stroke(torn);
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.lineWidth = fontPx * 0.2;
  ctx.stroke(torn);
  ctx.restore();

  ctx.fillStyle = INK;
  ctx.font = `${fontPx}px ${BOOK_FONT}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  p.lines!.forEach((line, i) => {
    const y = -h / 2 + pad + i * fontPx * LINE_EM;
    typeLine(ctx, line, -w / 2 + pad, y, fontPx, random);
    if (p.block.kind === 'link') ctx.fillRect(-w / 2 + pad, y + fontPx * 1.05, line.length * fontPx * CHAR_EM, Math.max(fontPx * 0.05, 1));
  });

  const fastening = Math.floor(random() * 3);
  const x = (random() - 0.5) * w * 0.3;
  if (fastening === 2) pin(ctx, x, -h / 2 + pad * 0.5, fontPx * 0.2);
  else tape(ctx, x, -h / 2, Math.min(w * 0.26, W * 0.18), (random() - 0.5) * 0.3, fastening ? 'paper' : 'clear');
  ctx.restore();
}

/** The black paper corners that hold a photo in an album. */
function albumCorners(ctx: CanvasRenderingContext2D, w: number, h: number, size: number) {
  const over = size * 0.12;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const x = (sx * w) / 2 + sx * over;
    const y = (sy * h) / 2 + sy * over;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - sx * size, y);
    ctx.lineTo(x, y - sy * size);
    ctx.closePath();
    ctx.fillStyle = '#1a1612';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.14)';
    ctx.lineWidth = Math.max(size * 0.03, 1);
    ctx.beginPath();
    ctx.moveTo(x - sx * size, y);
    ctx.lineTo(x, y - sy * size);
    ctx.stroke();
  }
}

function drawPhoto(ctx: CanvasRenderingContext2D, p: Placed, W: number, H: number, images: ImageSource, random: () => number) {
  if (p.block.kind !== 'image') return;
  const w = p.w * W;
  const h = p.h * H;
  const { border: b, w: innerW, h: innerH, captionH } = photoWindow(w, h, !!p.block.caption);
  const state = images.get(p.block.src);
  ctx.save();
  ctx.translate(p.x * W, p.y * H);
  ctx.rotate((p.rot * Math.PI) / 180);
  const fontPx = Math.max(h * 0.055, W * 0.032);
  softShadow(ctx, W);
  if (state === 'failed') {
    ctx.fillStyle = STOCKS[0].paper;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = INK;
    ctx.font = `${fontPx}px ${BOOK_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('photo missing', 0, 0);
  } else {
    ctx.fillStyle = PHOTO_BORDER_COLOR;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.shadowColor = 'transparent';
    // The border has yellowed from its edges in.
    ctx.strokeStyle = 'rgba(150, 110, 50, 0.2)';
    ctx.lineWidth = b * 0.7;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    const top = -h / 2 + b;
    if (state !== 'loading') {
      // Fill the window, cropping whatever overhangs.
      const scale = Math.max(innerW / state.naturalWidth, innerH / state.naturalHeight);
      const sw = innerW / scale;
      const sh = innerH / scale;
      ctx.drawImage(state, (state.naturalWidth - sw) / 2, (state.naturalHeight - sh) / 2, sw, sh, -innerW / 2, top, innerW, innerH);
      // An old print: a little warmer all over, a little darker toward its corners.
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = '#ffeed2';
      ctx.fillRect(-innerW / 2, top, innerW, innerH);
      ctx.globalCompositeOperation = 'source-over';
      const reach = Math.hypot(innerW, innerH) / 2;
      const vignette = ctx.createRadialGradient(0, top + innerH / 2, reach * 0.6, 0, top + innerH / 2, reach);
      vignette.addColorStop(0, 'rgba(40, 25, 10, 0)');
      vignette.addColorStop(1, 'rgba(40, 25, 10, 0.26)');
      ctx.fillStyle = vignette;
      ctx.fillRect(-innerW / 2, top, innerW, innerH);
    } else {
      ctx.fillStyle = 'rgba(70,55,35,0.14)';
      ctx.fillRect(-innerW / 2, top, innerW, innerH);
    }
    if (p.block.caption) {
      ctx.fillStyle = INK;
      ctx.font = `${Math.min(fontPx, captionH * 0.72)}px ${BOOK_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.block.caption, 0, h / 2 - b / 2 - captionH / 2, innerW);
    }
  }
  const held = Math.floor(random() * 3);
  if (held === 2) {
    albumCorners(ctx, w, h, Math.min(w, h) * 0.11);
  } else {
    const tapeLen = Math.min(w * 0.28, W * 0.17);
    const kind = held ? 'paper' : 'clear';
    tape(ctx, -w / 2 + tapeLen * 0.3, -h / 2 + tapeLen * 0.05, tapeLen, -0.7 + random() * 0.3, kind);
    tape(ctx, w / 2 - tapeLen * 0.3, -h / 2 + tapeLen * 0.05, tapeLen, 0.7 - random() * 0.3, kind);
  }
  ctx.restore();
}

export function drawTitlePage(ctx: CanvasRenderingContext2D, project: Project, W: number, H: number) {
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const titlePx = Math.min(H * 0.06, (W * 0.8) / (Math.max(project.title.length, 1) * CHAR_EM));
  ctx.font = `${titlePx}px ${BOOK_FONT}`;
  ctx.fillText(project.title, W / 2, H * 0.34);
  ctx.fillRect(W * 0.35, H * 0.39, W * 0.3, Math.max(H * 0.0015, 1));
  const summaryPx = H * 0.024;
  ctx.font = `${summaryPx}px ${BOOK_FONT}`;
  wrapLines(project.summary, Math.floor((W * 0.7) / (summaryPx * CHAR_EM))).forEach((line, i) => {
    ctx.fillText(line, W / 2, H * 0.44 + i * summaryPx * 1.4);
  });
}

/** Paints one page. `seed` keeps its paper, scraps and torn edges the same on every redraw. */
export function drawFace(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  face: Face,
  project: Project,
  placed: Placed[],
  images: ImageSource,
  spineOnLeft: boolean,
  seed: number,
): void {
  drawPaper(ctx, W, H, spineOnLeft, seed + 1);
  if (face.kind === 'title') {
    drawTitlePage(ctx, project, W, H);
    return;
  }
  const random = rng(seed + 2);
  for (const p of placed) {
    if (p.block.kind === 'image') drawPhoto(ctx, p, W, H, images, random);
    else drawScrap(ctx, p, W, H, random);
  }
}
