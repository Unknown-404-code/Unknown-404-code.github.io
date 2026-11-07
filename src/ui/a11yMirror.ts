import type { SiteContent } from '../config/site';
import type { TermLine } from '../screen/terminal';

export interface A11yMirror {
  /** Feed committed terminal lines (Terminal's onLine). */
  line(l: TermLine): void;
}

/**
 * Visually hidden, semantic copy of the terminal for screen readers and crawlers: the name,
 * tagline, a real nav of buttons, and a polite live log of new output.
 */
export function createA11yMirror(root: HTMLElement, site: SiteContent, run: (id: string) => void): A11yMirror {
  root.innerHTML = '';
  const h1 = document.createElement('h1');
  h1.textContent = site.name;
  const tagline = document.createElement('p');
  tagline.textContent = site.tagline;

  const nav = document.createElement('nav');
  nav.setAttribute('aria-label', 'Terminal menu');
  const list = document.createElement('ul');
  for (const m of site.menu) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = m.label;
    b.addEventListener('click', () => run(m.id));
    li.appendChild(b);
    list.appendChild(li);
  }
  nav.appendChild(list);

  const log = document.createElement('div');
  log.setAttribute('role', 'log');
  log.setAttribute('aria-live', 'polite');
  log.setAttribute('aria-label', 'Terminal output');

  root.append(h1, tagline, nav, log);

  let booted = false;
  return {
    line(l) {
      // Boot noise and the block-art logo are decoration; announce from the tagline on.
      if (!booted) {
        if (l.text === site.tagline) booted = true;
        return;
      }
      if (!l.text.trim() || l.kind === 'logo') return;
      const p = document.createElement('p');
      p.textContent = l.text;
      log.appendChild(p);
      while (log.childElementCount > 20) log.firstElementChild?.remove();
    },
  };
}
