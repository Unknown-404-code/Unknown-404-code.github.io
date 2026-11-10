/** The paper of a page: toned, blotched, foxed, and now and then stained by water. */
import { rng } from '../core/random';
import { makeCanvas } from '../core/textures';
import { mottle } from './leather';
import { PAPER } from './stocks';

const TILE = { w: 512, h: 690 };
const tiles: HTMLCanvasElement[] = [];

/**
 * Three cached tiles of old paper, drawn once. Each has the spine on its left: the other three
 * edges, where the air got in, are browner.
 */
export function paperTile(variant: 0 | 1 | 2): HTMLCanvasElement {
  if (tiles[variant]) return tiles[variant];
  const { w, h } = TILE;
  const tile = makeCanvas(w, h);
  const ctx = tile.getContext('2d')!;
  const random = rng(variant + 41);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, h);
  // Uneven tone.
  const blotches = mottle();
  for (const [mode, alpha] of [['multiply', 0.2], ['soft-light', 0.4]] as const) {
    const size = 110 + random() * 110;
    ctx.globalCompositeOperation = mode;
    ctx.globalAlpha = alpha;
    ctx.drawImage(blotches, random() * (blotches.width - size), random() * (blotches.height - size), size, size, 0, 0, w, h);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  // Laid lines and chain lines: the wires of the mould the sheet was made on.
  ctx.fillStyle = 'rgba(95, 68, 30, 0.035)';
  for (let y = 0; y < h; y += 5) ctx.fillRect(0, y, w, 1);
  ctx.fillStyle = 'rgba(95, 68, 30, 0.05)';
  for (let x = 30; x < w; x += 86) ctx.fillRect(x, 0, 1.5, h);
  // Fibres and flecks.
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = random() < 0.6 ? `rgba(95, 70, 38, ${random() * 0.1})` : `rgba(255, 248, 228, ${random() * 0.12})`;
    ctx.fillRect(random() * w, random() * h, 1 + random() * 2.5, 1 + random() * 1.2);
  }
  // Browning in from the head, the tail and the fore-edge.
  const brown = (x0: number, y0: number, x1: number, y1: number) => {
    const fade = ctx.createLinearGradient(x0, y0, x1, y1);
    fade.addColorStop(0, 'rgba(120, 78, 28, 0.3)');
    fade.addColorStop(0.35, 'rgba(120, 78, 28, 0.1)');
    fade.addColorStop(1, 'rgba(120, 78, 28, 0)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
  };
  const reach = w * 0.13;
  brown(0, 0, 0, reach);
  brown(0, h, 0, h - reach);
  brown(w, 0, w - reach, 0);
  tiles[variant] = tile;
  return tile;
}

let foxSprite: HTMLCanvasElement | null = null;
/** One rust-brown foxing spot: a soft core with a paler halo. */
function fox(): HTMLCanvasElement {
  if (foxSprite) return foxSprite;
  const n = 64;
  foxSprite = makeCanvas(n, n);
  const ctx = foxSprite.getContext('2d')!;
  const random = rng(5);
  for (let i = 0; i < 5; i++) {
    const x = n / 2 + (random() - 0.5) * n * 0.3;
    const y = n / 2 + (random() - 0.5) * n * 0.3;
    const r = n * (0.14 + random() * 0.2);
    const spot = ctx.createRadialGradient(x, y, 0, x, y, r);
    spot.addColorStop(0, 'rgba(128, 78, 30, 0.5)');
    spot.addColorStop(0.5, 'rgba(140, 92, 40, 0.2)');
    spot.addColorStop(1, 'rgba(140, 92, 40, 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, n, n);
  }
  return foxSprite;
}

/** The shadow where a page dips into the spine. */
export function drawGutter(ctx: CanvasRenderingContext2D, W: number, H: number, spineOnLeft: boolean): void {
  const edge = W * 0.09;
  const gutter = spineOnLeft ? ctx.createLinearGradient(0, 0, edge, 0) : ctx.createLinearGradient(W, 0, W - edge, 0);
  gutter.addColorStop(0, 'rgba(40,25,10,0.3)');
  gutter.addColorStop(1, 'rgba(40,25,10,0)');
  ctx.fillStyle = gutter;
  ctx.fillRect(0, 0, W, H);
}

/** Pushes a 0..1 number toward 0 or 1, so foxing gathers at the edges of the sheet. */
const towardEdge = (t: number) => 0.5 + Math.sign(t - 0.5) * 0.5 * Math.sqrt(Math.abs(t * 2 - 1));

/** A tide line: where water crept in from a corner and dried. */
function waterStain(ctx: CanvasRenderingContext2D, W: number, H: number, random: () => number): void {
  const cx = random() < 0.5 ? 0 : W;
  const cy = random() < 0.5 ? 0 : H;
  const reach = W * (0.22 + random() * 0.22);
  const a = random() * 6;
  const b = random() * 6;
  ctx.beginPath();
  for (let i = 0; i <= 48; i++) {
    const angle = (i / 48) * Math.PI * 2;
    const r = reach * (1 + 0.13 * Math.sin(angle * 5 + a) + 0.07 * Math.sin(angle * 11 + b));
    ctx.lineTo(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r * 1.25);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(150, 108, 50, 0.09)';
  ctx.fill();
  // A wide, faint rim: a thin dark one reads as a crack.
  ctx.strokeStyle = 'rgba(118, 78, 30, 0.1)';
  ctx.lineWidth = W * 0.009;
  ctx.stroke();
}

/** Paints a whole page of old paper. The same `seed` paints the same page. */
export function drawPaper(ctx: CanvasRenderingContext2D, W: number, H: number, spineOnLeft: boolean, seed = 7): void {
  const random = rng(seed + 1);
  const tile = paperTile((Math.abs(seed) % 3) as 0 | 1 | 2);
  const upsideDown = random() < 0.5;
  ctx.save();
  ctx.translate(spineOnLeft ? 0 : W, upsideDown ? H : 0);
  ctx.scale(((spineOnLeft ? 1 : -1) * W) / tile.width, ((upsideDown ? -1 : 1) * H) / tile.height);
  ctx.drawImage(tile, 0, 0);
  ctx.restore();
  drawGutter(ctx, W, H, spineOnLeft);
  const spots = 6 + Math.floor(random() * 13);
  for (let i = 0; i < spots; i++) {
    const size = W * (0.008 + random() ** 2 * 0.035);
    ctx.globalAlpha = 0.3 + random() * 0.6;
    ctx.drawImage(fox(), towardEdge(random()) * W - size / 2, towardEdge(random()) * H - size / 2, size, size);
  }
  ctx.globalAlpha = 1;
  if (random() < 0.2) waterStain(ctx, W, H, random);
}
