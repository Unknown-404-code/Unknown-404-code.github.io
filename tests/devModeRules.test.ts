import path from 'node:path';
import { describe, expect, it } from 'vitest';
import certs from '../src/config/certificates.json';
import projs from '../src/config/projects.json';
import {
  backoffMs,
  detectImage,
  isHttpUrl,
  passwordMatches,
  requestAllowed,
  slugify,
  uploadTarget,
  upsert,
  validateCertificate,
  validateContact,
  validateProject,
} from '../scripts/devModeRules';

const bytes = (s: string) => new TextEncoder().encode(s);
const cert = { id: 'aws', title: 'AWS', issuer: 'Amazon', date: '2026' };
const project = {
  id: 'p',
  title: 'P',
  summary: 'S',
  cover: { color: '#6b1f1f' },
  pages: [[{ kind: 'text', text: 'hello' }]],
  links: [],
};
const bad = (r: { ok: boolean }) => expect(r.ok).toBe(false);
const errorOf = (r: { ok: boolean; error?: string }) => (r.ok ? '' : r.error);

describe('isHttpUrl', () => {
  it.each(['https://a.b/c', 'http://a.b'])('accepts %s', (u) => expect(isHttpUrl(u)).toBe(true));
  it.each(['javascript:alert(1)', 'data:text/html,x', '//a.b', 'ftp://a.b', '', ' https://a.b'])('refuses %j', (u) =>
    expect(isHttpUrl(u)).toBe(false),
  );
});

describe('slugify', () => {
  it('lowercases and joins words with dashes', () => expect(slugify('AWS Cloud Practitioner!')).toBe('aws-cloud-practitioner'));
  it('trims dashes and spaces', () => expect(slugify('  --x--  ')).toBe('x'));
  it('is empty when no letter or digit survives', () => expect(slugify('شهادة 🎓')).toBe(''));
  it('caps at 60 with no trailing dash', () => {
    const s = slugify('ab '.repeat(40));
    expect(s.length).toBeLessThanOrEqual(60);
    expect(s.endsWith('-')).toBe(false);
  });
});

describe('validateCertificate', () => {
  it.each(certs)('passes the current entry $id unchanged', (c) => {
    expect(validateCertificate(c)).toEqual({ ok: true, value: c });
  });
  it('keeps frame options the form does not show', () => {
    const c = { ...cert, frame: { moulding: 'oak', wear: 0.5 } };
    expect(validateCertificate(c)).toEqual({ ok: true, value: c });
  });
  it('refuses a javascript: link', () => bad(validateCertificate({ ...cert, url: 'javascript:alert(1)' })));
  it('refuses an image path that climbs out', () => bad(validateCertificate({ ...cert, image: '/../x.png' })));
  it('refuses an image path with dot segments', () => bad(validateCertificate({ ...cert, image: '/certificates/../x.png' })));
  it('refuses a remote image', () => bad(validateCertificate({ ...cert, image: 'https://evil/x.png' })));
  it('refuses paper wider than a metre', () => bad(validateCertificate({ ...cert, size: { width: 5, height: 0.2 } })));
  it('refuses a NaN size', () => bad(validateCertificate({ ...cert, size: { width: NaN, height: 0.2 } })));
  it('refuses an unknown key and names it', () => expect(errorOf(validateCertificate({ ...cert, evil: 1 }))).toContain('evil'));
  it('refuses __proto__ as a key', () => bad(validateCertificate(JSON.parse(`{"id":"a","title":"A","issuer":"I","date":"1","__proto__":{"x":1}}`))));
  it('refuses an id with spaces or capitals', () => bad(validateCertificate({ ...cert, id: 'A b' })));
  it('says id is required for an empty id', () => expect(errorOf(validateCertificate({ ...cert, id: '' }))).toBe('id is required'));
  it('refuses a title of 121 characters', () => bad(validateCertificate({ ...cert, title: 'x'.repeat(121) })));
  it('refuses an unknown moulding', () => bad(validateCertificate({ ...cert, frame: { moulding: 'plastic' } })));
  it.each([null, [], 'x', 3])('refuses non-object input %j', (v) => bad(validateCertificate(v)));
});

