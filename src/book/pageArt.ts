import * as THREE from 'three';
import type { PageArt } from './bookReader';

function paperTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 332;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e6dcc4';
  ctx.fillRect(0, 0, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPageArt(): PageArt {
  const blank = paperTexture();
  return {
    blank,
    open() {},
    texture: () => blank,
    close() {},
  };
}
