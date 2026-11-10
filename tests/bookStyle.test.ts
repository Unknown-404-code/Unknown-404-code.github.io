import { describe, expect, it } from 'vitest';
import { bookStyle } from '../src/book/bookStyle';
import type { Project } from '../src/config/projects';
import { colorDistance } from '../src/core/color';

const p = (id: string, cover: Partial<Project['cover']> = {}): Project => ({
  id,
  title: id,
  summary: '',
  cover: { color: '#6b1f1f', ...cover },
  pages: [],
  links: [],
});

describe('bookStyle', () => {
  it('is the same on every call', () => {
    expect(bookStyle(p('a'), 2)).toEqual(bookStyle(p('a'), 2));
  });

  it('neighbours differ in at least two of binding, bands, tool and edges', () => {
    for (let i = 0; i < 12; i++) {
      const a = bookStyle(p('x'), i);
      const b = bookStyle(p('x'), i + 1);
      const same = (['binding', 'bands', 'tool', 'edges'] as const).filter((k) => a[k] === b[k]).length;
      expect(same).toBeLessThanOrEqual(2);
    }
  });

  it('keeps wear and fade in range', () => {
    for (const id of ['a', 'b', 'c', 'lantern', 'orchard', 'tidewatch']) {
      const s = bookStyle(p(id), 0);
      expect(s.wear).toBeGreaterThanOrEqual(0.25);
      expect(s.wear).toBeLessThanOrEqual(0.9);
      expect(s.fade).toBeGreaterThanOrEqual(0.05);
      expect(s.fade).toBeLessThanOrEqual(0.35);
    }
  });

  it('gives different projects different wear', () => {
    expect(bookStyle(p('lantern'), 0).wear).not.toBe(bookStyle(p('orchard'), 0).wear);
  });

  it('lets the config override anything', () => {
    const cover = { binding: 'quarter', bands: 0, label: null, edges: 'gilt', wear: 0.1, tool: 'none' } as const;
    expect(bookStyle(p('a', cover), 0)).toMatchObject(cover);
  });

  it('takes the leather colour from the cover', () => {
    expect(bookStyle(p('a', { color: '#1c2f52' }), 1).leather).toBe('#1c2f52');
  });

  it('always labels a leather too pale for gilt lettering to read on', () => {
    for (const color of ['#ffffff', '#e8dcc0']) {
      for (let i = 0; i < 5; i++) expect(bookStyle(p('a', { color }), i).label).not.toBeNull();
    }
  });

  it('never picks a label close to the leather, even for black or white', () => {
    for (const color of ['#000000', '#ffffff', '#6b1d1b', '#20382a', '#1a1512', '#7a5a34']) {
      for (let i = 0; i < 5; i++) {
        const s = bookStyle(p('a', { color }), i);
        if (s.label) expect(colorDistance(s.label, color)).toBeGreaterThanOrEqual(60);
      }
    }
  });

  it('carries a four-colour marbling palette and a cloth colour', () => {
    const s = bookStyle(p('a'), 3);
    expect(s.marbling).toHaveLength(4);
    expect(s.cloth).toMatch(/^#[0-9a-f]{6}$/);
  });
});
