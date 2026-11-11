/**
 * A certificate frame for the wall: an aged moulding, an optional card mount, the certificate and
 * a pane of dusty glass. Origin at the frame's centre on the wall, facing +z.
 *
 * Everything painted is shared: one set of maps per moulding and level of wear, one card, one
 * dust map. A frame owns only its geometry.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createPainter, mottle, paint, TITLE_FONT, type Painter } from '../book/leather';
import { PAPER } from '../book/stocks';
import type { Quality } from '../config/quality';
import { hashString, rng } from '../core/random';
import { colorTexture, dataTexture, makeCanvas, normalTexture } from '../core/textures';
import { scaleReflection } from './environment';
import { glassZ, MOUNT_THICKNESS, mountGeometry, mouldingEdges, mouldingProfile, mouldingZones, sweep, UNDER_LIP, type Zone } from './frameGeometry';
import type { FrameStyle, Moulding } from './frameStyle';
import type { World } from './types';

/** Metres of moulding that one tile of colour, and one of relief, covers. Relief repeats four times as often. */
const COLOR_TILE = 0.5;
const NORMAL_TILE = 0.125;
/** Beads and rope turns in one tile of relief. */
const BEADS = 16;
const TURNS = 10;
/** How far the lip covers an unmounted certificate, and a mount covers a mounted one. */
const OVERLAP = 0.003;
/** The gap between glass, card and paper. */
const LAYER = 0.0008;

interface Finish {
  base: string;
  /** Streaks along the length: grain in wood, tarnish in metal. */
  marks: string[];
  /** What shows where the finish has rubbed through. */
  rubbed: string[];
  rough: number;
  metal: number;
}

const WOODS: Record<Exclude<Moulding, 'gilt'>, Finish> = {
  ebonized: { base: '#15100d', marks: ['#0b0807', '#241a14'], rubbed: ['#4a3322', '#5a4028'], rough: 0.3, metal: 0 },
  walnut: { base: '#4b2d19', marks: ['#2f1b0e', '#6b4526', '#3a2212'], rubbed: ['#8a6a45'], rough: 0.5, metal: 0 },
  oak: { base: '#3b2a1b', marks: ['#1d130b', '#57402a', '#2a1d12'], rubbed: ['#7d6748'], rough: 0.72, metal: 0 },
  brass: { base: '#8a6a2f', marks: ['#5c4a22', '#3f3319', '#a58440'], rubbed: ['#b8964a'], rough: 0.42, metal: 1 },
};
/** Gold leaf over red clay over white gesso: rubbing shows the clay, then the gesso. */
const LEAF: Finish = { base: '#a98538', marks: ['#7d5f24', '#c9a550', '#5d4520'], rubbed: ['#6a2a1c', '#6a2a1c', '#74301f', '#b9ab8c'], rough: 0.38, metal: 0.55 };
/** The sides of a gilt frame are only washed with ochre. */
const OCHRE: Finish = { base: '#6e5426', marks: ['#4f3b1a', '#80632e'], rubbed: ['#cdbf9f'], rough: 0.8, metal: 0 };
const GRIME = '#150e08';

function finishOf(moulding: Moulding, zone: Zone, metalGilt: boolean): Finish {
  const finish = moulding === 'gilt' ? (zone === 'side' ? OCHRE : LEAF) : zone === 'slip' ? LEAF : WOODS[moulding];
  // Without the room's reflection metal would go black, so it is painted instead.
  return finish.metal && !metalGilt ? { ...finish, rough: 0.5, metal: 0 } : finish;
}

