import * as THREE from 'three';
import gsap from 'gsap';
import { BOOK, computeReadingPose } from '../book/bookPose';
import type { BookMesh } from '../book/bookMesh';
import type { BookReader } from '../book/bookReader';
import type { Quality } from '../config/quality';
import { stations } from '../config/stations';
import { timings } from '../config/timings';
import type { FlowEffect, FlowEvent, FlowState, ShelfFlow } from './shelfFlow';

export interface ShelfSceneOptions {
  camera: THREE.PerspectiveCamera;
  q: Quality;
  books: BookMesh[];
  flow: ShelfFlow;
  reader: BookReader;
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
/** The cover lifts during the last part of the travel. */
const COVER_SHARE = 0.5;

export function createShelfScene(o: ShelfSceneOptions): ShelfScene {
  const { camera, q, flow, fade, reader } = o;
  const bookById = new Map(o.books.map((b) => [b.project.id, b]));
  const slots = new Map<BookMesh, Slot>(
    o.books.map((b) => [
      b,
      { position: b.object3D.position.clone(), rotationY: b.object3D.rotation.y, scaleZ: b.object3D.scale.z },
    ]),
  );
  const dim = { amount: 0 };
  const applyDim = () => {
    o.setDim(dim.amount);
    reader.setReadingMix(dim.amount);
  };
  let timeline: gsap.core.Timeline | null = null;
  let reading: BookMesh | null = null;

  const dispatch = (e: FlowEvent) => {
    apply(flow.send(e));
    o.onState(flow.state);
  };

  const pose = () => computeReadingPose(camera.aspect, camera.fov, BOOK.pageW, BOOK.pageH);

  /** Spine in the middle of the view, or on narrow screens, the page being read. */
  const readingX = (side: 'left' | 'right', single: boolean) =>
    stations.shelf.position.x + (single ? (side === 'left' ? BOOK.pageW / 2 : -BOOK.pageW / 2) : 0);

  /** In front of the camera, facing it. */
  const readingPosition = (out: THREE.Vector3) => {
    const { distance, singlePage } = pose();
    const s = stations.shelf;
    return out.set(readingX(reader.side, singlePage), s.position.y, s.position.z - distance);
  };

  reader.onSide((side, duration) => {
    if (reading) gsap.to(reading.object3D.position, { x: readingX(side, reader.singlePage), duration, ease: 'sine.inOut', overwrite: true });
  });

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
    gsap.killTweensOf(book.object3D.position); // a slide to the other page must not undo this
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
    reader.open(book.project, book);
    reader.setSinglePage(pose().singlePage);
    const done = () => {
      timeline = null;
      placeAtReading(book); // the window may have changed size on the way
      dispatch({ type: 'takeDone' });
    };
    if (q.reducedMotion) {
      timeline = throughFade(() => {
        placeAtReading(book);
        book.setCoverOpen(1);
        reader.jumpToFirstSpread();
        dim.amount = 1;
        applyDim();
      }, done);
      return;
    }
    const end = readingPosition(new THREE.Vector3());
    const travelAt = timings.takePull - TAKE_OVERLAP;
    const cover = { a: 0 };
    timeline = gsap
      .timeline({
        onComplete() {
          void reader.flurry(timings.takeFlurry).then(done);
        },
      })
      .to(obj.position, { z: slot.position.z + TAKE_CLEARANCE, duration: timings.takePull, ease: 'power2.out' }, 0)
      .to(obj.rotation, { x: 0, duration: timings.takePull, ease: 'power1.out' }, 0)
      .to(obj.position, { x: end.x, y: end.y, duration: timings.takeTravel, ease: 'power2.inOut' }, travelAt)
      .to(obj.position, { z: end.z, duration: timings.takeTravel, ease: 'power2.inOut' }, travelAt)
      .to(obj.rotation, { y: 0, duration: timings.takeTravel, ease: 'power2.inOut' }, travelAt)
      .to(obj.scale, { z: 1, duration: timings.takeTravel }, travelAt)
      .to(dim, { amount: 1, duration: timings.takeTravel, ease: 'sine.inOut', onUpdate: applyDim }, travelAt)
      .to(
        cover,
        { a: 1, duration: timings.takeTravel * COVER_SHARE, ease: 'sine.inOut', onUpdate: () => book.setCoverOpen(cover.a) },
        travelAt + timings.takeTravel * (1 - COVER_SHARE),
      );
  };

  const close = (book: BookMesh) => {
    const obj = book.object3D;
    const slot = slots.get(book)!;
    const done = () => {
      timeline = null;
      reading = null;
      reader.close();
      dispatch({ type: 'returnDone' });
    };
    const home = () => {
      obj.position.copy(slot.position);
      obj.rotation.set(0, slot.rotationY, 0);
      obj.scale.z = slot.scaleZ;
      void reader.riffleShut(0);
      book.setCoverOpen(0);
      dim.amount = 0;
      applyDim();
    };
    if (q.reducedMotion) {
      timeline = throughFade(home, done);
      return;
    }
    const d = timings.closeReturn;
    const riffle = d * 0.32;
    const flightAt = d * 0.3;
    const flight = d * 0.52;
    const cover = { a: 1 };
    void reader.riffleShut(riffle);
    timeline = gsap
      .timeline({ onComplete: done })
      .to(cover, { a: 0, duration: d * 0.22, ease: 'sine.inOut', onUpdate: () => book.setCoverOpen(cover.a) }, riffle)
      .to(obj.position, { x: slot.position.x, y: slot.position.y, duration: flight, ease: 'power2.inOut' }, flightAt)
      .to(obj.position, { z: slot.position.z + TAKE_CLEARANCE, duration: flight, ease: 'power2.inOut' }, flightAt)
      .to(obj.rotation, { y: slot.rotationY, duration: flight, ease: 'power2.inOut' }, flightAt)
      .to(obj.scale, { z: slot.scaleZ, duration: flight }, flightAt)
      .to(obj.position, { z: slot.position.z, duration: d - flightAt - flight, ease: 'power1.inOut' }, flightAt + flight)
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
          reader.finishFlurry();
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
      if (!reading || (flow.state !== 'reading' && flow.state !== 'taking')) return;
      reader.setSinglePage(pose().singlePage);
      if (flow.state === 'reading') {
        placeAtReading(reading);
        reader.refresh();
      }
    },
    readingBook: () => reading,
  };
}
