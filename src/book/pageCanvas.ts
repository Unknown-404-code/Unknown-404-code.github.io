import type { Project } from '../config/projects';
import { BOOK_FONT } from './bookMesh';
import type { Face } from './bookPages';
import type { ImageSource } from './imageCache';
import { LINE_EM, PAD_EM, wrapLines, type Placed } from './pageLayout';

const INK = '#2a231a';
const PAPER = '#e8dec6';
const ENDPAPER = '#6f5a3d';
const SCRAP = ['#f3ecd9', '#efe6cf', '#f6f0e0', '#ebe2c8'];
const TAPE = 'rgba(224, 203, 130, 0.62)';
/** Photo border, as a share of the photo's width. */
const BORDER = 0.035;
const CAPTION_SHARE = 0.11;

function seeded(seed: number) {
  let state = (seed % 2147483646) + 1;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

/** Aged paper with a little grain, darkening into the book's spine. */
export function drawPaper(ctx: CanvasRenderingContext2D, W: number, H: number, spineOnLeft: boolean, color = PAPER, seed = 7): void {
  const random = seeded(seed);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
  const specks = Math.round((W * H) / 1800);
  for (let i = 0; i < specks; i++) {
    ctx.fillStyle = random() < 0.5 ? `rgba(90,70,40,${random() * 0.05})` : `rgba(255,250,235,${random() * 0.07})`;
    ctx.fillRect(random() * W, random() * H, 1 + random() * W * 0.003, 1 + random() * W * 0.003);
  }
  const edge = W * 0.09;
  const gutter = spineOnLeft ? ctx.createLinearGradient(0, 0, edge, 0) : ctx.createLinearGradient(W, 0, W - edge, 0);
  gutter.addColorStop(0, 'rgba(40,25,10,0.3)');
  gutter.addColorStop(1, 'rgba(40,25,10,0)');
  ctx.fillStyle = gutter;
  ctx.fillRect(0, 0, W, H);
}

/** A rectangle whose long edges wander, as if torn from a bigger sheet. */
function tornPath(ctx: CanvasRenderingContext2D, w: number, h: number, random: () => number) {
  const steps = Math.max(Math.round(w / 26), 6);
  const wobble = Math.min(h * 0.05, w * 0.012);
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2);
  for (let i = 1; i <= steps; i++) ctx.lineTo(-w / 2 + (w * i) / steps, -h / 2 + (random() - 0.5) * wobble);
  ctx.lineTo(w / 2, h / 2);
  for (let i = steps - 1; i >= 0; i--) ctx.lineTo(-w / 2 + (w * i) / steps, h / 2 + (random() - 0.5) * wobble);
  ctx.closePath();
}

function tape(ctx: CanvasRenderingContext2D, x: number, y: number, length: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = TAPE;
  ctx.fillRect(-length / 2, -length * 0.17, length, length * 0.34);
  ctx.restore();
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
  ctx.save();
  ctx.translate(p.x * W, p.y * H);
  ctx.rotate((p.rot * Math.PI) / 180);
  softShadow(ctx, W);
  ctx.fillStyle = SCRAP[Math.floor(random() * SCRAP.length)];
  tornPath(ctx, w, h, random);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = INK;
  ctx.font = `${fontPx}px ${BOOK_FONT}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  const pad = fontPx * PAD_EM;
  p.lines!.forEach((line, i) => {
    const y = -h / 2 + pad + i * fontPx * LINE_EM;
    ctx.fillText(line, -w / 2 + pad, y);
    if (p.block.kind === 'link') ctx.fillRect(-w / 2 + pad, y + fontPx * 1.05, line.length * fontPx * 0.6, Math.max(fontPx * 0.05, 1));
  });
  tape(ctx, (random() - 0.5) * w * 0.3, -h / 2, Math.min(w * 0.26, W * 0.18), (random() - 0.5) * 0.3);
  ctx.restore();
}

function drawPhoto(ctx: CanvasRenderingContext2D, p: Placed, W: number, H: number, images: ImageSource, random: () => number) {
  if (p.block.kind !== 'image') return;
  const w = p.w * W;
  const h = p.h * H;
  const b = w * BORDER;
  const captionH = p.block.caption ? h * CAPTION_SHARE : 0;
  const state = images.get(p.block.src);
  ctx.save();
  ctx.translate(p.x * W, p.y * H);
  ctx.rotate((p.rot * Math.PI) / 180);
  const fontPx = Math.max(h * 0.055, W * 0.032);
  if (state === 'failed') {
    softShadow(ctx, W);
    ctx.fillStyle = SCRAP[0];
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = INK;
    ctx.font = `${fontPx}px ${BOOK_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('photo missing', 0, 0);
  } else {
    softShadow(ctx, W);
    ctx.fillStyle = '#f5f0e4';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.shadowColor = 'transparent';
    const innerW = w - b * 2;
    const innerH = h - b * 2 - captionH;
    if (state !== 'loading') {
      // Fill the window, cropping whatever overhangs.
      const scale = Math.max(innerW / state.naturalWidth, innerH / state.naturalHeight);
      const sw = innerW / scale;
      const sh = innerH / scale;
      ctx.drawImage(state, (state.naturalWidth - sw) / 2, (state.naturalHeight - sh) / 2, sw, sh, -innerW / 2, -h / 2 + b, innerW, innerH);
    } else {
      ctx.fillStyle = 'rgba(70,55,35,0.14)';
      ctx.fillRect(-innerW / 2, -h / 2 + b, innerW, innerH);
    }
    if (p.block.caption) {
      ctx.fillStyle = INK;
      ctx.font = `${Math.min(fontPx, captionH * 0.72)}px ${BOOK_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.block.caption, 0, h / 2 - b / 2 - captionH / 2, innerW);
    }
  }
  const tapeLen = Math.min(w * 0.28, W * 0.17);
  tape(ctx, -w / 2 + tapeLen * 0.3, -h / 2 + tapeLen * 0.05, tapeLen, -0.7 + random() * 0.3);
  tape(ctx, w / 2 - tapeLen * 0.3, -h / 2 + tapeLen * 0.05, tapeLen, 0.7 - random() * 0.3);
  ctx.restore();
}

export function drawTitlePage(ctx: CanvasRenderingContext2D, project: Project, W: number, H: number) {
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const titlePx = Math.min(H * 0.06, (W * 0.8) / (Math.max(project.title.length, 1) * 0.6));
  ctx.font = `${titlePx}px ${BOOK_FONT}`;
  ctx.fillText(project.title, W / 2, H * 0.34);
  ctx.fillRect(W * 0.35, H * 0.39, W * 0.3, Math.max(H * 0.0015, 1));
  const summaryPx = H * 0.024;
  ctx.font = `${summaryPx}px ${BOOK_FONT}`;
  wrapLines(project.summary, Math.floor((W * 0.7) / (summaryPx * 0.6))).forEach((line, i) => {
    ctx.fillText(line, W / 2, H * 0.44 + i * summaryPx * 1.4);
  });
}

/** Paints one page. `seed` keeps its scrap colours and torn edges the same on every redraw. */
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
  drawPaper(ctx, W, H, spineOnLeft, PAPER, seed + 1);
  if (face.kind === 'title') {
    drawTitlePage(ctx, project, W, H);
    return;
  }
  const random = seeded(seed + 2);
  for (const p of placed) {
    if (p.block.kind === 'image') drawPhoto(ctx, p, W, H, images, random);
    else drawScrap(ctx, p, W, H, random);
  }
}

export const ENDPAPER_COLOR = ENDPAPER;
