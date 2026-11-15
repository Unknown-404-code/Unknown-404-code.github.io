/**
 * The about corner: floppy disks on the desk left of the PC, one per entry in about.json. A disk
 * lifts when the pointer is over it. A click flies it into the PC's 3.5 inch drive, then
 * `onInsert` has the terminal read it.
 */
import * as THREE from 'three';
import gsap from 'gsap';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { computeTerminalPose } from '../camera/framing';
import type { Disk } from '../config/about';
import type { Quality } from '../config/quality';
import { registerStation } from '../config/stations';
import { timings } from '../config/timings';
import type { Room } from '../world/room';
import { disposeTree, type World } from '../world/types';

const MODEL_URL = '/models/floppy.glb';
/** The drive in this PC model is small: a disk this wide just fits its slot. */
const DISK_WIDTH = 0.062;
/** On the desk a disk is its real size, 9 cm. It shrinks to fit on its way to the drive. */
const DESK_SCALE = 1.42;
/** Where the disks lie, as offsets from the desk's centre: tossed down, not lined up. A fifth disk starts again, `back` nearer the wall. */
const PLACES = [
  { x: -0.58, z: 0.25, turn: 0.24 },
  { x: -0.45, z: 0.1, turn: -0.2 },
  { x: -0.4, z: 0.33, turn: -0.42 },
  { x: -0.29, z: 0.2, turn: 0.36 },
];
const BACK = 0.2;
const HOVER = { lift: 0.014, tilt: -0.16 };
/** Where the 3.5 inch drive's slot is on the PC's front panel, as fractions of the panel's box. */
const SLOT = { material: 'PC_Front_Cream', fx: 0.838, fy: 0.776, probe: 0.02 };
/** The label's place in the model's texture, in pixels of a 1024 px image. Its left half is the black disk, its right half a red one. */
const LABEL = { x: 77, y: 3, w: 367, h: 322 };
const CLICK_SLOP = 6;

export interface FloppyDeskOptions {
  disks: Disk[];
  q: Quality;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  manager: THREE.LoadingManager;
  room: Room;
  /** The PC, already standing on the desk: the drive slot is found on it. */
  pc: THREE.Object3D;
  /** Flies the camera to the 'about' station; resolves when the flight is over. */
  fly(duration: number): Promise<void>;
  /** True while the camera is standing at the disks. */
  active(): boolean;
  onView(open: boolean): void;
  onLeave(): void;
  /** The disk has gone all the way into the drive. */
  onInsert(disk: Disk): void;
}

export interface FloppyDesk extends World {
  /** Settles once the model has loaded or failed. */
  ready: Promise<void>;
  enter(): void;
  back(): void;
  readonly open: boolean;
  /** Puts the disk in the drive back on the desk. */
  eject(): void;
  reframe(): void;
  /** The fonts have arrived: write the labels again. */
  redraw(): void;
}

interface Piece {
  disk: Disk;
  holder: THREE.Group;
  home: { x: number; y: number; z: number; turn: number };
  face: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
}

/** The model's own texture with a paper label written over it. The game's disk is the red one. */
function drawLabel(ctx: CanvasRenderingContext2D, base: CanvasImageSource, disk: Disk): void {
  const s = ctx.canvas.height / 1024;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.drawImage(base, disk.game ? 512 : 0, 0, 512, 1024, 0, 0, 512, 1024);
  // The label end is at the top of the image and the model shows it mirrored, so writing that reads
  // from the front of the desk is drawn flipped top to bottom.
  ctx.translate(LABEL.x + LABEL.w / 2, LABEL.y + LABEL.h / 2);
  ctx.scale(1, -1);
  const w = LABEL.w - 26;
  const h = LABEL.h - 30;
  ctx.fillStyle = disk.game ? '#e9e2cf' : '#efe9d8';
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = disk.game ? '#8f1d1d' : '#35557a';
  ctx.fillRect(-w / 2, -h / 2, w, 44);
  ctx.strokeStyle = 'rgba(40,60,90,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let y = -h / 2 + 100; y < h / 2 - 20; y += 52) {
    ctx.moveTo(-w / 2 + 18, y);
    ctx.lineTo(w / 2 - 18, y);
  }
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#efe9d8';
  ctx.font = `bold 26px 'Courier Prime', 'Courier New', monospace`;
  ctx.fillText(disk.game ? '!! DAMAGED !!' : 'DISK A:', 0, -h / 2 + 32);
  ctx.fillStyle = '#1b2230';
  const [name, ext = ''] = disk.file.split('.');
  ctx.font = `bold 58px 'Courier Prime', 'Courier New', monospace`;
  ctx.fillText(name, 0, -h / 2 + 96, w - 30);
  ctx.font = `bold 44px 'Courier Prime', 'Courier New', monospace`;
  ctx.fillText('.' + ext, 0, -h / 2 + 148, w - 30);
  if (disk.game) {
    ctx.rotate(-0.12);
    ctx.fillStyle = '#b3201f';
    ctx.font = `bold 46px 'Courier Prime', 'Courier New', monospace`;
    ctx.fillText('DO NOT RUN', 0, h / 2 - 34, w - 20);
  }
}

