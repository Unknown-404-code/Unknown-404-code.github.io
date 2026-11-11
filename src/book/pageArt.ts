import * as THREE from 'three';
import type { Project } from '../config/projects';
import { farthestFace, type Face } from './bookPages';
import type { PageArt } from './bookReader';
import { createImageCache, loadImage } from './imageCache';
import { drawMarbling } from './marbling';
import { drawFace } from './pageCanvas';
import { drawGutter, drawPaper } from './paper';
import { layoutFace, type LayoutBlock, type Placed } from './pageLayout';
import { PAPER_MARGIN, PAPER_W } from './pageLeaf';
import { BOOK } from './bookPose';

/** Pages with their own canvas at once: the visible spread, and those either side of it. */
const CANVASES = 6;
const MAX_PAGE_PX = 2048;
const FILLER_PX = 512;
const BASE_FONT_SHARE = 0.03;
/** How far the page's on-screen size may drift before it is worth redrawing. */
const REDRAW_CHANGE = 0.2;
const NO_LINKS = 'That is all for this one.';

interface Drawn {
  face: number;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  placed: Placed[];
  cancels: (() => void)[];
}

const canvasTexture = (canvas: HTMLCanvasElement) => {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
};

/** `pagePixels` is the page's height on screen, in device pixels. */
export function createPageArt(pagePixels: () => number, upload: (texture: THREE.Texture) => void): PageArt {
  const images = createImageCache(loadImage);

  const filler = (paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) => {
    const c = document.createElement('canvas');
    c.width = FILLER_PX;
    c.height = Math.round((FILLER_PX * BOOK.pageH) / PAPER_W);
    paint(c.getContext('2d')!, c.width, c.height);
    return canvasTexture(c);
  };
  const blank = filler((ctx, w, h) => drawPaper(ctx, w, h, true));
  const blankLeft = filler((ctx, w, h) => drawPaper(ctx, w, h, false));
  /** The open book's marbled endpapers: spine on the left, then on the right. */
  let endpapers: [THREE.Texture, THREE.Texture] | null = null;

  let project: Project | null = null;
  let faces: Face[] = [];
  let drawn: Drawn[] = [];
  let drawnPx = 0;

  const blocksFor = (face: Face): LayoutBlock[] => {
    if (face.kind === 'content') return face.blocks;
    if (face.kind !== 'links') return [];
    if (!project?.links.length) return [{ kind: 'text', text: NO_LINKS }];
    return project.links.map((l): LayoutBlock => ({ kind: 'link', label: l.label, url: l.url }));
  };

  const paint = (d: Drawn) => {
    const { canvas } = d;
    const face = faces[d.face];
    const placed = layoutFace(
      blocksFor(face),
      { w: canvas.width, h: canvas.height, basePx: canvas.height * BASE_FONT_SHARE },
      `${project!.id}:${d.face}`,
      images.aspect,
    );
    d.placed = placed;
    const started = performance.now();
    drawFace(canvas.getContext('2d')!, canvas.width, canvas.height, face, project!, placed, images, d.face % 2 === 0, d.face * 31);
    if (import.meta.env.DEV) performance.measure('page-draw', { start: started });
    d.texture.needsUpdate = true;
  };

  const recycle = (d: Drawn) => {
    d.cancels.forEach((cancel) => cancel());
    d.texture.dispose();
    d.canvas.width = d.canvas.height = 0;
  };

  const draw = (index: number): Drawn => {
    const h = Math.min(Math.round(pagePixels()), MAX_PAGE_PX);
    drawnPx = h;
    const canvas = document.createElement('canvas');
    canvas.height = h;
    canvas.width = Math.round((h * PAPER_W) / (BOOK.pageH - PAPER_MARGIN * 2));
    const d: Drawn = { face: index, canvas, texture: canvasTexture(canvas), placed: [], cancels: [] };
    const face = faces[index];
    if (face.kind === 'content') {
      for (const block of face.blocks) {
        if (block.kind !== 'image') continue;
        d.cancels.push(images.want(block.src, () => paint(d)));
      }
    }
    paint(d);
    drawn.push(d);
    // The pages in view and one turn either way are six neighbours, so the farthest page is never one of them.
    while (drawn.length > CANVASES) {
      const far = farthestFace(drawn.map((x) => x.face), index);
      const at = drawn.findIndex((x) => x.face === far);
      recycle(drawn.splice(at, 1)[0]);
    }
    return d;
  };

  return {
    blank,
    open(p, f, style) {
      project = p;
      faces = f;
      const marbled = (spineOnLeft: boolean) =>
        filler((ctx, w, h) => {
          drawMarbling(ctx, w, h, style.marbling, style.seed + 7);
          drawGutter(ctx, w, h, spineOnLeft);
        });
      endpapers?.forEach((t) => t.dispose());
      endpapers = [marbled(true), marbled(false)];
      // Fetch this book's screenshots now, so they are in hand by the time its pages open.
      for (const face of f) {
        if (face.kind !== 'content') continue;
        for (const block of face.blocks) if (block.kind === 'image') images.want(block.src, () => {});
      }
    },
    prepare(index) {
      upload(this.texture(index));
    },
    texture(index) {
      const face = faces[index];
      const spineOnLeft = index % 2 === 0;
      if (face.kind === 'endpaper' && endpapers) return endpapers[spineOnLeft ? 0 : 1];
      if (face.kind === 'blank' || face.kind === 'endpaper') return spineOnLeft ? blank : blankLeft;
      const found = drawn.find((d) => d.face === index);
      return (found ?? draw(index)).texture;
    },
    close() {
      drawn.forEach(recycle);
      drawn = [];
      endpapers?.forEach((t) => t.dispose());
      endpapers = null;
      project = null;
    },
    resized() {
      const now = Math.min(pagePixels(), MAX_PAGE_PX);
      if (!drawn.length || Math.abs(now - drawnPx) / drawnPx <= REDRAW_CHANGE) return false;
      drawn.forEach(recycle);
      drawn = [];
      return true;
    },
    linkAt(index, u, v) {
      const d = drawn.find((x) => x.face === index);
      for (const p of d?.placed ?? []) {
        if (p.block.kind !== 'link') continue;
        if (Math.abs(u - p.x) <= p.w / 2 && Math.abs(v - p.y) <= p.h / 2) return p.block.url;
      }
      return null;
    },
  };
}
