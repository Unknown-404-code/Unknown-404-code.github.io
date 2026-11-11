/**
 * The room's fixed surfaces: plaster walls, a skirting board and a plank floor, with the marks of
 * age on them. Tiling maps carry the fine surface; vertex colours and decals carry what must not
 * repeat.
 */
import * as THREE from 'three';
import type { Quality } from '../config/quality';
import { tilingNoise } from '../core/noise';
import { rng } from '../core/random';
import { colorTexture, dataTexture, makeCanvas, normalTexture } from '../core/textures';

export interface SurfaceMaps {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap?: THREE.Texture;
}

interface Footprint {
  width: number;
  depth: number;
}

/** Metres of wall or floor that one tile of plaster covers. */
const PLASTER_TILE = 1.5;

/**
 * The four walls in order round the room: back, right, front, left. Each starts at a corner and
 * runs along `along`; it faces `inward`.
 */
function wallFrames({ width, depth }: Footprint) {
  const x = width / 2;
  const z = depth / 2;
  const runs: { start: [number, number]; along: [number, number]; length: number }[] = [
    { start: [-x, -z], along: [1, 0], length: width },
    { start: [x, -z], along: [0, 1], length: depth },
    { start: [x, z], along: [-1, 0], length: width },
    { start: [-x, z], along: [0, -1], length: depth },
  ];
  return runs.map((run) => ({ ...run, inward: [-run.along[1], run.along[0]] as [number, number] }));
}

// ── walls ───────────────────────────────────────────────

const STAIN_N = 64;
let stains: Float32Array | null = null;

/** Large soft stains, read with wrapping so they run unbroken round the corners of the room. */
function stain(u: number, v: number): number {
  stains ??= tilingNoise(STAIN_N, 8, 2, 23);
  const x = (((u % 1) + 1) % 1) * STAIN_N;
  const y = (((v % 1) + 1) % 1) * STAIN_N;
  const x0 = Math.floor(x) % STAIN_N;
  const y0 = Math.floor(y) % STAIN_N;
  const x1 = (x0 + 1) % STAIN_N;
  const y1 = (y0 + 1) % STAIN_N;
  const tx = x - Math.floor(x);
  const ty = y - Math.floor(y);
  const top = stains[y0 * STAIN_N + x0] + (stains[y0 * STAIN_N + x1] - stains[y0 * STAIN_N + x0]) * tx;
  const bottom = stains[y1 * STAIN_N + x0] + (stains[y1 * STAIN_N + x1] - stains[y1 * STAIN_N + x0]) * tx;
  const value = top + (bottom - top) * ty;
  // Only the darker half of the noise stains the wall.
  const t = Math.min(Math.max((value - 0.4) / 0.35, 0), 1);
  return t * t * (3 - 2 * t);
}

/** How much a point on a wall is darkened, 0 to 1. `along` and `up` are 0..1 across the wall. Pure. */
export function wallShade(along: number, up: number, wall: number): number {
  const corner = 0.2 * Math.exp(-Math.min(along, 1 - along) / 0.06);
  const floorLine = 0.25 * Math.exp(-up / 0.07);
  const ceilingLine = 0.15 * Math.exp(-(1 - up) / 0.12);
  return Math.min(corner + floorLine + ceilingLine + 0.12 * stain((wall + along) / 4, up / 4), 1);
}

const WALL_SEGMENTS = { along: 16, up: 10 };
/** The certificate wall (facing +x) is painted lighter, so the frames hang on a wall you can see. */
const CERT_WALL_PAINT = 3;

/** All four walls in one geometry, facing inward, with `uv` in tiles and a `color` attribute. */
export function wallsGeometry(room: Footprint & { height: number }): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const { along: across, up: rows } = WALL_SEGMENTS;
  let travelled = 0;
  wallFrames(room).forEach((wall, w) => {
    const first = positions.length / 3;
    const paint = wall.inward[0] > 0 ? CERT_WALL_PAINT : 1;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= across; i++) {
        const a = i / across;
        const u = j / rows;
        positions.push(wall.start[0] + wall.along[0] * wall.length * a, room.height * u, wall.start[1] + wall.along[1] * wall.length * a);
        normals.push(wall.inward[0], 0, wall.inward[1]);
        uvs.push((travelled + wall.length * a) / PLASTER_TILE, (room.height * u) / PLASTER_TILE);
        const light = (1 - wallShade(a, u, w)) * paint;
        colors.push(light, light, light);
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < across; i++) {
        const a = first + j * (across + 1) + i;
        const b = a + across + 1;
        indices.push(a, a + 1, b + 1, a, b + 1, b);
      }
    }
    travelled += wall.length;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

