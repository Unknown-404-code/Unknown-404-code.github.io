import { afterEach, describe, expect, it, vi } from 'vitest';
import { gilt, type Painter } from '../src/book/leather';

/** A stand-in 2D context that only tracks how far the drawing has been shifted. */
function fakeContext() {
  const saved: number[] = [];
  const fills: number[] = [];
  const ctx = {
    shift: 0,
    save: () => saved.push(ctx.shift),
    restore: () => (ctx.shift = saved.pop() ?? 0),
    translate: (x: number) => (ctx.shift += x),
    rotate: () => {},
    beginPath: () => {},
    arc: () => {},
    fill: () => {},
    fillText: () => {},
    drawImage: () => {},
    /** Records the shift in force for each filled rectangle. */
    fillRect: () => fills.push(ctx.shift),
  };
  return { ctx, fills };
}

describe('gilt', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('does not let a rotated title shift the gold that is laid after it', () => {
    const scratch = fakeContext();
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => scratch.ctx }) });
    const painter = { color: fakeContext().ctx, data: fakeContext().ctx, w: 100, h: 400, random: () => 0.5, metalGilt: true } as unknown as Painter;

    gilt(painter, 0.5, (ctx) => {
      ctx.translate(50, 200);
      ctx.rotate(Math.PI / 2);
      ctx.fillText('ALONG THE SPINE', 0, 0);
    });

    // The one rectangle filled is the whole-canvas pass that turns the shape into metal.
    expect(scratch.fills).toEqual([0]);
  });
});
