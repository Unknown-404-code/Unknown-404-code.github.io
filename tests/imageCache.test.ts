import { describe, expect, it } from 'vitest';
import { createImageCache } from '../src/book/imageCache';

const flush = () => new Promise((r) => setTimeout(r));
const fakeImage = { naturalWidth: 800, naturalHeight: 400 } as HTMLImageElement;

function deferredLoader() {
  const calls: { src: string; resolve(i: HTMLImageElement): void; reject(e: Error): void }[] = [];
  const load = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => calls.push({ src, resolve, reject }));
  return { calls, load };
}

describe('imageCache', () => {
  it('reports loading, then the image, and calls back once', async () => {
    const { calls, load } = deferredLoader();
    const cache = createImageCache(load);
    let ready = 0;
    cache.want('a', () => ready++);
    expect(cache.get('a')).toBe('loading');
    calls[0].resolve(fakeImage);
    await flush();
    expect(cache.get('a')).toBe(fakeImage);
    expect(ready).toBe(1);
  });
  it('reports failed and calls back when loading rejects', async () => {
    const { calls, load } = deferredLoader();
    const cache = createImageCache(load);
    let ready = 0;
    cache.want('a', () => ready++);
    calls[0].reject(new Error('nope'));
    await flush();
    expect(cache.get('a')).toBe('failed');
    expect(ready).toBe(1);
  });
  it('never runs a cancelled callback, even if the image arrives later', async () => {
    const { calls, load } = deferredLoader();
    const cache = createImageCache(load);
    let ready = 0;
    const cancel = cache.want('a', () => ready++);
    cancel();
    calls[0].resolve(fakeImage);
    await flush();
    expect(ready).toBe(0);
    expect(cache.get('a')).toBe(fakeImage);
  });
  it('loads one source once, however many ask', async () => {
    const { calls, load } = deferredLoader();
    const cache = createImageCache(load);
    let ready = 0;
    cache.want('a', () => ready++);
    cache.want('a', () => ready++);
    expect(calls).toHaveLength(1);
    calls[0].resolve(fakeImage);
    await flush();
    expect(ready).toBe(2);
  });
  it('calls back at once for an image it already has', async () => {
    const { calls, load } = deferredLoader();
    const cache = createImageCache(load);
    cache.want('a', () => {});
    calls[0].resolve(fakeImage);
    await flush();
    let ready = 0;
    cache.want('a', () => ready++);
    await flush();
    expect(ready).toBe(1);
    expect(calls).toHaveLength(1);
  });
  it('gives an aspect for a loaded image and a default before that', async () => {
    const { calls, load } = deferredLoader();
    const cache = createImageCache(load);
    cache.want('a', () => {});
    expect(cache.aspect('a')).toBeCloseTo(1.6);
    calls[0].resolve(fakeImage);
    await flush();
    expect(cache.aspect('a')).toBeCloseTo(2);
  });
});
