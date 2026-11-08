import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { attachShelfInput, shouldClickSkip, shouldHandleKey } from '../src/shelf/shelfInput';

describe('shouldHandleKey', () => {
  it('leaves Esc and arrows to the credits dialog while it is open', () => {
    expect(shouldHandleKey('Escape', true)).toBe(false);
    expect(shouldHandleKey('ArrowRight', true)).toBe(false);
    expect(shouldHandleKey('Enter', true)).toBe(false);
  });
  it('handles shelf keys otherwise', () => {
    for (const k of ['Escape', 'ArrowLeft', 'ArrowRight', 'Enter']) expect(shouldHandleKey(k, false)).toBe(true);
  });
  it('ignores unrelated keys', () => {
    expect(shouldHandleKey('a', false)).toBe(false);
  });
  it('leaves Enter to a focused button or link', () => {
    expect(shouldHandleKey('Enter', false, 'BUTTON')).toBe(false);
    expect(shouldHandleKey('Enter', false, 'A')).toBe(false);
  });
  it('still takes Enter while the hidden terminal input has focus', () => {
    expect(shouldHandleKey('Enter', false, 'INPUT')).toBe(true);
  });
  it('still takes Esc from a focused button', () => {
    expect(shouldHandleKey('Escape', false, 'BUTTON')).toBe(true);
  });
});

describe('shouldClickSkip', () => {
  it('skips only once the flurry has started', () => {
    expect(shouldClickSkip('taking', false)).toBe(false);
    expect(shouldClickSkip('taking', true)).toBe(true);
    expect(shouldClickSkip('reading', true)).toBe(false);
  });
});

describe('page drag pointers', () => {
  const listeners = new Map<string, (e: unknown) => void>();
  const canvas = {
    style: {} as Record<string, string>,
    addEventListener: (type: string, fn: (e: unknown) => void) => listeners.set(type, fn),
    removeEventListener: () => {},
    setPointerCapture: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
  };
  const fire = (type: string, x: number, pointerId = 1) =>
    listeners.get(type)!({ clientX: x, clientY: 50, pointerId, pointerType: 'touch' });

  function setup() {
    const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 20);
    camera.position.set(0, 0, 1);
    camera.updateMatrixWorld();
    const object3D = new THREE.Object3D();
    object3D.updateMatrixWorld();
    const reader = {
      busy: false,
      singlePage: false,
      flurrying: false,
      dragStart: vi.fn(() => true),
      dragMove: vi.fn(),
      dragEnd: vi.fn(),
      clickAt: vi.fn(() => true),
      linkAt: vi.fn(() => null),
      turn: vi.fn(),
    };
    attachShelfInput({
      canvas: canvas as unknown as HTMLCanvasElement,
      camera,
      books: [],
      flow: { state: 'reading', activeId: 'a', send: () => [] },
      scene: { dispatch: vi.fn(), reframe: vi.fn(), readingBook: () => ({ object3D, height: 0.26 }) } as never,
      reader: reader as never,
      active: () => true,
    });
    return reader;
  }

  beforeEach(() => {
    listeners.clear();
    vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn(), open: vi.fn() });
    vi.stubGlobal('document', { querySelector: () => null });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('ends a drag the system cancels', () => {
    const reader = setup();
    fire('pointerdown', 90);
    fire('pointermove', 70);
    expect(reader.dragStart).toHaveBeenCalled();
    fire('pointercancel', 70);
    expect(reader.dragEnd).toHaveBeenCalledTimes(1);
  });
  it('ends a drag that loses its pointer capture', () => {
    const reader = setup();
    fire('pointerdown', 90);
    fire('pointermove', 70);
    fire('lostpointercapture', 70);
    expect(reader.dragEnd).toHaveBeenCalledTimes(1);
  });
  it('ends a drag only once when capture is lost after release', () => {
    const reader = setup();
    fire('pointerdown', 90);
    fire('pointermove', 70);
    fire('pointerup', 70);
    fire('lostpointercapture', 70);
    expect(reader.dragEnd).toHaveBeenCalledTimes(1);
  });
  it('ignores a second finger during a drag', () => {
    const reader = setup();
    fire('pointerdown', 90, 1);
    fire('pointermove', 70, 1);
    reader.dragMove.mockClear();
    fire('pointermove', 20, 2);
    fire('pointerup', 20, 2);
    expect(reader.dragMove).not.toHaveBeenCalled();
    expect(reader.dragEnd).not.toHaveBeenCalled();
  });
});
