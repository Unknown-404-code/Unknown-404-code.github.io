/**
 * The certificates on the left wall: hangs a frame for each, sways one when the pointer finds it,
 * and walks the camera up to the one that is clicked.
 */
import * as THREE from 'three';
import gsap from 'gsap';
import { computeTerminalPose, type Vector3Like } from '../camera/framing';
import { A4, type Certificate } from '../config/certificates';
import type { Quality } from '../config/quality';
import { registerStation } from '../config/stations';
import { timings } from '../config/timings';
import { shouldHandleKey } from '../shelf/shelfInput';
import { createFrame } from '../world/frame';
import { frameStyle } from '../world/frameStyle';
import { ROOM } from '../world/room';
import type { World } from '../world/types';
import { framesPerRow, groupCentre, hangFrames, panLimit } from './wallLayout';

const WALL_X = -ROOM.width / 2;
/** Middle of the group: eye height, between the desk and the door. A wide group slides off it. */
const CENTRE = { y: 1.5, z: -0.9 };
/** Frames stop this far short of the room's corners. */
const CORNER_GAP = 0.25;
/** How far one arrow key press slides the view along a wide wall. */
const PAN_STEP = 0.4;
const NORMAL = { x: 1, y: 0, z: 0 };
/** The camera stays inside the room, so a narrow screen sees the wall's middle and not all of it. */
const FARTHEST = 3.5;
/** How much of the view the whole group, and one frame, fill. */
const FILL = { wall: 0.85, frame: 0.8 };
const FLY_TO_FRAME = 1.2;
const READING_GLARE = 0.15;
const SWAY = (1.5 * Math.PI) / 180;
const CLICK_SLOP = 6;

/** Where the visitor stands: away from the wall, before all of it, or up close to one certificate. */
export type WallView = null | 'wall' | Certificate;

export interface CertWallOptions {
  certificates: Certificate[];
  q: Quality;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  /** Flies the camera to the 'wall' or 'certificate' station; resolves when the flight is over. */
  fly(station: 'wall' | 'certificate', duration: number): Promise<void>;
  /** True while the camera is standing at the wall. */
  active(): boolean;
  onView(view: WallView): void;
  onLeave(): void;
  /** The wall station slid along a wide wall: put the camera on it now. */
  onPan(): void;
}

export interface CertWall extends World {
  /** Walks over from the terminal. */
  enter(): void;
  /** One step back: from a certificate to the wall, from the wall to the terminal. */
  back(): void;
  readonly view: WallView;
  /** The window changed shape: work the camera poses out again. */
  reframe(): void;
}

