import * as THREE from 'three';

export interface LoaderOverlay {
  manager: THREE.LoadingManager;
  progress(p: number): void;
  done(): Promise<void>;
}

/** A thin warm filament that fills with progress, plus a dim percentage. */
export function createLoader(root: HTMLElement): LoaderOverlay {
  root.innerHTML = `
    <div class="loader__filament"><div class="loader__glow"></div></div>
    <p class="loader__pct" aria-label="Loading">0%</p>`;
  const glow = root.querySelector<HTMLElement>('.loader__glow')!;
  const pct = root.querySelector<HTMLElement>('.loader__pct')!;
  let shown = 0;

  const progress = (p: number) => {
    const v = Math.max(shown, Math.min(1, p));
    shown = v;
    glow.style.transform = `scaleX(${v})`;
    pct.textContent = `${Math.round(v * 100)}%`;
  };

  const manager = new THREE.LoadingManager();
  manager.onProgress = (_url, loaded, total) => progress((loaded / total) * 0.9);

  return {
    manager,
    progress,
    done() {
      progress(1);
      root.classList.add('is-done');
      return new Promise((resolve) => {
        setTimeout(() => {
          root.hidden = true;
          resolve();
        }, 350);
      });
    },
  };
}
