/**
 * Draws BAD SECTOR on the terminal's own canvas, so it gets the tube's glow, curve and scanlines,
 * and takes its keys and touches. Everything is drawn as lines, like an old vector display.
 */
import type { CanvasTexture } from 'three';
import { PHOSPHOR } from '../screen/terminalCanvas';
import { bytesIn, newGame, recovered, SIGHT, start, step, type Game } from './badSector';

export interface GameScreen {
  readonly running: boolean;
  /** Takes over the screen with the title page. */
  open(): void;
  /** Hands the screen back. */
  close(): void;
  /** Advances and draws one frame. Call only while running. */
  frame(dt: number): void;
}

const FONT = `'VGA', ui-monospace, Consolas, monospace`;
/** The camera rides behind and above the head. */
const CAM = { back: 2.2, height: 0.62, follow: 0.75 };
const ROW = 2;
const EDGE = 1.25;

/** The ground: flat on the track, rising into broken ridges either side. */
function ground(x: number, z: number): number {
  const out = Math.abs(x) - EDGE;
  return out <= 0 ? 0 : out * (0.55 + 0.45 * Math.sin(x * 1.7 + z * 0.31) * Math.sin(z * 0.53 - x * 0.9)) * 0.9;
}

export function createGameScreen(o: {
  canvas: HTMLCanvasElement;
  texture: CanvasTexture;
  /** The element on the page that takes the touches: the terminal's canvas is never on it. */
  surface: HTMLElement;
  secret: string;
  onExit: (g: Game) => void;
}): GameScreen {
  const { canvas } = o;
  const ctx = canvas.getContext('2d')!;
  let g = newGame(bytesIn(o.secret));
  let running = false;
  const held = { left: false, right: false, touch: 0 };

  // ── drawing ────────────────────────────────────────────
  function draw(): void {
    const W = canvas.width;
    const H = canvas.height;
    const cx = W / 2;
    const horizon = H * 0.4;
    const focal = H * 0.95;
    const camX = g.x * CAM.follow;
    const px = W / 640;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = PHOSPHOR.tube;
    ctx.fillRect(0, 0, W, H);
    ctx.lineJoin = 'round';

    // The view banks with the turn.
    ctx.translate(cx, horizon);
    ctx.rotate(-g.vx * 0.05);
    ctx.translate(-cx, -horizon);

    /** World to canvas. `d` is the distance ahead of the head. */
    const at = (x: number, y: number, d: number): [number, number] => {
      const s = focal / (d + CAM.back);
      return [cx + (x - camX) * s, horizon + (CAM.height - y) * s];
    };
    const path = (points: [number, number][], close = false) => {
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
      if (close) ctx.closePath();
    };

    // The platter on the horizon, turning.
    const R = H * 0.2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-W, -H, W * 3, H + horizon);
    ctx.clip();
    ctx.strokeStyle = PHOSPHOR.dim;
    ctx.lineWidth = px;
    ctx.beginPath();
    for (const r of [1, 0.8, 0.6, 0.4, 0.14]) {
      ctx.moveTo(cx + R * r, horizon);
      ctx.arc(cx, horizon, R * r, 0, Math.PI * 2);
    }
    for (let i = 0; i < 8; i++) {
      const a = g.t * 0.5 + (i * Math.PI) / 4;
      ctx.moveTo(cx + Math.cos(a) * R * 0.14, horizon + Math.sin(a) * R * 0.14);
      ctx.lineTo(cx + Math.cos(a) * R, horizon + Math.sin(a) * R);
    }
    ctx.stroke();
    ctx.restore();

    // The ground, far to near, so near lines sit on top and far ones fade into the tube.
    const first = Math.ceil(g.z / ROW) * ROW;
    for (const [from, to, colour, width] of [
      [30, SIGHT, PHOSPHOR.dim, 1],
      [0, 30, PHOSPHOR.select, 1.3],
    ] as const) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width * px;
      ctx.beginPath();
      for (let z = first + from; z < first + to; z += ROW) {
        const d = z - g.z;
        const row: [number, number][] = [];
        for (let x = -7; x <= 7; x += 0.5) row.push(at(x, ground(x, z), d));
        path(row);
        if (z + ROW < first + SIGHT)
          for (let x = -7; x <= 7; x += 0.5) {
            if (Math.abs(x) < EDGE) continue;
            path([at(x, ground(x, z), d), at(x, ground(x, z + ROW), d + ROW)]);
          }
      }
      ctx.stroke();
    }
    ctx.strokeStyle = PHOSPHOR.text;
    ctx.lineWidth = 1.6 * px;
    ctx.beginPath();
    for (const side of [-EDGE, EDGE]) path([at(side, 0, 0.2), at(side, 0, SIGHT)]);
    ctx.stroke();

    // Bad sectors and bytes, far to near.
    for (const thing of [...g.things].sort((a, b) => b.z - a.z)) {
      const d = thing.z - g.z;
      if (d < -1.5 || d > SIGHT) continue;
      ctx.globalAlpha = Math.min(1, (SIGHT - d) / 20);
      ctx.beginPath();
      if (thing.kind === 'block') {
        const w = 0.2;
        const h = 0.55;
        const front: [number, number][] = [at(thing.x - w, 0, d - w), at(thing.x + w, 0, d - w), at(thing.x + w, h, d - w), at(thing.x - w, h, d - w)];
        const rear: [number, number][] = [at(thing.x - w, 0, d + w), at(thing.x + w, 0, d + w), at(thing.x + w, h, d + w), at(thing.x - w, h, d + w)];
        path(front, true);
        path(rear, true);
        for (let i = 0; i < 4; i++) path([front[i], rear[i]]);
        // Crossed out, the way a disk map marks a sector it cannot read.
        path([front[0], front[2]]);
        path([front[1], front[3]]);
        ctx.fillStyle = PHOSPHOR.tube;
        ctx.strokeStyle = PHOSPHOR.text;
        ctx.lineWidth = 1.5 * px;
        ctx.fill();
      } else {
        const a = g.t * 3 + thing.z;
        const r = 0.13;
        const y = 0.3 + Math.sin(g.t * 4 + thing.z) * 0.04;
        const ring: [number, number][] = [0, 1, 2, 3].map((i) => at(thing.x + Math.cos(a + (i * Math.PI) / 2) * r, y, d + Math.sin(a + (i * Math.PI) / 2) * r));
        const top = at(thing.x, y + r * 1.5, d);
        const foot = at(thing.x, y - r * 1.5, d);
        path(ring, true);
        for (const p of ring) path([top, p, foot]);
        ctx.strokeStyle = PHOSPHOR.bright;
        ctx.lineWidth = 1.8 * px;
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // The read head: a dart with a swept tail. It blinks while it is safe from a second crash.
    if (g.phase === 'play' && (g.safe === 0 || Math.floor(g.t * 12) % 2 === 0)) {
      const y = 0.12;
      const lean = g.vx * 0.05;
      const nose = at(g.x, y, 0.55);
      const left = at(g.x - 0.17, y - lean, -0.25);
      const right = at(g.x + 0.17, y + lean, -0.25);
      const tail = at(g.x, y, -0.08);
      const fin = at(g.x, y + 0.13, -0.25);
      ctx.beginPath();
      path([nose, left, tail, right], true);
      path([nose, fin, tail]);
      ctx.fillStyle = PHOSPHOR.tube;
      ctx.fill();
      ctx.strokeStyle = PHOSPHOR.bright;
      ctx.lineWidth = 2 * px;
      ctx.stroke();
    }

    // The words, level whatever the view is doing.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (g.flash > 0) {
      ctx.globalAlpha = g.flash * 1.6;
      ctx.fillStyle = PHOSPHOR.select;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    const size = Math.round(H / 24);
    const pad = W * 0.06;
    const say = (text: string, x: number, y: number, colour: string = PHOSPHOR.text, scale = 1, align: CanvasTextAlign = 'left') => {
      ctx.font = `${Math.round(size * scale)}px ${FONT}`;
      ctx.textAlign = align;
      ctx.textBaseline = 'top';
      ctx.fillStyle = colour;
      ctx.fillText(text, x, y, W - pad * 2);
    };
    const file = recovered(o.secret, g.got);
    if (g.phase === 'title') {
      say('BAD SECTOR', cx, H * 0.14, PHOSPHOR.bright, 3, 'center');
      say('This disk is damaged.', cx, H * 0.5, PHOSPHOR.text, 1, 'center');
      say('Fly the read head down the track.', cx, H * 0.5 + size * 1.3, PHOSPHOR.text, 1, 'center');
      say('Pick up the bytes. Miss the bad sectors.', cx, H * 0.5 + size * 2.6, PHOSPHOR.text, 1, 'center');
      say('← → or A D to steer. Touch: hold a side.', cx, H * 0.5 + size * 4.4, PHOSPHOR.dim, 1, 'center');
      if (Math.floor(g.t * 2) % 2 === 0) say('PRESS ENTER', cx, H * 0.8, PHOSPHOR.bright, 1.5, 'center');
      say('Esc: eject', cx, H * 0.9, PHOSPHOR.dim, 1, 'center');
      return;
    }
    say(`BYTES ${String(g.got).padStart(2, '0')}/${g.goal}`, pad, pad);
    say(`HEADS ${'♥'.repeat(Math.max(0, g.lives))}`, W - pad, pad, PHOSPHOR.text, 1, 'right');
    say(file, cx, H - pad - size, PHOSPHOR.bright, 1, 'center');
    if (g.phase === 'play') return;
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = PHOSPHOR.tube;
    ctx.fillRect(0, H * 0.28, W, H * 0.4);
    ctx.globalAlpha = 1;
    say(g.phase === 'won' ? 'FILE RECOVERED' : 'HEAD CRASH', cx, H * 0.32, PHOSPHOR.bright, 2.4, 'center');
    say(g.phase === 'won' ? 'Every byte is back. Read it below.' : `${g.got} of ${g.goal} bytes recovered.`, cx, H * 0.47, PHOSPHOR.text, 1, 'center');
    say('Enter: fly again     Esc: eject', cx, H * 0.56, PHOSPHOR.dim, 1, 'center');
  }

  // ── keys and touches ───────────────────────────────────
  const close = () => {
    if (!running) return;
    running = false;
    // The terminal draws on this canvas next and never sets its own alignment.
    ctx.textAlign = 'left';
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('keyup', onKey, true);
    o.surface.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointerup', onUp);
    o.onExit(g);
  };
  const onKey = (e: KeyboardEvent) => {
    if (document.querySelector('dialog[open]')) return;
    const down = e.type === 'keydown';
    const key = e.key.toLowerCase();
    if (key === 'arrowleft' || key === 'a') held.left = down;
    else if (key === 'arrowright' || key === 'd') held.right = down;
    else if (down && (key === 'enter' || key === ' ')) start(g);
    else if (down && key === 'escape') close();
    else return;
    // The terminal's hidden field has the focus: keep these keys from reaching it.
    e.preventDefault();
    e.stopPropagation();
  };
  const onDown = (e: PointerEvent) => {
    if (g.phase !== 'play') return start(g);
    if (e.pointerType !== 'mouse') held.touch = e.clientX < window.innerWidth / 2 ? -1 : 1;
  };
  const onUp = () => (held.touch = 0);

  return {
    get running() {
      return running;
    },
    open() {
      if (running) return;
      running = true;
      g = newGame(bytesIn(o.secret), Date.now());
      held.left = held.right = false;
      held.touch = 0;
      window.addEventListener('keydown', onKey, true);
      window.addEventListener('keyup', onKey, true);
      o.surface.addEventListener('pointerdown', onDown);
      window.addEventListener('pointerup', onUp);
    },
    close,
    frame(dt) {
      // A long gap, such as a hidden tab, must not fling the head down the track.
      step(g, held.touch || (held.right ? 1 : 0) - (held.left ? 1 : 0), Math.min(dt, 0.05));
      draw();
      o.texture.needsUpdate = true;
    },
  };
}
