import * as THREE from 'three';
import type { Project } from '../config/projects';
import type { Quality } from '../config/quality';
import { rng } from '../core/random';
import { disposeTree, type World } from '../world/types';
import { blockGeometry, boardGeometry, spineArcLength, spineGeometry } from './bookGeometry';
import { BOOK } from './bookPose';
import { bookStyle, type BookStyle } from './bookStyle';
import { PAPER_MARGIN, PAPER_W } from './pageLeaf';
import { spineLayout, type SpineLayout } from './spineLayout';

export const BOOK_FONT = '"Courier Prime", "Courier New", monospace';
const COVER_T = 0.004;
const BEVEL = 0.0015;
const SPINE = { bulge: 0.006, bandHeight: 0.006, bandRise: 0.0015 };
/**
 * How far an open stack's lowest leaves stick out past its top sheet, per metre of stack depth.
 * The reading camera is close, so anything less hides behind the top sheet.
 */
const FAN = 0.7;
/** The pastedown stops this far short of the board's edges, where the leather turns in. */
const TURN_IN = 0.003;
/** Share of the page's reading light that the boards, pastedowns and page edges take. */
const FRAME_LIGHT = 0.8;
const MIN_ACROSS_PX = 34;
const GOLD = '#d8b25a';

export interface BookMesh extends World {
  project: Project;
  style: BookStyle;
  thickness: number;
  height: number;
  /** 0 closed, 1 lying flat to the left. */
  setCoverOpen(a: number): void;
  /** How much of the paper has been read, 0..1. */
  setBlocks(leftShare: number): void;
  /** Height of each paper block's top face, in book space. */
  blockTop(side: 'left' | 'right'): number;
  /** 0 in the room's light, 1 lit for reading: keeps the frame around the pages from going black. */
  setReadingMix(m: number): void;
  /** Invisible box of the closed book, for picking. */
  hitTarget: THREE.Mesh;
  redrawTitles(): void;
}

/** A material that can glow with its own picture, for the reading light. */
function selfLit(params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ emissive: '#ffffff', emissiveIntensity: 0, ...params });
}

function canvasOf(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w);
  canvas.height = Math.round(h);
  return [canvas, canvas.getContext('2d')!];
}

function setMap(mat: THREE.MeshStandardMaterial, canvas: HTMLCanvasElement): void {
  mat.map?.dispose();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  mat.map = mat.emissiveMap = tex;
  mat.needsUpdate = true;
}