/** Colour and data for one moulding at one level of wear: u along the length, v across the cross-section. */
function paintMoulding(moulding: Moulding, wear: number, q: Quality): Painter {
  const W = 1024 * q.textureScale;
  const H = 128 * q.textureScale;
  const px = q.textureScale;
  const p = createPainter(W, H, (hashString(moulding) % 9973) + Math.round(wear * 100), q.reflections);
  const r = p.random;
  const y = (v: number) => (1 - v) * H;
  const pick = <T>(list: T[]) => list[Math.floor(r() * list.length)];
  /** A mark along the length that carries on round the tile's seam. */
  const dash = (ctx: CanvasRenderingContext2D, x: number, top: number, length: number, thick: number) => {
    ctx.fillRect(x, top, length, thick);
    ctx.fillRect(x - W, top, length, thick);
  };
  const zones = mouldingZones(moulding);
  const zoneAt = (v: number) => zones.find((z) => v >= z.v0 && v <= z.v1) ?? zones[0];

  for (const { zone, v0, v1 } of zones) {
    const f = finishOf(moulding, zone, p.metalGilt);
    const top = y(v1);
    const height = y(v0) - top;
    paint(p, f.base, f.rough, f.metal, (ctx) => ctx.fillRect(0, top, W, height));
    // Grain or tarnish: more of it on a taller band.
    for (let i = 0; i < height * 2.5; i++) {
      const style = pick(f.marks);
      const at = [r() * W, top + r() * height, (0.05 + r() * 0.4) * W, (0.5 + r() * 1.5) * px];
      paint(p, style, f.rough + (r() - 0.5) * 0.2, f.metal, (ctx) => dash(ctx, at[0], at[1], at[2], at[3]), 0.15 + r() * 0.45);
    }
    if (zone === 'bead' || zone === 'rope') {
      // Dirt between the beads or the turns of the rope, and the leaf rubbed off their tops.
      const count = (zone === 'bead' ? BEADS : TURNS) * (COLOR_TILE / NORMAL_TILE);
      const pitch = W / count;
      for (let i = 0; i < count; i++) {
        const lean = zone === 'rope' ? height : 0;
        paint(p, GRIME, 0.9, 0, (ctx) => {
          ctx.beginPath();
          ctx.moveTo(i * pitch - px, top + height);
          ctx.lineTo(i * pitch + px, top + height);
          ctx.lineTo(i * pitch + px + lean, top);
          ctx.lineTo(i * pitch - px + lean, top);
          ctx.fill();
        }, 0.3);
        if (r() < wear * 0.5) {
          const size = pitch * (0.15 + r() * 0.2);
          const cx = (i + 0.5) * pitch + lean / 2 + (r() - 0.5) * pitch * 0.2;
          paint(p, pick(f.rubbed), 0.85, 0, (ctx) => ctx.fillRect(cx - size, top + height * (0.35 + r() * 0.1), size * 2, height * 0.3), 0.35 + r() * 0.35);
        }
      }
    }
  }

  for (const { v, convex } of mouldingEdges(moulding)) {
    if (!convex) {
      // A hollow: dirt lies in it, thinning to either side.
      const reach = (5 + wear * 6) * px;
      for (const ctx of [p.color, p.data]) {
        const fade = ctx.createLinearGradient(0, y(v) - reach, 0, y(v) + reach);
        const dark = ctx === p.color ? '21,14,8' : '0,230,0';
        fade.addColorStop(0, `rgba(${dark},0)`);
        fade.addColorStop(0.5, `rgba(${dark},${0.4 + wear * 0.35})`);
        fade.addColorStop(1, `rgba(${dark},0)`);
        ctx.fillStyle = fade;
        ctx.fillRect(0, y(v) - reach, W, reach * 2);
      }
      continue;
    }
    // An edge that sticks out: rubbed through in runs, longer and closer together with wear.
    const f = finishOf(moulding, zoneAt(v - 1e-4).zone, p.metalGilt);
    const half = (1.2 + wear * 2.2) * px;
    for (let x = r() * 40 * px; x < W; ) {
      const run = (6 + r() * 90 * wear) * px;
      const thick = half * (0.5 + r());
      const at = [x, y(v) - thick * (0.3 + r() * 0.5)];
      paint(p, pick(f.rubbed), 0.8, 0, (ctx) => dash(ctx, at[0], at[1], run, thick), 0.25 + r() * 0.4);
      x += run + (8 + r() * 110 * (1.1 - wear)) * px;
    }
  }

  // Leaf worn thin across the hollow of a gilt frame, where a cloth has been.
  if (moulding === 'gilt') {
    const face = zones.find((z) => z.zone === 'face')!;
    for (let i = 0; i < 26 * wear; i++) {
      const at = [r() * W, y(face.v1) + r() * (y(face.v0) - y(face.v1)), (10 + r() * 50) * px, (1 + r() * 3) * px];
      paint(p, pick(LEAF.rubbed), 0.8, 0, (ctx) => dash(ctx, at[0], at[1], at[2], at[3]), 0.25 + r() * 0.4);
    }
  }
  return p;
}

