/**
 * Painting old leather. Every part of a binding gets two canvases painted together: `color`, and a
 * half-size `data` canvas whose green channel is roughness and blue channel is metalness.
 */
import * as THREE from 'three';
import type { Quality } from '../config/quality';
import { mixHex } from '../core/color';
import { tilingNoise } from '../core/noise';
import { rng } from '../core/random';
import { makeCanvas, normalTexture } from '../core/textures';

export const GOLD = '#dcb65e';
export const TITLE_FONT = '"IM Fell English SC", "Palatino Linotype", "Book Antiqua", Georgia, serif';
/** Leather where the dye has rubbed away. */
const RUBBED = '#c2a078';

export interface PartArt {
  color: HTMLCanvasElement;
  data: HTMLCanvasElement;
}

export interface Painter {
  color: CanvasRenderingContext2D;
  data: CanvasRenderingContext2D;
  w: number;
  h: number;
  random: () => number;
  /** True where the room has reflections for metal to show; otherwise gilt is painted gold. */
  metalGilt: boolean;
  art: PartArt;
}

/** `data` is drawn at half size through a scaled context, so both take the same coordinates. */
export function createPainter(w: number, h: number, seed: number, metalGilt: boolean): Painter {
  const color = makeCanvas(w, h);
  const data = makeCanvas(w / 2, h / 2);
  const dataCtx = data.getContext('2d')!;
  dataCtx.scale(data.width / color.width, data.height / color.height);
  return { color: color.getContext('2d')!, data: dataCtx, w: color.width, h: color.height, random: rng(seed), metalGilt, art: { color, data } };
}

const dataStyle = (rough: number, metal: number) => `rgb(0,${Math.round(rough * 255)},${Math.round(metal * 255)})`;

/** Draws the same shape on both canvases: `style` on colour, roughness and metalness on data. */
export function paint(p: Painter, style: string, rough: number, metal: number, draw: (ctx: CanvasRenderingContext2D) => void, alpha = 1): void {
  for (const [ctx, fill] of [[p.color, style], [p.data, dataStyle(rough, metal)]] as const) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = ctx.strokeStyle = fill;
    draw(ctx);
    ctx.restore();
  }
}

/** Runs `draw` with both canvases clipped to `path`. */
export function within(p: Painter, path: (ctx: CanvasRenderingContext2D) => void, draw: () => void): void {
  for (const ctx of [p.color, p.data]) {
    ctx.save();
    ctx.beginPath();
    path(ctx);
    ctx.clip();
  }
  draw();
  p.color.restore();
  p.data.restore();
}

let mottleCanvas: HTMLCanvasElement | null = null;
/** Soft grey blotches, shared by everything that needs unevenness. */
export function mottle(): HTMLCanvasElement {
  if (mottleCanvas) return mottleCanvas;
  const n = 256;
  const noise = tilingNoise(n, 3, 5, 17);
  mottleCanvas = makeCanvas(n, n);
  const ctx = mottleCanvas.getContext('2d')!;
  const image = ctx.createImageData(n, n);
  for (let i = 0; i < noise.length; i++) {
    const v = Math.round(noise[i] * 255);
    image.data.set([v, v, v, 255], i * 4);
  }
  ctx.putImageData(image, 0, 0);
  return mottleCanvas;
}

/** Lays the blotches over the whole canvas from a random corner of the shared tile. */
function blotch(ctx: CanvasRenderingContext2D, p: Painter, mode: GlobalCompositeOperation, alpha: number): void {
  const m = mottle();
  const size = 96 + p.random() * 96;
  ctx.save();
  ctx.globalCompositeOperation = mode;
  ctx.globalAlpha = alpha;
  ctx.drawImage(m, p.random() * (m.width - size), p.random() * (m.height - size), size, size, 0, 0, p.w, p.h);
  ctx.restore();
}

/** Dyed leather: uneven in tone and in shine. */
export function paintLeather(p: Painter, hex: string): void {
  paint(p, hex, 0.58, 0, (ctx) => ctx.fillRect(0, 0, p.w, p.h));
  blotch(p.color, p, 'multiply', 0.55);
  blotch(p.color, p, 'soft-light', 0.5);
  blotch(p.data, p, 'overlay', 0.5);
}

/** Bookcloth: a flat colour under a fine weave. */
export function paintCloth(p: Painter, hex: string): void {
  paint(p, hex, 0.95, 0, (ctx) => ctx.fillRect(0, 0, p.w, p.h));
  blotch(p.color, p, 'multiply', 0.35);
  const pitch = Math.max(p.w / 170, 1.5);
  p.color.save();
  p.color.lineWidth = pitch * 0.35;
  for (const [style, vertical] of [['rgba(0,0,0,0.16)', true], ['rgba(255,255,255,0.07)', false]] as const) {
    p.color.strokeStyle = style;
    p.color.beginPath();
    for (let at = 0; at < (vertical ? p.w : p.h); at += pitch) {
      if (vertical) p.color.rect(at, 0, 0, p.h);
      else p.color.rect(0, at, p.w, 0);
    }
    p.color.stroke();
  }
  p.color.restore();
}

/**
 * Rubs the dye off inside each zone, in soft patches, leaving pale and matte leather. `amount` is
 * the book's wear, 0 to 1.
 */
