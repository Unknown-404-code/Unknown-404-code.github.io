/**
 * Terminal model: output buffer, typing queue, prompt, history, menu and commands.
 * Pure (no DOM, no three.js). Renderers read view(); version bumps on every visible change.
 */
import type { SiteContent } from '../config/site';
import { renderLogo } from './asciiLogo';

export type LineKind = 'text' | 'dim' | 'bright' | 'logo' | 'select';
export interface TermLine {
  text: string;
  kind: LineKind;
}

export type TerminalEffect = { type: 'goto'; station: string } | { type: 'credits' } | { type: 'classic' };
/** key: the visitor typed. type: the screen typed. hover: another option lit. select: something ran. */
export type TerminalSound = 'key' | 'type' | 'hover' | 'select';

export interface TerminalOptions {
  cols: number;
  rows: number;
  site: SiteContent;
  onEffect: (e: TerminalEffect) => void;
  /** Called once per line committed to the output (for the screen-reader mirror). */
  onLine?: (line: TermLine) => void;
  /** Offered every command the terminal does not know. Return true to take it and silence the usual reply. */
  onUnknown?: (raw: string) => boolean;
  onSound?: (s: TerminalSound) => void;
  now?: () => Date;
}

type QueueItem =
  | { kind: 'line'; line: TermLine }
  | { kind: 'pause'; ms: number }
  | { kind: 'count'; prefix: string; to: number; suffix: string; ms: number };

const CHARS_PER_SECOND = 900;
const LOGO_LINE_MS = 40;
const CURSOR_MS = 530;
const MENU_HINT = 'Choose with ↑ ↓ and Enter, click, or type a command.';
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const isPrintable = (s: string) => s.length === 1 && s >= ' ' && s !== '\u007f';

export function wrap(text: string, cols: number): string[] {
  if (text.length <= cols) return [text];
  const out: string[] = [];
  let rest = text;
  while (rest.length > cols) {
    let cut = rest.lastIndexOf(' ', cols);
    if (cut <= 0) cut = cols;
    out.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).replace(/^ /, '');
  }
  out.push(rest);
  return out;
}

export class Terminal {
  cols: number;
  rows: number;
  busy = false;
  input = '';
  menuIndex = -1;
  cursorOn = true;
  version = 0;

  private readonly site: SiteContent;
  private readonly onEffect: (e: TerminalEffect) => void;
  private readonly now: () => Date;
  private readonly onLine?: (line: TermLine) => void;
  private readonly onUnknown?: (raw: string) => boolean;
  private readonly sound: (s: TerminalSound) => void;
  private out: TermLine[] = [];
  private queue: QueueItem[] = [];
  /** Line currently being typed out (not yet in `out`). */
  private partial: { line: TermLine; shown: number } | null = null;
  private pauseLeft = 0;
  private count: { item: Extract<QueueItem, { kind: 'count' }>; elapsed: number } | null = null;
  private budget = 0;
  private cursorClock = 0;
  private history: string[] = [];
  private historyPos = -1;
  private browsing = false;
  private menuVisible = false;
  /** How many lines the visitor has scrolled up from the newest output. */
  private scrollBack = 0;

  constructor(o: TerminalOptions) {
    this.cols = o.cols;
    this.rows = o.rows;
    this.site = o.site;
    this.onEffect = o.onEffect;
    this.now = o.now ?? (() => new Date());
    this.onLine = o.onLine;
    this.onUnknown = o.onUnknown;
    this.sound = o.onSound ?? (() => {});
  }

  private commit(line: TermLine): void {
    this.out.push(line);
    this.onLine?.(line);
  }

  // ── output ─────────────────────────────────────────────

  /** Appends a line immediately (wrapping happens in view()). */
  print(text: string, kind: LineKind = 'text'): void {
    this.commit({ text, kind });
    this.out = this.out.slice(-400);
    this.changed();
  }

  private enqueue(...items: QueueItem[]): void {
    this.queue.push(...items);
    this.busy = true;
    this.changed();
  }

  private line(text: string, kind: LineKind = 'text'): QueueItem {
    return { kind: 'line', line: { text, kind } };
  }

  /** Rows the logo may use so the tagline, menu and prompt stay visible under it. */
  logoRowBudget(): number {
    // menu hint (wrapped) + entries + prompt + blank lines + tagline must stay visible under the logo
    const hint = wrap(MENU_HINT, this.cols).length;
    return this.rows - (this.site.menu.length + hint) - 1 - 3 - wrap(this.site.tagline, this.cols).length;
  }

