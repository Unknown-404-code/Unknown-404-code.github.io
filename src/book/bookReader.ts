import * as THREE from 'three';
import gsap from 'gsap';
import type { Project } from '../config/projects';
import { timings } from '../config/timings';
import { buildFaces, FILLER_LEAVES, firstSpread, lastSpread, spreadFaces, turnFaces, type Face } from './bookPages';
import type { BookMesh } from './bookMesh';
import type { BookStyle } from './bookStyle';
import { BOOK } from './bookPose';
import { createPageLeaf, PAPER_MARGIN, PAPER_W, type PageLeaf } from './pageLeaf';
import {
  acceptTurn,
  classifyPress,
  dragProgress,
  lastStep,
  releaseOutcome,
  singlePageView,
  stepAfter,
  stepForSpread,
  turnFor,
} from './pageTurn';

/** Where page pictures come from. */
export interface PageArt {
  blank: THREE.Texture;
  open(project: Project, faces: Face[], style: BookStyle): void;
  texture(face: number): THREE.Texture;
  /** Draws a page and uploads it now, so showing it later costs nothing. */
  prepare(face: number): void;
  close(): void;
  linkAt(face: number, u: number, v: number): string | null;
  /** Drops pictures drawn for a very different screen size. True if any were dropped. */
  resized(): boolean;
}

export interface BookReader {
  /** Every page sheet, for compiling their shaders ahead of time. */
  readonly object3D: THREE.Object3D;
  readonly busy: boolean;
  readonly flurrying: boolean;
  readonly spread: number;
  open(project: Project, book: BookMesh): void;
  /** Flips the filler leaves, each slower than the last. Resolves on the first spread. */
  flurry(duration: number): Promise<void>;
  finishFlurry(): void;
  jumpToFirstSpread(): void;
  turn(dir: 1 | -1): void;
  /** A click at book-local x: turns if the page there allows it. Returns false if x is off the book. */
  clickAt(bookX: number): boolean;
  /** True when this press grabbed a corner with a page to turn. */
  dragStart(bookX: number, bookY: number): boolean;
  dragMove(bookX: number, bookY: number): void;
  dragEnd(): void;
  /** Riffles back to the front cover so the book can shut. */
  riffleShut(duration: number): Promise<void>;
  close(): void;
  setReadingMix(m: number): void;
  /** The link under a book-space point on the current spread, if any. */
  linkAt(bookX: number, bookY: number): string | null;
  readonly singlePage: boolean;
  readonly side: 'left' | 'right';
  /** One page at a time, for narrow screens. Starts on the current spread's left page. */
  setSinglePage(on: boolean): void;
  /** Told when the page in view changes side, so the book can slide it into the middle. */
  onSide(listener: (side: 'left' | 'right', duration: number) => void): void;
  /** Redraws the spread if the pictures no longer suit the screen size. */
  refresh(): void;
}

const TURNERS = 3;
/** Sheet lift above the paper blocks, enough to clear depth fighting at reading distance. */
const LIFT = 0.0006;
const TURN_LIFT = 0.0012;
const FLURRY_START = 0.35;
const FLURRY_END = 0.85;
const RIFFLE_FLIPS = 4;
/** Share of the paper on the left: at the project's start, and how much reading it adds. */
const STACK = { opened: 0.46, read: 0.08 };

