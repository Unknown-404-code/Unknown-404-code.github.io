import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Quality } from '../config/quality';
import { scaleReflection } from './environment';
import { addPlasticGrain } from './plasticGrain';
import type { Room } from './room';
import { flatPositions, planarUVs } from './screenUV';
import { disposeTree, setAnisotropy, type World } from './types';

export const MODEL_URL = '/models/crt.glb';
const MONITOR_WIDTH = 0.38;
/** The moulded plastic parts, by material name. */
/** Pale plastic takes less of the room's reflection: at full strength it lifts the whole desk out of the dark. */
const PLASTIC_REFLECTION = 0.35;
const PLASTIC = new Set(['Monitor_Cream', 'PC_Cream', 'PC_Front_Cream', 'Ucupaint_Keyboard_Creme', 'Mouse_Cream']);

/** Screen UV axes in the glass mesh's local space (depth is local X). Verified visually in Task 8. */
export const SCREEN_UV = { uAxis: 1 as const, vAxis: 2 as const, flipU: true, flipV: true };

export interface ScreenInfo {
  center: THREE.Vector3;
  normal: THREE.Vector3;
  width: number;
  height: number;
  aspect: number;
}

export interface Crt extends World {
  screen: THREE.Mesh;
  screenInfo: ScreenInfo;
}

function findByMaterial(root: THREE.Object3D, name: string): THREE.Mesh | undefined {
  let found: THREE.Mesh | undefined;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!found && m.isMesh && !Array.isArray(m.material) && m.material.name === name) found = m;
  });
  return found;
}

export async function loadCrt(
  manager: THREE.LoadingManager,
  q: Quality,
  room: Room,
  onBytes?: (fraction: number) => void,
): Promise<Crt> {
  const gltf = await new GLTFLoader(manager).loadAsync(MODEL_URL, (e) => {
    if (e.lengthComputable && e.total > 0) onBytes?.(e.loaded / e.total);
  });
  const model = gltf.scene;
  setAnisotropy(model, 8);
  const pivot = new THREE.Group();
  pivot.name = 'crt';
  pivot.add(model);

  const screen = findByMaterial(model, 'Monitor_Glass');
  const shell = findByMaterial(model, 'Monitor_Cream');
  if (!screen || !shell) throw new Error('CRT model is missing its screen or monitor mesh');

  // 1. Turn the model so the screen faces +Z (into the room, toward the viewer).
  pivot.updateMatrixWorld(true);
  const shellCenter = new THREE.Box3().setFromObject(shell).getCenter(new THREE.Vector3());
  const screenCenter = new THREE.Box3().setFromObject(screen).getCenter(new THREE.Vector3());
  const facing = screenCenter.sub(shellCenter).setY(0).normalize();
  model.rotation.y = Math.atan2(facing.x, facing.z) * -1;
  model.updateMatrixWorld(true);

  // 2. Scale so the monitor is MONITOR_WIDTH wide.
  const shellSize = new THREE.Box3().setFromObject(shell).getSize(new THREE.Vector3());
  pivot.scale.setScalar(MONITOR_WIDTH / shellSize.x);
  pivot.updateMatrixWorld(true);

  // 3. Stand it on the desk, monitor centred on x = 0, pushed toward the wall.
  const all = new THREE.Box3().setFromObject(pivot);
  const shellBox = new THREE.Box3().setFromObject(shell);
  const shellMid = shellBox.getCenter(new THREE.Vector3());
  pivot.position.set(-shellMid.x, room.deskTopY - all.min.y, room.deskCenter.z - shellMid.z + 0.02);
  pivot.updateMatrixWorld(true);

  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = q.shadows && m !== screen;
    m.receiveShadow = q.shadows;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (q.reflections && PLASTIC.has(mat.name)) {
      addPlasticGrain(mat);
      scaleReflection(mat, PLASTIC_REFLECTION);
    }
  });

  // 4. Fresh planar UVs on the glass so a canvas maps onto it 1:1.
  const geo = screen.geometry;
  const uv = planarUVs(flatPositions(geo.attributes.position), SCREEN_UV.uAxis, SCREEN_UV.vAxis, SCREEN_UV.flipU, SCREEN_UV.flipV);
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  screen.material = new THREE.MeshBasicMaterial({ color: '#030a04' });

  // 5. Screen frame in world space for camera framing.
  // Aspect comes from the glass's own UV axes, so the canvas matches the UV mapping exactly.
  geo.computeBoundingBox();
  const local = geo.boundingBox!.getSize(new THREE.Vector3()).toArray();
  const aspect = local[SCREEN_UV.uAxis] / local[SCREEN_UV.vAxis];
  const sBox = new THREE.Box3().setFromObject(screen);
  const width = sBox.getSize(new THREE.Vector3()).x;
  const screenInfo: ScreenInfo = {
    center: sBox.getCenter(new THREE.Vector3()),
    normal: new THREE.Vector3(0, 0, 1),
    width,
    height: width / aspect,
    aspect,
  };

  if (!q.shadows) {
    const b = new THREE.Box3().setFromObject(pivot);
    const c = b.getCenter(new THREE.Vector3());
    const s = b.getSize(new THREE.Vector3());
    room.addBlob(c.x, c.z, s.x * 1.4, s.z * 1.3);
  }

  return { object3D: pivot, screen, screenInfo, dispose: () => disposeTree(pivot) };
}
