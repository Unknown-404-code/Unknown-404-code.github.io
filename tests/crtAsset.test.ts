import { describe, expect, it } from 'vitest';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

describe('public/models/crt.glb', () => {
  it('keeps the meshes the site looks up by material name', async () => {
    const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read('public/models/crt.glb');
    const materials = doc.getRoot().listMaterials();
    for (const name of ['Monitor_Glass', 'Monitor_Cream']) expect(materials.some((m) => m.getName() === name)).toBe(true);
  });
});
