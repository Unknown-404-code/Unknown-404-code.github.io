import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { Quality } from '../config/quality';

export interface ComposerHandle {
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  setSize(w: number, h: number): void;
}

/**
 * RenderPass → UnrealBloomPass → OutputPass. The composer's HalfFloat buffers keep the
 * screen's >1.0 glow for the bloom threshold; OutputPass applies tone mapping + sRGB once.
 */
export function createComposer(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  q: Quality,
): ComposerHandle {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const target = new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType,
    samples: q.tier === 'high' ? 4 : 0,
  });
  const composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(q.pixelRatio);
  composer.setSize(w, h);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), q.bloomStrength, 0.4, 0.85);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  return { composer, bloom, setSize: (sw, sh) => composer.setSize(sw, sh) };
}
