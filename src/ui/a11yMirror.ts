import type { SiteContent } from '../config/site';
import type { TermLine } from '../screen/terminal';
import type { Disk } from '../config/about';
import type { Certificate } from '../config/certificates';
import type { ContactEntry } from '../config/contact';
import { projectPlainText, type Project } from '../config/projects';

export interface A11yMirror {
  /** Feed committed terminal lines (Terminal's onLine). */
  line(l: TermLine): void;
}

/**
 * Visually hidden, semantic copy of the terminal for screen readers and crawlers: the name,
 * tagline, a real nav of buttons, and a polite live log of new output.
 */
export function createA11yMirror(
  root: HTMLElement,
  site: SiteContent,
  projects: Project[],
  certificates: Certificate[],
  contacts: ContactEntry[],
  disks: Disk[],
  run: (id: string) => void,
): A11yMirror {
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

  // The books' contents, readable and linkable without the 3D view.
  const shelf = document.createElement('section');
  shelf.setAttribute('aria-label', 'Projects');
  for (const project of projects) {
    const text = projectPlainText(project);
    const heading = document.createElement('h2');
    heading.textContent = text.title;
    const summary = document.createElement('p');
    summary.textContent = text.summary;
    shelf.append(heading, summary);
    for (const item of text.items) {
      const p = document.createElement('p');
      p.textContent = 'text' in item ? item.text : `Image: ${item.alt}`;
      shelf.appendChild(p);
    }
    for (const link of text.links) {
      const p = document.createElement('p');
      const a = document.createElement('a');
      a.href = link.url;
      a.textContent = `${text.title}: ${link.label}`;
      p.appendChild(a);
      shelf.appendChild(p);
    }
  }

  // The same for the frames on the wall.
  const wall = document.createElement('section');
  wall.setAttribute('aria-label', 'Certifications');
  for (const c of certificates) {
    const p = document.createElement('p');
    const title: HTMLElement = c.url ? Object.assign(document.createElement('a'), { href: c.url }) : document.createElement('span');
    title.textContent = c.title;
    p.append(title, `, ${c.issuer}, ${c.date}`);
    wall.appendChild(p);
  }

  // And for the card by the phone.
  const card = document.createElement('section');
  card.setAttribute('aria-label', 'Contact');
  for (const c of contacts) {
    const p = document.createElement('p');
    p.append(`${c.label}: `, Object.assign(document.createElement('a'), { href: c.url, textContent: c.value }));
    card.appendChild(p);
  }

  // And for the floppy disks. The game's disk holds a game, not words.
  const about = document.createElement('section');
  about.setAttribute('aria-label', 'About');
  for (const d of disks) {
    const heading = document.createElement('h2');
    heading.textContent = d.file;
    about.appendChild(heading);
    for (const text of d.game ? ['A small game: fly the drive head down a damaged disk to win back a lost message.'] : d.text.split('\n').filter((l) => l.trim())) {
      const p = document.createElement('p');
      p.textContent = text;
      about.appendChild(p);
    }
  }

  root.append(h1, tagline, nav, shelf, wall, about, card, log);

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
