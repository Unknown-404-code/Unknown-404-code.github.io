/** Decides which connected pieces of the merged bookshelf mesh survive the build. Pure. */

export interface IslandStat {
  tris: number;
  minX: number;
  maxX: number;
  centerY: number;
}

/** Open space of the project shelf, in the model's own metres. */
const PROJECT_SHELF_Y = { min: 1.18, max: 1.48 };

const isStructural = (s: IslandStat) => s.tris >= 500 || (s.tris === 10 && s.maxX - s.minX > 0.8);

/** Everything stays except the books on the project shelf. */
export function keepMask(islands: IslandStat[]): boolean[] {
  return islands.map(
    (s) => isStructural(s) || s.centerY <= PROJECT_SHELF_Y.min || s.centerY >= PROJECT_SHELF_Y.max,
  );
}
