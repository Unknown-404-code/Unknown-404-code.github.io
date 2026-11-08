/** Where books sit and how they frame. Pure. All sizes in metres. */

export const BOOK = { pageW: 0.2, pageH: 0.26, maxH: 0.27, minThick: 0.05, maxThick: 0.07 } as const;

const GAP = 0.004;

/** Packed from xMax leftward, away from the shelf's web, slimmed uniformly if they would not fit. */
export function shelfSlots(thicknesses: number[], xMin: number, xMax: number): { x: number; thickness: number }[] {
  if (!thicknesses.length) return [];
  const gaps = GAP * (thicknesses.length - 1);
  const total = thicknesses.reduce((sum, t) => sum + t, 0);
  const room = xMax - xMin - gaps;
  const scale = total > room ? room / total : 1;
  let right = xMax;
  return thicknesses.map((t) => {
    const thickness = t * scale;
    const slot = { x: right - thickness / 2, thickness };
    right -= thickness + GAP;
    return slot;
  });
}
