import * as THREE from 'three';
import type { LineKind, Terminal } from './terminal';
import { SCREEN_PAD } from './screenMapping';

export const PHOSPHOR = {
  text: '#8CFF5A',
  bright: '#D4FFB8',
  dim: '#3C9B3A',
  tube: '#030A04',
  /** Block-art name: a touch above text level; large solid areas glare if pushed further. */
  logo: '#8EF060',
  /** Tagline: slightly whiter than text, well short of `bright`. */
  tagline: '#B2FF8A',
  /** Inverse-video bar: dimmer than text so bloom doesn't swallow the dark glyphs. */
  select: '#4FB83A',
} as const;

const KIND_COLOR: Record<Exclude<LineKind, 'select'>, string> = {
  text: PHOSPHOR.text,
  dim: PHOSPHOR.dim,
  bright: PHOSPHOR.tagline,
  logo: PHOSPHOR.logo,
};

const FONT_FAMILY = `'VGA', ui-monospace, Consolas, monospace`;
/** VGA 9×16 glyph advance as a fraction of the font size. */
const ADVANCE = 9 / 16;

export interface TerminalCanvas {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  draw(t: Terminal): void;
}

/**
 * Draws the terminal on a fixed glyph grid inset by SCREEN_PAD. The font size is chosen so one
 * glyph advance equals one cell, then stretched vertically so block characters tile row to row.
 * `cap` is the widest the canvas may be, in pixels.
 */
export function createTerminalCanvas(maxWidth: number, aspect: number, cap = 1024): TerminalCanvas {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(Math.min(cap, maxWidth));
  canvas.height = Math.round(canvas.width / aspect);
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  function draw(t: Terminal) {
    const W = canvas.width;
    const H = canvas.height;
    const x0 = Math.round(W * SCREEN_PAD);
    const y0 = Math.round(H * SCREEN_PAD);
    const cellW = (W - 2 * x0) / t.cols;
    const cellH = (H - 2 * y0) / t.rows;
    const size = cellW / ADVANCE;
    const sy = cellH / size;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PHOSPHOR.tube;
    ctx.fillRect(0, 0, W, H);
    ctx.font = `${size}px ${FONT_FAMILY}`;
    ctx.textBaseline = 'top';
    ctx.shadowBlur = Math.max(2, cellW * 0.35);

    const lines = t.view();
    lines.forEach((line, row) => {
      const y = Math.round(y0 + row * cellH);
      if (line.kind === 'select') {
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = PHOSPHOR.select;
        ctx.fillRect(x0, y, Math.round(cellW * Math.max(line.text.length + 2, 18)), Math.ceil(cellH));
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = PHOSPHOR.tube;
      } else {
        ctx.fillStyle = KIND_COLOR[line.kind];
        ctx.shadowColor =
          line.kind === 'dim' ? 'transparent' : line.kind === 'logo' ? 'rgba(142,240,96,0.4)' : 'rgba(140,255,90,0.55)';
      }
      ctx.setTransform(1, 0, 0, sy, 0, 0);
      ctx.fillText(line.text, x0, y / sy);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    });

    // Block cursor: after the prompt when idle, after the line being typed when busy.
    if (t.cursorOn && lines.length) {
      const row = lines.length - 1;
      const col = Math.min(lines[row].text.length, t.cols - 1);
      ctx.shadowColor = 'rgba(140,255,90,0.6)';
      ctx.fillStyle = PHOSPHOR.text;
      const cy = Math.round(y0 + row * cellH + cellH * 0.78);
      ctx.fillRect(Math.round(x0 + col * cellW), cy, Math.ceil(cellW), Math.max(2, Math.round(cellH * 0.16)));
    }
    ctx.shadowColor = 'transparent';
    texture.needsUpdate = true;
  }

  return { canvas, texture, draw };
}
