import { beforeAll, describe, expect, it } from 'vitest';
import { NodeIO, type Material, type Texture } from '@gltf-transform/core';
import { ALL_EXTENSIONS, type Specular } from '@gltf-transform/extensions';

let materials: Material[];

const specular = (m: Material) => m.getExtension<Specular>('KHR_materials_specular');

/** Every texture a material uses, by slot. */
const slots = (m: Material): Record<string, Texture | null> => ({
  baseColor: m.getBaseColorTexture(),
  normal: m.getNormalTexture(),
  metallicRoughness: m.getMetallicRoughnessTexture(),
  occlusion: m.getOcclusionTexture(),
  emissive: m.getEmissiveTexture(),
  specular: specular(m)?.getSpecularTexture() ?? null,
  specularColor: specular(m)?.getSpecularColorTexture() ?? null,
});

beforeAll(async () => {
  const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read('public/models/crt.glb');
  materials = doc.getRoot().listMaterials();
});

describe('public/models/crt.glb', () => {
  it('keeps the meshes the site looks up by material name', () => {
    for (const name of ['Monitor_Glass', 'Monitor_Cream']) expect(materials.some((m) => m.getName() === name)).toBe(true);
  });

  it('ships no textures on the glass', () => {
    const glass = materials.find((m) => m.getName() === 'Monitor_Glass')!;
    expect(Object.values(slots(glass)).filter(Boolean)).toEqual([]);
  });

  it('ships no texture above 1024 px and no roughness map above 512', () => {
    for (const m of materials) {
      for (const [slot, tex] of Object.entries(slots(m))) {
        if (!tex) continue;
        const longest = Math.max(...tex.getSize()!);
        expect(longest, `${m.getName()} ${slot}`).toBeLessThanOrEqual(slot === 'metallicRoughness' ? 512 : 1024);
      }
    }
  });

  it('ships no specular texture', () => {
    for (const m of materials) {
      expect(slots(m).specular, m.getName()).toBeNull();
      expect(slots(m).specularColor, m.getName()).toBeNull();
    }
  });
});
