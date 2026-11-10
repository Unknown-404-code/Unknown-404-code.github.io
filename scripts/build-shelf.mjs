// Builds public/models/bookshelf.bin from the source model in assets-src/shelf (not committed).
// Strips the project shelf's books, downsizes textures, crops the desk wood and packs the result.
// Run with: npm run build:shelf
import { writeFileSync, statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRDracoMeshCompression } from '@gltf-transform/extensions';
import { dedup, prune } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';
import { keepMask } from './shelfIslands.ts';
import { packBytes } from '../src/world/shelfPack.ts';

const SOURCE = 'assets-src/shelf/Old_Dusty_Bookshelf.glb';
const OUTPUT = 'public/models/bookshelf.bin';
const SHELF_TEX = 1024;
/** The web is a few faint threads: it needs less. */
const WEB_TEX = 512;
const WEBP_QUALITY = 80;
/** A long dark wood strip in the 4096² atlas. */
const DESK_CROP = { left: 1872, top: 3745, width: 2033, height: 322 };
const DESK_TEX_WIDTH = 1024;

const webp = (pipeline, alpha = false) =>
  pipeline.webp({ quality: WEBP_QUALITY, alphaQuality: alpha ? 80 : 100 }).toBuffer();

/** Rewrites the primitive's indices, dropping the islands keepMask rejects. */
function stripIslands(prim) {
  const pos = prim.getAttribute('POSITION');
  const idx = prim.getIndices();
  const count = pos.getCount();
  const seen = new Map();
  const weld = new Int32Array(count);
  const p = [0, 0, 0];
  for (let i = 0; i < count; i++) {
    pos.getElement(i, p);
    const key = p.map((v) => Math.round(v * 1e4)).join(',');
    if (!seen.has(key)) seen.set(key, i);
    weld[i] = seen.get(key);
  }
  const parent = Int32Array.from({ length: count }, (_, i) => i);
  const find = (a) => {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]];
    return a;
  };
  const triCount = idx.getCount() / 3;
  for (let t = 0; t < triCount; t++) {
    const a = weld[idx.getScalar(t * 3)];
    parent[find(weld[idx.getScalar(t * 3 + 1)])] = find(a);
    parent[find(weld[idx.getScalar(t * 3 + 2)])] = find(a);
  }
  const bounds = new Map();
  for (let t = 0; t < triCount; t++) {
    const root = find(weld[idx.getScalar(t * 3)]);
    if (!bounds.has(root)) bounds.set(root, { tris: 0, minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity });
    const s = bounds.get(root);
    s.tris++;
    for (let c = 0; c < 3; c++) {
      pos.getElement(idx.getScalar(t * 3 + c), p);
      s.minX = Math.min(s.minX, p[0]);
      s.maxX = Math.max(s.maxX, p[0]);
      s.minY = Math.min(s.minY, p[1]);
      s.maxY = Math.max(s.maxY, p[1]);
    }
  }
  const roots = [...bounds.keys()];
  const mask = keepMask(roots.map((r) => {
    const s = bounds.get(r);
    return { tris: s.tris, minX: s.minX, maxX: s.maxX, centerY: (s.minY + s.maxY) / 2 };
  }));
  const keep = new Set(roots.filter((_, i) => mask[i]));
  const out = [];
  for (let t = 0; t < triCount; t++) {
    if (!keep.has(find(weld[idx.getScalar(t * 3)]))) continue;
    out.push(idx.getScalar(t * 3), idx.getScalar(t * 3 + 1), idx.getScalar(t * 3 + 2));
  }
  idx.setArray(new Uint32Array(out));
  return { kept: out.length / 3, removed: triCount - out.length / 3 };
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco3d.createDecoderModule(),
});
const doc = await io.read(SOURCE);
const root = doc.getRoot();
const meshNamed = (n) => root.listMeshes().find((m) => m.getName() === n);
const body = meshNamed('Old_Dusty_Bookshelf');
const webs = meshNamed('Old_Dusty_Bookshelf_Spiderwebs');
if (!body || !webs) throw new Error('Source model is missing its bookshelf or webs mesh');

const stats = stripIslands(body.listPrimitives()[0]);

// Desk wood: the same region of each of the body's maps.
const bodyMat = body.listPrimitives()[0].getMaterial();
const crop = async (tex) =>
  new Uint8Array(await webp(sharp(Buffer.from(tex.getImage())).extract(DESK_CROP).resize(DESK_TEX_WIDTH)));
const deskTex = async (name, src) =>
  doc.createTexture(name).setImage(await crop(src)).setMimeType('image/webp');
const deskMat = doc
  .createMaterial('Desk_Wood')
  .setBaseColorTexture(await deskTex('Desk_Wood_Color', bodyMat.getBaseColorTexture()))
  .setNormalTexture(await deskTex('Desk_Wood_Normal', bodyMat.getNormalTexture()))
  .setMetallicRoughnessTexture(await deskTex('Desk_Wood_MR', bodyMat.getMetallicRoughnessTexture()));
const buffer = root.listBuffers()[0];
const deskPos = doc
  .createAccessor()
  .setType('VEC3')
  .setArray(new Float32Array([0, 0, 0, 0.001, 0, 0, 0, 0.001, 0]))
  .setBuffer(buffer);
const deskMesh = doc.createMesh('Desk_Wood').addPrimitive(doc.createPrimitive().setAttribute('POSITION', deskPos).setMaterial(deskMat));
root.listScenes()[0].addChild(doc.createNode('Desk_Wood').setMesh(deskMesh));

// Webs carry alpha in their base colour but are declared opaque in the file.
// Threads that thin carry no relief worth a normal map.
const webMat = webs.listPrimitives()[0].getMaterial().setAlphaMode('BLEND').setDoubleSided(true).setNormalTexture(null);
const webColor = webMat.getBaseColorTexture();

for (const tex of root.listTextures()) {
  if (tex.getName().startsWith('Desk_Wood')) continue;
  const size = tex === webColor ? WEB_TEX : SHELF_TEX;
  const data = await webp(sharp(Buffer.from(tex.getImage())).resize(size, size), tex.getMimeType() === 'image/png');
  tex.setImage(new Uint8Array(data)).setMimeType('image/webp');
}

for (const ext of root.listExtensionsUsed()) {
  if (ext.extensionName === KHRDracoMeshCompression.EXTENSION_NAME) ext.dispose();
}
await doc.transform(dedup(), prune());

const glb = await io.writeBinary(doc);
writeFileSync(OUTPUT, packBytes(glb));
console.log(`triangles kept ${stats.kept}, removed ${stats.removed}`);
console.log(`${OUTPUT}: ${(statSync(OUTPUT).size / 1048576).toFixed(2)} MB`);
