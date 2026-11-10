import * as THREE from 'three';
import { heightToNormal } from './noise';

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(Math.round(w), 1);
  canvas.height = Math.max(Math.round(h), 1);
  return canvas;
}

function canvasTexture(canvas: HTMLCanvasElement, repeat: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** A canvas holding colour. */
export function colorTexture(canvas: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const tex = canvasTexture(canvas, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A canvas holding numbers, such as roughness, which must not be colour-corrected. */
export function dataTexture(canvas: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  return canvasTexture(canvas, repeat);
}

/** A tiling normal map from a tiling height field. */
export function normalTexture(height: Float32Array, n: number, strength: number): THREE.DataTexture {
  const bytes = heightToNormal(height, n, strength);
  const tex = new THREE.DataTexture(new Uint8Array(bytes.buffer), n, n, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
