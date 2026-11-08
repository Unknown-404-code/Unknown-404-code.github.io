import * as THREE from 'three';
import gsap from 'gsap';
import { BOOK, computeReadingPose } from '../book/bookPose';
import type { BookMesh } from '../book/bookMesh';
import type { Quality } from '../config/quality';
import { stations } from '../config/stations';
import { timings } from '../config/timings';
import type { FlowEffect, FlowEvent, FlowState, ShelfFlow } from './shelfFlow';

export interface ShelfSceneOptions {
  camera: THREE.PerspectiveCamera;
  q: Quality;
  books: BookMesh[];
  flow: ShelfFlow;
  /** Black overlay for reduced motion. */
  fade: HTMLElement;
  /** Room level while a book is near: 0 as normal, 1 fully dimmed for reading. */
  setDim(amount: number): void;
  onLeave(): void;
  onState(state: FlowState): void;
}

export interface ShelfScene {
  dispatch(e: FlowEvent): void;
  reframe(): void;
  readingBook(): BookMesh | null;
}

interface Slot {
  position: THREE.Vector3;
  rotationY: number;
  scaleZ: number;
}

const PULL = { z: 0.07, tilt: 0.07 };
/** How far out of the shelf a book comes before it starts to travel. */
const TAKE_CLEARANCE = 0.2;
const TAKE_OVERLAP = 0.2;

export function createShelfScene(o: ShelfSceneOptions): ShelfScene {
  const { camera, q, flow, fade } = o;
  const bookById = new Map(o.books.map((b) => [b.project.id, b]));
  const slots = new Map<BookMesh, Slot>(
    o.books.map((b) => [
      b,
      { position: b.object3D.position.clone(), rotationY: b.object3D.rotation.y, scaleZ: b.object3D.scale.z },
    ]),
  );
  const dim = { amount: 0 };
  const applyDim = () => o.setDim(dim.amount);
  let timeline: gsap.core.Timeline | null = null;
  let reading: BookMesh | null = null;

  const dispatch = (e: FlowEvent) => {
    apply(flow.send(e));
    o.onState(flow.state);
  };

  /** In front of the camera, facing it. A closed book centres on its own middle. */
  const readingPosition = (out: THREE.Vector3) => {
    const s = stations.shelf;
    const { distance } = computeReadingPose(camera.aspect, camera.fov, BOOK.pageW, BOOK.pageH);
    return out.set(s.position.x - BOOK.pageW / 2, s.position.y, s.position.z - distance);
  };

  const slide = (book: BookMesh, z: number, tilt: number) => {
    const obj = book.object3D;
    const duration = q.reducedMotion ? 0 : timings.hoverSlide;
    gsap.to(obj.position, { z, duration, ease: 'power2.out', overwrite: true });
    gsap.to(obj.rotation, { x: tilt, duration, ease: 'power2.out', overwrite: true });
  };

  /** Fade through black, doing `change` while the screen is dark. */
  const throughFade = (change: () => void, onComplete: () => void) =>
    gsap
      .timeline({ onComplete })
      .to(fade, { opacity: 1, duration: timings.reducedFade })
      .call(change)
      .to(fade, { opacity: 0, duration: timings.reducedFade });

  const placeAtReading = (book: BookMesh) => {
    readingPosition(book.object3D.position);
    book.object3D.rotation.set(0, 0, 0);
    book.object3D.scale.z = 1;
  };

  const take = (book: BookMesh) => {
    reading = book;
    const obj = book.object3D;
    const slot = slots.get(book)!;
    gsap.killTweensOf(obj.position);
    gsap.killTweensOf(obj.rotation);
    const done = () => {
      timeline = null;
      dispatch({ type: 'takeDone' });
    };
    if (q.reducedMotion) {
      timeline = throughFade(() => {
        placeAtReading(book);
        dim.amount = 1;
        applyDim();
      }, done);
      return;
    }
    const end = readingPosition(new THREE.Vector3());
    const travelAt = timings.takePull - TAKE_OVERLAP;
    timeline = gsap
      .timeline({ onComplete: done })
      .to(obj.position, { z: slot.position.z + TAKE_CLEARANCE, duration: timings.takePull, ease: 'power2.out' }, 0)
      .to(obj.rotation, { x: 0, duration: timings.takePull, ease: 'power1.out' }, 0)
      .to(obj.position, { x: end.x, y: end.y, duration: timings.takeTravel, ease: 'power2.inOut' }, travelAt)
      .to(obj.position, { z: end.z, duration: timings.takeTravel, ease: 'power2.inOut' }, travelAt)
      .to(obj.rotation, { y: 0, duration: timings.takeTravel, ease: 'power2.inOut' }, travelAt)
      .to(obj.scale, { z: 1, duration: timings.takeTravel }, travelAt)
      .to(dim, { amount: 1, duration: timings.takeTravel, ease: 'sine.inOut', onUpdate: applyDim }, travelAt);
  };

  const close = (book: BookMesh) => {
    const obj = book.object3D;
    const slot = slots.get(book)!;
    const done = () => {
      timeline = null;
      reading = null;
      dispatch({ type: 'returnDone' });
    };
    const home = () => {
      obj.position.copy(slot.position);
      obj.rotation.set(0, slot.rotationY, 0);
      obj.scale.z = slot.scaleZ;
      dim.amount = 0;
      applyDim();
    };
    if (q.reducedMotion) {
      timeline = throughFade(home, done);
      return;
    }
    const d = timings.closeReturn;
    timeline = gsap
      .timeline({ onComplete: done })
      .to(obj.position, { x: slot.position.x, y: slot.position.y, duration: d * 0.8, ease: 'power2.inOut' }, 0)
      .to(obj.position, { z: slot.position.z + TAKE_CLEARANCE, duration: d * 0.8, ease: 'power2.inOut' }, 0)
      .to(obj.rotation, { y: slot.rotationY, duration: d * 0.8, ease: 'power2.inOut' }, 0)
      .to(obj.scale, { z: slot.scaleZ, duration: d * 0.8 }, 0)
      .to(obj.position, { z: slot.position.z, duration: d * 0.2, ease: 'power1.inOut' }, d * 0.8)
      .to(dim, { amount: 0, duration: d, ease: 'sine.inOut', onUpdate: applyDim }, 0);
  };

  function apply(effects: FlowEffect[]) {
    for (const fx of effects) {
      switch (fx.type) {
        case 'pull': {
          const book = bookById.get(fx.id)!;
          slide(book, slots.get(book)!.position.z + PULL.z, PULL.tilt);
          break;
        }
        case 'release': {
          const book = bookById.get(fx.id)!;
          slide(book, slots.get(book)!.position.z, 0);
          break;
        }
        case 'take':
          take(bookById.get(fx.id)!);
          break;
        case 'skipFlurry':
          timeline?.progress(1);
          break;
        case 'close':
          close(bookById.get(fx.id)!);
          break;
        case 'leave':
          o.onLeave();
          break;
      }
    }
  }

  return {
    dispatch,
    reframe() {
      if (flow.state === 'reading' && reading) placeAtReading(reading);
    },
    readingBook: () => reading,
  };
}
