import * as THREE from 'three';

export type Tick = (dt: number, t: number) => void;

export interface Loop {
  add(fn: Tick): () => void;
  setRender(fn: () => void): void;
  pause(): void;
  resume(): void;
}

/** One animation loop for the whole app. Pauses while the tab is hidden. */
export function createLoop(renderer: THREE.WebGLRenderer): Loop {
  const timer = new THREE.Timer();
  timer.connect(document);
  const ticks = new Set<Tick>();
  let render: () => void = () => {};
  let paused = false;
  let running = false;

  const frame = () => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.1);
    const t = timer.getElapsed();
    for (const fn of ticks) fn(dt, t);
    render();
  };

  const start = () => {
    if (running || paused || document.hidden) return;
    running = true;
    renderer.setAnimationLoop(frame);
  };
  const stop = () => {
    running = false;
    renderer.setAnimationLoop(null);
  };

  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  start();

  return {
    add(fn) {
      ticks.add(fn);
      return () => ticks.delete(fn);
    },
    setRender(fn) {
      render = fn;
    },
    pause() {
      paused = true;
      stop();
    },
    resume() {
      paused = false;
      start();
    },
  };
}
