/** Marbled paper, as binders use for endpapers and the sides of cheaper bindings. */
import { rng } from '../core/random';

export interface Blob {
  /** Centre and radius, as fractions of the sheet's width. */
  x: number;
  y: number;
  r: number;
  color: 0 | 1 | 2 | 3;
}

/** Where the drops of colour land: large ones first, so small ones sit on top. Pure. */
export function marblingBlobs(count: number, seed: number): Blob[] {
  const random = rng(seed);
  return Array.from({ length: count }, (_, i) => {
    const t = count > 1 ? i / (count - 1) : 0;
    return {
      x: random(),
      y: random(),
      r: (0.12 + (0.008 - 0.12) * t) * (0.75 + random() * 0.5),
      color: (i % 4) as Blob['color'],
    };
  });
}

export function drawMarbling(ctx: CanvasRenderingContext2D, w: number, h: number, palette: readonly string[], seed: number): void {
  ctx.fillStyle = palette[0];
  ctx.fillRect(0, 0, w, h);
  const random = rng(seed + 1);
  ctx.lineWidth = Math.max(w / 400, 0.5);
  ctx.strokeStyle = 'rgba(255, 244, 220, 0.4)';
  for (const blob of marblingBlobs(420, seed)) {
    ctx.beginPath();
    ctx.ellipse(blob.x * w, blob.y * h, blob.r * w * 0.6, blob.r * w * 0.6 * (0.55 + random() * 0.45), random() * Math.PI, 0, Math.PI * 2);
    ctx.fillStyle = palette[blob.color];
    ctx.fill();
    ctx.stroke(); // the pale vein where one colour pushed against the next
  }
  // A century of browning.
  ctx.fillStyle = 'rgba(60, 40, 20, 0.58)';
  ctx.fillRect(0, 0, w, h);
}
