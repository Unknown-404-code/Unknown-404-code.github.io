/** Screenshots, fetched only when a book asks for them. No DOM of its own: the loader is passed in. */

const DEFAULT_ASPECT = 1.6;

export interface ImageSource {
  get(src: string): HTMLImageElement | 'loading' | 'failed';
  /** Width over height, or a sensible guess until the file has arrived. */
  aspect(src: string): number;
}

export interface ImageCache extends ImageSource {
  /** Calls back when `src` settles. The returned function cancels that callback. */
  want(src: string, onReady: () => void): () => void;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    img.src = src;
  });
}

export function createImageCache(load: (src: string) => Promise<HTMLImageElement>): ImageCache {
  const done = new Map<string, HTMLImageElement | 'failed'>();
  const waiting = new Map<string, Set<() => void>>();

  const start = (src: string) => {
    const settle = (result: HTMLImageElement | 'failed') => {
      done.set(src, result);
      const listeners = waiting.get(src);
      waiting.delete(src);
      listeners?.forEach((cb) => cb());
    };
    load(src).then(settle, () => settle('failed'));
  };

  return {
    get: (src) => done.get(src) ?? 'loading',
    aspect(src) {
      const img = done.get(src);
      return img && img !== 'failed' && img.naturalHeight ? img.naturalWidth / img.naturalHeight : DEFAULT_ASPECT;
    },
    want(src, onReady) {
      if (done.has(src)) {
        let cancelled = false;
        queueMicrotask(() => {
          if (!cancelled) onReady();
        });
        return () => (cancelled = true);
      }
      if (!waiting.has(src)) {
        waiting.set(src, new Set());
        start(src);
      }
      const listeners = waiting.get(src)!;
      listeners.add(onReady);
      return () => listeners.delete(onReady);
    },
  };
}
