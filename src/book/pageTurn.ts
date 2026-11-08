/** Decisions behind turning a page by hand. Pure. x is book-local: 0 at the spine, + to the right. */

export const CORNER_ZONE = 0.18;
const FLICK = 1.2;

export type PressKind = 'corner' | 'side' | 'off';

export function classifyPress(bookX: number, pageW: number): PressKind {
  const reach = Math.abs(bookX) / pageW;
  if (reach > 1) return 'off';
  return reach >= 1 - CORNER_ZONE ? 'corner' : 'side';
}

/** A sheet lying right is at 0, lying left is at 1. */
export function dragProgress(bookX: number, pageW: number): number {
  return Math.min(1, Math.max(0, (1 - bookX / pageW) / 2));
}

export function releaseOutcome(progress: number, velocityPerSec: number): 'finish' | 'fallback' {
  if (velocityPerSec >= FLICK) return 'finish';
  if (velocityPerSec <= -FLICK) return 'fallback';
  return progress >= 0.5 ? 'finish' : 'fallback';
}

export function turnFor(bookX: number, spread: number, first: number, last: number): -1 | 0 | 1 {
  if (bookX >= 0) return spread < last ? 1 : 0;
  return spread > first ? -1 : 0;
}

export function acceptTurn(busy: boolean, dir: -1 | 0 | 1): boolean {
  return !busy && dir !== 0;
}
