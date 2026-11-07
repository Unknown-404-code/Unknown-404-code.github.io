import type { Credit } from '../config/site';

export interface CreditsDialog {
  open(): void;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const link = (text: string, href?: string) =>
  href ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>` : esc(text);

/** Accessible <dialog> listing who made the things in the room. */
export function createCredits(dialog: HTMLDialogElement, credits: Credit[], onClose?: () => void): CreditsDialog {
  dialog.innerHTML = `
    <h2 id="credits-title" class="credits__title">Credits</h2>
    <p class="credits__intro">Who made the things in this room.</p>
    <ul class="credits__list">
      ${credits
        .map(
          (c) => `<li>
            <span class="credits__work">${link(c.title, c.sourceUrl)}</span>
            <span class="credits__by">by ${link(c.author, c.authorUrl)}</span>
            <span class="credits__license">${link(c.license, c.licenseUrl)}</span>
          </li>`,
        )
        .join('')}
    </ul>
    <form method="dialog"><button class="credits__close" type="submit">Close</button></form>`;

  dialog.addEventListener('close', () => onClose?.());
  // Click on the backdrop closes it too.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });

  return {
    open() {
      if (!dialog.open) dialog.showModal();
    },
  };
}