  boot(): void {
    this.menuVisible = false;
    this.menuIndex = -1;
    const logo = renderLogo(this.site.name, this.cols, Math.max(3, this.logoRowBudget()));
    this.enqueue(
      this.line('PHOSPHOR BIOS v1.0   (C) 1991', 'dim'),
      { kind: 'pause', ms: 180 },
      { kind: 'count', prefix: 'Memory test: ', to: 640, suffix: 'K OK', ms: 520 },
      { kind: 'pause', ms: 160 },
      this.line('Detecting drive A: ... none', 'dim'),
      { kind: 'pause', ms: 140 },
      this.line('Detecting drive C: ... 40 MB', 'dim'),
      { kind: 'pause', ms: 220 },
      this.line('LOADING PORTFOLIO.EXE'),
      { kind: 'pause', ms: 380 },
      this.line(''),
      ...logo.map((l) => this.line(l, 'logo')),
      this.line(''),
      ...[this.line(this.site.tagline, 'bright')],
      this.line(''),
    );
  }

  /** Advances the typing queue and the cursor blink by `ms`. */
  tick(ms: number): void {
    this.cursorClock += ms;
    if (this.cursorClock >= CURSOR_MS) {
      this.cursorClock %= CURSOR_MS;
      this.cursorOn = !this.cursorOn;
    }
    if (!this.busy) return;
    this.budget += ms;
    while (this.budget > 0 && this.busy) {
      if (!this.step()) break;
    }
  }

  /** One unit of queue work. Returns false when out of time budget. */
  private step(): boolean {
    if (this.pauseLeft > 0) {
      const used = Math.min(this.pauseLeft, this.budget);
      this.pauseLeft -= used;
      this.budget -= used;
      return this.pauseLeft === 0;
    }
    if (this.count) {
      const c = this.count;
      const used = Math.min(c.item.ms - c.elapsed, this.budget);
      c.elapsed += used;
      this.budget -= used;
      const value = Math.round((c.item.to * c.elapsed) / c.item.ms);
      const done = c.elapsed >= c.item.ms;
      this.out[this.out.length - 1] = {
        text: `${c.item.prefix}${value}${done ? c.item.suffix : 'K'}`,
        kind: 'dim',
      };
      this.changed();
      this.sound('type');
      if (done) {
        this.count = null;
        this.onLine?.(this.out[this.out.length - 1]);
      }
      return done;
    }
    if (this.partial) {
      const p = this.partial;
      const msPerChar = p.line.kind === 'logo' ? 0 : 1000 / CHARS_PER_SECOND;
      if (p.line.kind === 'logo') {
        if (this.budget < LOGO_LINE_MS) return false;
        this.budget -= LOGO_LINE_MS;
        p.shown = p.line.text.length;
      } else {
        const chars = Math.max(1, Math.floor(this.budget / msPerChar));
        p.shown = Math.min(p.line.text.length, p.shown + chars);
        this.budget -= chars * msPerChar;
      }
      if (p.shown >= p.line.text.length) {
        this.commit(p.line);
        this.partial = null;
      }
      this.changed();
      this.sound('type');
      return true;
    }
    const next = this.queue.shift();
    if (!next) {
      this.finishQueue();
      return false;
    }
    if (next.kind === 'pause') this.pauseLeft = next.ms;
    else if (next.kind === 'count') {
      this.out.push({ text: next.prefix + '0K', kind: 'dim' });
      this.count = { item: next, elapsed: 0 };
    } else if (next.line.text === '') this.commit(next.line);
    else this.partial = { line: next.line, shown: 0 };
    this.changed();
    return true;
  }

  private finishQueue(): void {
    this.busy = false;
    this.budget = 0;
    if (!this.menuVisible) {
      this.menuVisible = true;
      this.menuIndex = 0;
    }
    this.changed();
  }

  /** Flushes everything queued (Skip / reduced motion). Idempotent. */
  finishTyping(): void {
    if (!this.busy) return;
    if (this.count) {
      const c = this.count.item;
      this.out[this.out.length - 1] = { text: `${c.prefix}${c.to}${c.suffix}`, kind: 'dim' };
      this.count = null;
      this.onLine?.(this.out[this.out.length - 1]);
    }
    if (this.partial) {
      this.commit(this.partial.line);
      this.partial = null;
    }
    this.pauseLeft = 0;
    for (const item of this.queue) {
      if (item.kind === 'line') this.commit(item.line);
      else if (item.kind === 'count') this.commit({ text: `${item.prefix}${item.to}${item.suffix}`, kind: 'dim' });
    }
    this.queue = [];
    this.finishQueue();
  }

  // ── input ──────────────────────────────────────────────

  private get maxInput(): number {
    return this.cols - 1 - this.site.prompt.length;
  }

  typeChar(s: string): void {
    if (!this.menuVisible) return;
    this.sound('key');
    for (const ch of s) {
      if (!isPrintable(ch) || this.input.length >= this.maxInput) continue;
      this.input += ch;
    }
    this.changed();
  }