/** The relief of one moulding: grain, pores, beads and rope. Rows run with v, so it is uploaded unflipped. */
function mouldingRelief(moulding: Moulding, q: Quality): THREE.Texture {
  const n = 256 * q.textureScale;
  const random = rng(hashString(moulding) % 7919);
  const height = new Float32Array(n * n);
  const grain = { gilt: 0.04, ebonized: 0.03, walnut: 0.1, oak: 0.3, brass: 0.05 }[moulding];
  for (let row = 0; row < n; row++) {
    // Each row is one line of grain, wandering a little along its length.
    const level = random();
    const waves = 1 + Math.floor(random() * 3);
    const phase = random() * Math.PI * 2;
    for (let x = 0; x < n; x++) height[row * n + x] = grain * (level * 0.7 + 0.3 * Math.sin((x / n) * waves * Math.PI * 2 + phase));
  }
  for (const { zone, v0, v1 } of mouldingZones(moulding)) {
    if (zone !== 'bead' && zone !== 'rope') continue;
    const first = Math.round(v0 * n);
    const rows = Math.round(v1 * n) - first;
    for (let j = 0; j < rows; j++) {
      const across = (j + 0.5) / rows;
      for (let x = 0; x < n; x++) {
        let lift: number;
        if (zone === 'bead') {
          const along = ((x / n) * BEADS) % 1;
          lift = Math.sqrt(Math.max(1 - ((along - 0.5) * 2) ** 2 - ((across - 0.5) * 2) ** 2, 0));
        } else {
          lift = 0.5 + 0.5 * Math.sin(((x / n) * TURNS - across * (rows / (n / TURNS))) * Math.PI * 2);
        }
        height[(first + j) * n + x] += lift * (zone === 'bead' ? 1 : 0.5);
      }
    }
  }
  const tex = normalTexture(height, n, 5);
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(1 / NORMAL_TILE, 1);
  return tex;
}

const mouldingMaterials = new Map<string, THREE.MeshStandardMaterial>();

/** Frames of one moulding and one of four levels of wear share a material. */
function mouldingMaterial(moulding: Moulding, wear: number, q: Quality): THREE.MeshStandardMaterial {
  const level = Math.round(Math.min(Math.max(wear, 0), 1) * 3) / 3;
  const key = `${moulding}|${level}|${q.textureScale}|${q.reflections}`;
  const cached = mouldingMaterials.get(key);
  if (cached) return cached;
  const { art } = paintMoulding(moulding, level, q);
  const map = colorTexture(art.color, true);
  const data = dataTexture(art.data, true);
  for (const tex of [map, data]) {
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(1 / COLOR_TILE, 1);
  }
  const material = new THREE.MeshStandardMaterial({ map, roughnessMap: data, metalnessMap: data, normalMap: mouldingRelief(moulding, q), vertexColors: true });
  // Bare wood is matte; polish, leaf and brass catch the bulb.
  if (moulding === 'walnut' || moulding === 'oak') scaleReflection(material, 0);
  mouldingMaterials.set(key, material);
  return material;
}

let card: THREE.MeshStandardMaterial | null = null;
/** Old mount card: off-white, blotched and foxed. */
function cardMaterial(): THREE.MeshStandardMaterial {
  if (card) return card;
  const n = 256;
  const canvas = makeCanvas(n, n);
  const ctx = canvas.getContext('2d')!;
  const random = rng(77);
  ctx.fillStyle = '#f1ead9';
  ctx.fillRect(0, 0, n, n);
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = 0.35;
  ctx.drawImage(mottle(), 0, 0, n, n);
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 60; i++) {
    ctx.globalAlpha = 0.08 + random() * 0.2;
    ctx.fillStyle = '#8a5a2a';
    ctx.beginPath();
    ctx.arc(random() * n, random() * n, 0.6 + random() * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  const map = colorTexture(canvas);
  // Mirrored, so the blotches never show a seam.
  map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping;
  map.repeat.set(1 / COLOR_TILE, 1 / COLOR_TILE);
  card = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.92 });
  scaleReflection(card, 0);
  return card;
}

