/**
 * Development only: fixed camera views and load measurements, so a change to the room's look can
 * be compared with what was there before. Reached as `window.__debug.lookdev`.
 */
import * as THREE from 'three';
import type { ComposerHandle } from '../core/composer';

type Vec = [number, number, number];

const VIEWS: Record<string, { position: Vec; lookAt: Vec; fov: number }> = {
  doorway: { position: [0.3, 1.7, 1.7], lookAt: [0.5, 0.95, -1.8], fov: 55 },
  monitor: { position: [-0.55, 1.15, -0.75], lookAt: [0, 0.9, -1.65], fov: 40 },
  desk: { position: [0.5, 1.25, -0.9], lookAt: [0.2, 0.75, -1.6], fov: 40 },
  wall: { position: [0.9, 1.5, -0.3], lookAt: [-0.3, 1.45, -2.0], fov: 40 },
  books: { position: [1.2, 1.42, -1.2], lookAt: [1.48, 1.3, -1.7], fov: 40 },
};

export interface Measurement {
  calls: number;
  triangles: number;
  textureMB: number;
  textures: number;
  geometries: number;
  programs: number;
  worstFrameMs: number;
}

export interface Lookdev {
  views: typeof VIEWS;
  /** Looks through a named view, or any pose, until `unview`. */
  view(name: string | { position: Vec; lookAt: Vec; fov?: number }): void;
  unview(): void;
  measure(): Promise<Measurement>;
  /** Mean luminance of the frame, 0 to 255. */
  luma(): number;
  /** Every texture in the scene, largest first. */
  textureList(): string[];
  /** Time spent generating textures and geometry while loading. */
  startupMs: number;
}

export interface LookdevDeps {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  post: ComposerHandle;
  startupMs: number;
}

const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

export function createLookdev({ renderer, scene, camera, post, startupMs }: LookdevDeps): Lookdev {
  const eye = new THREE.PerspectiveCamera();
  const pass = post.composer.passes[0] as unknown as { camera: THREE.Camera };

  const sceneTextures = () => {
    const seen = new Map<string, { label: string; bytes: number }>();
    const add = (tex: unknown, label: string) => {
      const t = tex as THREE.Texture | null;
      if (!t?.isTexture || seen.has(t.source.uuid)) return;
      const image = t.image as { width?: number; height?: number } | null;
      if (!image?.width || !image.height) return;
      seen.set(t.source.uuid, { label: `${label} ${image.width}x${image.height}`, bytes: image.width * image.height * 4 * (t.generateMipmaps ? 1.33 : 1) });
    };
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      let named: THREE.Object3D | null = mesh;
      while (named && !named.name) named = named.parent;
      for (const mat of ([] as THREE.Material[]).concat(mesh.material)) {
        for (const [key, value] of Object.entries(mat)) add(value, `${named?.name ?? '?'}.${key}`);
        const uniforms = (mat as THREE.ShaderMaterial).uniforms;
        if (uniforms) for (const [key, u] of Object.entries(uniforms)) add(u.value, `${named?.name ?? '?'}.${key}`);
      }
    });
    return [...seen.values()].sort((a, b) => b.bytes - a.bytes);
  };

  return {
    views: VIEWS,
    startupMs,
    view(target) {
      const v = typeof target === 'string' ? VIEWS[target] : target;
      if (!v) throw new Error(`No view called ${String(target)}`);
      eye.fov = v.fov ?? 40;
      eye.aspect = camera.aspect;
      eye.near = 0.02;
      eye.far = 30;
      eye.position.set(...v.position);
      eye.lookAt(...v.lookAt);
      eye.updateProjectionMatrix();
      pass.camera = eye;
    },
    unview() {
      pass.camera = camera;
    },
    async measure() {
      renderer.info.autoReset = false;
      await frame();
      renderer.info.reset();
      await frame();
      const { calls, triangles } = renderer.info.render;
      let worst = 0;
      let last = performance.now();
      for (let i = 0; i < 90; i++) {
        await frame();
        const now = performance.now();
        worst = Math.max(worst, now - last);
        last = now;
      }
      const bytes = sceneTextures().reduce((sum, t) => sum + t.bytes, 0);
      return {
        calls,
        triangles,
        textureMB: Math.round(bytes / 104857.6) / 10,
        textures: renderer.info.memory.textures,
        geometries: renderer.info.memory.geometries,
        programs: renderer.info.programs?.length ?? 0,
        worstFrameMs: Math.round(worst * 10) / 10,
      };
    },
    luma() {
      post.composer.render();
      const probe = document.createElement('canvas');
      probe.width = probe.height = 64;
      const ctx = probe.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(renderer.domElement, 0, 0, 64, 64);
      const px = ctx.getImageData(0, 0, 64, 64).data;
      let sum = 0;
      for (let i = 0; i < px.length; i += 4) sum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
      return Math.round((sum / (px.length / 4)) * 100) / 100;
    },
    textureList: () => sceneTextures().map((t) => `${t.label} ${(t.bytes / 1048576).toFixed(1)}MB`),
  };
}
