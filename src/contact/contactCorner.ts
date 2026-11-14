/**
 * The contact corner: a rotary phone, a pen and a mug on the desk right of the PC, and an index
 * card whose typed lines are links. The card is drawn here, so it is there even if a model is not.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { computeTerminalPose } from '../camera/framing';
import type { ContactEntry } from '../config/contact';
import type { Quality } from '../config/quality';
import { registerStation } from '../config/stations';
import { timings } from '../config/timings';
import { colorTexture, makeCanvas } from '../core/textures';
import type { Room } from '../world/room';
import { disposeTree, type World } from '../world/types';
import { drawCard } from './cardArt';
import { CARD, rowAt } from './cardLayout';

/**
 * Where each thing sits, as offsets from the desk's centre: `x` to the right, `z` toward the chair.
 * `turn` is about the vertical; `size` is the longest side in metres.
 */
const PHONE = { url: '/models/phone.glb', x: 0.49, z: -0.1, turn: -0.3, size: 0.28 };
const PEN = { url: '/models/pen.glb', x: 0.63, z: 0.1, turn: 1.2, size: 0.125 };
const MUG = { url: '/models/mug.glb', x: 0.32, z: 0.1, turn: 2.4, size: 0.115 };
const NOTE = { x: 0.48, z: 0.055, turn: 0.1, lift: 0.0006 };
/** The other pen in the pack, a ballpoint, stays in the box. */
const SPARE_PEN = ['copper-texture', 'metallic-white'];
const CLICK_SLOP = 6;

export interface ContactCornerOptions {
  contacts: ContactEntry[];
  /** Typed across the head of the card. */
  heading: string;
  q: Quality;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  manager: THREE.LoadingManager;
  room: Room;
  /** Flies the camera to the 'contact' station; resolves when the flight is over. */
  fly(duration: number): Promise<void>;
  /** True while the camera is standing at the card. */
  active(): boolean;
  onView(open: boolean): void;
  onLeave(): void;
}

export interface ContactCorner extends World {
  /** Settles once every model has loaded or failed. */
  ready: Promise<void>;
  /** Walks over from the terminal. */
  enter(): void;
  back(): void;
  readonly open: boolean;
  /** The window changed shape: work the camera pose out again. */
  reframe(): void;
  /** The fonts have arrived: type the card again. */
  redraw(): void;
}

/** Stands a model on the desk: turned, scaled to `size`, its footprint centred on (x, z). */
function seat(model: THREE.Object3D, place: { x: number; z: number; turn: number; size: number }, desk: THREE.Vector3): THREE.Group {
  const pivot = new THREE.Group();
  pivot.add(model);
  pivot.rotation.y = place.turn;
  const box = new THREE.Box3().setFromObject(pivot);
  const v = box.getSize(new THREE.Vector3());
  pivot.scale.setScalar(place.size / Math.max(v.x, v.y, v.z));
  box.setFromObject(pivot).getCenter(v);
  pivot.position.set(desk.x + place.x - v.x, desk.y - box.min.y, desk.z + place.z - v.z);
  return pivot;
}