export function createBookReader(art: PageArt, reducedMotion: boolean): BookReader {
  const group = new THREE.Group();
  group.name = 'pages';
  const restLeft = createPageLeaf(art.blank);
  const restRight = createPageLeaf(art.blank);
  restLeft.setProgress(1);
  const turners: PageLeaf[] = Array.from({ length: TURNERS }, () => createPageLeaf(art.blank, reducedMotion));
  group.add(restLeft.object3D, restRight.object3D, ...turners.map((t) => t.object3D));
  turners.forEach((t) => (t.object3D.visible = false));

  let book: BookMesh | null = null;
  let faces: Face[] = [];
  let spread = 0;
  let busy = false;
  let mix = 0;
  let flurryTl: gsap.core.Timeline | null = null;
  let flurryDone: (() => void) | null = null;
  let singlePage = false;
  let side: 'left' | 'right' = 'left';
  let sideListener: (side: 'left' | 'right', duration: number) => void = () => {};
  const setSide = (next: 'left' | 'right', duration: number) => {
    side = next;
    sideListener(next, reducedMotion ? 0 : duration);
  };
  let drag: { dir: 1 | -1; progress: number; velocity: number; at: number; twist: number } | null = null;

  /** The filler stands for most of the book, so the two stacks stay nearly level while reading. */
  const showBlocks = (s: number) => {
    const first = firstSpread();
    const span = Math.max(lastSpread(faces) - first, 1);
    book?.setBlocks(s <= first ? (s / first) * STACK.opened : STACK.opened + (STACK.read * (s - first)) / span);
  };

  /** Rests the two top sheets on whichever paper block is under them. */
  const seat = () => {
    if (!book) return;
    restLeft.object3D.position.z = book.blockTop('left') + LIFT;
    restRight.object3D.position.z = book.blockTop('right') + LIFT;
    const top = Math.max(book.blockTop('left'), book.blockTop('right')) + TURN_LIFT;
    turners.forEach((t) => (t.object3D.position.z = top));
  };

  let warming = 0;
  /** Draws the pages a turn either way would show, one at a time between frames, so the turn itself draws none. */
  const warmTurns = (s: number) => {
    const run = ++warming;
    const todo = turnFaces(s, faces.length);
    const next = () => {
      // A newer spread, a closed book or a move under way: that spread warms its own pages when it settles.
      if (run !== warming || !book || busy || !todo.length) return;
      art.prepare(todo.shift()!);
      setTimeout(next, 50);
    };
    setTimeout(next, 50);
  };

  const showSpread = (s: number) => {
    spread = s;
    const [left, right] = spreadFaces(s);
    restLeft.object3D.visible = left >= 0;
    if (left >= 0) restLeft.setFaces(null, art.texture(left));
    restRight.setFaces(art.texture(right), null);
    showBlocks(s);
    seat();
    warmTurns(s);
  };

  /** Puts a sheet in the air between two spreads, with the page beneath it already showing. */
  const beginTurn = (leaf: PageLeaf, dir: 1 | -1) => {
    const leafIndex = dir === 1 ? spread : spread - 1;
    leaf.setFaces(art.texture(2 * leafIndex), art.texture(2 * leafIndex + 1));
    if (dir === 1) restRight.setFaces(art.texture(2 * leafIndex + 2), null);
    else {
      restLeft.object3D.visible = leafIndex > 0;
      if (leafIndex > 0) restLeft.setFaces(null, art.texture(2 * leafIndex - 1));
    }
    leaf.setProgress(dir === 1 ? 0 : 1);
    leaf.setReadingMix(mix);
    leaf.setOpacity(1);
    leaf.object3D.visible = true;
  };

  const endTurn = (leaf: PageLeaf, s: number) => {
    leaf.object3D.visible = false;
    showSpread(s);
  };

  const animate = (from: number, to: number, duration: number, onDone: () => void, twist = 0) => {
    const leaf = turners[0];
    const p = { v: from };
    gsap.to(p, {
      v: to,
      duration,
      ease: 'sine.inOut',
      onUpdate: () => leaf.setProgress(p.v, undefined, twist),
      onComplete: onDone,
    });
  };

  /** Reduced motion: flat sheets showing the next spread fade in over the old one. */
  const crossFade = (target: number) => {
    const [left, right] = spreadFaces(target);
    const [overRight, overLeft] = turners;
    overRight.setFaces(art.texture(right), null);
    overRight.setProgress(0);
    overLeft.setFaces(null, art.texture(left));
    overLeft.setProgress(1);
    const fade = { o: 0 };
    for (const sheet of [overRight, overLeft]) {
      sheet.setReadingMix(mix);
      sheet.setOpacity(0);
      sheet.object3D.visible = true;
    }
    gsap.to(fade, {
      o: 1,
      duration: timings.reducedFade,
      onUpdate() {
        overRight.setOpacity(fade.o);
        overLeft.setOpacity(fade.o);
      },
      onComplete() {
        overRight.object3D.visible = overLeft.object3D.visible = false;
        showSpread(target);
        busy = false;
      },
    });
  };

  const turn = (dir: 1 | -1) => {
    if (!book || !acceptTurn(busy, dir)) return;
    let target = spread + dir;
    if (singlePage) {
      const first = firstSpread();
      const step = stepForSpread(spread, first) + (side === 'right' ? 1 : 0);
      const next = stepAfter(step, dir, 0, lastStep(lastSpread(faces), first));
      if (next === step) return;
      const view = singlePageView(next, first);
      if (view.spread === spread) {
        // The other page of the same spread: just slide the book across.
        busy = true;
        setSide(view.side, timings.pageSlide);
        gsap.delayedCall(reducedMotion ? 0 : timings.pageSlide, () => (busy = false));
        return;
      }
      target = view.spread;
      setSide(view.side, timings.pageTurn);
    }
    if (target < firstSpread() || target > lastSpread(faces)) return;
    busy = true;
    const leaf = turners[0];
    if (reducedMotion) {
      crossFade(target);
      return;
    }
    beginTurn(leaf, dir);
    animate(dir === 1 ? 0 : 1, dir === 1 ? 1 : 0, timings.pageTurn, () => {
      endTurn(leaf, target);
      busy = false;
    });
  };

  const applyMix = (m: number) => {
    mix = m;
    restLeft.setReadingMix(m);
    restRight.setReadingMix(m);
    turners.forEach((t) => t.setReadingMix(m));
    book?.setReadingMix(m);
  };

  /** Flips one leaf from each of these spreads in order, gaps growing toward the end. */
  const flipSequence = (from: number[], dir: 1 | -1, duration: number, onDone: () => void) => {
    const tl = gsap.timeline({ onComplete: onDone });
    const n = Math.max(from.length, 1);
    const last = FLURRY_END * Math.min(1, duration / 2);
    for (let i = 0; i < from.length; i++) {
      const f = n > 1 ? i / (n - 1) : 1;
      const at = (duration - last) * Math.pow(f, 1.6);
      const d = THREE.MathUtils.lerp(FLURRY_START, last, f);
      const leaf = turners[i % TURNERS];
      const leafSpread = from[i];
      const p = { v: dir === 1 ? 0 : 1 };
      tl.to(
        p,
        {
          v: dir === 1 ? 1 : 0,
          duration: d,
          ease: 'sine.inOut',
          onStart() {
            spread = leafSpread;
            beginTurn(leaf, dir);
          },
          onUpdate: () => leaf.setProgress(p.v),
          onComplete() {
            const landed = leafSpread + dir;
            leaf.object3D.visible = false;
            if (dir === 1) {
              restLeft.object3D.visible = true;
              restLeft.setFaces(null, art.texture(2 * landed - 1));
            } else {
              restRight.setFaces(art.texture(2 * landed), null);
            }
            showBlocks(landed);
            seat();
          },
        },
        at,
      );
    }
    return tl;
  };

  return {
    object3D: group,
    get busy() {
      return busy;
    },
    get flurrying() {
      return flurryTl !== null;
    },
    get spread() {
      return spread;
    },
    open(project, target) {
      book = target;
      faces = buildFaces(project);
      art.open(project, faces, target.style);
      group.scale.y = (target.height - PAPER_MARGIN * 2) / BOOK.pageH;
      target.object3D.add(group);
      side = 'left';
      // The pages the flurry lands on, ready before it starts.
      spreadFaces(firstSpread()).forEach((face) => art.prepare(face));
      showSpread(0);
      turners.forEach((t) => (t.object3D.visible = false));
      applyMix(0);
    },
    flurry(duration) {
      return new Promise((resolve) => {
        busy = true;
        flurryDone = () => {
          flurryTl = null;
          flurryDone = null;
          turners.forEach((t) => (t.object3D.visible = false));
          showSpread(firstSpread());
          busy = false;
          resolve();
        };
        const leaves = Array.from({ length: FILLER_LEAVES }, (_, i) => i);
        flurryTl = flipSequence(leaves, 1, duration, () => flurryDone?.());
      });
    },
    finishFlurry() {
      if (!flurryTl) return;
      flurryTl.kill();
      flurryDone?.();
    },
    jumpToFirstSpread() {
      showSpread(firstSpread());
    },
    turn,
    clickAt(bookX) {
      if (classifyPress(bookX, BOOK.pageW) === 'off') return false;
      const dir = turnFor(bookX, spread, firstSpread(), lastSpread(faces));
      if (dir !== 0) turn(dir);
      return true;
    },
    dragStart(bookX) {
      if (!book || busy || reducedMotion || classifyPress(bookX, BOOK.pageW) !== 'corner') return false;
      const dir = turnFor(bookX, spread, firstSpread(), lastSpread(faces));
      if (dir === 0) return false;
      busy = true;
      drag = { dir, progress: dir === 1 ? 0 : 1, velocity: 0, at: performance.now(), twist: 0 };
      beginTurn(turners[0], dir);
      return true;
    },
    dragMove(bookX, bookY) {
      if (!drag) return;
      const progress = dragProgress(bookX, BOOK.pageW);
      const now = performance.now();
      const dt = Math.max((now - drag.at) / 1000, 1 / 240);
      drag.velocity = (progress - drag.progress) / dt;
      drag.progress = progress;
      drag.at = now;
      drag.twist = THREE.MathUtils.clamp(bookY / BOOK.pageH, -0.5, 0.5) * 0.5;
      turners[0].setProgress(progress, undefined, drag.twist);
    },
    dragEnd() {
      if (!drag) return;
      const { dir, progress, velocity, twist } = drag;
      drag = null;
      const forward = dir === 1 ? velocity : -velocity;
      const along = dir === 1 ? progress : 1 - progress;
      const finish = releaseOutcome(along, forward) === 'finish';
      const end = finish === (dir === 1) ? 1 : 0;
      const start = spread;
      const leaf = turners[0];
      const settle = timings.pageTurn * Math.max(Math.abs(end - progress), 0.2);
      if (singlePage && finish) setSide(dir === 1 ? 'left' : 'right', settle);
      animate(progress, end, settle, () => {
        endTurn(leaf, finish ? start + dir : start);
        busy = false;
      }, twist);
    },
    riffleShut(duration) {
      return new Promise((resolve) => {
        busy = true;
        if (reducedMotion) {
          showSpread(0);
          busy = false;
          resolve();
          return;
        }
        // The real page first, then a few of the front leaves: enough to read as closing the book.
        const rest = Array.from({ length: Math.min(RIFFLE_FLIPS, spread) - 1 }, (_, i) => RIFFLE_FLIPS - 1 - i).filter((s) => s < spread);
        flipSequence([spread, ...rest], -1, duration, () => {
          turners.forEach((t) => (t.object3D.visible = false));
          showSpread(0);
          busy = false;
          resolve();
        });
      });
    },
    close() {
      book?.setBlocks(0);
      book?.setReadingMix(0);
      art.close();
      group.removeFromParent();
      book = null;
    },
    setReadingMix: applyMix,
    get singlePage() {
      return singlePage;
    },
    get side() {
      return side;
    },
    setSinglePage(on) {
      if (on !== singlePage) side = 'left';
      singlePage = on;
    },
    onSide(listener) {
      sideListener = listener;
    },
    refresh() {
      if (book && !busy && art.resized()) showSpread(spread);
    },
    linkAt(bookX, bookY) {
      if (!book) return null;
      const [left, right] = spreadFaces(spread);
      const paperH = book.height - PAPER_MARGIN * 2;
      const u = bookX >= 0 ? bookX / PAPER_W : 1 + bookX / PAPER_W;
      return art.linkAt(bookX >= 0 ? right : left, u, 0.5 - bookY / paperH);
    },
  };
}