/** One 1.5 m tile: 512² colour and normal (256² at textureScale 0.5). */
export function plasterMaps(q: Quality): SurfaceMaps {
  const n = 512 * q.textureScale;
  const trowel = tilingNoise(n, 5, 3, 11);
  const grit = tilingNoise(n, n / 4, 2, 13);
  const height = new Float32Array(n * n);
  const canvas = makeCanvas(n, n);
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(n, n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const h = trowel[i] * 0.9 + grit[i] * 0.1;
      height[i] = h;
      // The canvas is uploaded flipped and the normal map is not, so the colour is written upside down.
      const tone = 0.9 + h * 0.2;
      const p = ((n - 1 - y) * n + x) * 4;
      image.data[p] = 0x5a * tone;
      image.data[p + 1] = 0x5c * tone;
      image.data[p + 2] = 0x51 * tone;
      image.data[p + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return { map: colorTexture(canvas, true), normalMap: normalTexture(height, n, 4 * q.textureScale) };
}

// ── skirting ────────────────────────────────────────────

/** The board's profile as [distance from the wall, height]: a flat face under a rounded top. */
const SKIRTING: [number, number][] = [[0.016, 0], [0.016, 0.092], [0.0145, 0.101], [0.011, 0.107], [0.006, 0.11], [0, 0.11]];

export function skirtingGeometry(room: Footprint): THREE.BufferGeometry {
  const positions: number[] = [];
  for (const wall of wallFrames(room)) {
    const at = (t: number, [out, y]: [number, number]) => [
      wall.start[0] + wall.along[0] * t + wall.inward[0] * out,
      y,
      wall.start[1] + wall.along[1] * t + wall.inward[1] * out,
    ];
    for (let i = 0; i < SKIRTING.length - 1; i++) {
      const low = SKIRTING[i];
      const high = SKIRTING[i + 1];
      // Each end stops short by its own depth, so the boards meet in a mitre at the corners.
      const a = at(low[0], low);
      const b = at(wall.length - low[0], low);
      const c = at(wall.length - high[0], high);
      const d = at(high[0], high);
      positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

// ── floor ───────────────────────────────────────────────

const PLANKS = 10;
/** Metres of floor that one tile covers. */
export const FLOOR_TILE = 2;

/** Where the boards, their end joints, the knots and the worn patches are, as fractions of the tile. */
function floorLayout() {
  const random = rng(7);
  return {
    planks: Array.from({ length: PLANKS }, () => ({ light: 14 + random() * 8, hue: 21 + random() * 6, joint: random(), level: random() })),
    knots: Array.from({ length: 4 + Math.floor(random() * 3) }, () => ({ x: 0.1 + random() * 0.8, y: 0.1 + random() * 0.8, r: 0.007 + random() * 0.008 })),
    patches: Array.from({ length: 5 }, () => ({ x: random(), y: random(), r: 0.12 + random() * 0.16 })),
  };
}

type FloorLayer = 'color' | 'height' | 'rough';
const grey = (v: number, alpha = 1) => `rgba(${Math.round(v * 255)},${Math.round(v * 255)},${Math.round(v * 255)},${alpha})`;

/** Paints one layer of the floor. Boards run up the canvas; every layer shares one layout. */
function paintFloor(ctx: CanvasRenderingContext2D, s: number, layer: FloorLayer): void {
  const { planks, knots, patches } = floorLayout();
  const random = rng(19);
  const pw = s / PLANKS;
  const gap = Math.max((0.003 / FLOOR_TILE) * s, 1.5);
  planks.forEach((plank, i) => {
    ctx.fillStyle =
      layer === 'color' ? `hsl(${plank.hue} 32% ${plank.light}%)` : layer === 'height' ? grey(0.66 + plank.level * 0.08) : grey(0.72 + plank.level * 0.16);
    ctx.fillRect(i * pw, 0, pw, s);
    if (layer !== 'color') return;
    // Grain: each line ends where it began, so the tile repeats without a step.
    for (let g = 0; g < 44; g++) {
      const x = i * pw + random() * pw;
      ctx.strokeStyle = random() < 0.8 ? `rgba(20,10,4,${0.05 + random() * 0.13})` : `rgba(190,140,90,${0.03 + random() * 0.05})`;
      ctx.lineWidth = 1 + random() * 1.6;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + random() * 8 - 4, s * 0.33, x + random() * 8 - 4, s * 0.66, x, s);
      ctx.stroke();
    }
  });
  // Worn patches where feet have taken the finish off: paler and rougher. Drawn across the tile's edges.
  if (layer !== 'height') {
    for (const patch of patches) {
      for (const dx of [-1, 0, 1]) {
        for (const dy of [-1, 0, 1]) {
          const x = (patch.x + dx) * s;
          const y = (patch.y + dy) * s;
          const fade = ctx.createRadialGradient(x, y, 0, x, y, patch.r * s);
          fade.addColorStop(0, layer === 'color' ? 'rgba(150,112,76,0.13)' : grey(0.97, 0.55));
          fade.addColorStop(1, layer === 'color' ? 'rgba(150,112,76,0)' : grey(0.97, 0));
          ctx.fillStyle = fade;
          ctx.fillRect(x - patch.r * s, y - patch.r * s, patch.r * s * 2, patch.r * s * 2);
        }
      }
    }
  }
  for (const knot of knots) {
    const x = knot.x * s;
    const y = knot.y * s;
    const r = knot.r * s;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 1.7);
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    const [centre, rim] = layer === 'color' ? ['rgba(14,7,3,0.95)', 'rgba(40,22,10,0)'] : layer === 'height' ? [grey(0.45, 0.9), grey(0.45, 0)] : [grey(0.55, 0.9), grey(0.55, 0)];
    core.addColorStop(0, centre);
    core.addColorStop(0.45, centre);
    core.addColorStop(1, rim);
    ctx.fillStyle = core;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    if (layer === 'color') {
      // The grain bends round a knot.
      ctx.strokeStyle = 'rgba(18,9,4,0.3)';
      ctx.lineWidth = Math.max(s / 900, 0.6);
      for (const ring of [1.15, 1.5, 1.9]) {
        ctx.beginPath();
        ctx.arc(0, 0, r * ring, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  // Gaps between boards and at their ends: dark, deep and matte.
  ctx.fillStyle = layer === 'color' ? 'rgba(5,3,1,0.94)' : layer === 'height' ? grey(0) : grey(1);
  planks.forEach((plank, i) => {
    ctx.fillRect(i * pw - gap / 2, 0, gap, s);
    ctx.fillRect(i * pw, plank.joint * s, pw, gap);
  });
  ctx.fillRect(s - gap / 2, 0, gap, s);
}

/** One 2 m tile: 1024² colour, 512² normal and roughness (halved at textureScale 0.5). */
export function floorMaps(q: Quality): SurfaceMaps {
  const s = 1024 * q.textureScale;
  const n = s / 2;
  const [color, relief, rough] = [makeCanvas(s, s), makeCanvas(n, n), makeCanvas(n, n)];
  paintFloor(color.getContext('2d')!, s, 'color');
  paintFloor(rough.getContext('2d')!, n, 'rough');
  const reliefCtx = relief.getContext('2d', { willReadFrequently: true })!;
  paintFloor(reliefCtx, n, 'height');
  const pixels = reliefCtx.getImageData(0, 0, n, n).data;
  // Fine grain, eight times finer across a board than along it.
  const grain = tilingNoise(n, 8, 3, 5);
  const height = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      // Canvas rows run down; the normal map's rows run up.
      height[(n - 1 - y) * n + x] = pixels[(y * n + x) * 4] / 255 + (grain[y * n + ((x * 8) % n)] - 0.5) * 0.1;
    }
  }
  return { map: colorTexture(color, true), normalMap: normalTexture(height, n, 4 * q.textureScale), roughnessMap: dataTexture(rough, true) };
}

// ── decals ──────────────────────────────────────────────

/** A hairline crack running down its cell from the middle of the top edge, with a branch or two. */
function drawCrack(ctx: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number, seed: number): void {
  const random = rng(seed);
  const run = (x: number, y: number, heading: number, length: number, width: number) => {
    const steps = Math.ceil(length / (h * 0.035));
    for (let i = 0; i < steps; i++) {
      heading += (random() - 0.5) * 0.9;
      heading = Math.max(Math.min(heading, 1), -1);
      const nx = Math.min(Math.max(x + Math.sin(heading) * h * 0.035, x0 + w * 0.08), x0 + w * 0.92);
      const ny = y + Math.cos(heading) * h * 0.035;
      if (ny > y0 + h * 0.94) return;
      const taper = 1 - i / steps;
      ctx.lineWidth = Math.max(width * (0.35 + taper * 0.65), 0.5);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      if (width > 1 && random() < 0.09) run(nx, ny, heading + (random() < 0.5 ? -0.8 : 0.8), length * 0.3 * taper, width * 0.55);
      x = nx;
      y = ny;
    }
  };
  ctx.lineCap = 'round';
  // Much darker than the plaster: any paler and the lit decal outshines the wall behind it.
  ctx.strokeStyle = 'rgba(8,7,5,0.85)';
  run(x0 + w / 2, y0 + h * 0.02, (random() - 0.5) * 0.4, h * 0.9, Math.max(w / 110, 1.1));
}

/** Brown drips where water ran down from the ceiling, fading as they fall. */
function drawStreak(ctx: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number): void {
  const random = rng(31);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();
  for (let i = 0; i < 9; i++) {
    const x = x0 + w * (0.2 + random() * 0.6);
    const half = w * (0.03 + random() * 0.1);
    const across = ctx.createLinearGradient(x - half, 0, x + half, 0);
    across.addColorStop(0, 'rgba(22,15,7,0)');
    across.addColorStop(0.5, `rgba(22,15,7,${0.25 + random() * 0.3})`);
    across.addColorStop(1, 'rgba(22,15,7,0)');
    ctx.fillStyle = across;
    ctx.fillRect(x - half, y0, half * 2, h * (0.35 + random() * 0.6));
  }
  // Fade every drip out toward its foot.
  const down = ctx.createLinearGradient(0, y0, 0, y0 + h);
  down.addColorStop(0, 'rgba(0,0,0,1)');
  down.addColorStop(0.5, 'rgba(0,0,0,0.5)');
  down.addColorStop(0.95, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = down;
  ctx.fillRect(x0, y0, w, h);
  ctx.restore();
}

/**
 * Where each mark hangs. `wall` counts back, right, front, left; `along` is metres from that
 * wall's first corner to the mark's middle; `cell` is its quarter of the canvas.
 */
const DECALS = [
  { wall: 0, along: 1.45, bottom: 1.5, w: 0.5, h: 1.1, cell: 0 },
  { wall: 1, along: 1.7, bottom: 1.35, w: 0.55, h: 1.25, cell: 1 },
  { wall: 3, along: 2.9, bottom: 1.7, w: 0.4, h: 0.9, cell: 2 },
  { wall: 0, along: 0.6, bottom: 1.25, w: 0.42, h: 1.35, cell: 3 },
];

/** Cracks and one water streak on one transparent mesh, 1 mm off the walls. */
export function createDecals(room: Footprint & { height: number }, q: Quality): THREE.Mesh {
  const s = 512 * q.textureScale;
  const canvas = makeCanvas(s, s);
  const ctx = canvas.getContext('2d')!;
  const half = s / 2;
  drawCrack(ctx, 0, 0, half, half, 3);
  drawCrack(ctx, half, 0, half, half, 8);
  drawCrack(ctx, 0, half, half, half, 14);
  drawStreak(ctx, half, half, half, half);

  const frames = wallFrames(room);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (const mark of DECALS) {
    const wall = frames[mark.wall];
    const first = positions.length / 3;
    const u0 = (mark.cell % 2) / 2;
    const v1 = 1 - Math.floor(mark.cell / 2) / 2;
    for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const t = mark.along + (i - 0.5) * mark.w;
      positions.push(wall.start[0] + wall.along[0] * t + wall.inward[0] * 0.001, mark.bottom + j * mark.h, wall.start[1] + wall.along[1] * t + wall.inward[1] * 0.001);
      normals.push(wall.inward[0], 0, wall.inward[1]);
      uvs.push(u0 + i / 2, v1 - (1 - j) / 2);
    }
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ map: colorTexture(canvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 1 }),
  );
  mesh.name = 'decals';
  mesh.receiveShadow = true;
  return mesh;
}
