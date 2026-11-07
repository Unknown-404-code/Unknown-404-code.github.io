import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import gsap from 'gsap';
import { createDirector, type DirectorOptions } from '../src/camera/director';
import { detectQuality } from '../src/config/quality';

const screen = { center: { x: 0, y: 1.1, z: -1.45 }, normal: { x: 0, y: 0, z: 1 }, width: 0.27, height: 0.22 };

function make(reducedMotion = false) {
  const camera = new THREE.PerspectiveCamera(40, 16 / 10, 0.05, 20);
  const q = detectQuality({ dpr: 1, coarsePointer: false, minSide: 900, reducedMotion });
  const calls = { boot: 0, finish: 0, ready: 0, light: [] as number[], power: [] as number[] };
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

describe('director', () => {
  gsap.ticker.lagSmoothing(0);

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
