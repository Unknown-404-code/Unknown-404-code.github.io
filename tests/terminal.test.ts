import { describe, expect, it, vi } from 'vitest';
import { Terminal, type TerminalEffect } from '../src/screen/terminal';
import type { SiteContent } from '../src/config/site';

const site: SiteContent = {
  name: 'JANE DOE',
  tagline: 'Builds things in the dark',
  prompt: 'C:\\>',
  menu: [
    { id: 'projects', label: 'projects', comingSoon: 'projects: coming soon.' },
    { id: 'certifications', label: 'certifications', comingSoon: 'certifications: coming soon.' },
    { id: 'about', label: 'about', comingSoon: 'about: coming soon.' },
    { id: 'contact', label: 'contact', station: 'phone', comingSoon: 'contact: coming soon.' },
  ],
  help: { help: 'List commands', about: 'Who I am', clear: 'Clear the screen', date: 'Print the current date' },
  whoami: 'guest',
  credits: [{ title: 'Retro CRT Computer', author: 'MadeByYeshe', license: 'CC BY 4.0' }],
  classicUrl: '/classic.html',
};

function make(cols = 64, rows = 22) {
  const onEffect = vi.fn<(e: TerminalEffect) => void>();
  const t = new Terminal({ cols, rows, site, onEffect, now: () => new Date(2026, 10, 7) });
  return { t, onEffect };
}

function booted(cols = 64, rows = 22) {
  const m = make(cols, rows);
  m.t.boot();
  m.t.finishTyping();
  return m;
}

const texts = (t: Terminal) => t.view().map((l) => l.text);
const typeLine = (t: Terminal, s: string) => {
  for (const ch of s) t.typeChar(ch);
};

