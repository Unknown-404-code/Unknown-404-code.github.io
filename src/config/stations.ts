/**
 * Camera stations: named poses the director can fly to. Future room sections add an entry here
 * (or register one at runtime) and point a menu entry at it via `station` in site.ts.
 */
import type { Vector3Like } from '../camera/framing';

export interface Station {
  id: string;
  position: Vector3Like;
  lookAt: Vector3Like;
  fov?: number;
}

export const stations: Record<string, Station> = {
  /** Standing in the doorway, looking at the desk. Desk centre is (0, 0.75, -1.6). */
  doorway: { id: 'doorway', position: { x: 0, y: 1.6, z: 1.8 }, lookAt: { x: 0, y: 1.0, z: -1.6 } },
};

/** For poses computed at runtime, like 'terminal', which depends on the screen and viewport. */
export function registerStation(s: Station): void {
  stations[s.id] = s;
}
