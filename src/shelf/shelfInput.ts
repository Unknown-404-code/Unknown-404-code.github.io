import * as THREE from 'three';
import type { BookMesh } from '../book/bookMesh';
import type { BookReader } from '../book/bookReader';
import { BOOK } from '../book/bookPose';
import { classifyPress } from '../book/pageTurn';
import type { ShelfFlow } from './shelfFlow';
import type { ShelfScene } from './shelfScene';

const KEYS = new Set(['Escape', 'ArrowLeft', 'ArrowRight', 'Enter']);
const ACTIVATES_ON_ENTER = new Set(['BUTTON', 'A']);

/**
 * Keys belong to an open dialog first: Esc there closes the dialog and nothing else. Enter also
 * belongs to a focused button or link. The terminal's hidden input keeps focus here and doesn't count.
 */
export function shouldHandleKey(key: string, dialogOpen: boolean, focusedTag = ''): boolean {
  if (dialogOpen || !KEYS.has(key)) return false;
  return !(key === 'Enter' && ACTIVATES_ON_ENTER.has(focusedTag));
}

/** A click jumps ahead only during the page flurry, so a double-click doesn't skip the flight. */
export function shouldClickSkip(state: string, flurrying: boolean): boolean {
  return state === 'taking' && flurrying;
}

export interface ShelfInputOptions {
  canvas: HTMLCanvasElement;
  camera: THREE.Camera;
  books: BookMesh[];
  flow: ShelfFlow;
  scene: ShelfScene;
  reader: BookReader;
  /** True while the camera is standing at the shelf. */
  active(): boolean;
}

export interface ShelfInput {
  back(): void;
  dispose(): void;
}

const CLICK_SLOP = 6;

export function attachShelfInput(o: ShelfInputOptions): ShelfInput {
  const { canvas, camera, flow, scene, reader } = o;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const targets = o.books.map((b) => b.hitTarget);
  const idOf = new Map(o.books.map((b) => [b.hitTarget as THREE.Object3D, b.project.id]));
  const hits: THREE.Intersection[] = [];

  const aim = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
  };

  const bookAt = (e: PointerEvent): string | null => {
    aim(e);
    hits.length = 0;
    raycaster.intersectObjects(targets, false, hits);
    return hits.length ? idOf.get(hits[0].object)! : null;
  };

  const plane = new THREE.Plane();
  const planeNormal = new THREE.Vector3();
  const planePoint = new THREE.Vector3();
  const local = new THREE.Vector3();
  /** The pointer on the open book's page plane, in book space. Null when the ray misses it. */
  const onBook = (e: PointerEvent): THREE.Vector3 | null => {
    const book = scene.readingBook();
    if (!book) return null;
    aim(e);
    const m = book.object3D.matrixWorld;
    planeNormal.setFromMatrixColumn(m, 2).normalize();
    planePoint.setFromMatrixPosition(m);
    plane.setFromNormalAndCoplanarPoint(planeNormal, planePoint);
    if (!raycaster.ray.intersectPlane(plane, local)) return null;
    return book.object3D.worldToLocal(local);
  };

  /** A page in the air finishes landing before the book can shut. */
  const back = () => {
    if (flow.state === 'reading' && reader.busy) return;
    scene.dispatch({ type: 'back' });
  };

  const browsing = () => flow.state === 'browsing' || flow.state === 'hovering';

  let dragging = false;
  let dragPointer = -1;
  /** Finishes the page under the pointer: on release, or when the system takes the pointer away. */
  const endDrag = (e: PointerEvent) => {
    if (!dragging || e.pointerId !== dragPointer) return;
    dragging = false;
    downAt = null;
    reader.dragEnd();
  };
  const onMove = (e: PointerEvent) => {
    if (!o.active() || (dragging && e.pointerId !== dragPointer)) return;
    if (flow.state === 'reading') {
      const at = onBook(e);
      if (!at) return;
      const moved = downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > CLICK_SLOP;
      if (downAt && moved && !dragging && !pendingClickOnly) {
        dragging = reader.dragStart(pressX, at.y);
        if (dragging) {
          dragPointer = e.pointerId;
          canvas.setPointerCapture(e.pointerId);
        } else pendingClickOnly = true;
      }
      if (dragging) reader.dragMove(at.x, at.y);
      else if (e.pointerType !== 'touch') {
        canvas.style.cursor = reader.linkAt(at.x, at.y) ? 'pointer' : classifyPress(at.x, BOOK.pageW) === 'corner' ? 'grab' : '';
      }
      return;
    }
    if (e.pointerType === 'touch' || !browsing()) return;
    const id = bookAt(e);
    canvas.style.cursor = id ? 'pointer' : '';
    scene.dispatch({ type: 'hover', id });
  };

  let downAt: { x: number; y: number } | null = null;
  let pressX = 0;
  let pendingClickOnly = false;
  const onDown = (e: PointerEvent) => {
    if (dragging) return; // a second finger
    downAt = o.active() ? { x: e.clientX, y: e.clientY } : null;
    pendingClickOnly = false;
    if (downAt && flow.state === 'reading') pressX = onBook(e)?.x ?? 0;
  };
  const onUp = (e: PointerEvent) => {
    if (dragging) {
      endDrag(e);
      return;
    }
    if (!o.active() || !downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > CLICK_SLOP) return;
    downAt = null;
    if (browsing()) {
      const id = bookAt(e);
      if (id) scene.dispatch({ type: 'press', id, touch: e.pointerType === 'touch' });
      if (e.pointerType !== 'touch') canvas.style.cursor = '';
    } else if (flow.state === 'reading') {
      const at = onBook(e);
      const url = at && reader.linkAt(at.x, at.y);
      if (url) {
        window.open(url, '_blank', 'noopener');
        return;
      }
      const pastEdge = !at || Math.abs(at.y) > scene.readingBook()!.height / 2;
      if (!pastEdge && reader.singlePage) reader.turn(ndc.x >= 0 ? 1 : -1);
      else if (pastEdge || !reader.clickAt(at.x)) back();
    } else if (shouldClickSkip(flow.state, reader.flurrying)) {
      scene.dispatch({ type: 'back' });
    }
  };

  const onKey = (e: KeyboardEvent) => {
    const focused = (e.target as Element | null)?.tagName;
    if (!o.active() || !shouldHandleKey(e.key, !!document.querySelector('dialog[open]'), focused)) return;
    if (e.key === 'Escape') back();
    else if (browsing() && e.key === 'Enter') scene.dispatch({ type: 'confirm' });
    else if (browsing() && e.key !== 'Enter') scene.dispatch({ type: 'focusStep', dir: e.key === 'ArrowRight' ? 1 : -1 });
    else if (flow.state === 'reading' && e.key !== 'Enter') reader.turn(e.key === 'ArrowRight' ? 1 : -1);
    else return;
    e.preventDefault();
  };

  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('lostpointercapture', endDrag);
  window.addEventListener('keydown', onKey);

  return {
    back,
    dispose() {
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', endDrag);
      canvas.removeEventListener('lostpointercapture', endDrag);
      window.removeEventListener('keydown', onKey);
    },
  };
}
