/**
 * The dev mode forms: one modal panel each for a certificate, a project, a contact line and a floppy disk. Development only.
 * Everything typed is put on the page as text or a field value, never as HTML. Images wait in the
 * browser until Save, then go up just before the entry itself; the dev server checks all of it again.
 */
import type { Disk } from '../config/about';
import type { Track } from '../config/radio';
import type { Certificate } from '../config/certificates';
import type { ContactEntry } from '../config/contact';
import type { Project } from '../config/projects';
import type { ApiFailure, DevApi } from './devApi';
import type { DevForms } from './devMode';
import { certToFields, emptyBlock, fieldsToCert, fieldsToProject, projectToFields, uploadName, type BlockFields } from './formModel';
import { slugify } from './shared';

type Outcome = { ok: true } | ApiFailure;
const problem = (error: string): ApiFailure => ({ ok: false, error, status: 400 });

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

/** A labelled text field that writes each change back through `set`. */
function field(label: string, value: string, set: (v: string) => void, o: { type?: string; long?: boolean; readOnly?: boolean; hint?: string } = {}) {
  const input = o.long ? h('textarea', { value, rows: 3 }) : h('input', { type: o.type ?? 'text', value, readOnly: !!o.readOnly });
  input.spellcheck = o.type !== 'url';
  input.addEventListener('input', () => set(input.value));
  const row = h('label', { className: 'dev-form__field' }, h('span', {}, label), input);
  if (o.hint) row.append(h('small', {}, o.hint));
  return { row, input };
}

const button = (text: string, onClick: () => void) => {
  const b = h('button', { type: 'button', textContent: text });
  b.addEventListener('click', onClick);
  return b;
};

/** An image chooser with a preview. The chosen file stays here until Save. */
function imageField(label: string, current: string, onPick: (file: File) => void) {
  const preview = h('img', { className: 'dev-form__preview', alt: '' });
  preview.hidden = !current;
  if (current) preview.src = current;
  const input = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp' });
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (!file) return;
    onPick(file);
    preview.src = URL.createObjectURL(file);
    preview.hidden = false;
  });
  return h('label', { className: 'dev-form__field' }, h('span', {}, label), input, h('small', {}, 'PNG, JPEG or WebP, 5 MB at most'), preview);
}

/** The shared panel: title, error line, fields, Save and Cancel. With `remove`, also Delete, which asks first. */
function panel(
  title: string,
  body: Node[],
  save: () => Promise<Outcome>,
  onSessionLost: () => void,
  remove?: { id: string; run: () => Promise<Outcome> },
): void {
  const alert = h('p', { className: 'dev-form__alert' });
  alert.setAttribute('role', 'alert');
  const saveButton = h('button', { type: 'submit', textContent: 'Save' });
  const actions = h('div', { className: 'dev-form__actions' }, saveButton, button('Cancel', () => shut()));
  const form = h('form', {}, ...body, actions);
  form.noValidate = true;
  const dialog = h('dialog', { className: 'dev-form' }, h('h2', { textContent: title }), alert, form);
  dialog.setAttribute('aria-label', title);
  // Removed by hand as well as on 'close': a closed panel must never linger in the page.
  const shut = () => {
    dialog.close();
    dialog.remove();
  };

  const settle = (work: Promise<Outcome>, doing: string) =>
    void work
      .catch((): Outcome => problem(`Something went wrong while ${doing}`))
      .then((result) => {
        saveButton.disabled = false;
        if (result.ok) return shut(); // the dev server's reload shows the result
        if (result.status === 401) {
          shut();
          return onSessionLost();
        }
        alert.textContent = result.error;
        dialog.scrollTop = 0;
      });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (saveButton.disabled) return;
    saveButton.disabled = true;
    alert.textContent = '';
    settle(save(), 'saving');
  });

  if (remove) {
    // Delete never acts on one click: it swaps the buttons for a question, and No is the one in focus.
    const yes = button('Yes, delete', () => {
      if (saveButton.disabled) return;
      saveButton.disabled = true;
      ask.hidden = true;
      actions.hidden = false;
      settle(remove.run(), 'deleting');
    });
    const no = button('No, keep it', () => {
      ask.hidden = true;
      actions.hidden = false;
    });
    const ask = h('div', { className: 'dev-form__actions dev-form__confirm' }, h('span', {}, `Delete ${remove.id}?`), yes, no);
    ask.hidden = true;
    const del = button('Delete', () => {
      actions.hidden = true;
      ask.hidden = false;
      no.focus();
    });
    del.className = 'dev-form__delete';
    actions.append(del);
    form.append(ask);
  }

  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

/** The id field: follows the title on a new entry until it is edited by hand; fixed on an existing one. */
function idField(f: { id: string; title: string }, isNew: boolean, label = 'Title') {
  let byHand = false;
  const id = field('Id', f.id, (v) => ((f.id = v), (byHand = true)), {
    readOnly: !isNew,
    hint: isNew ? 'Lower case letters, digits and dashes. Cannot be changed later.' : 'Cannot be changed.',
  });
  const title = field(label, f.title, (v) => {
    f.title = v;
    if (isNew && !byHand) id.input.value = f.id = slugify(v);
  });
  return { id, title };
}

