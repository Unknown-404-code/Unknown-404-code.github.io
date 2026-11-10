/** Marbled paper, as binders use for endpapers and the sides of cheaper bindings. */
import { rng } from '../core/random';
import { makeCanvas } from '../core/textures';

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

/**
 * Drags a comb through the wet colour. Rows slide sideways (`rows` true) or columns slide down,
 * furthest under each tine. `zigzag` pulls every other tine the opposite way.
 */
function comb(sheet: HTMLCanvasElement, rows: boolean, tines: number, reach: number, zigzag: boolean): void {
  const { width: w, height: h } = sheet;
  const wet = makeCanvas(w, h);
  wet.getContext('2d')!.drawImage(sheet, 0, 0);
  const ctx = sheet.getContext('2d')!;
  const lines = rows ? h : w;
  const travel = rows ? w : h;
  for (let i = 0; i < lines; i++) {
    const at = (i / lines) * tines;
    const tine = Math.floor(at);
    const near = 1 - Math.abs((at - tine) * 2 - 1);
    const shift = reach * travel * near ** 3 * (zigzag && tine % 2 ? -1 : 1);
    // Drawn twice so what slides off one side comes back on the other.
    for (const wrap of [0, shift > 0 ? -travel : travel]) {
      if (rows) ctx.drawImage(wet, 0, i, w, 1, shift + wrap, i, w, 1);
      else ctx.drawImage(wet, i, 0, 1, h, i, shift + wrap, 1, h);
    }
  }
}

export function drawMarbling(ctx: CanvasRenderingContext2D, w: number, h: number, palette: readonly string[], seed: number): void {
  const sheet = makeCanvas(w, h);
  const wet = sheet.getContext('2d')!;
  wet.fillStyle = palette[0];
  wet.fillRect(0, 0, w, h);
  const random = rng(seed + 1);
  wet.lineWidth = Math.max(w / 400, 0.5);
  wet.strokeStyle = 'rgba(255, 244, 220, 0.4)';
  for (const blob of marblingBlobs(420, seed)) {
    wet.beginPath();
    wet.ellipse(blob.x * w, blob.y * h, blob.r * w * 0.6, blob.r * w * 0.6 * (0.55 + random() * 0.45), random() * Math.PI, 0, Math.PI * 2);
    wet.fillStyle = palette[blob.color];
    wet.fill();
    wet.stroke(); // the pale vein where one colour pushed against the next
  }
  // Raked up and down into stripes, then combed across into scallops, as a binder's marbler does.
  comb(sheet, false, 9, 0.45, true);
  comb(sheet, true, Math.round((22 * h) / w), 0.07, false);
  ctx.drawImage(sheet, 0, 0, w, h);
  // A century of browning.
  ctx.fillStyle = 'rgba(60, 40, 20, 0.58)';
  ctx.fillRect(0, 0, w, h);
}