export function createContactCorner(o: ContactCornerOptions): ContactCorner {
  const { camera, canvas, q, contacts } = o;
  const desk = o.room.deskCenter;
  const group = new THREE.Group();
  group.name = 'contact';

  // ── the card ───────────────────────────────────────────
  const face = makeCanvas(q.tier === 'high' ? 1280 : 768, ((q.tier === 'high' ? 1280 : 768) * CARD.height) / CARD.width);
  const texture = colorTexture(face);
  let marked = -1;
  const redraw = () => {
    drawCard(face.getContext('2d')!, face.width, face.height, o.heading, contacts, marked);
    texture.needsUpdate = true;
  };
  redraw();
  const card = new THREE.Mesh(new THREE.PlaneGeometry(CARD.width, CARD.height), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9, metalness: 0 }));
  card.rotation.set(-Math.PI / 2, 0, NOTE.turn);
  card.position.set(desk.x + NOTE.x, desk.y + NOTE.lift, desk.z + NOTE.z);
  card.receiveShadow = q.shadows;
  group.add(card);

  // ── the models ─────────────────────────────────────────
  const loader = new GLTFLoader(o.manager).setMeshoptDecoder(MeshoptDecoder);
  const place = (model: THREE.Object3D, at: typeof PHONE, blob?: [w: number, d: number]) => {
    model.traverse((child) => {
      const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
      if (!mesh.isMesh) return;
      mesh.castShadow = mesh.receiveShadow = q.shadows;
      // Real transmission draws the room a second time. Clear plastic passes for it here.
      if (mesh.material.transmission > 0) Object.assign(mesh.material, { transmission: 0, transparent: true, opacity: 0.4, depthWrite: false });
    });
    group.add(seat(model, at, desk));
    if (blob && !q.shadows) o.room.addBlob(desk.x + at.x, desk.z + at.z, ...blob);
  };
  const load = (at: typeof PHONE, prepare: (scene: THREE.Object3D) => THREE.Object3D, blob?: [number, number]) =>
    loader.loadAsync(at.url).then(
      (gltf) => place(prepare(gltf.scene), at, blob),
      (err) => console.error(err), // the corner does without it
    );
  const ready = Promise.all([
    load(PHONE, (scene) => scene, [0.34, 0.3]),
    load(PEN, (scene) => {
      const spare: THREE.Object3D[] = [];
      scene.traverse((child) => {
        const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
        if (mesh.isMesh && SPARE_PEN.includes(mesh.material.name)) spare.push(mesh);
      });
      for (const mesh of spare) {
        mesh.removeFromParent();
        (mesh as THREE.Mesh).geometry.dispose();
      }
      return scene;
    }),
    load(
      MUG,
      (scene) => {
        // It comes rigged to a character's hand. Only its shape is wanted.
        const rigged = scene.getObjectByProperty('isSkinnedMesh', true) as THREE.SkinnedMesh | undefined;
        return rigged ? new THREE.Mesh(rigged.geometry, rigged.material) : scene;
      },
      [0.14, 0.14],
    ),
  ]).then(() => undefined);

  // ── the camera ─────────────────────────────────────────
  /** Phone and card together on a wide screen; on a narrow one the card alone, or it could not be read. */
  const reframe = () => {
    const narrow = camera.aspect < 1;
    const frame = narrow
      ? { center: { x: card.position.x, y: desk.y, z: card.position.z }, normal: { x: 0, y: 0.9, z: 0.44 }, width: CARD.width * 1.25, height: CARD.height * 1.5 }
      : { center: { x: desk.x + 0.46, y: desk.y + 0.03, z: desk.z - 0.01 }, normal: { x: -0.06, y: 0.8, z: 0.6 }, width: 0.5, height: 0.34 };
    registerStation({ id: 'contact', ...computeTerminalPose(frame, camera.aspect, camera.fov, 1) });
  };

  // ── pointer and keys ───────────────────────────────────
  let open = false;
  let flying = false;
  const usable = () => open && !flying && o.active();
  const mark = (row: number) => {
    canvas.style.cursor = row >= 0 ? 'pointer' : '';
    if (row === marked) return;
    marked = row;
    redraw();
  };
  const follow = (row: number) => {
    const url = contacts[row]?.url;
    if (!url) return;
    // Mail and phone links hand over to another program; a web page gets its own tab.
    if (/^https?:/i.test(url)) window.open(url, '_blank', 'noopener');
    else window.location.href = url;
  };

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const rowUnder = (e: PointerEvent): number => {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const uv = raycaster.intersectObject(card, false)[0]?.uv;
    return uv ? rowAt(1 - uv.y, contacts.length) : -1;
  };

  let downAt: { x: number; y: number } | null = null;
  const onMove = (e: PointerEvent) => {
    if (usable() && e.pointerType !== 'touch') mark(rowUnder(e));
  };
  const onDown = (e: PointerEvent) => (downAt = usable() ? { x: e.clientX, y: e.clientY } : null);
  const onUp = (e: PointerEvent) => {
    if (!usable() || !downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > CLICK_SLOP) return;
    downAt = null;
    follow(rowUnder(e));
  };
  const back = () => {
    if (!open || flying) return;
    open = false;
    mark(-1);
    o.onView(false);
    o.onLeave();
  };
  const onKey = (e: KeyboardEvent) => {
    if (!usable() || document.querySelector('dialog[open]')) return;
    const tag = document.activeElement?.tagName;
    if (e.key === 'Escape') back();
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const n = contacts.length;
      mark(n ? (marked + (e.key === 'ArrowDown' ? 1 : marked < 0 ? 0 : -1) + n) % n : -1);
      canvas.style.cursor = '';
    } else if (e.key === 'Enter' && tag !== 'BUTTON' && tag !== 'A') follow(marked);
    else return;
    e.preventDefault();
  };

  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  window.addEventListener('keydown', onKey);

  return {
    object3D: group,
    ready,
    get open() {
      return open;
    },
    enter() {
      if (open) return;
      open = flying = true;
      reframe();
      o.onView(true);
      void o.fly(timings.flyToShelf).then(() => (flying = false));
    },
    back,
    reframe,
    redraw,
    dispose() {
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKey);
      disposeTree(group);
    },
  };
}
