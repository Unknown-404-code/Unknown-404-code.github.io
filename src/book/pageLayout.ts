/**
 * Decides where scraps and photos land on a page. Pure: page fractions in, page fractions out.
 * Text is typed in a monospace face, so its measure needs no canvas: 0.6 em per character.
 */
import type { Block } from '../config/projects';

export type LayoutBlock = Block | { kind: 'link'; label: string; url: string };

export interface Placed {
  block: LayoutBlock;
  /** Centre, as fractions of the page. */
  x: number;
  y: number;
  /** Size, as fractions of the page. */
  w: number;
  h: number;
  /** Degrees. */
  rot: number;
  lines?: string[];
  fontPx?: number;
  clipped?: boolean;
}

export interface PageSize {
  w: number;
  h: number;
  basePx: number;
}

const CHAR_EM = 0.6;
export const LINE_EM = 1.35;
/** Scrap padding, in em. */
export const PAD_EM = 0.9;
const MIN_SCALE = 0.55;
const SCALE_STEP = 0.05;
const MARGIN = 0.04;
const MIN_GAP = 0.012;
/** How much of a text block's fair share of the page to try, when text has to be cut. */
const CUT_STEPS = [0.94, 0.85, 0.75, 0.6, 0.45];
const TILT = { min: 1.5, max: 6 };
/** Crowded pages tilt less, because a tilted block needs more height. */
const tiltLimit = (blocks: number) => (blocks >= 8 ? 2 : blocks >= 5 ? 3.5 : TILT.max);
/** A photo's white border, as a share of its shorter side. */
const PHOTO_BORDER = 0.05;
const CAPTION_SHARE = 0.11;

/** The window a photo shows through, inside its border and above any caption. */
export function photoWindow(w: number, h: number, hasCaption: boolean): { border: number; w: number; h: number; captionH: number } {
  const border = Math.min(w, h) * PHOTO_BORDER;
  const captionH = hasCaption ? h * CAPTION_SHARE : 0;
  return { border, w: w - border * 2, h: h - border * 2 - captionH, captionH };
}