export function createBookMesh(project: Project, index: number, _q: Quality): BookMesh {
  const style = bookStyle(project, index);
  const H = project.cover.height ?? BOOK.pageH;
  const T = project.cover.thickness ?? (BOOK.minThick + BOOK.maxThick) / 2;
  const W = BOOK.pageW;
  const paperH = H - PAPER_MARGIN * 2;
  const paperDepth = T - COVER_T * 2;
  const arc = spineArcLength(T, SPINE.bulge);
  const random = rng(style.seed + 11);

  const root = new THREE.Group();
  root.name = `book-${project.id}`;

  const spinePx = { w: Math.round((1024 * arc) / H), h: 1024 };
  const measureCtx = canvasOf(1, 1)[1];
  const layoutTitle = (): SpineLayout => {
    measureCtx.font = `100px ${BOOK_FONT}`;
    return spineLayout({
      heightPx: spinePx.h,
      widthPx: spinePx.w,
      bands: style.bands,
      title: project.title,
      measure: (text) => measureCtx.measureText(text).width / 100,
      minAcrossPx: MIN_ACROSS_PX,
      force: project.cover.title,
    });
  };
  // Band positions depend only on the title's fit, which a late font barely moves: fix them now.
  const layout = layoutTitle();

  const spineMat = selfLit({ roughness: 0.68 });
  const frontMat = selfLit({ roughness: 0.68 });
  const backMat = selfLit({ roughness: 0.72, color: style.leather, emissive: style.leather });
  const pastedownMat = selfLit({ roughness: 0.9, color: '#6f5a3d', emissive: '#6f5a3d' });
  const blockMat = selfLit({ roughness: 0.95, color: '#cfc4a8', emissive: '#cfc4a8' });

  const drawTitles = () => {
    const fit = layoutTitle().title;
    const [spineCanvas, sc] = canvasOf(spinePx.w, spinePx.h);
    sc.fillStyle = style.leather;
    sc.fillRect(0, 0, spinePx.w, spinePx.h);
    sc.fillStyle = GOLD;
    for (const at of layout.rules) {
      for (const side of [-1, 1]) sc.fillRect(0, (at + side * 0.016) * spinePx.h - 2, spinePx.w, 4);
    }
    sc.textAlign = 'center';
    sc.textBaseline = 'middle';
    sc.font = `${fit.px}px ${BOOK_FONT}`;
    const mid = ((layout.titleBox.top + layout.titleBox.bottom) / 2) * spinePx.h;
    if (fit.mode === 'across') {
      fit.lines.forEach((line, i) => sc.fillText(line, spinePx.w / 2, mid + (i - (fit.lines.length - 1) / 2) * fit.px));
    } else {
      sc.save();
      sc.translate(spinePx.w / 2, mid);
      sc.rotate(Math.PI / 2); // reads top to bottom, as English spines do
      sc.fillText(fit.lines[0] ?? '', 0, 0);
      sc.restore();
    }
    setMap(spineMat, spineCanvas);

    const frontW = 512;
    const frontH = Math.round((frontW * H) / W);
    const [frontCanvas, fc] = canvasOf(frontW, frontH);
    fc.fillStyle = style.leather;
    fc.fillRect(0, 0, frontW, frontH);
    fc.strokeStyle = fc.fillStyle = GOLD;
    fc.lineWidth = 4;
    fc.strokeRect(frontW * 0.07, frontH * 0.05, frontW * 0.86, frontH * 0.9);
    const facePx = Math.min(90, (frontW * 0.78) / Math.max(measureCtx.measureText(project.title).width / 100, 0.01));
    fc.font = `${facePx}px ${BOOK_FONT}`;
    fc.textAlign = 'center';
    fc.textBaseline = 'middle';
    fc.fillText(project.title, frontW / 2, frontH * 0.32);
    setMap(frontMat, frontCanvas);
  };
  drawTitles();

  // Corners knocked round by use: the outer two far more than the two at the spine.
  const corner = (share: number) => 0.002 + 0.006 * style.wear * share;
  const corners = (): [number, number, number, number] => [corner(0.5 + random() * 0.5), corner(0.5 + random() * 0.5), corner(0.3), corner(0.3)];
  const board = { width: W, height: H, thickness: COVER_T, bevel: BEVEL };

  // Back cover stays still at the bottom of the book.
  const coverRest = -T / 2 + COVER_T / 2;
  const backCover = new THREE.Mesh(boardGeometry({ ...board, corners: corners(), outward: -1 }), backMat);
  backCover.position.z = coverRest;
  root.add(backCover);

  // Front cover swings on a hinge at the spine, sinking to back cover height as it opens.
  const hinge = new THREE.Group();
  const frontCover = new THREE.Mesh(boardGeometry({ ...board, corners: corners(), outward: 1 }), frontMat);
  hinge.add(frontCover);
  root.add(hinge);

  // Paper pasted inside each board, seen only once the book is open.
  const pastedownGeo = new THREE.PlaneGeometry(W - TURN_IN * 2, H - TURN_IN * 2);
  pastedownGeo.translate(W / 2, 0, 0);
  const blockBase = coverRest + COVER_T / 2;
  const backPastedown = new THREE.Mesh(pastedownGeo, pastedownMat);
  backPastedown.position.z = blockBase + 0.0002;
  const frontPastedown = new THREE.Mesh(pastedownGeo, pastedownMat);
  frontPastedown.rotation.y = Math.PI;
  frontPastedown.position.set(W, 0, -COVER_T / 2 - 0.0002);
  hinge.add(frontPastedown);
  root.add(backPastedown);

  // The spine swings a quarter turn about the back joint and ends up flat beneath the front board.
  const spinePivot = new THREE.Group();
  spinePivot.position.z = -T / 2;
  const spine = new THREE.Mesh(
    spineGeometry({ height: H, thickness: T, bulge: SPINE.bulge, bands: layout.bands, bandHeight: SPINE.bandHeight, bandRise: SPINE.bandRise }),
    spineMat,
  );
  spine.position.z = T / 2;
  spinePivot.add(spine);
  root.add(spinePivot);

  const blockGeo = blockGeometry(PAPER_W, paperH, style.seed);
  const rightBlock = new THREE.Mesh(blockGeo, blockMat);
  const leftBlock = new THREE.Mesh(blockGeo, blockMat);
  rightBlock.matrixAutoUpdate = leftBlock.matrixAutoUpdate = false;
  root.add(rightBlock, leftBlock);

  let leftShare = 0;
  let openness = 0;
  /** Each block is scaled to its depth and sheared so its lower leaves fan out as the book opens. */
  const placeBlocks = () => {
    const right = Math.max(paperDepth * (1 - leftShare), 1e-4);
    const left = Math.max(paperDepth * leftShare, 1e-4);
    const fanR = FAN * right * openness;
    const fanL = FAN * left * openness;
    rightBlock.matrix.set(1, 0, -fanR, fanR, 0, 1, 0, 0, 0, 0, right, blockBase, 0, 0, 0, 1);
    leftBlock.matrix.set(-1, 0, fanL, -fanL, 0, 1, 0, 0, 0, 0, left, blockBase, 0, 0, 0, 1);
    rightBlock.matrixWorldNeedsUpdate = leftBlock.matrixWorldNeedsUpdate = true;
    leftBlock.visible = openness > 0.01 && left > 0.0005;
  };

  const setBlocks = (share: number) => {
    leftShare = THREE.MathUtils.clamp(share, 0, 1);
    placeBlocks();
  };

  const setCoverOpen = (a: number) => {
    openness = THREE.MathUtils.clamp(a, 0, 1);
    hinge.rotation.y = -Math.PI * openness;
    hinge.position.z = T / 2 - COVER_T / 2 - (T - COVER_T) * openness;
    spinePivot.rotation.y = (-Math.PI / 2) * openness;
    backPastedown.visible = frontPastedown.visible = openness > 0.01;
    placeBlocks();
  };
  setCoverOpen(0);

  const lit = [spineMat, frontMat, backMat, pastedownMat, blockMat];
  const setReadingMix = (m: number) => {
    for (const mat of lit) mat.emissiveIntensity = FRAME_LIGHT * m;
  };

  const hitTarget = new THREE.Mesh(new THREE.BoxGeometry(W, H, T));
  hitTarget.geometry.translate(W / 2, 0, 0);
  hitTarget.visible = false;
  root.add(hitTarget);

  return {
    object3D: root,
    project,
    style,
    thickness: T,
    height: H,
    setCoverOpen,
    setBlocks,
    blockTop: (side) => blockBase + paperDepth * (side === 'left' ? leftShare : 1 - leftShare),
    setReadingMix,
    hitTarget,
    redrawTitles: drawTitles,
    dispose: () => disposeTree(root),
  };
}