  backspace(): void {
    if (!this.menuVisible || !this.input) return;
    this.sound('key');
    this.input = this.input.slice(0, -1);
    if (!this.input) this.browsing = false;
    this.changed();
  }

  submit(): void {
    if (!this.menuVisible) return;
    const typed = this.input.trim();
    this.input = '';
    this.browsing = false;
    this.historyPos = -1;
    if (typed) {
      this.history.push(typed);
      this.history = this.history.slice(-50);
      this.run(typed);
    } else if (this.menuIndex >= 0) {
      this.run(this.site.menu[this.menuIndex].id);
    } else {
      this.changed();
    }
  }

  /** ↑ (-1) / ↓ (+1): moves the menu while the input is empty, otherwise browses history. */
  arrow(dir: -1 | 1): void {
    if (!this.menuVisible) return;
    if (this.input === '' && !this.browsing) this.moveMenu(dir);
    else if (dir < 0) this.historyUp();
    else this.historyDown();
  }

  historyUp(): void {
    if (!this.history.length) return;
    this.browsing = true;
    this.historyPos = this.historyPos < 0 ? this.history.length - 1 : Math.max(0, this.historyPos - 1);
    this.input = this.history[this.historyPos].slice(0, this.maxInput);
    this.changed();
  }

  historyDown(): void {
    if (this.historyPos < 0) return;
    this.historyPos++;
    if (this.historyPos >= this.history.length) {
      this.historyPos = -1;
      this.input = '';
      this.browsing = false;
    } else {
      this.input = this.history[this.historyPos].slice(0, this.maxInput);
    }
    this.changed();
  }

  moveMenu(delta: number): void {
    if (!this.menuVisible) return;
    const n = this.site.menu.length;
    this.menuIndex = (((this.menuIndex + delta) % n) + n) % n;
    this.sound('hover');
    this.changed();
  }

  selectMenu(i: number): void {
    if (!this.menuVisible || i < 0 || i >= this.site.menu.length || i === this.menuIndex) return;
    this.menuIndex = i;
    this.sound('hover');
    this.changed();
  }

  /** Types lines out as a reply, the way a command's answer is typed. */
  say(lines: string[]): void {
    if (!this.menuVisible) return;
    if (this.busy) this.finishTyping();
    this.enqueue(...lines.map((t) => this.line(t)), this.line(''));
  }

  // ── commands ───────────────────────────────────────────

  run(command: string): void {
    const raw = command.trim();
    const cmd = raw.toLowerCase();
    if (!cmd || !this.menuVisible) return; // nothing runs until the boot sequence has finished
    this.sound('select');
    if (this.busy) this.finishTyping(); // keep replies in order: flush the one still typing
    this.scrollBack = 0;
    this.print(this.site.prompt + raw);
    const reply = (...lines: [string, LineKind?][]) =>
      this.enqueue(...lines.map(([t, k]) => this.line(t, k ?? 'text')), this.line(''));

    const entry = this.site.menu.find((m) => m.id === cmd);
    if (entry) {
      const i = this.site.menu.indexOf(entry);
      this.menuIndex = i;
      reply([entry.comingSoon]);
      if (entry.station) this.onEffect({ type: 'goto', station: entry.station });
      return;
    }

    switch (cmd) {
      case 'help': {
        const names = Object.keys(this.site.help);
        const pad = Math.max(...names.map((n) => n.length)) + 2;
        reply(...names.map((n): [string, LineKind] => [`  ${n.padEnd(pad)}${this.site.help[n]}`, 'text']));
        return;
      }
      case 'credits':
        reply(
          ...this.site.credits.map((c): [string, LineKind] => [`${c.title} by ${c.author}, ${c.license}`, 'text']),
        );
        this.onEffect({ type: 'credits' });
        return;
      case 'classic':
        reply(['Opening the classic view...', 'dim']);
        this.onEffect({ type: 'classic' });
        return;
      case 'clear':
      case 'cls':
        this.out = [];
        this.changed();
        return;
      case 'whoami':
        reply([this.site.whoami]);
        return;
      case 'date': {
        const d = this.now();
        const p = (n: number) => String(n).padStart(2, '0');
        reply([`Current date is ${DAYS[d.getDay()]} ${p(d.getMonth() + 1)}-${p(d.getDate())}-${d.getFullYear()}`]);
        return;
      }
      default:
        if (this.onUnknown?.(raw)) return;
        reply(['Bad command or file name']);
    }
  }

  resize(cols: number, rows: number): void {
    if (cols === this.cols && rows === this.rows) return;
    this.cols = cols;
    this.rows = rows;
    this.input = this.input.slice(0, this.maxInput);
    this.relayoutLogo();
    this.changed();
  }

