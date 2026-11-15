import * as THREE from 'three';
import type { Quality } from '../config/quality';
import { createDesk, DESK } from './desk';
import { scaleReflection } from './environment';
import { createDecals, FLOOR_TILE, floorMaps, plasterMaps, skirtingGeometry, wallsGeometry } from './surfaces';
import { disposeTree, type World } from './types';

/** Room is 4 × 2.6 × 4 m, floor at y = 0, centred on the origin. The desk stands against the back wall (−z). */
export const ROOM = { width: 4, height: 2.6, depth: 4 } as const;
export { DESK };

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

  const boards = floorMaps(q);
  for (const tex of Object.values(boards)) tex.repeat.set(W / FLOOR_TILE, D / FLOOR_TILE);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ ...boards, roughness: 1, metalness: 0 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const walls = new THREE.Mesh(wallsGeometry(ROOM), new THREE.MeshStandardMaterial({ ...plasterMaps(q), vertexColors: true, color: '#9a9a88', roughness: 0.95 }));
  walls.receiveShadow = true;
  const skirting = new THREE.Mesh(skirtingGeometry(ROOM), new THREE.MeshStandardMaterial({ color: '#24160d', roughness: 0.6 }));
  skirting.receiveShadow = true;
  group.add(walls, skirting, createDecals(ROOM, q));

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    new THREE.MeshStandardMaterial({ color: '#1c1c19', roughness: 1 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = H;
  group.add(ceiling);

  // The desk stands against the back wall.
  const deskZ = -D / 2 + DESK.depth / 2 + 0.05;
  const desk = createDesk();
  desk.object3D.position.z = deskZ;
  group.add(desk.object3D);
  const deskMat = desk.wood;

  // Walls, boards and wood are matte: the room's reflection would only lift them out of the dark. Brass keeps it.
  group.traverse((o) => {
    const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (mat?.isMeshStandardMaterial && mat.metalness === 0) scaleReflection(mat, 0);
  });

  const blobTex = q.shadows ? null : blobTexture();
  const blobMat = blobTex
    ? new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, toneMapped: false })
    : null;

  return {
    object3D: group,
    deskTopY: DESK.topY,
    // Not the slab's middle: everything on the desk is placed from this point, 0.4 m from the wall.
    // The slab reaches further toward the chair, so the keyboard has wood under it.
    deskCenter: new THREE.Vector3(0, DESK.topY, -D / 2 + 0.4),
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
