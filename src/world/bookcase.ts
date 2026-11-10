import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Quality } from '../config/quality';
import type { DeskWoodMaps, Room } from './room';
import { unpackBytes } from './shelfPack';
import { disposeTree, setAnisotropy, type World } from './types';

export const BOOKCASE_URL = '/models/bookshelf.bin';

/** Where the bookcase stands: right of the desk, back against the wall. */
const PLACE = { x: 1.3, z: -1.79, rotationY: Math.PI };

/**
 * The empty shelf reserved for project books, in room coordinates. The web hangs in its left part,
 * so xMin stops short of it; the frame's front edge hides anything past xMax.
 */
export const PROJECT_SHELF = { boardTopY: 1.178, xMin: 1.24, xMax: 1.625, spineZ: -1.69, height: 0.3, depth: 0.22 } as const;

export interface Bookcase extends World {
  deskWood: DeskWoodMaps;
}

const named = (root: THREE.Object3D, name: string): THREE.Mesh => {
  const mesh = root.getObjectByName(name) as THREE.Mesh | undefined;
  if (!mesh?.isMesh) throw new Error(`Bookcase file is missing ${name}`);
  return mesh;
};

export async function loadBookcase(
  manager: THREE.LoadingManager,
  q: Quality,
  room: Room,
  onBytes?: (fraction: number) => void,
): Promise<Bookcase> {
  const file = new THREE.FileLoader(manager).setResponseType('arraybuffer');
  const packed = (await file.loadAsync(BOOKCASE_URL, (e) => {
    if (e.lengthComputable && e.total > 0) onBytes?.(e.loaded / e.total);
  })) as ArrayBuffer;
  const glb = unpackBytes(new Uint8Array(packed));
  const gltf = await new GLTFLoader(manager).parseAsync(glb.buffer as ArrayBuffer, '');

  // Before the desk wood leaves the tree: its maps want this most, on a top seen edge-on.
  setAnisotropy(gltf.scene, 8);

  const group = new THREE.Group();
  group.name = 'bookcase';
  group.add(gltf.scene);
  group.position.set(PLACE.x, 0, PLACE.z);
  group.rotation.y = PLACE.rotationY;

  const body = named(gltf.scene, 'Old_Dusty_Bookshelf');
  body.castShadow = q.shadows;
  // Its own frame would put the shelves in black shadow; the baked dirt is enough shading there.
  body.receiveShadow = false;

  const webs = named(gltf.scene, 'Old_Dusty_Bookshelf_Spiderwebs');
  (webs.material as THREE.Material).depthWrite = false;
  webs.renderOrder = 1;

  // The desk wood travels in this file on a throwaway triangle; only its maps are wanted.
  const deskNode = named(gltf.scene, 'Desk_Wood');
  deskNode.removeFromParent();
  deskNode.geometry.dispose();
  const deskMat = deskNode.material as THREE.MeshStandardMaterial;
  if (!deskMat.map || !deskMat.normalMap || !deskMat.roughnessMap || !deskMat.metalnessMap) {
    throw new Error('Bookcase file is missing the desk wood maps');
  }

  if (!q.shadows) room.addBlob(PLACE.x, PLACE.z, 1.2, 0.6, 0.002);

  return {
    object3D: group,
    deskWood: {
      map: deskMat.map,
      normalMap: deskMat.normalMap,
      roughnessMap: deskMat.roughnessMap,
      metalnessMap: deskMat.metalnessMap,
    },
    dispose: () => disposeTree(group),
  };
}