export function createDevForms(o: {
  api: DevApi;
  certificates: Certificate[];
  projects: Project[];
  contacts: ContactEntry[];
  disks: Disk[];
  tracks: Track[];
  ambience: Track[];
  sfx: Track[];
  onSessionLost: () => void;
}): DevForms {
  const { api } = o;

  function cert(id?: string): void {
    const original = o.certificates.find((c) => c.id === id);
    const f = certToFields(original);
    let file: File | null = null;
    const { id: idRow, title } = idField(f, !original);

    const width = field('Width in metres', f.width, (v) => (f.width = v));
    const height = field('Height in metres', f.height, (v) => (f.height = v));
    const custom = h('div', { className: 'dev-form__pair' }, width.row, height.row);
    const paper = h(
      'select',
      {},
      h('option', { value: 'a4-landscape', textContent: 'A4 on its side' }),
      h('option', { value: 'a4-portrait', textContent: 'A4 upright' }),
      h('option', { value: 'custom', textContent: 'Another size' }),
    );
    paper.value = f.paper;
    custom.hidden = f.paper !== 'custom';
    paper.addEventListener('change', () => {
      f.paper = paper.value as typeof f.paper;
      custom.hidden = f.paper !== 'custom';
    });

    panel(
      original ? `Edit certificate: ${original.id}` : 'Add certificate',
      [
        title.row,
        idRow.row,
        field('Issuer', f.issuer, (v) => (f.issuer = v)).row,
        field('Date', f.date, (v) => (f.date = v), { hint: 'As it should read, such as 2026 or March 2026' }).row,
        field('Verify link', f.url, (v) => (f.url = v), { type: 'url', hint: 'Optional. Must start with https:// or http://' }).row,
        imageField('Image', f.image, (picked) => (file = picked)),
        h('label', { className: 'dev-form__field' }, h('span', {}, 'Paper'), paper, h('small', {}, "Match the image's shape")),
        custom,
      ],
      async () => {
        if (!f.id.trim()) {
          idRow.input.focus();
          return problem('id is required');
        }
        if (file) {
          const up = await api.upload('cert', uploadName(f.id), file);
          if (!up.ok) return up;
          f.image = up.path;
          file = null;
        }
        return api.save('cert', original ? 'edit' : 'add', fieldsToCert(f, original));
      },
      o.onSessionLost,
      original && { id: original.id, run: () => api.remove('cert', original.id) },
    );
  }

  function project(id?: string): void {
    const original = o.projects.find((p) => p.id === id);
    const f = projectToFields(original);
    const files = new WeakMap<BlockFields, File>();
    const { id: idRow, title } = idField(f, !original);

    const links = h('div', { className: 'dev-form__list' });
    const drawLinks = () => {
      links.replaceChildren(
        ...f.links.map((link, i) =>
          h(
            'div',
            { className: 'dev-form__item' },
            h(
              'div',
              { className: 'dev-form__pair' },
              field('Label', link.label, (v) => (link.label = v)).row,
              field('Link', link.url, (v) => (link.url = v), { type: 'url' }).row,
            ),
            button('Remove link', () => (f.links.splice(i, 1), drawLinks())),
          ),
        ),
        button('Add link', () => (f.links.push({ label: '', url: '' }), drawLinks())),
      );
    };

    const pages = h('div', { className: 'dev-form__list' });
    const drawBlock = (page: BlockFields[], block: BlockFields, j: number) => {
      const body =
        block.kind === 'text'
          ? [field('Note', block.text, (v) => (block.text = v), { long: true }).row]
          : [
              imageField('Image', block.src, (picked) => files.set(block, picked)),
              field('Alt text', block.alt, (v) => (block.alt = v), { hint: 'What the image shows, for screen readers' }).row,
              field('Caption', block.caption, (v) => (block.caption = v), { hint: 'Optional' }).row,
            ];
      return h('div', { className: 'dev-form__item' }, ...body, button('Remove', () => (page.splice(j, 1), drawPages())));
    };
    const drawPages = () => {
      pages.replaceChildren(
        ...f.pages.map((page, i) =>
          h(
            'fieldset',
            {},
            h('legend', { textContent: `Page ${i + 1}` }),
            ...page.map((block, j) => drawBlock(page, block, j)),
            h(
              'div',
              { className: 'dev-form__actions' },
              button('Add note', () => (page.push(emptyBlock('text')), drawPages())),
              button('Add image', () => (page.push(emptyBlock('image')), drawPages())),
              button('Remove page', () => (f.pages.splice(i, 1), drawPages())),
            ),
          ),
        ),
        button('Add page', () => (f.pages.push([emptyBlock('text')]), drawPages())),
      );
    };
    drawLinks();
    drawPages();

    panel(
      original ? `Edit project: ${original.id}` : 'Add project',
      [
        title.row,
        idRow.row,
        field('Summary', f.summary, (v) => (f.summary = v), { long: true }).row,
        field('Cover colour', f.color, (v) => (f.color = v), { type: 'color' }).row,
        h('h3', { textContent: 'Pages' }),
        pages,
        h('h3', { textContent: 'Links' }),
        links,
      ],
      async () => {
        if (!f.id.trim()) {
          idRow.input.focus();
          return problem('id is required');
        }
        for (const [i, page] of f.pages.entries()) {
          for (const block of page) {
            if (block.kind !== 'image') continue;
            const file = files.get(block);
            if (!file && !block.src) return problem(`Page ${i + 1}: choose an image, or remove the empty image`);
            if (!file) continue;
            const up = await api.upload('project', uploadName(f.id), file);
            if (!up.ok) return up;
            block.src = up.path;
            files.delete(block);
          }
        }
        return api.save('project', original ? 'edit' : 'add', fieldsToProject(f, original));
      },
      o.onSessionLost,
      original && { id: original.id, run: () => api.remove('project', original.id) },
    );
  }

  function contact(id?: string): void {
    const original = o.contacts.find((c) => c.id === id);
    const f = { id: original?.id ?? '', title: original?.label ?? '', value: original?.value ?? '', url: original?.url ?? '' };
    const { id: idRow, title } = idField(f, !original, 'Label');
    panel(
      original ? `Edit contact: ${original.id}` : 'Add contact',
      [
        title.row,
        idRow.row,
        field('Shown on the card', f.value, (v) => (f.value = v), { hint: 'Such as name@example.com' }).row,
        field('Link', f.url, (v) => (f.url = v), { hint: 'Where a click goes: https://, http://, mailto: or tel:' }).row,
      ],
      async () => {
        if (!f.id.trim()) {
          idRow.input.focus();
          return problem('id is required');
        }
        return api.save('contact', original ? 'edit' : 'add', { id: f.id, label: f.title.trim(), value: f.value.trim(), url: f.url.trim() });
      },
      o.onSessionLost,
      original && { id: original.id, run: () => api.remove('contact', original.id) },
    );
  }

  function disk(id?: string): void {
    const original = o.disks.find((d) => d.id === id);
    const f = { id: original?.id ?? '', title: original?.file ?? '', text: original?.text ?? '', game: !!original?.game };
    const { id: idRow, title } = idField(f, !original, 'File name');
    title.row.append(h('small', {}, 'On the label, in capitals: up to 8 characters, a dot, up to 3. Such as HOBBIES.TXT'));
    const body = field('What the terminal types', f.text, (v) => (f.text = v), { long: true, hint: 'One line of the file on each line. On the game disk: the message the player wins back.' });
    body.input.setAttribute('rows', '12');
    const game = h('input', { type: 'checkbox', checked: f.game });
    game.addEventListener('change', () => (f.game = game.checked));
    panel(
      original ? `Edit disk: ${original.id}` : 'Add disk',
      [title.row, idRow.row, body.row, h('label', { className: 'dev-form__field' }, h('span', {}, 'Runs the game'), game)],
      async () => {
        if (!f.id.trim()) {
          idRow.input.focus();
          return problem('id is required');
        }
        return api.save('disk', original ? 'edit' : 'add', { id: f.id, file: f.title.trim().toUpperCase(), text: f.text.trimEnd(), ...(f.game ? { game: true } : {}) });
      },
      o.onSessionLost,
      original && { id: original.id, run: () => api.remove('disk', original.id) },
    );
  }

  /** A radio tune or a room sound: the same few fields, in their own lists. */
  function sound(kind: 'track' | 'ambience' | 'sfx', id?: string): void {
    const original = { track: o.tracks, ambience: o.ambience, sfx: o.sfx }[kind].find((t) => t.id === id);
    const noun = { track: 'track', ambience: 'room sound', sfx: 'screen sound' }[kind];
    const f = { id: original?.id ?? '', title: original?.title ?? '', src: original?.src ?? '/audio/', volume: String(original?.volume ?? 0.5) };
    const { id: idRow, title } = idField(f, !original);
    panel(
      original ? `Edit ${noun}: ${original.id}` : `Add ${noun}`,
      [
        title.row,
        idRow.row,
        field('File', f.src, (v) => (f.src = v), { hint: 'A file you have put in public/audio, such as /audio/radio.mp3' }).row,
        field('Volume', f.volume, (v) => (f.volume = v), { hint: 'From 0 silent to 1 as loud as the file is' }).row,
      ],
      async () => {
        if (!f.id.trim()) {
          idRow.input.focus();
          return problem('id is required');
        }
        return api.save(kind, original ? 'edit' : 'add', { id: f.id, title: f.title.trim(), src: f.src.trim(), volume: Number(f.volume) });
      },
      o.onSessionLost,
      original && { id: original.id, run: () => api.remove(kind, original.id) },
    );
  }

  return { cert, project, contact, disk, track: (id) => sound('track', id), ambience: (id) => sound('ambience', id), sfx: (id) => sound('sfx', id) };
}
