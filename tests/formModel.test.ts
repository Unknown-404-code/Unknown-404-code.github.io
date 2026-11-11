import { describe, expect, it } from 'vitest';
import certs from '../src/config/certificates.json';
import projs from '../src/config/projects.json';
import type { Certificate } from '../src/config/certificates';
import type { Project } from '../src/config/projects';
import { certToFields, fieldsToCert, fieldsToProject, projectToFields, uploadName } from '../src/dev/formModel';
import { slugify } from '../src/dev/shared';
import { validateCertificate, validateProject } from '../scripts/devModeRules';

const certificates = certs as Certificate[];
const projects = projs as Project[];

describe('certificate fields', () => {
  it.each(certificates)('round-trips $id unchanged', (c) => {
    expect(fieldsToCert(certToFields(c), c)).toEqual(c);
  });

  it('keeps frame options the form does not show', () => {
    const c: Certificate = { id: 'a', title: 'A', issuer: 'I', date: '2026', frame: { moulding: 'oak' } };
    expect(fieldsToCert({ ...certToFields(c), title: 'B' }, c)).toEqual({ ...c, title: 'B' });
  });

  it('starts blank on A4 landscape', () => {
    expect(certToFields()).toEqual({ id: '', title: '', issuer: '', date: '', url: '', image: '', paper: 'a4-landscape', width: '0.297', height: '0.21' });
  });

  it('leaves out an empty link and image', () => {
    const c = fieldsToCert({ ...certToFields(), id: 'a', title: 'A', issuer: 'I', date: '2026' });
    expect(c).toEqual({ id: 'a', title: 'A', issuer: 'I', date: '2026' });
  });

  it('reads the paper shape back from the size', () => {
    expect(certToFields({ ...certificates[0], size: { width: 0.21, height: 0.297 } }).paper).toBe('a4-portrait');
    expect(certToFields({ ...certificates[0], size: { width: 0.2, height: 0.15 } }).paper).toBe('custom');
    expect(certToFields({ ...certificates[0], size: undefined }).paper).toBe('a4-landscape');
  });

  it('saves A4 portrait as its size', () => {
    expect(fieldsToCert({ ...certToFields(), paper: 'a4-portrait' }).size).toEqual({ width: 0.21, height: 0.297 });
  });

  it('saves a custom size as numbers', () => {
    expect(fieldsToCert({ ...certToFields(), paper: 'custom', width: '0.3', height: '0.2' }).size).toEqual({ width: 0.3, height: 0.2 });
  });

  it('trims what was typed', () => {
    const c = fieldsToCert({ ...certToFields(), id: 'a', title: '  A ', issuer: ' I', date: '2026 ', url: ' https://a.b ' });
    expect(c).toMatchObject({ title: 'A', issuer: 'I', date: '2026', url: 'https://a.b' });
  });

  it('produces what the server accepts', () => {
    const c = fieldsToCert({ ...certToFields(), id: 'a', title: 'A', issuer: 'I', date: '2026', url: 'https://a.b', image: '/certificates/a.png', paper: 'custom', width: '0.3', height: '0.2' });
    expect(validateCertificate(c).ok).toBe(true);
  });

  it('lets the server refuse a size that is not a number', () => {
    const c = fieldsToCert({ ...certToFields(), id: 'a', title: 'A', issuer: 'I', date: '2026', paper: 'custom', width: 'wide', height: '0.2' });
    expect(validateCertificate(c).ok).toBe(false);
  });
});

describe('project fields', () => {
  it.each(projects)('round-trips $id unchanged', (p) => {
    expect(fieldsToProject(projectToFields(p), p)).toEqual(p);
  });

  const placed: Project = {
    id: 'p',
    title: 'P',
    summary: 'S',
    cover: { color: '#112233', binding: 'half', thickness: 0.06 },
    pages: [[{ kind: 'text', text: 'hi', at: { x: 0.1, y: 0.2, w: 0.5, rot: 3 } }, { kind: 'image', src: '/projects/a.png', alt: 'a' }]],
    links: [{ label: 'live', url: 'https://a.b' }],
  };

  it('keeps cover options and block placement the form does not show', () => {
    const f = projectToFields(placed);
    expect(fieldsToProject({ ...f, title: 'Q', color: '#445566' }, placed)).toEqual({
      ...placed,
      title: 'Q',
      cover: { ...placed.cover, color: '#445566' },
    });
  });

  it('drops a placement when the block changes kind', () => {
    const f = projectToFields(placed);
    f.pages[0][0] = { kind: 'image', src: '/projects/b.png', alt: 'b', caption: '' };
    expect(fieldsToProject(f, placed).pages[0][0]).toEqual({ kind: 'image', src: '/projects/b.png', alt: 'b' });
  });

  it('keeps each placement on its own block when an earlier block or page is removed', () => {
    const at = { x: 0.1, y: 0.2, w: 0.5, rot: 3 };
    const two: Project = {
      ...placed,
      pages: [[{ kind: 'text', text: 'A', at }, { kind: 'text', text: 'B' }], [{ kind: 'text', text: 'C', at }]],
    };
    const f = projectToFields(two);
    f.pages[0].splice(0, 1);
    expect(fieldsToProject(f, two).pages[0]).toEqual([{ kind: 'text', text: 'B' }]);
    const g = projectToFields(two);
    g.pages.splice(0, 1);
    expect(fieldsToProject(g, two).pages).toEqual([[{ kind: 'text', text: 'C', at }]]);
  });

  it('names uploads so they never collide, even for the longest id', () => {
    const id = 'x'.repeat(60);
    const a = slugify(uploadName(id));
    const b = slugify(uploadName(id));
    expect(a).not.toBe(b);
    expect(a).not.toBe(id);
    expect(slugify(uploadName('my-cert'))).toMatch(/^[a-z0-9]+-my-cert$/);
  });

  it('leaves out an empty caption', () => {
    const f = projectToFields(placed);
    expect(fieldsToProject(f, placed).pages[0][1]).toEqual({ kind: 'image', src: '/projects/a.png', alt: 'a' });
  });

  it('starts with one page holding one empty note', () => {
    expect(projectToFields()).toEqual({ id: '', title: '', summary: '', color: '#6b1f1f', links: [], pages: [[{ kind: 'text', text: '' }]] });
  });

  it('produces what the server accepts', () => {
    const f = projectToFields();
    f.id = 'new';
    f.title = 'New';
    f.summary = 'A thing';
    f.pages[0][0] = { kind: 'text', text: 'hello' };
    f.pages.push([{ kind: 'image', src: '/projects/new-p2-1.png', alt: 'shot', caption: 'cap' }]);
    f.links.push({ label: 'live', url: 'https://a.b' });
    expect(validateProject(fieldsToProject(f)).ok).toBe(true);
  });
});
