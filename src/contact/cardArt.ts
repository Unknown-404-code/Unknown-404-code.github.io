/** The contact card's face: a ruled index card with a name at its head and one typed line per entry. */
import { mottle } from '../book/leather';
import { INK, STOCKS } from '../book/stocks';
import type { ContactEntry } from '../config/contact';
import { cardRows, fitText, HEAD } from './cardLayout';

const STOCK = STOCKS.find((s) => s.name === 'cream')!.paper;
const RULE = 'rgba(96, 132, 158, 0.55)';
const HEAD_RULE = 'rgba(176, 58, 46, 0.7)';
/** Left margin, where the values start, and the right margin, as fractions of the card's width. */
const MARGIN = 0.06;
const VALUE_X = 0.25;

/** Paints the whole card. `marked` is the row under the pointer, or -1. */
export function drawCard(ctx: CanvasRenderingContext2D, W: number, H: number, heading: string, contacts: ContactEntry[], marked: number): void {
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = STOCK;
  ctx.fillRect(0, 0, W, H);
  // Handled for years: uneven tone, and browner toward the edges.
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = 0.18;
  ctx.drawImage(mottle(), 0, 0, W, H);
  ctx.globalAlpha = 1;
  const edge = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
  edge.addColorStop(0, 'rgba(255, 255, 255, 1)');
  edge.addColorStop(1, 'rgba(196, 168, 120, 1)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';

  const hair = Math.max(H * 0.004, 1);
  const rows = cardRows(contacts.length);
  ctx.fillStyle = HEAD_RULE;
  ctx.fillRect(0, H * (HEAD - 0.035), W, hair * 1.5);
  ctx.fillStyle = RULE;
  for (const r of rows) ctx.fillRect(0, H * r.baseline + hair * 2, W, hair);

  ctx.fillStyle = INK;
  ctx.textBaseline = 'alphabetic';
  const face = (size: number, family: string) => (ctx.font = `${size}px ${family}`);
  const fitted = (text: string, family: string, start: number, max: number) =>
    face(fitText((size) => (face(size, family), ctx.measureText(text).width), max, start), family);

  fitted(heading, '"IM Fell English SC", serif', H * 0.13, W * (1 - MARGIN * 2));
  ctx.fillText(heading, W * MARGIN, H * (HEAD - 0.075));

  rows.forEach((r, i) => {
    const size = (r.bottom - r.top) * H * 0.46;
    const y = H * r.baseline;
    fitted(contacts[i].label.toUpperCase(), '"Courier Prime", monospace', size * 0.62, W * (VALUE_X - MARGIN - 0.02));
    ctx.globalAlpha = 0.7;
    ctx.fillText(contacts[i].label.toUpperCase(), W * MARGIN, y);
    ctx.globalAlpha = 1;
    fitted(contacts[i].value, '"Courier Prime", monospace', size, W * (1 - VALUE_X - MARGIN));
    ctx.fillText(contacts[i].value, W * VALUE_X, y);
    if (i === marked) ctx.fillRect(W * VALUE_X, y + hair * 4, ctx.measureText(contacts[i].value).width, hair * 2);
  });
}
