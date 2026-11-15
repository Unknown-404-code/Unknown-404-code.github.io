/** Classic view: the same content as plain, semantic HTML. No three.js. */
import './styles/classic.css';
import { disks } from './config/about';
import { certificates } from './config/certificates';
import { contacts } from './config/contact';
import { projectPlainText, projects } from './config/projects';
import { site } from './config/site';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const a = (text: string, href?: string) => (href ? `<a href="${esc(href)}">${esc(text)}</a>` : esc(text));

const projectsHtml = projects
  .map((p) => {
    const text = projectPlainText(p);
    const items = text.items
      .map((item) =>
        'text' in item
          ? `<p>${esc(item.text)}</p>`
          : `<figure><img src="${esc(item.src)}" alt="${esc(item.alt)}" loading="lazy" />${item.caption ? `<figcaption>${esc(item.caption)}</figcaption>` : ''}</figure>`,
      )
      .join('');
    const links = text.links.length
      ? `<ul>${text.links.map((l) => `<li>${a(l.label, l.url)}</li>`).join('')}</ul>`
      : '';
    return `<article><h3>${esc(text.title)}</h3><p>${esc(text.summary)}</p>${items}${links}</article>`;
  })
  .join('');

const contactHtml = `<ul>${contacts.map((c) => `<li>${esc(c.label)}: ${a(c.value, c.url)}</li>`).join('')}</ul>`;

// The game's disk has nothing to read.
const aboutHtml = disks
  .filter((d) => !d.game)
  .map((d) => `<article><h3>${esc(d.file)}</h3><pre>${esc(d.text)}</pre></article>`)
  .join('');

const certificatesHtml = `<ul>${certificates.map((c) => `<li>${a(c.title, c.url)}, ${esc(c.issuer)}, ${esc(c.date)}</li>`).join('')}</ul>`;

document.title =`${site.name} — classic view`;
document.querySelector('#app')!.innerHTML = `
  <header>
    <h1>${esc(site.name)}</h1>
    <p class="tagline">${esc(site.tagline)}</p>
    <p class="switch"><a href="/">Open the 3D room</a></p>
  </header>
  <main>
    ${site.menu
      .filter((m) => m.id !== 'radio') // the radio is a thing in the room, with nothing to read
      .map(
        (m) => `<section id="${m.id}" aria-labelledby="h-${m.id}">
          <h2 id="h-${m.id}">${esc(m.label)}</h2>
          ${m.id === 'projects' ? projectsHtml : m.id === 'certifications' ? certificatesHtml : m.id === 'contact' ? contactHtml : aboutHtml}
        </section>`,
      )
      .join('')}
  </main>
  <footer>
    <h2>Credits</h2>
    <ul>
      ${site.credits
        .map((c) => `<li>${a(c.title, c.sourceUrl)} by ${a(c.author, c.authorUrl)}, ${a(c.license, c.licenseUrl)}</li>`)
        .join('')}
    </ul>
  </footer>`;
