import type { Object3D } from 'three';

/** Every piece of the room exposes the same small surface. */
export interface World {
  object3D: Object3D;
  update?(dt: number, t: number): void;
  dispose(): void;
}

/** Disposes geometries, materials and their textures under a subtree. */
export function disposeTree(root: Object3D): void {
  root.traverse((child) => {
    const mesh = child as Object3D & { geometry?: { dispose(): void }; material?: unknown };
    mesh.geometry?.dispose();
    const mats = mesh.material ? ([] as unknown[]).concat(mesh.material) : [];
    for (const m of mats as Record<string, unknown>[]) {
      for (const v of Object.values(m)) {
        if (v && typeof v === 'object' && (v as { isTexture?: boolean }).isTexture) (v as { dispose(): void }).dispose();
      }
      (m as unknown as { dispose(): void }).dispose();
    }
  });
}
