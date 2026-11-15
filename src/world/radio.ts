/**
 * A valve radio in the desk's back right corner, behind the phone. A click switches its music on
 * and off, and its dial lights while it plays. The terminal's radio entry flies the camera to it.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { computeTerminalPose } from '../camera/framing';
import type { Quality } from '../config/quality';
import { registerStation } from '../config/stations';
import { timings } from '../config/timings';
import type { Room } from './room';
import { disposeTree, type World } from './types';

/** Where it stands, as offsets from the desk's centre. `size` is its height in metres. */
const RADIO = { url: '/models/radio.glb', x: 0.33, z: -0.2, turn: 0.3, size: 0.14 };
/** The model's name for its dial, and how it glows while the radio plays. */
const DIAL = { material: 'Panel', colour: '#ffc87a', glow: 2.5 };
/** The camera's view of it: a little above, square on to its front, with room around it. */
const VIEW = { rise: 0.45, width: 0.42, height: 0.3 };
const CLICK_SLOP = 6;

export interface RadioOptions {
  q: Quality;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  manager: THREE.LoadingManager;
  room: Room;
  /** True while the camera stands where the radio can be reached. */
  active(): boolean;
  onClick(): void;
  /** Flies the camera to the 'radio' station; resolves when the flight is over. */
  fly(duration: number): Promise<void>;
  /** The back button: shown on the way in, hidden on the way out. */
  onView(open: boolean): void;
  /** Back to the terminal. */
  onLeave(): void;
}

export interface Radio extends World {
  /** Settles once the model has loaded or failed. */
  ready: Promise<void>;
  /** Lights or darkens the dial. */
  setOn(on: boolean): void;
  enter(): void;
  back(): void;
  readonly open: boolean;
  /** The window changed shape: work the camera pose out again. */
  reframe(): void;
}

export function createRadio(o: RadioOptions): Radio {
  const { camera, canvas, q } = o;
  const desk = o.room.deskCenter;
  const group = new THREE.Group();
  group.name = 'radio';
  let loaded = false;
  let dial: THREE.MeshStandardMaterial | undefined;
  /** Its middle, once it stands on the desk. */
  const centre = new THREE.Vector3(desk.x + RADIO.x, desk.y + RADIO.size / 2, desk.z + RADIO.z);

  const ready = new GLTFLoader(o.manager)
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(RADIO.url)
    .then(
      ({ scene }) => {
        scene.traverse((child) => {
          const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
          if (!mesh.isMesh) return;
          mesh.castShadow = mesh.receiveShadow = q.shadows;
          if (mesh.material.name === DIAL.material) {
            dial = mesh.material;
            dial.emissive.set(DIAL.colour);
            dial.emissiveMap = dial.map;
            dial.emissiveIntensity = 0;
          }
        });
        // Stand it on the desk: turned, scaled to its height, its footprint centred on its place.
        const pivot = new THREE.Group();
        pivot.add(scene);
        pivot.rotation.y = RADIO.turn;
        const box = new THREE.Box3().setFromObject(pivot);
        const v = box.getSize(new THREE.Vector3());
        pivot.scale.setScalar(RADIO.size / v.y);
        box.setFromObject(pivot).getCenter(v);
        pivot.position.set(desk.x + RADIO.x - v.x, desk.y - box.min.y, desk.z + RADIO.z - v.z);
        group.add(pivot);
        new THREE.Box3().setFromObject(pivot).getCenter(centre);
        loaded = true;
      },
      (err) => console.error(err), // the desk does without it
    );

  // ── the camera ─────────────────────────────────────────
  const reframe = () => {
    const normal = { x: Math.sin(RADIO.turn), y: VIEW.rise, z: Math.cos(RADIO.turn) };
    registerStation({ id: 'radio', ...computeTerminalPose({ center: centre, normal, width: VIEW.width, height: VIEW.height }, camera.aspect, camera.fov, 1) });
  };
  let open = false;
  const back = () => {
    if (!open) return;
    open = false;
    o.onView(false);
    o.onLeave();
  };
  const onKey = (e: KeyboardEvent) => {
    if (open && e.key === 'Escape') back();
  };
  window.addEventListener('keydown', onKey);

  // ── pointer ────────────────────────────────────────────
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const over = (e: PointerEvent): boolean => {
    if (!loaded || !o.active()) return false;
    const rect = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return raycaster.intersectObject(group, true).length > 0;
  };
  let downAt: { x: number; y: number } | null = null;
  // Listens after the contact corner, which clears the cursor on every move: so this only ever sets it.
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'touch' && over(e)) canvas.style.cursor = 'pointer';
  };
  const onDown = (e: PointerEvent) => (downAt = over(e) ? { x: e.clientX, y: e.clientY } : null);
  const onUp = (e: PointerEvent) => {
    if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) <= CLICK_SLOP && over(e)) o.onClick();
    downAt = null;
  };
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);

  return {
    object3D: group,
    ready,
    setOn(on) {
      if (dial) dial.emissiveIntensity = on ? DIAL.glow : 0;
    },
    get open() {
      return open;
    },
    enter() {
      if (open) return;
      open = true;
      reframe();
      o.onView(true);
      void o.fly(timings.flyToShelf);
    },
    back,
    reframe,
    dispose() {
      window.removeEventListener('keydown', onKey);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      disposeTree(group);
    },
  };
}