let dustMap: THREE.Texture | null = null;
/**
 * What the light picks out on old glass, on black: a haze, specks, and a drift along the bottom.
 * The lowest strip is thick dust, for the frame's top ledge.
 */
function glassDust(): THREE.Texture {
  if (dustMap) return dustMap;
  const n = 256;
  const canvas = makeCanvas(n, n);
  const ctx = canvas.getContext('2d')!;
  const random = rng(311);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, n, n);
  ctx.globalAlpha = 0.1;
  ctx.drawImage(mottle(), 0, 0, n, n);
  ctx.globalAlpha = 1;
  // Dust settles thicker toward the bottom of the pane and in its corners.
  const drift = ctx.createLinearGradient(0, n * 0.55, 0, n);
  drift.addColorStop(0, 'rgba(150,140,125,0)');
  drift.addColorStop(1, 'rgba(150,140,125,0.22)');
  ctx.fillStyle = drift;
  ctx.fillRect(0, 0, n, n);
  for (const [cx, cy] of [[0, 0], [n, 0], [0, n], [n, n]]) {
    const corner = ctx.createRadialGradient(cx, cy, 0, cx, cy, n * 0.45);
    corner.addColorStop(0, 'rgba(150,140,125,0.2)');
    corner.addColorStop(1, 'rgba(150,140,125,0)');
    ctx.fillStyle = corner;
    ctx.fillRect(0, 0, n, n);
  }
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = `rgba(190,180,160,${0.05 + random() * 0.25})`;
    ctx.fillRect(random() * n, random() * n, 0.5 + random() * 1.2, 0.5 + random() * 1.2);
  }
  ctx.fillStyle = 'rgba(165,155,138,0.75)';
  ctx.fillRect(0, n * (1 - LEDGE_V), n, n * LEDGE_V);
  dustMap = colorTexture(canvas);
  return dustMap;
}
/** The share of the dust map's height kept for the ledge. */
const LEDGE_V = 0.04;

