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

/** Keeps every map under a subtree sharp when the surface is seen at a grazing angle. */
export function setAnisotropy(root: Object3D, level: number): void {
  root.traverse((child) => {
    const mats = ([] as unknown[]).concat((child as { material?: unknown }).material ?? []);
    for (const m of mats as Record<string, unknown>[]) {
      for (const v of Object.values(m)) {
        const tex = v as { isTexture?: boolean; anisotropy: number } | null;
        if (tex && typeof tex === 'object' && tex.isTexture) tex.anisotropy = level;
      }
    }
  });
}
