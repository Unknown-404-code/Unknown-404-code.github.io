import { describe, expect, it } from 'vitest';
import { renderLogo } from '../src/screen/asciiLogo';

const only = (lines: string[], chars: string) => lines.join('').split('').every((c) => chars.includes(c));

describe('renderLogo', () => {
  it('uses the wide shaded font when it fits', () => {
    const lines = renderLogo('JANE DOE', 64);
    expect(lines.length).toBe(6);
    expect(only(lines, '█░ ')).toBe(true);
    expect(lines.join('')).toContain('░');
  });

  it('placeholder fits 64 cols', () => {
    const lines = renderLogo('[YOUR NAME]', 64);
    expect(lines.length).toBeGreaterThan(0);
    for (const l of lines) expect(l.length).toBeLessThanOrEqual(64);
  });

  it('compact logo fits 40 cols', () => {
    const lines = renderLogo('[YOUR NAME]', 40, 9);
    expect(only(lines, '▀▄█ ')).toBe(true);
    for (const l of lines) expect(l.length).toBeLessThanOrEqual(40);
    expect(lines.length).toBeLessThanOrEqual(9);
  });

  it('respects maxRows', () => {
    const lines = renderLogo('JANE DOE', 64, 3);
    expect(lines.length).toBeLessThanOrEqual(3);
  });

  it('never exceeds maxCols', () => {
    for (const name of ['A'.repeat(40), 'José García', 'x', 'ANNA MARIA DE LA CRUZ']) {
      for (const cols of [40, 64]) {
        for (const l of renderLogo(name, cols)) expect(l.length).toBeLessThanOrEqual(cols);
      }
    }
  });

  it('falls back to plain text for unsupported characters', () => {
    const lines = renderLogo('José', 64);
    expect(lines.join(' ')).toContain('JOS');
    expect(only(lines, '█░▀▄')).toBe(false);
  });

  it('lowercase is uppercased', () => {
    expect(renderLogo('jane', 64)).toEqual(renderLogo('JANE', 64));
  });

  it('has no trailing spaces', () => {
    for (const l of renderLogo('JANE DOE', 64)) expect(l).toBe(l.trimEnd());
  });
});

describe('renderLogo stacking', () => {
  it('stacks a long name in the big font when two lines fit the row budget', () => {
    const lines = renderLogo('Yazan Mohammed', 64, 12);
    expect(lines.length).toBe(12);
    expect(only(lines, '█░ ')).toBe(true);
    for (const l of lines) expect(l.length).toBeLessThanOrEqual(64);
  });
});
