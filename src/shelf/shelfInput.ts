import * as THREE from 'three';
import type { BookMesh } from '../book/bookMesh';
import type { ShelfFlow } from './shelfFlow';
import type { ShelfScene } from './shelfScene';

const KEYS = new Set(['Escape', 'ArrowLeft', 'ArrowRight', 'Enter']);

/** Keys belong to an open dialog first: Esc there closes the dialog and nothing else. */
export function shouldHandleKey(key: string, dialogOpen: boolean): boolean {
  return !dialogOpen && KEYS.has(key);
}

export interface ShelfInputOptions {
  canvas: HTMLCanvasElement;
  camera: THREE.Camera;
  books: BookMesh[];
  flow: ShelfFlow;
  scene: ShelfScene;
  /** True while the camera is standing at the shelf. */
  active(): boolean;
}

export interface ShelfInput {
  back(): void;
  dispose(): void;
}

const CLICK_SLOP = 10;

export function attachShelfInput(o: ShelfInputOptions): ShelfInput {
  const { canvas, camera, flow, scene } = o;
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

  const browsing = () => flow.state === 'browsing' || flow.state === 'hovering';

  const onMove = (e: PointerEvent) => {
    if (!o.active() || e.pointerType === 'touch' || !browsing()) return;
    const id = bookAt(e);
    canvas.style.cursor = id ? 'pointer' : '';
    scene.dispatch({ type: 'hover', id });
  };

  let downAt: { x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => {
    downAt = o.active() ? { x: e.clientX, y: e.clientY } : null;
  };
  const onUp = (e: PointerEvent) => {
    if (!o.active() || !downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > CLICK_SLOP) return;
    downAt = null;
    if (browsing()) {
      const id = bookAt(e);
      if (id) scene.dispatch({ type: 'press', id, touch: e.pointerType === 'touch' });
      if (e.pointerType !== 'touch') canvas.style.cursor = '';
    } else if (flow.state === 'reading') {
      scene.dispatch({ type: 'back' });
    } else if (flow.state === 'taking') {
      scene.dispatch({ type: 'back' }); // a click during the flurry jumps ahead
    }
  };

  const onKey = (e: KeyboardEvent) => {
    if (!o.active() || !shouldHandleKey(e.key, !!document.querySelector('dialog[open]'))) return;
    if (e.key === 'Escape') scene.dispatch({ type: 'back' });
    else if (browsing() && e.key === 'Enter') scene.dispatch({ type: 'confirm' });
    else if (browsing()) scene.dispatch({ type: 'focusStep', dir: e.key === 'ArrowRight' ? 1 : -1 });
    else return;
    e.preventDefault();
  };

  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  window.addEventListener('keydown', onKey);

  return {
    back: () => scene.dispatch({ type: 'back' }),
    dispose() {
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKey);
    },
  };
}
