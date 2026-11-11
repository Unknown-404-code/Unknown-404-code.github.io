import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import gsap from 'gsap';
import { createDirector, type DirectorOptions } from '../src/camera/director';
import { detectQuality } from '../src/config/quality';
import { registerStation } from '../src/config/stations';

const screen = { center: { x: 0, y: 1.1, z: -1.45 }, normal: { x: 0, y: 0, z: 1 }, width: 0.27, height: 0.22 };

function make(reducedMotion = false) {
  const camera = new THREE.PerspectiveCamera(40, 16 / 10, 0.05, 20);
  const q = detectQuality({ dpr: 1, coarsePointer: false, minSide: 900, reducedMotion });
  const calls = { boot: 0, finish: 0, ready: 0, returned: 0, light: [] as number[], power: [] as number[] };
  const o: DirectorOptions = {
    camera,
    q,
    screen,
    setLight: (l) => calls.light.push(l),
    setScreenPower: (p) => calls.power.push(p),
    setBloom: vi.fn(),
    bloomBase: 0.6,
    bootTerminal: () => calls.boot++,
    finishTerminal: () => calls.finish++,
    onTerminalReady: () => calls.ready++,
    onTerminalReturn: () => calls.returned++,
    fade: { style: {} } as unknown as HTMLElement,
  };
  return { director: createDirector(o), camera, calls };
}

/** Advances GSAP's global clock deterministically (updateRoot does not move ticker.time). */
let clock = gsap.ticker.time;
function advance(seconds: number) {
  const step = 1 / 60;
  for (let t = 0; t < seconds; t += step) {
    clock += step;
    gsap.updateRoot(clock);
  }
}

const SHELF = { id: 'shelf', position: { x: 1.3, y: 1.33, z: -0.87 }, lookAt: { x: 1.3, y: 1.33, z: -1.69 } };