  /** Block art can't be wrapped: re-render it for the new grid wherever it sits (output or queue). */
  private relayoutLogo(): void {
    if (this.partial?.line.kind === 'logo') {
      this.queue.unshift({ kind: 'line', line: this.partial.line });
      this.partial = null;
    }
    const isLogo = (l: TermLine) => l.kind === 'logo';
    const outAt = this.out.findIndex(isLogo);
    const queueAt = this.queue.findIndex((i) => i.kind === 'line' && isLogo(i.line));
    if (outAt < 0 && queueAt < 0) return;
    const fresh = renderLogo(this.site.name, this.cols, Math.max(3, this.logoRowBudget())).map(
      (text): TermLine => ({ text, kind: 'logo' }),
    );
    this.out = this.out.filter((l) => !isLogo(l));
    this.queue = this.queue.filter((i) => !(i.kind === 'line' && isLogo(i.line)));
    if (outAt >= 0) this.out.splice(outAt, 0, ...fresh);
    else this.queue.splice(queueAt, 0, ...fresh.map((line): QueueItem => ({ kind: 'line', line })));
  }

  // ── view ───────────────────────────────────────────────

  private menuLines(): TermLine[] {
    if (!this.menuVisible) return [];
    return [
      ...wrap(MENU_HINT, this.cols).map((t): TermLine => ({ text: t, kind: 'dim' })),
      ...this.site.menu.map(
        (m, i): TermLine =>
          i === this.menuIndex ? { text: `  > ${m.label}`, kind: 'select' } : { text: `    ${m.label}`, kind: 'text' },
      ),
    ];
  }

  private wrappedOutput(): TermLine[] {
    const wrapped: TermLine[] = [];
    const lines = this.partial
      ? [...this.out, { text: this.partial.line.text.slice(0, this.partial.shown), kind: this.partial.line.kind }]
      : this.out;
    for (const l of lines) for (const t of wrap(l.text, this.cols)) wrapped.push({ text: t, kind: l.kind });
    return wrapped;
  }

  /** Output rows above the menu; when the output overflows, one of them becomes the scroll hint. */
  private outputRoom(): number {
    return Math.max(0, this.rows - this.menuLines().length - 1);
  }

  /** Furthest the output can scroll up (0 when it all fits). */
  private maxScrollBack(wrapped = this.wrappedOutput()): number {
    const room = this.outputRoom();
    return room >= 2 && wrapped.length > room ? wrapped.length - (room - 1) : 0;
  }

  /** Scrolls the output: positive shows older lines, negative newer. */
  scroll(lines: number): void {
    if (!this.menuVisible) return;
    const next = Math.min(Math.max(0, this.scrollBack + lines), this.maxScrollBack());
    if (next === this.scrollBack) return;
    this.scrollBack = next;
    this.changed();
  }

  view(): TermLine[] {
    const wrapped = this.wrappedOutput();
    if (!this.menuVisible) return wrapped.slice(-this.rows);

    const menu = this.menuLines();
    const prompt: TermLine = { text: this.site.prompt + this.input, kind: 'text' };
    const room = this.outputRoom();
    let recent = room > 0 ? wrapped.slice(-room) : [];
    const max = this.maxScrollBack(wrapped);
    // Hint only when a command's reply runs off the top, or once scrolled: boot lines above the logo don't count.
    let lastCommand = wrapped.length - 1;
    while (lastCommand >= 0 && !(wrapped[lastCommand].kind === 'text' && wrapped[lastCommand].text.startsWith(this.site.prompt)))
      lastCommand--;
    if (max > 0 && (this.scrollBack > 0 || (lastCommand >= 0 && lastCommand < wrapped.length - room))) {
      const body = room - 1;
      const end = wrapped.length - Math.min(this.scrollBack, max);
      const hint = end - body > 0 ? '▲ more above: scroll or PgUp' : '▼ more below: scroll or PgDn';
      recent = [{ text: hint.slice(0, this.cols), kind: 'dim' }, ...wrapped.slice(end - body, end)];
    }
    return [...recent, ...menu, prompt].slice(-this.rows);
  }

  /** Row index of menu entry i within view(), or null when the menu is not shown. */
  menuRowOf(i: number): number | null {
    if (!this.menuVisible || i < 0 || i >= this.site.menu.length) return null;
    const v = this.view();
    return v.length - 1 - this.site.menu.length + i;
  }

  menuAtRow(row: number): number | null {
    for (let i = 0; i < this.site.menu.length; i++) if (this.menuRowOf(i) === row) return i;
    return null;
  }

  /** True when the given view row is the prompt line. */
  isPromptRow(row: number): boolean {
    return this.menuVisible && row === this.view().length - 1;
  }

  private changed(): void {
    this.version++;
  }
}
