import { describe, expect, it } from 'vitest';
import { layoutFace, wrapLines, type LayoutBlock, type Placed } from '../src/book/pageLayout';

const size = { w: 1000, h: 1300, basePx: 44 };
const aspect = () => 1.6;
const text = (t: string): LayoutBlock => ({ kind: 'text', text: t });
const image = (src = 'a.png'): LayoutBlock => ({ kind: 'image', src, alt: 'a' });

/** A placed block's corners on the page, rotation included, in page fractions scaled to pixels. */
function corners(p: Placed) {
  const r = (p.rot * Math.PI) / 180;
  const hw = (p.w * size.w) / 2;
  const hh = (p.h * size.h) / 2;
  return [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].map(([x, y]) => [p.x * size.w + x * Math.cos(r) - y * Math.sin(r), p.y * size.h + x * Math.sin(r) + y * Math.cos(r)]);
}
const expectInside = (placed: Placed[]) => {
  for (const p of placed) {
    for (const [x, y] of corners(p)) {
      expect(x).toBeGreaterThanOrEqual(-0.5);
      expect(x).toBeLessThanOrEqual(size.w + 0.5);
      expect(y).toBeGreaterThanOrEqual(-0.5);
      expect(y).toBeLessThanOrEqual(size.h + 0.5);
    }
  }
};
const mixed = [text('a short scrap of text about the project'), image(), text('another scrap, a little longer than the first one was'), image('b.png')];

describe('wrapLines', () => {
  it('wraps on word boundaries', () => {
    expect(wrapLines('one two three four', 8)).toEqual(['one two', 'three', 'four']);
  });
  it('hard-splits a word longer than a line', () => {
    expect(wrapLines('abcdefghij', 4)).toEqual(['abcd', 'efgh', 'ij']);
  });
  it('keeps paragraph breaks', () => {
    expect(wrapLines('one\ntwo', 8)).toEqual(['one', 'two']);
  });
});

describe('layoutFace', () => {
  it('keeps every block on the page, rotation included', () => {
    expectInside(layoutFace(mixed, size, 'seed', aspect));
  });
  it('tilts every block, within limits', () => {
    for (const p of layoutFace(mixed, size, 'seed', aspect)) {
      expect(Math.abs(p.rot)).toBeGreaterThanOrEqual(1.5);
      expect(Math.abs(p.rot)).toBeLessThanOrEqual(6);
    }
  });
  it('gives the same seed the same layout and a different seed another', () => {
    expect(layoutFace(mixed, size, 'one', aspect)).toEqual(layoutFace(mixed, size, 'one', aspect));
    expect(layoutFace(mixed, size, 'one', aspect)).not.toEqual(layoutFace(mixed, size, 'two', aspect));
  });
  it('does not stack blocks on top of each other', () => {
    const placed = layoutFace(mixed, size, 'seed', aspect);
    placed.forEach((a, i) => {
      placed.slice(i + 1).forEach((b) => {
        const overlapY = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
        expect(overlapY).toBeLessThanOrEqual(0.15 * Math.min(a.h, b.h));
      });
    });
  });
  it('respects an override exactly', () => {
    const [p] = layoutFace([{ kind: 'text', text: 'hi', at: { x: 0.5, y: 0.4, w: 0.6, rot: 3 } }], size, 'seed', aspect);
    expect(p).toMatchObject({ x: 0.5, y: 0.4, w: 0.6, rot: 3 });
  });
  it('shrinks a 2,000-character block, keeps it inside and marks only what it cuts', () => {
    const [p] = layoutFace([text('word '.repeat(400))], size, 'seed', aspect);
    expectInside([p]);
    expect(p.fontPx!).toBeLessThan(size.basePx);
    expect(p.fontPx!).toBeGreaterThanOrEqual(size.basePx * 0.55 - 1e-6);
    const widthFits = p.lines!.every((l) => l.length * p.fontPx! * 0.6 <= p.w * size.w);
    expect(widthFits).toBe(true);
    expect(p.clipped).toBe(true);
    expect(p.lines!.at(-1)!.endsWith('…')).toBe(true);
  });
  it('does not mark a short block as clipped or shrink it', () => {
    const [p] = layoutFace([text('short')], size, 'seed', aspect);
    expect(p.clipped).toBeFalsy();
    expect(p.fontPx).toBe(size.basePx);
  });
  it('keeps ten blocks on one page', () => {
    const blocks = Array.from({ length: 10 }, (_, i) => (i % 2 ? image() : text('a scrap of text that wraps across more than one line of the scrap')));
    expectInside(layoutFace(blocks, size, 'seed', aspect));
  });
  it('keeps a very wide image inside with its aspect', () => {
    const [p] = layoutFace([image()], size, 'seed', () => 10);
    expectInside([p]);
    expect((p.w * size.w) / (p.h * size.h)).toBeCloseTo(10, 0);
  });
  it('keeps a very tall image inside with its aspect', () => {
    const [p] = layoutFace([image()], size, 'seed', () => 0.1);
    expectInside([p]);
    expect((p.w * size.w) / (p.h * size.h)).toBeCloseTo(0.1, 1);
  });
  it('gives an empty page an empty layout', () => {
    expect(layoutFace([], size, 'seed', aspect)).toEqual([]);
  });
  it('lays out link scraps', () => {
    const placed = layoutFace([{ kind: 'link', label: 'see it live', url: 'https://e.com' }], size, 'seed', aspect);
    expect(placed[0].lines).toEqual(['see it live']);
  });
});
