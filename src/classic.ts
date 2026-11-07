/** Classic view: the same content as plain, semantic HTML. No three.js. */
import './styles/classic.css';
import { site } from './config/site';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const a = (text: string, href?: string) => (href ? `<a href="${esc(href)}">${esc(text)}</a>` : esc(text));

document.title = `${site.name} — classic view`;
document.querySelector('#app')!.innerHTML = `
  <header>
    <h1>${esc(site.name)}</h1>
    <p class="tagline">${esc(site.tagline)}</p>
    <p class="switch"><a href="/">Open the 3D room</a></p>
  </header>
  <main>
    ${site.menu
      .map(
        (m) => `<section id="${m.id}" aria-labelledby="h-${m.id}">
          <h2 id="h-${m.id}">${esc(m.label)}</h2>
          <p>${esc(m.comingSoon)}</p>
          ${
            m.id === 'contact' && site.contactLinks.length
              ? `<ul>${site.contactLinks.map((l) => `<li>${a(l.label, l.url)}</li>`).join('')}</ul>`
              : ''
          }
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