const placeholders = new Map<number, THREE.Texture>();
/** Stands in for a certificate until a real one is given: old paper with a ruled border, a title and a seal. */
function placeholder(aspect: number): THREE.Texture {
  const key = Math.round(aspect * 100);
  const cached = placeholders.get(key);
  if (cached) return cached;
  const h = 512;
  const w = Math.round(h * aspect);
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = 0.3;
  ctx.drawImage(mottle(), 0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#4a3a22';
  ctx.lineWidth = 4;
  ctx.strokeRect(26, 26, w - 52, h - 52);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(36, 36, w - 72, h - 72);
  ctx.fillStyle = '#2a231a';
  ctx.textAlign = 'center';
  ctx.font = `44px ${TITLE_FONT}`;
  ctx.fillText('Certificate', w / 2, 130);
  ctx.globalAlpha = 0.55;
  for (const [row, share] of [[190, 0.5], [230, 0.62], [262, 0.56], [294, 0.4]]) ctx.fillRect((w * (1 - share)) / 2, row, w * share, 5);
  ctx.fillRect(w * 0.14, 420, w * 0.24, 2);
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = '#7b2d26';
  ctx.beginPath();
  ctx.arc(w * 0.74, 400, 34, 0, Math.PI * 2);
  ctx.fill();
  const tex = colorTexture(canvas);
  placeholders.set(key, tex);
  return tex;
}

export interface FrameOptions {
  /** Size of the certificate's paper, in metres. */
  certificate: { width: number; height: number };
  style: FrameStyle;
  /** The certificate itself. A placeholder is drawn without one. */
  image?: THREE.Texture;
}

export interface Frame extends World {
  /** Outer size of the moulding, in metres, for hanging it. */
  outer: { width: number; height: number };
  /** How far the frame stands off the wall. */
  depth: number;
  /** Puts a loaded certificate in place of the stand-in. The caller keeps and disposes the texture. */
  setImage(texture: THREE.Texture): void;
  /** How much the glass shows of the bulb and its dust, 0 to 1. Lowered while the certificate is read. */
  setGlare(level: number): void;
}

export function createFrame({ certificate, style, image }: FrameOptions, q: Quality): Frame {
  const { moulding, width, mount, wear, dust } = style;
  const random = rng(style.seed);
  const opening = { width: certificate.width - OVERLAP * 2, height: certificate.height - OVERLAP * 2 };
  const sight = { width: opening.width + mount * 2, height: opening.height + mount * 2 };
  const outer = { width: sight.width + width * 2, height: sight.height + width * 2 };
  const profile = mouldingProfile(moulding, width);
  const depth = Math.max(...profile.map((p) => p.z));
  const glassAt = glassZ(moulding, width);

  const group = new THREE.Group();
  group.name = 'frame';
  group.rotation.z = style.tilt;

  // Wood gets its corners knocked; a brass edge does not chip.
  const chips = [0, 1, 2, 3].map(() => (moulding !== 'brass' && random() < wear * 0.6 ? (0.0005 + random() * 0.002) * wear : 0));
  const uOffsets = [0, 1, 2, 3].map(() => random() * COLOR_TILE);
  const body = new THREE.Mesh(sweep(profile, outer, { mitreShade: 0.55, chips, chipReach: width * 0.35, uOffsets }), mouldingMaterial(moulding, wear, q));
  body.castShadow = q.shadows;
  body.receiveShadow = true;
  group.add(body);

  const paper = new THREE.Mesh(
    new THREE.PlaneGeometry(certificate.width, certificate.height),
    // A warm tint: the paper has yellowed behind its glass.
    new THREE.MeshStandardMaterial({ map: image ?? placeholder(certificate.width / certificate.height), color: '#ecdfc4', roughness: 0.85 }),
  );
  scaleReflection(paper.material, 0);
  paper.position.z = glassAt - LAYER - (mount ? LAYER + MOUNT_THICKNESS : 0);
  group.add(paper);

  const board = mount ? new THREE.Mesh(mountGeometry(sight, mount), cardMaterial()) : null;
  if (board) {
    board.position.z = glassAt - LAYER;
    group.add(board);
  }

  // The pane adds only what the light picks out: the bulb's reflection and the dust. The same mesh
  // carries the dust lying on the frame's top ledge.
  const pane = new THREE.PlaneGeometry(sight.width + UNDER_LIP * 2, sight.height + UNDER_LIP * 2).translate(0, 0, glassAt);
  const ledgeDepth = profile[1].z;
  const ledge = new THREE.PlaneGeometry(outer.width - 0.004, ledgeDepth).rotateX(-Math.PI / 2).translate(0, outer.height / 2 + 0.0003, ledgeDepth / 2);
  const paneUV = pane.attributes.uv;
  const ledgeUV = ledge.attributes.uv;
  for (let i = 0; i < 4; i++) {
    paneUV.setY(i, LEDGE_V + paneUV.getY(i) * (1 - LEDGE_V));
    ledgeUV.setY(i, ledgeUV.getY(i) * LEDGE_V * 0.9);
  }
  const glass = new THREE.Mesh(
    mergeGeometries([pane, ledge], false),
    new THREE.MeshStandardMaterial({
      map: glassDust(),
      color: new THREE.Color().setScalar(dust),
      roughness: 0.18,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glass.renderOrder = 1;
  group.add(glass);

  return {
    object3D: group,
    outer,
    depth,
    setImage(texture) {
      paper.material.map = texture;
    },
    setGlare(level) {
      glass.material.opacity = level;
    },
    dispose() {
      // Painted maps are shared and outlive the frame; a given certificate belongs to whoever loaded it.
      for (const mesh of [body, paper, glass, board]) mesh?.geometry.dispose();
      paper.material.dispose();
      glass.material.dispose();
    },
  };
}