export function createCertWall(o: CertWallOptions): CertWall {
  const { camera, canvas, q } = o;
  const group = new THREE.Group();
  group.name = 'certificates';

  const frames = o.certificates.map((c, i) => createFrame({ certificate: c.size ?? A4, style: frameStyle(i, c.frame) }, q));
  /** Each frame hangs from a nail at the middle of its top edge, and sways about it. */
  const hangers = frames.map((frame) => {
    const hanger = new THREE.Group();
    hanger.rotation.y = Math.PI / 2;
    frame.object3D.position.y = -frame.outer.height / 2;
    hanger.add(frame.object3D);
    group.add(hanger);
    return hanger;
  });
  let hung = hangFrames([]);
  let perRow = 0;
  let centres: Vector3Like[] = [];
  let centreZ = CENTRE.z;
  /**
   * Three across, or two on a narrow screen, where three would not fit the view from inside the room.
   * More frames than three rows hold go in more columns, and the group slides to stay on the wall.
   */
  const hang = () => {
    const across = framesPerRow(frames.length, camera.aspect < 1 ? 2 : 3);
    if (across === perRow) return;
    perRow = across;
    hung = hangFrames(frames.map((f) => f.outer), perRow);
    centreZ = groupCentre(hung.width, CENTRE.z, ROOM.depth / 2 - CORNER_GAP);
    // Facing into the room, the frame's right is the room's -z.
    centres = hung.places.map(({ u, y }) => ({ x: WALL_X, y: CENTRE.y + y, z: centreZ - u }));
    hangers.forEach((hanger, i) => hanger.position.set(WALL_X, centres[i].y + frames[i].outer.height / 2, centres[i].z));
  };
  hang();

  const textures: THREE.Texture[] = [];
  o.certificates.forEach((c, i) => {
    // A certificate that fails to load keeps its stand-in.
    if (c.image)
      new THREE.TextureLoader().load(c.image, (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 8;
        textures.push(texture);
        frames[i].setImage(texture);
      });
  });

  let view: null | 'wall' | number = null;
  let flying = false;

  const pose = (center: Vector3Like, size: { width: number; height: number }, fill: number) => {
    const p = computeTerminalPose({ center, normal: NORMAL, ...size }, camera.aspect, camera.fov, fill);
    p.position.x = Math.min(p.position.x, WALL_X + FARTHEST);
    return p;
  };
  /** How far the view has slid along a group too wide to see at once; + is the viewer's right. */
  let pan = 0;
  let viewWidth = 1;
  const wallPose = () => {
    const p = pose({ x: WALL_X, y: CENTRE.y, z: centreZ }, hung, FILL.wall);
    const half = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect * (p.position.x - WALL_X);
    viewWidth = half * 2;
    const limit = panLimit(hung.width, half * FILL.wall);
    pan = Math.min(Math.max(pan, -limit), limit);
    p.position.z -= pan;
    p.lookAt.z -= pan;
    return p;
  };
  const slide = (by: number) => {
    pan += by;
    registerStation({ id: 'wall', ...wallPose() });
    o.onPan();
  };
  const reframe = () => {
    hang();
    registerStation({ id: 'wall', ...wallPose() });
    if (typeof view === 'number') registerStation({ id: 'certificate', ...pose(centres[view], frames[view].outer, FILL.frame) });
  };

  const fly = (station: 'wall' | 'certificate', duration: number) => {
    flying = true;
    void o.fly(station, duration).then(() => (flying = false));
  };
  const glare = frames.map(() => ({ level: 1 }));
  /** Up close the bulb's reflection would lie across the text, so the glass clears while it is read. */
  const setGlare = (i: number, level: number) =>
    gsap.to(glare[i], { level, duration: FLY_TO_FRAME, overwrite: true, onUpdate: () => frames[i].setGlare(glare[i].level) });
  const show = (i: number) => {
    if (typeof view === 'number') setGlare(view, 1);
    setGlare(i, READING_GLARE);
    view = i;
    reframe();
    o.onView(o.certificates[i]);
    fly('certificate', FLY_TO_FRAME);
  };
  const back = () => {
    if (flying || view === null) return;
    canvas.style.cursor = '';
    hovered = -1;
    if (view === 'wall') {
      view = null;
      canvas.style.touchAction = '';
      o.onView(null);
      o.onLeave();
      return;
    }
    setGlare(view, 1);
    view = 'wall';
    o.onView('wall');
    fly('wall', FLY_TO_FRAME);
  };

  const sways: (gsap.core.Timeline | undefined)[] = [];
  /** A nudge to one side, then it swings itself level. */
  const sway = (i: number) => {
    if (q.reducedMotion) return;
    sways[i]?.kill();
    sways[i] = gsap
      .timeline()
      .to(hangers[i].rotation, { z: SWAY, duration: 0.18, ease: 'sine.out' })
      .to(hangers[i].rotation, { z: 0, duration: 1.3, ease: 'elastic.out(1.1, 0.3)' });
  };

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hits: THREE.Intersection[] = [];
  const frameAt = (e: PointerEvent): number => {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    hits.length = 0;
    raycaster.intersectObjects(hangers, true, hits);
    let hit: THREE.Object3D | null = hits[0]?.object ?? null;
    while (hit && hit.parent !== group) hit = hit.parent;
    return hit ? hangers.indexOf(hit as THREE.Group) : -1;
  };

  const ready = () => view !== null && !flying && o.active();
  let hovered = -1;
  let panFrom: number | null = null;
  const onMove = (e: PointerEvent) => {
    // A drag across a wide wall slides the view along it.
    if (downAt && ready() && view === 'wall' && (panFrom !== null || Math.abs(e.clientX - downAt.x) > CLICK_SLOP)) {
      const x = panFrom ?? downAt.x;
      panFrom = e.clientX;
      slide(((x - e.clientX) * viewWidth) / canvas.getBoundingClientRect().width);
      return;
    }
    if (!ready() || e.pointerType === 'touch') return;
    const i = frameAt(e);
    canvas.style.cursor = i >= 0 && o.certificates[i] !== current() ? 'pointer' : '';
    if (i === hovered) return;
    hovered = i;
    if (i >= 0 && view === 'wall') sway(i);
  };
  const current = (): WallView => (typeof view === 'number' ? o.certificates[view] : view);

  let downAt: { x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => {
    downAt = ready() ? { x: e.clientX, y: e.clientY } : null;
    panFrom = null;
  };
  const onUp = (e: PointerEvent) => {
    const panned = panFrom !== null;
    panFrom = null;
    if (panned) downAt = null;
    if (!ready() || !downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > CLICK_SLOP) return;
    downAt = null;
    const i = frameAt(e);
    if (i >= 0 && i !== view) show(i);
    // Up close, a click on the bare wall steps back.
    else if (i < 0 && view !== 'wall') back();
  };
  const onKey = (e: KeyboardEvent) => {
    if (!ready() || !shouldHandleKey(e.key, !!document.querySelector('dialog[open]'))) return;
    if (e.key === 'Escape') back();
    else if (view === 'wall' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) slide(e.key === 'ArrowRight' ? PAN_STEP : -PAN_STEP);
    else return;
    e.preventDefault();
  };

  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  window.addEventListener('keydown', onKey);

  return {
    object3D: group,
    get view() {
      return current();
    },
    enter() {
      if (view !== null) return;
      view = 'wall';
      pan = 0;
      // A drag along the wall must not scroll or zoom the page on a phone.
      canvas.style.touchAction = 'none';
      reframe();
      o.onView('wall');
      fly('wall', timings.flyToShelf);
    },
    back,
    reframe,
    dispose() {
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKey);
      for (const s of sways) s?.kill();
      for (const frame of frames) frame.dispose();
      for (const texture of textures) texture.dispose();
    },
  };
}
