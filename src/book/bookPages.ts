/**
 * The order of a book's page faces. Pure. Leaf n owns faces 2n (its front, read on the right) and
 * 2n + 1 (its back, read on the left), so spread s shows faces 2s - 1 and 2s.
 */
import type { Block, Project } from '../config/projects';

/** Leaves that flip past before the project starts. */
export const FILLER_LEAVES = 6;

export type Face = { kind: 'endpaper' | 'blank' | 'title' } | { kind: 'content'; blocks: Block[] } | { kind: 'links' };

const FRONT_MATTER: Face[] = [
  { kind: 'endpaper' },
  { kind: 'endpaper' },
  { kind: 'blank' },
  { kind: 'blank' },
  { kind: 'title' },
  ...Array.from({ length: 6 }, (): Face => ({ kind: 'blank' })),
];

export function buildFaces(project: Project): Face[] {
  const faces: Face[] = [...FRONT_MATTER, ...project.pages.map((blocks): Face => ({ kind: 'content', blocks }))];
  // Links land on a right-hand page, which is always an even face.
  if (faces.length % 2 === 1) faces.push({ kind: 'blank' });
  faces.push({ kind: 'links' }, { kind: 'blank' });
  return faces;
}

export function spreadFaces(spread: number): [left: number, right: number] {
  return [2 * spread - 1, 2 * spread];
}

/** The pages a turn either way from `spread` brings into view, forward turn first. */
export function turnFaces(spread: number, faceCount: number): number[] {
  return [...spreadFaces(spread + 1), ...spreadFaces(spread - 1)].filter((face) => face >= 0 && face < faceCount);
}

/** The page farthest from `face`: the one to give up when another must be drawn. */
export function farthestFace(drawn: number[], face: number): number {
  return drawn.reduce((far, f) => (Math.abs(f - face) > Math.abs(far - face) ? f : far));
}

export function firstSpread(): number {
  return FILLER_LEAVES;
}

export function lastSpread(faces: Face[]): number {
  return (faces.length - 2) / 2;
}
