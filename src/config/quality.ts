/** Device quality tiers: decides which effects run. Pure — the browser probing lives in readDeviceInfo(). */

export type Tier = 'high' | 'low';

export interface Quality {
  tier: Tier;
  pixelRatio: number;
  shadows: boolean;
  dustCount: number;
  bloomStrength: number;
  reducedMotion: boolean;
  parallax: boolean;
  /** Size of generated textures: 1 in full, 0.5 on weak devices. */
  textureScale: 1 | 0.5;
  /** Room reflections, fine plastic grain and the phosphor mask. */
  reflections: boolean;
  /** Per face of the bulb's shadow cube. 0 without shadows. */
  shadowMapSize: number;
}

export interface DeviceInfo {
  dpr: number;
  coarsePointer: boolean;
  /** Smaller of the viewport's CSS width/height. */
  minSide: number;
  deviceMemory?: number;
  reducedMotion: boolean;
}

export function detectQuality(i: DeviceInfo): Quality {
  const phoneLike = i.coarsePointer && i.minSide < 768;
  const lowMemory = i.deviceMemory !== undefined && i.deviceMemory <= 2;
  const tier: Tier = phoneLike || lowMemory ? 'low' : 'high';
  const high = tier === 'high';
  return {
    tier,
    pixelRatio: Math.min(i.dpr, high ? 2 : 1.5),
    shadows: high,
    dustCount: high ? 400 : 150,
    bloomStrength: high ? 0.6 : 0.45,
    reducedMotion: i.reducedMotion,
    parallax: !i.reducedMotion && !i.coarsePointer,
    textureScale: high ? 1 : 0.5,
    reflections: high,
    shadowMapSize: high ? 512 : 0,
  };
}

/** Terminal grid: narrow when the framed screen would be under ~640 CSS px wide. */
export function chooseGrid(
  viewportW: number,
  viewportH: number,
  screenAspect: number,
  fill = 1,
): { cols: number; rows: number } {
  const screenPx = Math.min(viewportW, viewportH * screenAspect) * fill;
  return screenPx < 640 ? { cols: 40, rows: 18 } : { cols: 64, rows: 22 };
}

/** Reads the live browser environment. `?reducedMotion=1` forces reduced motion for testing. */
export function readDeviceInfo(): DeviceInfo {
  const params = new URLSearchParams(location.search);
  const nav = navigator as Navigator & { deviceMemory?: number };
  return {
    dpr: window.devicePixelRatio || 1,
    coarsePointer: matchMedia('(pointer: coarse)').matches,
    minSide: Math.min(window.innerWidth, window.innerHeight),
    deviceMemory: nav.deviceMemory,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches || params.has('reducedMotion'),
  };
}