describe('Terminal', () => {
  it('boot ends with prompt and menu', () => {
    const { t } = booted();
    const v = texts(t);
    expect(v[v.length - 1].startsWith('C:\\>')).toBe(true);
    for (const m of site.menu) expect(v.some((l) => l.includes(m.label))).toBe(true);
    expect(t.menuIndex).toBe(0);
    expect(t.busy).toBe(false);
  });

  it('boot shows the logo and tagline on the home screen', () => {
    const { t } = booted();
    const v = t.view();
    expect(v.some((l) => l.kind === 'logo')).toBe(true);
    expect(v.some((l) => l.text.includes('Builds things in the dark'))).toBe(true);
  });

  it('view never exceeds rows or cols', () => {
    for (const [c, r] of [[64, 22], [40, 18]]) {
      const { t } = booted(c, r);
      expect(t.view().length).toBeLessThanOrEqual(r);
      for (const l of t.view()) expect(l.text.length).toBeLessThanOrEqual(c);
    }
  });

  it('scrolls back to output that no longer fits, and a new command returns to the bottom', () => {
    const { t } = booted();
    t.run('clear');
    t.run('date');
    t.say(Array.from({ length: 40 }, (_, i) => `line ${i}`));
    t.finishTyping();
    expect(texts(t)[0]).toContain('more above');
    expect(texts(t)).not.toContain('line 0');
    t.scroll(1000); // clamps at the top
    expect(texts(t)).toContain('line 0');
    expect(texts(t)[0]).toContain('more below');
    expect(t.view().length).toBeLessThanOrEqual(22);
    t.scroll(-1000);
    expect(texts(t)).toContain('line 39');
    t.scroll(1000);
    t.run('date');
    t.finishTyping();
    expect(texts(t).some((l) => l.startsWith('Current date'))).toBe(true);
  });

  it('keeps the whole logo and the tagline on the home screen, even when narrow', () => {
    for (const [c, r] of [[64, 22], [40, 18], [34, 20]]) {
      const { t } = booted(c, r);
      const v = t.view();
      const logoRows = v.filter((l) => l.kind === 'logo').length;
      const all = (t as unknown as { out: { kind: string }[] }).out.filter((l) => l.kind === 'logo').length;
      expect(logoRows).toBe(all);
      expect(v.some((l) => l.text.includes('Builds things'))).toBe(true);
      expect(v.some((l) => l.text.includes('more above'))).toBe(false); // boot lines alone never show the hint
    }
  });

  it('does not scroll or show a hint when the output fits', () => {
    const { t } = booted();
    t.run('clear');
    const before = texts(t);
    t.scroll(5);
    expect(texts(t)).toEqual(before);
    expect(before.some((l) => l.includes('more above'))).toBe(false);
  });

  it('tick releases boot output over time', () => {
    const { t } = make();
    t.boot();
    expect(t.busy).toBe(true);
    for (let i = 0; i < 400 && t.busy; i++) t.tick(16);
    expect(t.busy).toBe(false);
    expect(texts(t).at(-1)?.startsWith('C:\\>')).toBe(true);
  });

  it('ignores typing while busy', () => {
    const { t } = make();
    t.boot();
    t.typeChar('x');
    expect(t.input).toBe('');
  });

  it('finishTyping twice is harmless', () => {
    const { t } = booted();
    const before = texts(t);
    t.finishTyping();
    expect(texts(t)).toEqual(before);
  });

  it('unknown command', () => {
    const { t } = booted();
    t.run('foo');
    t.finishTyping();
    expect(texts(t)).toContain('Bad command or file name');
  });

  it('commands are trimmed and case-insensitive', () => {
    const { t } = booted();
    t.run('  ABOUT ');
    t.finishTyping();
    expect(texts(t)).toContain('about: coming soon.');
  });

  it('echoes the command after the prompt', () => {
    const { t } = booted();
    t.run('about');
    t.finishTyping();
    expect(texts(t)).toContain('C:\\>about');
  });

  it('section without station emits no goto', () => {
    const { t, onEffect } = booted();
    t.run('about');
    expect(onEffect).not.toHaveBeenCalled();
  });

  it('section with station emits goto', () => {
    const { t, onEffect } = booted();
    t.run('contact');
    expect(onEffect).toHaveBeenCalledWith({ type: 'goto', station: 'phone' });
  });

  it('credits emits credits effect', () => {
    const { t, onEffect } = booted();
    t.run('credits');
    t.finishTyping();
    expect(onEffect).toHaveBeenCalledWith({ type: 'credits' });
    expect(texts(t).some((l) => l.includes('MadeByYeshe'))).toBe(true);
  });

  it('classic emits classic effect', () => {
    const { t, onEffect } = booted();
    t.run('classic');
    expect(onEffect).toHaveBeenCalledWith({ type: 'classic' });
  });

  it('date prints a DOS style date', () => {
    const { t } = booted();
    t.run('date');
    t.finishTyping();
    expect(texts(t)).toContain('Current date is Sat 11-07-2026');
  });

  it('clear empties output but keeps prompt and menu', () => {
    const { t } = booted();
    t.run('clear');
    t.finishTyping();
    const v = texts(t);
    expect(v.some((l) => l.includes('Builds things'))).toBe(false);
    expect(v.at(-1)?.startsWith('C:\\>')).toBe(true);
    expect(v.some((l) => l.includes('projects'))).toBe(true);
  });

  it('submit runs typed input and clears it', () => {
    const { t } = booted();
    typeLine(t, 'about');
    t.submit();
    t.finishTyping();
    expect(t.input).toBe('');
    expect(texts(t)).toContain('about: coming soon.');
  });

  it('history up/down recalls commands', () => {
    const { t } = booted();
    for (const c of ['about', 'date']) {
      typeLine(t, c);
      t.submit();
      t.finishTyping();
    }
    t.historyUp();
    expect(t.input).toBe('date');
    t.historyUp();
    expect(t.input).toBe('about');
    t.historyDown();
    expect(t.input).toBe('date');
    t.historyDown();
    expect(t.input).toBe('');
  });

  it('arrow keys move menu when input empty and Enter runs it', () => {
    const { t } = booted();
    t.arrow(1);
    t.arrow(1);
    expect(t.menuIndex).toBe(2);
    t.submit();
    t.finishTyping();
    expect(texts(t)).toContain('about: coming soon.');
  });

  it('arrow keys browse history once typing has started', () => {
    const { t } = booted();
    typeLine(t, 'about');
    t.submit();
    t.finishTyping();
    const menuBefore = t.menuIndex;
    t.typeChar('d');
    t.arrow(-1);
    expect(t.input).toBe('about');
    expect(t.menuIndex).toBe(menuBefore);
  });

  it('menu wraps around', () => {
    const { t } = booted();
    t.moveMenu(-1);
    expect(t.menuIndex).toBe(site.menu.length - 1);
  });

  it('caps input length', () => {
    const { t } = booted();
    typeLine(t, 'x'.repeat(200));
    expect(site.prompt.length + t.input.length).toBeLessThanOrEqual(64 - 1);
  });

  it('ignores control characters in typed input', () => {
    const { t } = booted();
    t.typeChar('\n');
    t.typeChar('\u0007');
    expect(t.input).toBe('');
  });

  it('wraps long output', () => {
    const { t } = booted();
    t.print('y'.repeat(150));
    const ys = texts(t).filter((l) => l.startsWith('y'));
    expect(ys.length).toBe(3);
    for (const l of ys) expect(l.length).toBeLessThanOrEqual(64);
  });

  it('resize rewraps and keeps history', () => {
    const { t } = booted();
    for (const c of ['about', 'projects', 'date']) {
      typeLine(t, c);
      t.submit();
      t.finishTyping();
    }
    t.resize(40, 18);
    const v = texts(t);
    expect(v).toContain('Current date is Sat 11-07-2026');
    for (const l of v) expect(l.length).toBeLessThanOrEqual(40);
    t.historyUp();
    expect(t.input).toBe('date');
  });

  it('menuAtRow inverts menuRowOf', () => {
    const { t } = booted();
    for (let i = 0; i < site.menu.length; i++) {
      const row = t.menuRowOf(i);
      expect(row).not.toBeNull();
      expect(t.menuAtRow(row!)).toBe(i);
    }
    expect(t.menuAtRow(0)).toBeNull();
  });

  it('selected menu row is marked select', () => {
    const { t } = booted();
    t.moveMenu(1);
    const row = t.menuRowOf(1)!;
    expect(t.view()[row].kind).toBe('select');
  });

  it('version increments on change', () => {
    const { t } = booted();
    const v0 = t.version;
    t.typeChar('a');
    expect(t.version).toBeGreaterThan(v0);
  });

  it('cursor blinks with tick', () => {
    const { t } = booted();
    const c0 = t.cursorOn;
    t.tick(600);
    expect(t.cursorOn).toBe(!c0);
  });
});