describe('validateContact', () => {
  const line = { id: 'email', label: 'Email', value: 'me@example.com', url: 'mailto:me@example.com' };
  it('passes mail, phone and web links', () => {
    for (const url of [line.url, 'tel:+15550100', 'https://example.com/me']) expect(validateContact({ ...line, url })).toEqual({ ok: true, value: { ...line, url } });
  });
  it.each(['javascript:alert(1)', 'data:text/html,x', 'example.com', 'mailto:', 'tel:1 2'])('refuses the link %s', (url) => bad(validateContact({ ...line, url })));
  it('refuses a value of 81 characters', () => bad(validateContact({ ...line, value: 'x'.repeat(81) })));
  it('refuses an empty label', () => bad(validateContact({ ...line, label: '' })));
  it('refuses an unknown key', () => bad(validateContact({ ...line, evil: 1 })));
});

describe('validateProject', () => {
  it.each(projs)('passes the current entry $id unchanged', (p) => {
    expect(validateProject(p)).toEqual({ ok: true, value: p });
  });
  it('keeps cover options and block placement the form does not show', () => {
    const p = {
      ...project,
      cover: { color: '#6b1f1f', binding: 'half', bands: 3, label: null },
      pages: [[{ kind: 'text', text: 'hi', at: { x: 0.1, y: 0.2, w: 0.5, rot: -3 } }]],
    };
    expect(validateProject(p)).toEqual({ ok: true, value: p });
  });
  it('refuses a named colour', () => bad(validateProject({ ...project, cover: { color: 'red' } })));
  it('refuses an image outside /projects/', () =>
    bad(validateProject({ ...project, pages: [[{ kind: 'image', src: '/certificates/x.png', alt: 'a' }]] })));
  it('refuses a javascript: link', () => bad(validateProject({ ...project, links: [{ label: 'x', url: 'javascript:x' }] })));
  it('refuses no pages', () => bad(validateProject({ ...project, pages: [] })));
  it('refuses 41 pages', () => bad(validateProject({ ...project, pages: Array(41).fill([{ kind: 'text', text: 'a' }]) })));
  it('refuses 7 blocks on a page', () => bad(validateProject({ ...project, pages: [Array(7).fill({ kind: 'text', text: 'a' })] })));
  it('refuses an unknown block kind', () => bad(validateProject({ ...project, pages: [[{ kind: 'html', text: '<b>' }]] })));
  it('refuses 2 bands', () => bad(validateProject({ ...project, cover: { color: '#6b1f1f', bands: 2 } })));
  it('refuses an image block without alt text', () =>
    bad(validateProject({ ...project, pages: [[{ kind: 'image', src: '/projects/x.png' }]] })));
});

describe('upsert', () => {
  const list = [{ id: 'a', n: 1 }, { id: 'b', n: 2 }];
  it('appends on add', () => expect(upsert(list, { id: 'c', n: 3 }, 'add')).toEqual({ ok: true, value: [...list, { id: 'c', n: 3 }] }));
  it('refuses to add an id that exists', () => expect(upsert(list, { id: 'a', n: 9 }, 'add')).toEqual({ ok: false, error: 'id already exists' }));
  it('replaces in place on edit', () =>
    expect(upsert(list, { id: 'a', n: 9 }, 'edit')).toEqual({ ok: true, value: [{ id: 'a', n: 9 }, { id: 'b', n: 2 }] }));
  it('refuses to edit a missing id', () => expect(upsert(list, { id: 'z', n: 9 }, 'edit')).toEqual({ ok: false, error: 'no such id' }));
  it('leaves the input list alone', () => {
    upsert(list, { id: 'a', n: 9 }, 'edit');
    expect(list[0].n).toBe(1);
  });
});

