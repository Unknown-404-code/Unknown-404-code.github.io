// Builds public/models/crt.glb from the Sketchfab source in assets-src/crt.
// Only textures change: meshes stay separate, because the site finds the screen by its material.
// Run with: npm run build:crt
import { statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune } from '@gltf-transform/functions';
import sharp from 'sharp';

const SOURCE = 'assets-src/crt/scene.gltf';
const OUTPUT = 'public/models/crt.glb';
const ROUGHNESS_SIZE = 512;

/** How each texture slot is encoded. Normals keep full chroma: subsampling it shows as blocks in the shading. */
const ENCODE = {
  baseColor: (image) => image.webp({ quality: 90 }),
  normal: (image) => image.webp({ quality: 92, smartSubsample: true }),
  metallicRoughness: (image) => image.resize(ROUGHNESS_SIZE, ROUGHNESS_SIZE, { fit: 'inside' }).webp({ quality: 85 }),
};

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(SOURCE);
const materials = doc.getRoot().listMaterials();
const materialNamed = (name) => {
  const material = materials.find((m) => m.getName() === name);
  if (!material) throw new Error(`Source model is missing the material ${name}`);
  return material;
};

// The site paints the glass itself, so nothing on it is ever shown.
materialNamed('Monitor_Glass')
  .setBaseColorTexture(null)
  .setNormalTexture(null)
  .setMetallicRoughnessTexture(null)
  .setOcclusionTexture(null)
  .setEmissiveTexture(null);

// The keyboard's specular map is close to flat: one number does its job.
materialNamed('Ucupaint_Keyboard_Creme').getExtension('KHR_materials_specular').setSpecularTexture(null).setSpecularFactor(0.5);

const done = new Set();
for (const material of materials) {
  const slots = {
    baseColor: material.getBaseColorTexture(),
    normal: material.getNormalTexture(),
    metallicRoughness: material.getMetallicRoughnessTexture(),
  };
  for (const [slot, texture] of Object.entries(slots)) {
    if (!texture || done.has(texture)) continue;
    done.add(texture);
    const data = await ENCODE[slot](sharp(Buffer.from(texture.getImage()))).toBuffer();
    texture.setImage(new Uint8Array(data)).setMimeType('image/webp');
  }
}

await doc.transform(dedup(), prune());
await io.write(OUTPUT, doc);
console.log(`${OUTPUT}: ${(statSync(OUTPUT).size / 1048576).toFixed(2)} MB`);