describe('Terminal onLine', () => {
  it('reports each committed output line once', () => {
    const lines: string[] = [];
    const t = new Terminal({ cols: 64, rows: 22, site, onEffect: () => {}, onLine: (l) => lines.push(l.text) });
    t.boot();
    t.finishTyping();
    t.run('about');
    for (let i = 0; i < 100 && t.busy; i++) t.tick(16);
    expect(lines).toContain(site.prompt + 'about');
    expect(lines.filter((l) => l === 'about: coming soon.').length).toBe(1);
    expect(lines.some((l) => l.startsWith('Memory test: 640K OK'))).toBe(true);
  });
});

describe('Terminal while a reply prints', () => {
  it('accepts typing while a reply is printing', () => {
    const { t } = booted();
    t.run('help');
    expect(t.busy).toBe(true);
    t.typeChar('a');
    expect(t.input).toBe('a');
  });

  it('keeps the menu and prompt on screen while a reply prints', () => {
    const { t } = booted();
    t.run('help');
    expect(t.busy).toBe(true);
    expect(texts(t).at(-1)?.startsWith(site.prompt)).toBe(true);
    expect(t.menuRowOf(0)).not.toBeNull();
  });
});

describe('Terminal logo on resize', () => {
  it('re-renders the logo for the new grid instead of wrapping it', async () => {
    const { renderLogo } = await import('../src/screen/asciiLogo');
    const { t } = booted(64, 22);
    t.resize(40, 18);
    const logo = t.view().filter((l) => l.kind === 'logo').map((l) => l.text);
    const expected = renderLogo(site.name, 40, t.logoRowBudget());
    expect(logo).toEqual(expected.slice(-logo.length));
    expect(logo.length).toBe(expected.length);
  });

  it('re-renders a logo that is still queued during boot', async () => {
    const { renderLogo } = await import('../src/screen/asciiLogo');
    const { t } = make(64, 22);
    t.boot();
    t.tick(50);
    t.resize(40, 18);
    t.finishTyping();
    const logo = t.view().filter((l) => l.kind === 'logo').map((l) => l.text);
    expect(logo).toEqual(renderLogo(site.name, 40, t.logoRowBudget()));
  });
});