function seededRandom(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let state = (h >>> 0) % 2147483646 || 1;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

export function wrapLines(text: string, maxChars: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (let word of para.split(/\s+/).filter(Boolean)) {
      while (word.length > maxChars) {
        if (line) {
          out.push(line);
          line = '';
        }
        out.push(word.slice(0, maxChars));
        word = word.slice(maxChars);
      }
      if (!line) line = word;
      else if (line.length + 1 + word.length <= maxChars) line += ` ${word}`;
      else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out;
}

interface Sized {
  w: number;
  h: number;
  lines?: string[];
  fontPx?: number;
  clipped?: boolean;
}

/** A scrap of type: as wide as its text needs, up to `maxW` pixels. */
function sizeText(text: string, maxW: number, fontPx: number, heightPx: number, size: PageSize): Sized {
  const pad = fontPx * PAD_EM;
  const maxChars = Math.max(Math.floor((maxW - pad * 2) / (fontPx * CHAR_EM)), 4);
  let lines = wrapLines(text, maxChars);
  const lineH = fontPx * LINE_EM;
  const allowed = Math.max(Math.floor((heightPx - pad * 2) / lineH), 1);
  let clipped = false;
  if (lines.length > allowed) {
    clipped = true;
    lines = lines.slice(0, allowed);
    lines[allowed - 1] = `${lines[allowed - 1].slice(0, Math.max(maxChars - 1, 1)).trimEnd()}…`;
  }
  const longest = Math.max(...lines.map((l) => l.length));
  return {
    w: (longest * fontPx * CHAR_EM + pad * 2) / size.w,
    h: (lines.length * lineH + pad * 2) / size.h,
    lines,
    fontPx,
    clipped: clipped || undefined,
  };
}

const textOf = (b: LayoutBlock) => (b.kind === 'text' ? b.text : b.kind === 'link' ? b.label : '');

export function layoutFace(
  blocks: LayoutBlock[],
  size: PageSize,
  seed: string,
  imageAspect: (src: string) => number,
): Placed[] {
  const random = seededRandom(seed);
  const pick = (min: number, max: number) => min + random() * (max - min);
  const pageAspect = size.w / size.h;

  // Dice first, so a block's tilt and width don't change as the type scale is searched below.
  const plans = blocks.map((block) => {
    const sign = random() < 0.5 ? -1 : 1;
    return {
      block,
      rot: sign * pick(TILT.min, tiltLimit(blocks.length)),
      widthShare: block.kind === 'image' ? pick(0.62, 0.8) : pick(0.72, 0.8),
      side: random(),
    };
  });
  const free = plans.filter((p) => !('at' in p.block && p.block.at));

  const extentY = (s: Sized, rot: number) => {
    const r = (Math.abs(rot) * Math.PI) / 180;
    return s.h * Math.cos(r) + s.w * Math.sin(r) * pageAspect;
  };
  const extentX = (s: Sized, rot: number) => {
    const r = (Math.abs(rot) * Math.PI) / 180;
    return s.w * Math.cos(r) + s.h * Math.sin(r) * (1 / pageAspect);
  };

  const usable = 1 - MARGIN * 2;
  const room = usable - MIN_GAP * Math.max(free.length - 1, 0);

  const sizeImage = (src: string, widthShare: number, scale: number): Sized => {
    const aspect = imageAspect(src) || 1;
    // Never taller than the page can show, whatever the file's shape.
    const w = Math.min(widthShare * scale, (usable * 0.92 * aspect) / pageAspect);
    return { w, h: (w / aspect) * pageAspect };
  };

  const sizeAll = (scale: number, heightOf: (plan: (typeof plans)[number]) => number): Sized[] =>
    free.map((p) =>
      p.block.kind === 'image'
        ? sizeImage(p.block.src, p.widthShare, scale)
        : sizeText(textOf(p.block), p.widthShare * size.w, size.basePx * scale, heightOf(p), size),
    );
  const unlimited = () => Number.MAX_SAFE_INTEGER;
  const totalOf = (sized: Sized[]) => sized.reduce((sum, s, i) => sum + extentY(s, free[i].rot), 0);

  // Shrink everything together until it fits; past the floor, shrink photos and cut text.
  let sized: Sized[] = [];
  for (let scale = 1; scale >= MIN_SCALE - 1e-9; scale -= SCALE_STEP) {
    sized = sizeAll(Math.max(scale, MIN_SCALE), unlimited);
    if (totalOf(sized) <= room) break;
  }
  if (totalOf(sized) > room) {
    const imageRoom = room * 0.45;
    const imageTotal = sized.reduce((sum, s, i) => sum + (free[i].block.kind === 'image' ? extentY(s, free[i].rot) : 0), 0);
    const imageScale = imageTotal > imageRoom ? imageRoom / imageTotal : 1;
    const textRoom = room - Math.min(imageTotal, imageRoom);
    const textTotal = totalOf(sized) - imageTotal;
    const natural = sized;
    for (const fit of CUT_STEPS) {
      sized = natural.map((s, i) => {
        const p = free[i];
        if (p.block.kind === 'image') return { w: s.w * imageScale, h: s.h * imageScale };
        const share = (extentY(s, p.rot) / textTotal) * textRoom * size.h;
        return sizeText(textOf(p.block), p.widthShare * size.w, size.basePx * MIN_SCALE, share * fit, size);
      });
      if (totalOf(sized) <= room) break;
    }
  }

  // Stack down the page with uneven gaps, each block pushed to a different side.
  const spare = Math.max(usable - totalOf(sized), 0);
  const unit = spare / (free.length + 1);
  let cursor = MARGIN;
  const placedFree = new Map<(typeof plans)[number], Placed>();
  free.forEach((plan, i) => {
    const s = sized[i];
    const halfX = extentX(s, plan.rot) / 2;
    const halfY = extentY(s, plan.rot) / 2;
    const gap = i === 0 ? unit * pick(0.4, 1) : Math.max(unit * pick(0.7, 1.3), MIN_GAP);
    const y = Math.min(cursor + gap + halfY, 1 - MARGIN - halfY);
    cursor = y + halfY;
    const minX = MARGIN + halfX;
    const maxX = 1 - MARGIN - halfX;
    placedFree.set(plan, {
      block: plan.block,
      x: maxX > minX ? minX + (maxX - minX) * (i % 2 ? 0.55 + plan.side * 0.45 : plan.side * 0.45) : 0.5,
      y,
      w: s.w,
      h: s.h,
      rot: plan.rot,
      lines: s.lines,
      fontPx: s.fontPx,
      clipped: s.clipped,
    });
  });

  return plans.map((plan) => {
    const at = 'at' in plan.block ? plan.block.at : undefined;
    if (!at) return placedFree.get(plan)!;
    const s =
      plan.block.kind === 'image'
        ? { w: at.w, h: (at.w / (imageAspect(plan.block.src) || 1)) * pageAspect }
        : sizeText(textOf(plan.block), at.w * size.w, size.basePx, Number.MAX_SAFE_INTEGER, size);
    return { block: plan.block, x: at.x, y: at.y, w: at.w, h: s.h, rot: at.rot, lines: s.lines, fontPx: s.fontPx };
  });
}
