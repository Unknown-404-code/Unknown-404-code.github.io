/**
 * What makes one certificate frame differ from the next. Pure.
 *
 * Like the books: attributes cycle with the frame's place on the wall, each on its own period, so
 * neighbours always differ, and adding a certificate never changes the frames before it. Anything
 * can be set by hand.
 */
import { rng } from '../core/random';

/** Gold leaf with a bead row; black polish with a gilt slip; stepped walnut; wide flat oak; a thin brass edge. */
export type Moulding = 'gilt' | 'ebonized' | 'walnut' | 'oak' | 'brass';

export interface FrameStyle {
  seed: number;
  moulding: Moulding;
  /** Width of the moulding's face, in metres. */
  width: number;
  /** Width of the card mount round the certificate, in metres. 0 for none. */
  mount: number;
  /** How rubbed and knocked about the frame is, 0 to 1. */
  wear: number;
  /** How far it hangs off level, in radians. */
  tilt: number;
  /** How much dust lies on the glass and the top edge, 0 to 1. */
  dust: number;
}

export const MOULDINGS: Moulding[] = ['ebonized', 'gilt', 'oak', 'walnut', 'brass'];
/** Narrowest and widest face of each moulding, in metres. */
export const WIDTHS: Record<Moulding, [number, number]> = {
  gilt: [0.026, 0.034],
  ebonized: [0.03, 0.04],
  walnut: [0.034, 0.044],
  oak: [0.04, 0.05],
  brass: [0.009, 0.012],
};
const MOUNTS = [0.04, 0, 0.055, 0.03];
export const MAX_TILT = (1.5 * Math.PI) / 180;

const cycle = <T>(list: readonly T[], index: number): T => list[((index % list.length) + list.length) % list.length];

export function frameStyle(index: number, set: Partial<FrameStyle> = {}): FrameStyle {
  const seed = set.seed ?? index * 7919 + 101;
  const random = rng(seed);
  const moulding = set.moulding ?? cycle(MOULDINGS, index);
  const [narrow, wide] = WIDTHS[moulding];
  const width = narrow + random() * (wide - narrow);
  const wear = 0.25 + random() * 0.65;
  const tilt = (random() * 2 - 1) * MAX_TILT;
  const dust = 0.3 + random() * 0.7;
  // A thin metal edge looks lost without card round the certificate.
  const mount = moulding === 'brass' ? 0.05 : cycle(MOUNTS, index);
  return { seed, moulding, width, mount, wear, tilt, dust, ...set };
}
