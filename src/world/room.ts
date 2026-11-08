import * as THREE from 'three';
import type { Quality } from '../config/quality';
import { plankUVs } from './plankUVs';
import { disposeTree, type World } from './types';

/** Room is 4 × 2.6 × 4 m, floor at y = 0, centred on the origin. The desk stands against the back wall (−z). */
export const ROOM = { width: 4, height: 2.6, depth: 4 } as const;
export const DESK = { width: 1.4, depth: 0.7, topY: 0.75, thickness: 0.04 } as const;

/** Wood cropped from the bookcase's own textures. */
export interface DeskWoodMaps {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  metalnessMap: THREE.Texture;
}

export interface Room extends World {
  deskTopY: number;
  deskCenter: THREE.Vector3;
  /** Soft contact-shadow blob for the low tier (no shadow maps). */
  addBlob(x: number, z: number, w: number, d: number, y?: number): void;
  setDeskWood(maps: DeskWoodMaps): void;
}

function canvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Deterministic pseudo-random so the room looks the same on every load. */
function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function woodTexture(): THREE.CanvasTexture {
  return canvasTexture(512, (ctx, s) => {
    const r = rng(7);
    const planks = 6;
    const pw = s / planks;
    for (let i = 0; i < planks; i++) {
      const l = 15 + r() * 7;
      ctx.fillStyle = `hsl(24 32% ${l}%)`;
      ctx.fillRect(i * pw, 0, pw, s);
      for (let g = 0; g < 40; g++) {
        ctx.strokeStyle = `rgba(20,10,4,${0.05 + r() * 0.12})`;
        ctx.lineWidth = 1 + r() * 1.5;
        const x = i * pw + r() * pw;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.bezierCurveTo(x + r() * 6 - 3, s * 0.33, x + r() * 6 - 3, s * 0.66, x + r() * 4 - 2, s);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(i * pw, 0, 2, s);
      const seam = r() * s;
      ctx.fillRect(i * pw, seam, pw, 2);
    }
  });
}

function plasterTexture(): THREE.CanvasTexture {
  return canvasTexture(256, (ctx, s) => {
    const r = rng(11);
    ctx.fillStyle = '#5a5c51';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) {
      const a = r() * 0.08;
      ctx.fillStyle = r() > 0.5 ? `rgba(255,250,235,${a})` : `rgba(0,0,0,${a})`;
      const sz = 1 + r() * 3;
      ctx.fillRect(r() * s, r() * s, sz, sz);
    }
  });
}

/** One crop of wood, repeated mirrored across the desk's depth, reads as three planks. */
const PLANK = { length: DESK.width, width: DESK.depth / 3 };

function applyPlankUVs(geo: THREE.BufferGeometry, grainAxis: 0 | 1 | 2): void {
  const uv = plankUVs(geo.attributes.position.array, geo.attributes.normal.array, grainAxis, PLANK.length, PLANK.width);
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

function blobTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(128, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.75)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createRoom(q: Quality): Room {
  const group = new THREE.Group();
  group.name = 'room';
  const { width: W, height: H, depth: D } = ROOM;

  const wood = woodTexture();
  wood.repeat.set(2, 2);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    new THREE.MeshStandardMaterial({ map: wood, roughness: 0.82, metalness: 0 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const plaster = plasterTexture();
  const wallMat = new THREE.MeshStandardMaterial({ map: plaster, color: '#9a9a88', roughness: 0.95 });
  const walls: [number, number, number, number, number][] = [
    // width, x, z, rotationY, (unused)
    [W, 0, -D / 2, 0, 0],
    [W, 0, D / 2, Math.PI, 0],
    [D, -W / 2, 0, Math.PI / 2, 0],
    [D, W / 2, 0, -Math.PI / 2, 0],
  ];
  for (const [w, x, z, ry] of walls) {
    const map = plaster.clone();
    map.repeat.set(w / 1.5, H / 1.5);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(w, H), wallMat.clone());
    (wall.material as THREE.MeshStandardMaterial).map = map;
    wall.position.set(x, H / 2, z);
    wall.rotation.y = ry;
    wall.receiveShadow = true;
    group.add(wall);
  }

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    new THREE.MeshStandardMaterial({ color: '#1c1c19', roughness: 1 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = H;
  group.add(ceiling);

  // Desk: walnut slab on four legs, against the back wall.
  const deskZ = -D / 2 + DESK.depth / 2 + 0.05;
  const deskMat = new THREE.MeshStandardMaterial({ color: '#3a2618', roughness: 0.55, metalness: 0 });
  const topGeo = new THREE.BoxGeometry(DESK.width, DESK.thickness, DESK.depth);
  applyPlankUVs(topGeo, 0);
  const top = new THREE.Mesh(topGeo, deskMat);
  top.position.set(0, DESK.topY - DESK.thickness / 2, deskZ);
  top.castShadow = top.receiveShadow = true;
  group.add(top);
  const legGeo = new THREE.BoxGeometry(0.05, DESK.topY - DESK.thickness, 0.05);
  applyPlankUVs(legGeo, 1);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, deskMat);
      leg.position.set(sx * (DESK.width / 2 - 0.05), (DESK.topY - DESK.thickness) / 2, deskZ + sz * (DESK.depth / 2 - 0.05));
      leg.castShadow = true;
      group.add(leg);
    }
  }

  const blobTex = q.shadows ? null : blobTexture();
  const blobMat = blobTex
    ? new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, toneMapped: false })
    : null;

  return {
    object3D: group,
    deskTopY: DESK.topY,
    deskCenter: new THREE.Vector3(0, DESK.topY, deskZ),
    addBlob(x, z, w, d, y = DESK.topY + 0.002) {
      if (!blobMat) return;
      const blob = new THREE.Mesh(new THREE.PlaneGeometry(w, d), blobMat);
      blob.rotation.x = -Math.PI / 2;
      blob.position.set(x, y, z);
      blob.renderOrder = 1;
      group.add(blob);
    },
    setDeskWood(maps) {
      for (const tex of Object.values(maps)) tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping;
      Object.assign(deskMat, maps);
      deskMat.color.set('#ffffff');
      deskMat.metalness = 0; // bare wood, whatever the map's blue channel holds
      deskMat.roughness = 1; // the map carries it
      deskMat.needsUpdate = true;
    },
    dispose: () => disposeTree(group),
  };
}