/** Is (x, z) inside a rectangle of half sizes `hw` by `hl` that lies at `home`, turned by `home.turn`? */
export function onPlace(home: { x: number; z: number; turn: number }, x: number, z: number, hw: number, hl: number): boolean {
  const dx = x - home.x;
  const dz = z - home.z;
  const c = Math.cos(home.turn);
  const s = Math.sin(home.turn);
  return Math.abs(dx * c - dz * s) <= hw && Math.abs(dx * s + dz * c) <= hl;
}

export function createFloppyDesk(o: FloppyDeskOptions): FloppyDesk {
  const { camera, canvas, q } = o;
  const desk = o.room.deskCenter;
  const group = new THREE.Group();
  group.name = 'about';
  const pieces: Piece[] = [];
  /** 0 on reduced motion: every move becomes a jump. */
  const pace = q.reducedMotion ? 0 : 1;
  let base: CanvasImageSource | null = null;
  let length = DISK_WIDTH;
  let thick = 0.002;

  // ── the drive ──────────────────────────────────────────
  /** The slot's middle, and the way out of it, read off the PC's front panel. */
  const slot = { at: new THREE.Vector3(desk.x + 0.13, desk.y + 0.103, desk.z + 0.176), out: new THREE.Vector3(0, 0, 1), turn: 0 };
  {
    let panel: THREE.Mesh | undefined;
    o.pc.updateMatrixWorld(true);
    o.pc.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!panel && mesh.isMesh && !Array.isArray(mesh.material) && mesh.material.name === SLOT.material) panel = mesh;
    });
    if (panel) {
      const box = new THREE.Box3().setFromObject(panel);
      const x = THREE.MathUtils.lerp(box.min.x, box.max.x, SLOT.fx);
      const y = THREE.MathUtils.lerp(box.min.y, box.max.y, SLOT.fy);
      slot.at.set(x, y, box.max.z);
      // Two rays, one each side of the slot, give the panel's depth there and which way it is turned.
      const ray = new THREE.Raycaster();
      const hit = (dx: number) => {
        ray.set(new THREE.Vector3(x + dx, y, box.max.z + 0.3), new THREE.Vector3(0, 0, -1));
        return ray.intersectObject(panel!, false)[0]?.point;
      };
      const a = hit(-SLOT.probe);
      const b = hit(SLOT.probe);
      if (a && b) {
        slot.at.set(x, y, (a.z + b.z) / 2);
        slot.out.set(a.z - b.z, 0, b.x - a.x).normalize();
        slot.turn = Math.atan2(slot.out.x, slot.out.z);
      }
    }
  }

  // ── the disks ──────────────────────────────────────────
  const redraw = () => {
    if (!base) return;
    for (const p of pieces) {
      drawLabel(p.face.getContext('2d')!, base, p.disk);
      p.texture.needsUpdate = true;
    }
  };

  const build = (scene: THREE.Object3D) => {
    let source: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | undefined;
    scene.traverse((child) => {
      const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      if (!source && mesh.isMesh) source = mesh;
    });
    if (!source) return;
    base = (source.material.map?.image as CanvasImageSource | undefined) ?? null;

    o.disks.forEach((disk, i) => {
      const model = scene.clone();
      // As modelled the disk stands on its edge. Lay it flat: label up, label end toward the chair.
      const flat = new THREE.Group();
      flat.add(model);
      flat.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0)));
      const box = new THREE.Box3().setFromObject(flat);
      const v = box.getSize(new THREE.Vector3());
      flat.scale.setScalar(DISK_WIDTH / v.x);
      box.setFromObject(flat).getCenter(v);
      flat.position.set(-v.x, -box.min.y, -v.z);
      length = box.max.z - box.min.z;
      thick = box.max.y - box.min.y;

      const face = document.createElement('canvas');
      face.width = q.tier === 'high' ? 512 : 256;
      face.height = face.width * 2;
      const texture = new THREE.CanvasTexture(face);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.flipY = false;
      // The canvas holds only the half of the image this disk uses.
      texture.repeat.set(2, 1);
      texture.wrapS = THREE.RepeatWrapping;
      texture.anisotropy = 8;
      model.traverse((child) => {
        const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
        if (!mesh.isMesh) return;
        mesh.material = mesh.material.clone();
        if (base) mesh.material.map = texture;
        // The bulb's shadows are drawn once and kept, so a disk that moves must not cast one.
        mesh.castShadow = false;
        mesh.receiveShadow = q.shadows;
      });

      const place = PLACES[i % PLACES.length];
      const home = { x: desk.x + place.x, y: desk.y + 0.0005, z: desk.z + place.z - Math.floor(i / PLACES.length) * BACK, turn: place.turn };
      const holder = new THREE.Group();
      holder.add(flat);
      holder.position.set(home.x, home.y, home.z);
      holder.rotation.y = home.turn;
      holder.scale.setScalar(DESK_SCALE);
      group.add(holder);
      pieces.push({ disk, holder, home, face, texture });
    });
    redraw();
  };

  const ready = new GLTFLoader(o.manager)
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(MODEL_URL)
    .then(
      (gltf) => build(gltf.scene),
      (err) => console.error(err), // the terminal still reads the files by name
    );

  // ── moving them ────────────────────────────────────────
  let open = false;
  let flying = false;
  let marked: Piece | null = null;
  let loaded: Piece | null = null;
  let busy = false;

  const mark = (piece: Piece | null) => {
    canvas.style.cursor = piece ? 'pointer' : '';
    if (piece === marked) return;
    for (const p of [marked, piece]) {
      if (!p || p === loaded) continue;
      const up = p === piece;
      gsap.to(p.holder.position, { y: p.home.y + (up ? HOVER.lift : 0), duration: 0.18 * pace, ease: 'power2.out', overwrite: 'auto' });
      gsap.to(p.holder.rotation, { x: up ? HOVER.tilt : 0, duration: 0.18 * pace, ease: 'power2.out', overwrite: 'auto' });
    }
    marked = piece;
  };

  /** A point on the slot's line: `d` metres out from the panel, measured to the disk's middle. */
  const onLine = (d: number) => slot.at.clone().addScaledVector(slot.out, d).setY(slot.at.y - thick / 2);

  const eject = () => {
    const p = loaded;
    if (!p) return;
    loaded = null;
    const out = onLine(length / 2 + 0.02);
    gsap
      .timeline()
      .to(p.holder.position, { x: out.x, z: out.z, duration: 0.3 * pace, ease: 'power2.out' })
      .to(p.holder.position, { x: p.home.x, z: p.home.z, duration: 0.55 * pace, ease: 'power2.inOut' })
      .to(p.holder.position, { y: p.home.y, duration: 0.55 * pace, ease: 'power2.in' }, '<')
      .to(p.holder.rotation, { y: p.home.turn, duration: 0.55 * pace, ease: 'power2.inOut' }, '<')
      .to(p.holder.scale, { x: DESK_SCALE, y: DESK_SCALE, z: DESK_SCALE, duration: 0.55 * pace, ease: 'power2.inOut' }, '<');
  };

  const insert = (p: Piece) => {
    if (busy || p === loaded) return;
    busy = true;
    mark(null);
    eject();
    gsap.killTweensOf([p.holder.position, p.holder.rotation]);
    const before = onLine(length / 2 + 0.025);
    // All the way in, as a real drive takes it.
    const inside = onLine(-length / 2 - 0.004);
    gsap
      .timeline({
        onComplete() {
          busy = false;
          loaded = p;
          open = false;
          o.onView(false);
          o.onInsert(p.disk);
        },
      })
      .to(p.holder.position, { y: before.y + 0.05, duration: 0.3 * pace, ease: 'power2.out' })
      .to(p.holder.rotation, { x: 0, y: slot.turn, duration: 0.6 * pace, ease: 'power2.inOut' }, '<')
      .to(p.holder.position, { x: before.x, z: before.z, duration: 0.7 * pace, ease: 'power2.inOut' }, '<0.1')
      .to(p.holder.scale, { x: 1, y: 1, z: 1, duration: 0.7 * pace, ease: 'power2.inOut' }, '<')
      .to(p.holder.position, { y: before.y, duration: 0.35 * pace, ease: 'power2.inOut' }, '>-0.3')
      .to(p.holder.position, { x: inside.x, z: inside.z, duration: 0.55 * pace, ease: 'power1.in' }, '>0.08');
  };

  // ── the camera ─────────────────────────────────────────
  /** The disks and the drive together on a wide screen; on a narrow one the disks alone. */
  const reframe = () => {
    const narrow = camera.aspect < 1;
    const frame = narrow
      ? { center: { x: desk.x - 0.43, y: desk.y, z: desk.z + 0.2 }, normal: { x: 0, y: 0.75, z: 0.66 }, width: 0.46, height: 0.4 }
      : { center: { x: desk.x - 0.27, y: desk.y + 0.03, z: desk.z + 0.2 }, normal: { x: -0.2, y: 0.66, z: 0.72 }, width: 0.88, height: 0.48 };
    registerStation({ id: 'about', ...computeTerminalPose(frame, camera.aspect, camera.fov, 1) });
  };

  // ── pointer and keys ───────────────────────────────────
  const usable = () => open && !flying && !busy && o.active();
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const top = new THREE.Plane(new THREE.Vector3(0, 1, 0));
  const point = new THREE.Vector3();
  /** The disk whose place on the desk is under the pointer. Its place, not the disk: a disk that lifts out from under the pointer would drop, and lift again. */
  const under = (e: PointerEvent): Piece | null => {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    top.constant = -(desk.y + thick * DESK_SCALE);
    if (!raycaster.ray.intersectPlane(top, point)) return null;
    return pieces.find((p) => p !== loaded && onPlace(p.home, point.x, point.z, (DISK_WIDTH * DESK_SCALE) / 2, (length * DESK_SCALE) / 2)) ?? null;
  };

  let downAt: { x: number; y: number } | null = null;
  const onMove = (e: PointerEvent) => {
    if (usable() && e.pointerType !== 'touch') mark(under(e));
  };
  const onDown = (e: PointerEvent) => (downAt = usable() ? { x: e.clientX, y: e.clientY } : null);
  const onUp = (e: PointerEvent) => {
    if (!usable() || !downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > CLICK_SLOP) return;
    downAt = null;
    const p = under(e);
    if (p) insert(p);
  };
  const back = () => {
    if (!open || flying || busy) return;
    open = false;
    mark(null);
    o.onView(false);
    o.onLeave();
  };
  const onKey = (e: KeyboardEvent) => {
    if (!usable() || document.querySelector('dialog[open]')) return;
    const tag = document.activeElement?.tagName;
    const free = pieces.filter((p) => p !== loaded);
    if (e.key === 'Escape') back();
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const n = free.length;
      const at = marked ? free.indexOf(marked) : -1;
      mark(n ? free[(at + (e.key === 'ArrowRight' ? 1 : at < 0 ? 0 : -1) + n) % n] : null);
      canvas.style.cursor = '';
    } else if (e.key === 'Enter' && tag !== 'BUTTON' && tag !== 'A' && marked) insert(marked);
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
    eject,
    reframe,
    redraw,
    dispose() {
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKey);
      for (const p of pieces) p.texture.dispose();
      disposeTree(group);
    },
  };
}