describe('director', () => {
  gsap.ticker.lagSmoothing(0);
  registerStation(SHELF);

  it('flies to the shelf and ignores another goTo while moving', () => {
    const { director, camera } = make();
    director.skip();
    void director.goTo('shelf', { duration: 2.8 });
    void director.goTo('terminal');
    expect(director.state).toBe('moving');
    advance(3);
    expect(director.state).toBe('shelf');
    expect(camera.position.x).toBeCloseTo(1.3);
    expect(camera.position.z).toBeCloseTo(-0.87);
  });

  it('takes the requested duration', () => {
    const { director } = make();
    director.skip();
    void director.goTo('shelf', { duration: 2.8 });
    advance(1);
    expect(director.state).toBe('moving');
    advance(2);
    expect(director.state).toBe('shelf');
  });

  it('swings off the straight line on the way', () => {
    const { director, camera } = make();
    director.skip();
    const start = camera.position.clone();
    void director.goTo('shelf', { duration: 2 });
    advance(1);
    const end = new THREE.Vector3(SHELF.position.x, SHELF.position.y, SHELF.position.z);
    const line = new THREE.Line3(start, end).closestPointToPoint(camera.position, true, new THREE.Vector3());
    expect(line.distanceTo(camera.position)).toBeGreaterThan(0.01);
  });

  it('returning to the terminal calls onTerminalReturn once', () => {
    const { director, calls } = make();
    director.skip();
    void director.goTo('shelf', { duration: 1 });
    advance(1.2);
    expect(calls.returned).toBe(0);
    void director.goTo('terminal', { duration: 1 });
    advance(1.2);
    expect(director.state).toBe('terminal');
    expect(calls.returned).toBe(1);
  });

  it('parallax works around the shelf station', () => {
    const { director, camera } = make();
    director.skip();
    void director.goTo('shelf', { duration: 0.5 });
    advance(0.7);
    director.setPointer(1, 0);
    for (let i = 0; i < 120; i++) director.update(1 / 30);
    expect(camera.position.x - SHELF.position.x).toBeGreaterThan(0.005);
    expect(camera.position.x - SHELF.position.x).toBeLessThanOrEqual(0.015);
    expect(camera.position.z).toBeCloseTo(SHELF.position.z);
  });

  it('stands at the wall for both certificate stations, and sways sideways along it', () => {
    const { director, camera } = make();
    registerStation({ id: 'wall', position: { x: -0.5, y: 1.5, z: -0.9 }, lookAt: { x: -2, y: 1.5, z: -0.9 } });
    registerStation({ id: 'certificate', position: { x: -1.3, y: 1.6, z: -0.5 }, lookAt: { x: -2, y: 1.6, z: -0.5 } });
    director.skip();
    void director.goTo('wall', { duration: 0.5 });
    advance(0.7);
    expect(director.state).toBe('wall');
    void director.goTo('certificate', { duration: 0.5 });
    advance(0.7);
    expect(director.state).toBe('wall');
    director.setPointer(1, 0);
    for (let i = 0; i < 120; i++) director.update(1 / 30);
    // Looking along -x, the viewer's right is -z.
    expect(camera.position.z + 0.5).toBeLessThan(-0.005);
    expect(camera.position.x).toBeCloseTo(-1.3);
  });

  it('reframe re-places the camera at the shelf station', () => {
    const { director, camera } = make();
    director.skip();
    void director.goTo('shelf', { duration: 0.5 });
    advance(0.7);
    registerStation({ ...SHELF, position: { ...SHELF.position, z: 1.1 } });
    director.reframe();
    expect(camera.position.z).toBeCloseTo(1.1);
    registerStation(SHELF);
  });

  it('a resize during a flight lands on the new pose', () => {
    const { director, camera } = make();
    director.skip();
    void director.goTo('shelf', { duration: 1 });
    advance(0.5);
    registerStation({ ...SHELF, position: { ...SHELF.position, z: 1.1 } });
    director.reframe();
    advance(0.7);
    expect(director.state).toBe('shelf');
    expect(camera.position.z).toBeCloseTo(1.1);
    registerStation(SHELF);
  });

  it('a resize during a reduced-motion flight lands on the new pose', () => {
    const { director, camera } = make(true);
    director.skip();
    void director.goTo('shelf');
    advance(0.1);
    registerStation({ ...SHELF, position: { ...SHELF.position, z: 1.1 } });
    advance(0.6);
    expect(camera.position.z).toBeCloseTo(1.1);
    registerStation(SHELF);
  });

  it('flying home after a rotation frames the terminal for the new shape', () => {
    const { director, camera } = make();
    director.skip();
    void director.goTo('shelf', { duration: 0.5 });
    advance(0.7);
    void director.goTo('terminal', { duration: 1 });
    advance(0.5);
    camera.aspect = 0.46;
    camera.updateProjectionMatrix();
    advance(0.7);
    expect(camera.position.z).toBeGreaterThan(-0.7); // portrait needs far more distance
  });

  it('reduced motion moves through the fade, never along a path', () => {
    const { director, camera } = make(true);
    director.skip();
    const z = camera.position.z;
    void director.goTo('shelf', { duration: 2.8 });
    advance(0.15);
    expect(camera.position.z).toBeCloseTo(z);
    advance(0.5);
    expect(director.state).toBe('shelf');
    expect(camera.position.z).toBeCloseTo(SHELF.position.z);
  });

  it('full intro starts at the doorway in the dark and ends at the terminal', () => {
    const { director, camera, calls } = make();
    director.playIntro();
    expect(director.state).toBe('intro');
    expect(camera.position.z).toBeCloseTo(1.8);
    expect(calls.light.at(-1)).toBe(0);
    advance(3.5);
    expect(director.state).toBe('intro'); // still holding in the doorway
    advance(4);
    expect(director.state).toBe('terminal');
    expect(camera.position.z).toBeLessThan(-0.5);
    expect(calls.boot).toBe(1);
    expect(calls.ready).toBe(1);
    expect(calls.light.at(-1)).toBe(1);
  });

  it('flickers: the light goes back down at least twice before it settles', () => {
    const { director, calls } = make();
    director.playIntro();
    advance(3);
    let drops = 0;
    for (let i = 1; i < calls.light.length; i++) if (calls.light[i] < calls.light[i - 1] - 0.3) drops++;
    expect(drops).toBeGreaterThanOrEqual(2);
  });

  it('every load plays the full intro (no shortened version)', () => {
    const { director } = make();
    director.playIntro();
    advance(2.2);
    expect(director.state).toBe('intro');
  });

  it('reduced motion never flickers and reaches the terminal', () => {
    const { director, calls } = make(true);
    director.playIntro();
    advance(2.5);
    expect(director.state).toBe('terminal');
    for (let i = 1; i < calls.light.length; i++) expect(calls.light[i]).toBeGreaterThanOrEqual(calls.light[i - 1] - 1e-9);
  });

  it('skip jumps straight to the terminal and is idempotent', () => {
    const { director, camera, calls } = make();
    director.playIntro();
    advance(0.5);
    director.skip();
    expect(director.state).toBe('terminal');
    expect(camera.position.z).toBeLessThan(-0.5);
    director.skip();
    advance(8);
    expect(calls.boot).toBe(1);
    expect(calls.ready).toBe(1);
    expect(calls.finish).toBeGreaterThanOrEqual(1);
  });

  it('reframe keeps the camera on the terminal after a resize', () => {
    const { director, camera } = make();
    director.playIntro();
    advance(7.5);
    const before = camera.position.z;
    camera.aspect = 0.46;
    camera.updateProjectionMatrix();
    director.reframe();
    expect(camera.position.z).toBeGreaterThan(before); // portrait needs more distance
    expect(director.state).toBe('terminal');
  });
});