export function paintWear(p: Painter, leather: string, amount: number, zones: { x: number; y: number; w: number; h: number }[]): void {
  const pale = mixHex(leather, RUBBED, 0.75);
  for (const zone of zones) {
    const patches = Math.ceil((amount * 26 * Math.max(zone.w, zone.h)) / Math.max(p.w, 1)) + 2;
    for (let i = 0; i < patches; i++) {
      const x = zone.x + p.random() * zone.w;
      const y = zone.y + p.random() * zone.h;
      const r = Math.min(zone.w, zone.h) * (0.35 + p.random() * 0.9);
      const strength = amount * (0.35 + p.random() * 0.5);
      // Rubbing runs along an edge, so each patch is a streak along its zone, not a round spot.
      const stretch = 1.5 + p.random() * 2.5;
      const [sx, sy] = zone.w > zone.h ? [stretch, 1] : [1, stretch];
      const fade = p.color.createRadialGradient(0, 0, 0, 0, 0, r);
      fade.addColorStop(0, pale);
      fade.addColorStop(1, `${pale}00`);
      p.color.save();
      p.color.translate(x, y);
      p.color.scale(sx, sy);
      p.color.globalAlpha = strength;
      p.color.fillStyle = fade;
      p.color.fillRect(-r, -r, r * 2, r * 2);
      p.color.restore();
      p.data.save();
      p.data.globalAlpha = strength * 0.7;
      p.data.fillStyle = dataStyle(0.88, 0);
      p.data.beginPath();
      p.data.ellipse(x, y, r * 0.7 * sx, r * 0.7 * sy, 0, 0, Math.PI * 2);
      p.data.fill();
      p.data.restore();
    }
  }
}

/** A few fine scratches and scuffs anywhere on the part. */
export function paintScratches(p: Painter, leather: string, amount: number): void {
  p.color.save();
  p.color.strokeStyle = mixHex(leather, RUBBED, 0.6);
  for (let i = 0; i < Math.round(amount * 14); i++) {
    const x = p.random() * p.w;
    const y = p.random() * p.h;
    const length = p.w * (0.04 + p.random() * 0.16);
    const angle = p.random() * Math.PI;
    p.color.globalAlpha = 0.15 + p.random() * 0.3;
    p.color.lineWidth = Math.max(p.w / 500, 0.6) * (0.5 + p.random());
    p.color.beginPath();
    p.color.moveTo(x, y);
    p.color.quadraticCurveTo(x + Math.cos(angle) * length * 0.5 + (p.random() - 0.5) * length * 0.2, y + Math.sin(angle) * length * 0.5, x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    p.color.stroke();
  }
  p.color.restore();
}

/** A line pressed into the leather with a hot tool and no gold: dark, with a lit lower lip. */
export function blindLine(p: Painter, x0: number, y0: number, x1: number, y1: number, width: number): void {
  const stroke = (style: string, shift: number, w: number) => {
    p.color.strokeStyle = style;
    p.color.lineWidth = w;
    p.color.beginPath();
    p.color.moveTo(x0 + shift, y0 + shift);
    p.color.lineTo(x1 + shift, y1 + shift);
    p.color.stroke();
  };
  stroke('rgba(0,0,0,0.42)', 0, width);
  stroke('rgba(255,240,215,0.1)', width * 0.7, width * 0.4);
}

let scratch: HTMLCanvasElement | null = null;

/**
 * Gold leaf: draws `draw` in gold on colour and as smooth metal on data, with gaps worn into
 * both. More wear, more gaps and duller gold.
 */
export function gilt(p: Painter, wear: number, draw: (ctx: CanvasRenderingContext2D) => void): void {
  scratch ??= makeCanvas(1, 1);
  scratch.width = p.w;
  scratch.height = p.h;
  const ctx = scratch.getContext('2d')!;
  ctx.fillStyle = ctx.strokeStyle = p.metalGilt ? GOLD : mixHex(GOLD, '#e8cf8a', 0.25);
  // A title along the spine turns the canvas; the wear and the metal pass must not turn with it.
  ctx.save();
  draw(ctx);
  ctx.restore();
  // Wear the leaf away in specks.
  ctx.globalCompositeOperation = 'destination-out';
  const specks = Math.round(((wear * p.w * p.h) / 900) * 1.4);
  for (let i = 0; i < specks; i++) {
    ctx.globalAlpha = 0.3 + p.random() * 0.7;
    ctx.beginPath();
    ctx.arc(p.random() * p.w, p.random() * p.h, Math.max(p.w / 300, 0.7) * (0.5 + p.random() * 2.2), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  p.color.save();
  p.color.globalAlpha = 1 - wear * 0.3;
  p.color.drawImage(scratch, 0, 0);
  p.color.restore();
  // The same shape, recoloured as roughness and metalness.
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = p.metalGilt ? dataStyle(0.38, 0.55) : dataStyle(0.5, 0);
  ctx.fillRect(0, 0, p.w, p.h);
  ctx.globalCompositeOperation = 'source-over';
  p.data.drawImage(scratch, 0, 0);
}

const grainMaps = new Map<number, THREE.Texture>();

/** The pebbled, creased surface of leather, shared by every book through its second UV set. */
export function grainNormalMap(q: Quality): THREE.Texture {
  const cached = grainMaps.get(q.textureScale);
  if (cached) return cached;
  const n = 256 * q.textureScale;
  const pebble = tilingNoise(n, 40, 2, 3);
  const crease = tilingNoise(n, 7, 3, 5);
  const height = new Float32Array(n * n);
  // Creases are the valleys of a ridged noise; the pebble sits on top.
  for (let i = 0; i < height.length; i++) height[i] = pebble[i] * 0.55 + Math.abs(crease[i] * 2 - 1) * 0.45;
  const tex = normalTexture(height, n, 2.6);
  tex.channel = 1;
  grainMaps.set(q.textureScale, tex);
  return tex;
}
