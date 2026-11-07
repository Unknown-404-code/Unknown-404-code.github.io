import * as THREE from 'three';
import type { Quality } from '../config/quality';

export const EXPOSURE = 1.0;

export interface RendererHandle {
  renderer: THREE.WebGLRenderer;
  onResize(cb: (w: number, h: number) => void): void;
  onContextLost(cb: () => void): void;
  onContextRestored(cb: () => void): void;
}

export function createRenderer(canvas: HTMLCanvasElement, q: Quality): RendererHandle {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: q.tier === 'high',
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(q.pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.setClearColor(0x000000, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = EXPOSURE;
  renderer.shadowMap.enabled = q.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const resizeCbs: ((w: number, h: number) => void)[] = [];
  const lostCbs: (() => void)[] = [];
  const restoredCbs: (() => void)[] = [];

  let pending = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      renderer.setSize(w, h, false);
      for (const cb of resizeCbs) cb(w, h);
    });
  });

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // allow restoration
    for (const cb of lostCbs) cb();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    for (const cb of restoredCbs) cb();
  });

  return {
    renderer,
    onResize: (cb) => void resizeCbs.push(cb),
    onContextLost: (cb) => void lostCbs.push(cb),
    onContextRestored: (cb) => void restoredCbs.push(cb),
  };
}
