import * as THREE from 'three';
import type { Project } from '../config/projects';
import type { Quality } from '../config/quality';
import { rng } from '../core/random';
import { colorTexture, dataTexture } from '../core/textures';
import { disposeTree, type World } from '../world/types';
import { blockGeometry, boardGeometry, spineArcLength, spineGeometry } from './bookGeometry';
import { BOOK } from './bookPose';
import { bookStyle, type BookStyle } from './bookStyle';
import { boardArt, edgeArt, measureTitle, pastedownArt, spineArt, type CoverSizes } from './coverArt';
import { grainNormalMap, type PartArt } from './leather';
import { PAPER_MARGIN, PAPER_W } from './pageLeaf';
import { spineLayout, type SpineLayout } from './spineLayout';

export const BOOK_FONT = '"Courier Prime", "Courier New", monospace';
const COVER_T = 0.004;
const BEVEL = 0.0015;
const SPINE = { bulge: 0.004, bandHeight: 0.006, bandRise: 0.0015 };
/**
 * How far an open stack's lowest leaves stick out past its top sheet, per metre of stack depth.
 * The reading camera is close, so anything less hides behind the top sheet.
 */
const FAN = 0.7;
/** The pastedown stops this far short of the board's edges, where the leather turns in. */
const TURN_IN = 0.003;
/** Share of the page's reading light that the boards, pastedowns and page edges take. */
const FRAME_LIGHT = 0.8;
/**
 * Smallest title that may run across a spine, as a share of the spine canvas's height. Below this
 * its capitals are under 9 CSS px at the shelf on a 1280 × 800 screen, so the title runs along.
 */
const MIN_ACROSS = 0.039;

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

/** Leather, cloth or paper painted on two canvases. It can glow with its own picture, for the reading light. */
function partMaterial(grain: THREE.Texture): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, normalMap: grain, normalScale: new THREE.Vector2(0.6, 0.6), emissive: '#ffffff', emissiveIntensity: 0 });
}

function setArt(mat: THREE.MeshStandardMaterial, art: PartArt): void {
  mat.map?.dispose();
  mat.roughnessMap?.dispose();
  mat.map = mat.emissiveMap = colorTexture(art.color);
  mat.roughnessMap = mat.metalnessMap = dataTexture(art.data);
  mat.needsUpdate = true;
}

/** Plain painted paper: a pastedown or the page edges. */
function paperMaterial(canvas: HTMLCanvasElement, roughness: number): THREE.MeshStandardMaterial {
  const map = colorTexture(canvas);
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0, roughness });
}

export function createBookMesh(project: Project, index: number, q: Quality): BookMesh {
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

  const size: CoverSizes = { height: H, width: W, thickness: T, arc, scale: q.textureScale };
  const spinePx = { w: Math.round((1024 * q.textureScale * arc) / H), h: Math.round(1024 * q.textureScale) };
  const layoutTitle = (over: { force?: 'across' | 'along' } = {}): SpineLayout =>
    spineLayout({
      heightPx: spinePx.h,
      widthPx: spinePx.w,
      bands: style.bands,
      title: project.title,
      measure: measureTitle,
      minAcrossPx: MIN_ACROSS * spinePx.h,
      force: project.cover.title,
      ...over,
    });
  // The bands are built into the spine's shape, so they are fixed by the first layout. A font that
  // arrives later may change the title's size, but not whether it runs across or along.
  const layout = layoutTitle();

  const grain = grainNormalMap(q);
  const spineMat = partMaterial(grain);
  const frontMat = partMaterial(grain);
  const backMat = partMaterial(grain);
  setArt(backMat, boardArt('back', project, style, size, q.reflections));
  const pastedownMat = paperMaterial(pastedownArt(style, size), 0.85);
  const blockMat = paperMaterial(edgeArt(style.edges), 0.9);

  const drawTitles = () => {
    const title = layoutTitle({ force: layout.title.mode }).title;
    setArt(spineMat, spineArt(style, { ...layout, title }, size, q.reflections));
    setArt(frontMat, boardArt('front', project, style, size, q.reflections));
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