describe('detectImage', () => {
  it('knows PNG', () => expect(detectImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe('png'));
  it('knows JPEG', () => expect(detectImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpg'));
  it('knows WebP', () => expect(detectImage(bytes('RIFF\0\0\0\0WEBPVP8 '))).toBe('webp'));
  it.each(['<svg xmlns=', '<!doctype html>', '', 'RIFF\0\0\0\0WAVE'])('refuses %j', (s) => expect(detectImage(bytes(s))).toBeNull());
});

describe('uploadTarget', () => {
  const root = path.resolve('/r');
  it('lands in public/certificates under a slug', () =>
    expect(uploadTarget(root, 'cert', 'My Cert', 'png')).toBe(path.join(root, 'public', 'certificates', 'my-cert.png')));
  it('lands project images in public/projects', () =>
    expect(uploadTarget(root, 'project', 'a', 'webp')).toBe(path.join(root, 'public', 'projects', 'a.webp')));
  it('keeps a climbing name inside the folder', () =>
    expect(uploadTarget(root, 'cert', '../../etc/passwd', 'png')).toBe(path.join(root, 'public', 'certificates', 'etc-passwd.png')));
  it('refuses a name with no usable characters', () => expect(uploadTarget(root, 'cert', '...', 'png')).toBeNull());
});

describe('requestAllowed', () => {
  const ok = { method: 'POST', host: 'localhost:5173', origin: 'http://localhost:5173', remoteAddress: '127.0.0.1' };
  it('allows a same-origin POST from loopback', () => expect(requestAllowed(ok, 5173)).toBe(true));
  it('allows 127.0.0.1 and [::1] hosts', () => {
    expect(requestAllowed({ ...ok, host: '127.0.0.1:5173', origin: 'http://127.0.0.1:5173' }, 5173)).toBe(true);
    expect(requestAllowed({ ...ok, host: '[::1]:5173', origin: 'http://[::1]:5173', remoteAddress: '::1' }, 5173)).toBe(true);
  });
  it('allows a GET with no origin', () => expect(requestAllowed({ ...ok, method: 'GET', origin: undefined }, 5173)).toBe(true));
  it('refuses another site as origin', () => expect(requestAllowed({ ...ok, origin: 'http://evil.com' }, 5173)).toBe(false));
  it('refuses a GET that carries a foreign origin', () =>
    expect(requestAllowed({ ...ok, method: 'GET', origin: 'http://evil.com' }, 5173)).toBe(false));
  it('refuses a rebound host name', () => expect(requestAllowed({ ...ok, host: 'evil.com:5173' }, 5173)).toBe(false));
  it('refuses the wrong port', () => expect(requestAllowed({ ...ok, host: 'localhost:9999' }, 5173)).toBe(false));
  it('refuses a caller on the network', () => expect(requestAllowed({ ...ok, remoteAddress: '192.168.1.5' }, 5173)).toBe(false));
  it('refuses a POST with no origin', () => expect(requestAllowed({ ...ok, origin: undefined }, 5173)).toBe(false));
  it('refuses a missing host', () => expect(requestAllowed({ ...ok, host: undefined }, 5173)).toBe(false));
});

describe('backoffMs', () => {
  it.each([
    [0, 0],
    [4, 0],
    [5, 2000],
    [6, 4000],
    [20, 60000],
  ])('%i failures wait %i ms', (n, ms) => expect(backoffMs(n)).toBe(ms));
});

describe('passwordMatches', () => {
  it('accepts the same string', () => expect(passwordMatches('hunter2', 'hunter2')).toBe(true));
  it('refuses a different string', () => expect(passwordMatches('hunter3', 'hunter2')).toBe(false));
  it('refuses a different length', () => expect(passwordMatches('hunter', 'hunter2')).toBe(false));
  it('refuses everything when no password is set', () => expect(passwordMatches('', '')).toBe(false));
});
