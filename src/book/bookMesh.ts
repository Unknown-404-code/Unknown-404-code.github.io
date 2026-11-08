import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Project } from '../config/projects';
import { disposeTree, type World } from '../world/types';
import { BOOK } from './bookPose';
import { PAPER_MARGIN, PAPER_W } from './pageLeaf';
import { spineFontPx } from './spineTitle';

export const BOOK_FONT = '"Courier Prime", "Courier New", monospace';
const COVER_T = 0.004;
const GOLD = '#d8b25a';
/** Box material slots, in three.js's face order: +x, -x, +y, -y, +z, -z. */
const MINUS_X = 1;
const PLUS_Z = 4;

export interface BookMesh extends World {
  project: Project;
  thickness: number;
  height: number;
  /** 0 closed, 1 lying flat to the left. */
  setCoverOpen(a: number): void;
  /** How much of the paper has been read, 0..1. */
  setBlocks(leftShare: number): void;
  /** Height of each paper block's top face, in book space. */
  blockTop(side: 'left' | 'right'): number;
  /** Invisible box of the closed book, for picking. */
  hitTarget: THREE.Mesh;
  redrawTitles(): void;
}

function leatherTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 256);
  let seed = 41;
  const r = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 5000; i++) {
    ctx.fillStyle = `rgba(0,0,0,${r() * 0.1})`;
    ctx.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
let sharedLeather: THREE.CanvasTexture | null = null;

/**
 * A box draws once per face when given a material per face. This keeps one face's triangles as
 * their own group and folds the other five into one, so a titled box costs two draws, not six.
 */
function titledFace<T extends THREE.BufferGeometry>(geo: T, face: number): T {
  const index = geo.index;
  const at = (i: number) => (index ? index.getX(i) : i);
  const rest: number[] = [];
  const titled: number[] = [];
  for (const g of geo.groups) {
    const into = g.materialIndex === face ? titled : rest;
    for (let i = g.start; i < g.start + g.count; i++) into.push(at(i));
  }
  geo.setIndex([...rest, ...titled]);
  geo.clearGroups();
  geo.addGroup(0, rest.length, 0);
  geo.addGroup(rest.length, titled.length, 1);
  return geo;
}

/** Tints leather with the book's colour and stamps gold on it. */
function coverCanvas(w: number, h: number, color: string, stamp: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(sharedLeather!.image as HTMLCanvasElement, 0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = GOLD;
  ctx.strokeStyle = GOLD;
  stamp(ctx);
  return c;
}

export function createBookMesh(project: Project): BookMesh {
  sharedLeather ??= leatherTexture();
  const H = project.cover.height ?? BOOK.pageH;
  const T = project.cover.thickness ?? (BOOK.minThick + BOOK.maxThick) / 2;
  const W = BOOK.pageW;
  const paperH = H - PAPER_MARGIN * 2;
  const paperW = PAPER_W;
  const paperDepth = T - COVER_T * 2;

  const root = new THREE.Group();
  root.name = `book-${project.id}`;

  const leather = new THREE.MeshStandardMaterial({ map: sharedLeather, color: project.cover.color, roughness: 0.72 });

  const spineMat = new THREE.MeshStandardMaterial({ roughness: 0.68 });
  const frontMat = new THREE.MeshStandardMaterial({ roughness: 0.68 });
  const drawTitles = () => {
    const spinePx = 1024;
    const spineW = Math.max(64, Math.round((spinePx * T) / H));
    const fit = spineFontPx(project.title, spinePx * 0.74, spineW);
    spineMat.map?.dispose();
    spineMat.map = new THREE.CanvasTexture(
      coverCanvas(spineW, spinePx, project.cover.color, (ctx) => {
        for (const y of [spinePx * 0.08, spinePx * 0.92]) ctx.fillRect(spineW * 0.08, y, spineW * 0.84, 6);
        ctx.save();
        ctx.translate(spineW / 2, spinePx / 2);
        ctx.rotate(Math.PI / 2); // reads top to bottom, as English spines do
        ctx.font = `${fit.px}px ${BOOK_FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(fit.text, 0, 0);
        ctx.restore();
      }),
    );
    spineMat.map.colorSpace = THREE.SRGBColorSpace;
    spineMat.map.anisotropy = 8;
    spineMat.needsUpdate = true;

    const frontPxW = 512;
    const frontPxH = Math.round((frontPxW * H) / W);
    frontMat.map?.dispose();
    frontMat.map = new THREE.CanvasTexture(
      coverCanvas(frontPxW, frontPxH, project.cover.color, (ctx) => {
        ctx.lineWidth = 4;
        ctx.strokeRect(frontPxW * 0.07, frontPxH * 0.05, frontPxW * 0.86, frontPxH * 0.9);
        const face = spineFontPx(project.title, frontPxW * 0.78, 90);
        ctx.font = `${face.px}px ${BOOK_FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(face.text, frontPxW / 2, frontPxH * 0.32);
      }),
    );
    frontMat.map.colorSpace = THREE.SRGBColorSpace;
    frontMat.map.anisotropy = 8;
    frontMat.needsUpdate = true;
  };
  drawTitles();

  const coverGeo = new RoundedBoxGeometry(W, H, COVER_T, 2, COVER_T * 0.45);
  coverGeo.translate(W / 2, 0, 0);
  const frontGeo = titledFace(coverGeo.clone(), PLUS_Z);

  // Back cover stays still at the bottom of the book.
  const backCover = new THREE.Mesh(coverGeo, leather);
  const coverRest = -T / 2 + COVER_T / 2;
  backCover.position.z = coverRest;
  root.add(backCover);

  // Front cover swings on a hinge at the spine, sinking to back cover height as it opens.
  const hinge = new THREE.Group();
  const frontCover = new THREE.Mesh(frontGeo, [leather, frontMat]);
  hinge.add(frontCover);
  root.add(hinge);

  const spineGeo = titledFace(new THREE.BoxGeometry(COVER_T, H, T), MINUS_X);
  spineGeo.translate(-COVER_T / 2, 0, 0);
  const spine = new THREE.Mesh(spineGeo, [leather, spineMat]);
  root.add(spine);

  const paperMat = new THREE.MeshStandardMaterial({ color: '#cfc4a8', roughness: 0.95 });
  const blockGeo = new THREE.BoxGeometry(paperW, paperH, 1);
  blockGeo.translate(paperW / 2, 0, 0.5); // grows upward from z = 0
  const rightBlock = new THREE.Mesh(blockGeo, paperMat);
  const leftBlock = new THREE.Mesh(blockGeo, paperMat);
  leftBlock.rotation.y = Math.PI; // mirror to the left of the spine
  leftBlock.scale.z = -1;
  const blockBase = coverRest + COVER_T / 2;
  rightBlock.position.z = blockBase;
  leftBlock.position.z = blockBase;
  root.add(rightBlock, leftBlock);

  let leftShare = 0;
  const setBlocks = (share: number) => {
    leftShare = THREE.MathUtils.clamp(share, 0, 1);
    rightBlock.scale.z = Math.max(paperDepth * (1 - leftShare), 1e-4);
    leftBlock.scale.z = -Math.max(paperDepth * leftShare, 1e-4);
    leftBlock.visible = openness > 0.01;
  };

  let openness = 0;
  const setCoverOpen = (a: number) => {
    openness = THREE.MathUtils.clamp(a, 0, 1);
    hinge.rotation.y = -Math.PI * openness;
    hinge.position.z = T / 2 - COVER_T / 2 - (T - COVER_T) * openness;
    // The spine folds flat behind the pages as the book opens.
    const fold = 1 - openness * 0.96;
    spine.scale.z = fold;
    spine.position.z = -T / 2 + (T * fold) / 2;
    leftBlock.visible = openness > 0.01;
  };
  setCoverOpen(0);
  setBlocks(0);

  const hitTarget = new THREE.Mesh(new THREE.BoxGeometry(W, H, T));
  hitTarget.geometry.translate(W / 2, 0, 0);
  hitTarget.visible = false;
  root.add(hitTarget);

  return {
    object3D: root,
    project,
    thickness: T,
    height: H,
    setCoverOpen,
    setBlocks,
    blockTop: (side) => blockBase + paperDepth * (side === 'left' ? leftShare : 1 - leftShare),
    hitTarget,
    redrawTitles: drawTitles,
    dispose: () => disposeTree(root),
  };
}
