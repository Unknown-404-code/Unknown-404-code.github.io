import { describe, expect, it } from 'vitest';
import { BAND_SHARE, spineLayout } from '../src/book/spineLayout';

const mono = (text: string) => text.length * 0.7;
const base = { heightPx: 1024, widthPx: 260, bands: 5 as const, measure: mono, minAcrossPx: 34 };

describe('spineLayout', () => {
  it('puts five bands inside the spine, in order', () => {
    const l = spineLayout({ ...base, title: 'Lantern' });
    expect(l.bands).toHaveLength(5);
    expect(l.bands[0]).toBeGreaterThan(BAND_SHARE);
    expect(l.bands[4]).toBeLessThan(1 - BAND_SHARE);
    expect([...l.bands].sort((a, b) => a - b)).toEqual(l.bands);
  });

  it('runs a short title across the second compartment', () => {
    const l = spineLayout({ ...base, title: 'Lantern' });
    expect(l.title.mode).toBe('across');
    expect(l.title.lines).toEqual(['Lantern']);
    expect(l.titleBox.top).toBeGreaterThan(l.bands[0]);
    expect(l.titleBox.bottom).toBeLessThan(l.bands[1]);
  });

  it('splits two words onto two lines', () => {
    expect(spineLayout({ ...base, title: 'Paper Trail' }).title.lines).toEqual(['Paper', 'Trail']);
  });

  it('runs a long title along the spine and keeps two bands', () => {
    const l = spineLayout({ ...base, title: 'A Very Long Project Title' });
    expect(l.title.mode).toBe('along');
    expect(l.title.lines).toEqual(['A Very Long Project Title']);
    expect(l.bands).toHaveLength(2);
    expect(l.titleBox.top).toBeGreaterThan(l.bands[0]);
    expect(l.titleBox.bottom).toBeLessThan(l.bands[1]);
  });

  it('never lets the title leave its box, even on a slimmed spine', () => {
    for (const title of ['I', 'Lantern', 'Tidewatch', 'x'.repeat(500), 'مشروع', '']) {
      for (const widthPx of [260, 156]) {
        const l = spineLayout({ ...base, widthPx, title });
        const boxPx = (l.titleBox.bottom - l.titleBox.top) * 1024;
        const widest = Math.max(0, ...l.title.lines.map(mono)) * l.title.px;
        if (l.title.mode === 'across') {
          expect(widest).toBeLessThanOrEqual(widthPx);
          expect(l.title.lines.length * l.title.px).toBeLessThanOrEqual(boxPx);
        } else {
          expect(widest).toBeLessThanOrEqual(boxPx);
          expect(l.title.px).toBeLessThanOrEqual(widthPx);
        }
      }
    }
  });

  it('never cuts an emoji in half', () => {
    const loneSurrogate = /[�-�](?![�-�])|(?<![�-�])[�-�]/;
    expect(spineLayout({ ...base, title: '🚀 Rocket' }).title.lines).toEqual(['🚀', 'Rocket']);
    for (const count of [150, 151]) {
      const cut = spineLayout({ ...base, title: 'x' + '🚀'.repeat(count) }).title.lines[0];
      expect(cut.endsWith('…')).toBe(true);
      expect(loneSurrogate.test(cut)).toBe(false);
    }
  });

  it('cuts an absurd title with an ellipsis', () => {
    const l = spineLayout({ ...base, title: 'x'.repeat(500) });
    expect(l.title.lines[0].endsWith('…')).toBe(true);
    expect(l.title.px).toBeCloseTo(0.024 * 1024);
  });

  it('gives an empty title no lines', () => {
    expect(spineLayout({ ...base, title: '' }).title.lines).toEqual([]);
  });

  it('gives a smooth spine rules but no bands', () => {
    const l = spineLayout({ ...base, bands: 0, title: 'Orchard' });
    expect(l.bands).toEqual([]);
    expect(l.rules).toHaveLength(4);
  });

  it('puts rules at every band on a banded spine', () => {
    const l = spineLayout({ ...base, title: 'Lantern' });
    expect(l.rules).toEqual(l.bands);
  });

  it('obeys a forced mode', () => {
    expect(spineLayout({ ...base, title: 'Lantern', force: 'along' }).title.mode).toBe('along');
    expect(spineLayout({ ...base, title: 'A Very Long Project Title', force: 'across' }).title.mode).toBe('across');
  });

  it('keeps tool boxes clear of the title box and inside the spine', () => {
    for (const title of ['Lantern', 'A Very Long Project Title']) {
      const l = spineLayout({ ...base, title });
      expect(l.toolBoxes.length).toBeLessThanOrEqual(3);
      for (const [top, bottom] of l.toolBoxes) {
        expect(bottom <= l.titleBox.top || top >= l.titleBox.bottom).toBe(true);
        expect(top).toBeGreaterThanOrEqual(0);
        expect(bottom).toBeLessThanOrEqual(1);
        expect(bottom).toBeGreaterThan(top);
      }
    }
  });
});