describe('Terminal run() ordering (final review)', () => {
  it('ignores run() before the boot sequence has finished', () => {
    const { t } = make();
    t.boot();
    t.tick(300); // mid memory count-up
    t.run('projects');
    t.finishTyping();
    const v = texts(t);
    expect(v).not.toContain(site.prompt + 'projects');
    expect(v.filter((l) => l.startsWith('Memory test')).length).toBe(1);
    expect(v).toContain('Memory test: 640K OK');
    expect(v).not.toContain('projects: coming soon.');
  });

  it('a command run while a reply is typing prints after that reply', () => {
    const { t } = booted();
    t.run('help');
    t.tick(5); // help reply partly typed
    t.run('about');
    t.finishTyping();
    const v = texts(t);
    const helpEnd = v.findIndex((l) => l.includes('Print the current date'));
    const aboutEcho = v.indexOf(site.prompt + 'about');
    expect(helpEnd).toBeGreaterThan(-1);
    expect(aboutEcho).toBeGreaterThan(helpEnd);
  });
});

describe('onUnknown', () => {
  const run = (onUnknown: (raw: string) => boolean, ...cmds: string[]) => {
    const t = new Terminal({ cols: 64, rows: 22, site, onEffect: vi.fn(), onUnknown });
    t.boot();
    t.finishTyping();
    for (const c of cmds) t.run(c);
    t.finishTyping();
    return t;
  };

  it('lets onUnknown claim a command', () => {
    const onUnknown = vi.fn(() => true);
    const t = run(onUnknown, 'Dev Thing');
    expect(onUnknown).toHaveBeenCalledWith('Dev Thing');
    expect(t.view().some((l) => l.text.includes('Bad command'))).toBe(false);
  });

  it('still says Bad command when onUnknown declines', () => {
    const t = run(() => false, 'nope');
    expect(t.view().some((l) => l.text === 'Bad command or file name')).toBe(true);
  });

  it('does not offer built-ins or menu entries to onUnknown', () => {
    const onUnknown = vi.fn(() => true);
    run(onUnknown, 'help', 'about');
    expect(onUnknown).not.toHaveBeenCalled();
  });

  it('keeps dev out of help', () => {
    const t = run(() => false, 'help');
    expect(t.view().some((l) => /dev/.test(l.text))).toBe(false);
  });
});

describe('say', () => {
  it('types lines out as a reply, after flushing the one still typing', () => {
    const t = new Terminal({ cols: 64, rows: 22, site, onEffect: () => {} });
    t.boot();
    t.finishTyping();
    t.run('about');
    t.say(['A:\>TYPE X.TXT', '', 'hello']);
    expect(t.busy).toBe(true);
    t.finishTyping();
    const v = t.view().map((l) => l.text);
    expect(v.indexOf('hello')).toBeGreaterThan(v.indexOf('about: coming soon.'));
  });
});
