import { site } from '../config/site';

export type FallbackReason = 'webgl' | 'load' | 'context';

const COPY: Record<FallbackReason, { line: string; detail: string; link: boolean }> = {
  webgl: { line: 'Tube failed to warm up.', detail: 'This browser could not start WebGL 2.', link: true },
  load: { line: 'Tube failed to warm up.', detail: 'The room could not be loaded.', link: true },
  context: { line: 'Signal lost. Reconnecting…', detail: 'The graphics card reset. This usually recovers on its own.', link: true },
};

export function showFallback(reason: FallbackReason, root: HTMLElement): void {
  const c = COPY[reason];
  root.innerHTML = `
    <p class="fallback__line">${c.line}</p>
    <p class="fallback__detail">${c.detail}</p>
    ${c.link ? `<p><a class="fallback__link" href="${site.classicUrl}">Open the classic view</a></p>` : ''}`;
  root.hidden = false;
  root.dataset.reason = reason;
}

export function hideFallback(root: HTMLElement): void {
  root.hidden = true;
}
