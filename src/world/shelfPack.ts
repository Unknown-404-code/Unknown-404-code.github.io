/**
 * The bookcase ships in this app-specific packing, not as a loadable .glb, because the model's
 * license only allows it to be distributed built into the site (see the projects shelf spec).
 * Also imported by scripts/build-shelf.mjs under Node's type stripping: types only, no enums.
 */
const HEADER = [0x53, 0x48, 0x4c, 0x46]; // "SHLF"
const KEY = [0x5a, 0xc3, 0x17, 0x9e, 0x2b, 0xf0, 0x64, 0x8d, 0x31, 0xa7, 0x4e, 0xd2, 0x09, 0xb6, 0x7c, 0xe5];

function xorInto(out: Uint8Array, offset: number, bytes: Uint8Array): void {
  for (let i = 0; i < bytes.length; i++) out[offset + i] = bytes[i] ^ KEY[i % KEY.length];
}

export function packBytes(glb: Uint8Array): Uint8Array {
  const out = new Uint8Array(HEADER.length + glb.length);
  out.set(HEADER);
  xorInto(out, HEADER.length, glb);
  return out;
}

export function unpackBytes(packed: Uint8Array): Uint8Array {
  if (packed.length < HEADER.length || HEADER.some((b, i) => packed[i] !== b)) {
    throw new Error('Not a packed bookcase file');
  }
  const body = packed.subarray(HEADER.length);
  const out = new Uint8Array(body.length);
  xorInto(out, 0, body);
  return out;
}
