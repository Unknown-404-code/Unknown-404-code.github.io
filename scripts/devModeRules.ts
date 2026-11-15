/**
 * Dev mode's rules, as pure functions: what a saved certificate or project may hold, where an
 * upload may land, which requests the dev server answers. The plugin does the I/O around them.
 * Everything a browser sends is treated as hostile until one of these has passed it.
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import type { Certificate } from '../src/config/certificates';
import type { Disk } from '../src/config/about';
import type { ContactEntry } from '../src/config/contact';
import type { Block, Project } from '../src/config/projects';
import type { Track } from '../src/config/radio';
import { isContactUrl, isHttpUrl, slugify } from '../src/dev/shared';
import { MOULDINGS } from '../src/world/frameStyle';

export { isHttpUrl, slugify };

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export const MAX_JSON_BYTES = 1_000_000;
export const MAX_IMAGE_BYTES = 5_000_000;

// ── validation ───────────────────────────────────────────

class Invalid extends Error {}
const fail = (message: string): never => {
  throw new Invalid(message);
};

type Rec = Record<string, unknown>;

/** A plain object holding only the named keys; every required one present. */
function record(v: unknown, name: string, required: string[], optional: string[] = []): Rec {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return fail(`${name} must be an object`);
  for (const key of Object.keys(v)) if (!required.includes(key) && !optional.includes(key)) fail(`${name} has an unknown key: ${key}`);
  for (const key of required) if (!Object.hasOwn(v, key)) fail(`${name}.${key} is required`);
  return v as Rec;
}

function text(v: unknown, name: string, max: number, min = 1): string {
  if (typeof v !== 'string') return fail(`${name} must be text`);
  if (v.length < min) return fail(`${name} is required`);
  if (v.length > max) return fail(`${name} is longer than ${max} characters`);
  return v;
}

function num(v: unknown, name: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) return fail(`${name} must be a number from ${min} to ${max}`);
  return v;
}

function oneOf<T>(v: unknown, name: string, values: readonly T[]): T {
  if (!values.includes(v as T)) return fail(`${name} must be one of: ${values.join(', ')}`);
  return v as T;
}

function list(v: unknown, name: string, min: number, max: number): unknown[] {
  if (!Array.isArray(v) || v.length < min || v.length > max) return fail(`${name} must hold ${min} to ${max} entries`);
  return v;
}

function id(v: unknown): string {
  if (v === '') return fail('id is required');
  const s = text(v, 'id', 60);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s)) return fail('id may hold only a-z, 0-9 and single dashes');
  return s;
}

function url(v: unknown, name: string): string {
  const s = text(v, name, 500);
  return isHttpUrl(s) ? s : fail(`${name} must start with http:// or https://`);
}

function colour(v: unknown, name: string): string {
  return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : fail(`${name} must be a colour such as #6b1f1f`);
}

/** A file directly inside one public folder: no sub-folders, no dot segments, nothing remote. */
function imagePath(v: unknown, name: string, folder: 'certificates' | 'projects' | 'audio'): string {
  const s = text(v, name, 200);
  const file = s.startsWith(`/${folder}/`) ? s.slice(folder.length + 2) : '';
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(file) || file.includes('..')) return fail(`${name} must be a file in /${folder}/`);
  return s;
}

/** Copies the optional keys that are present, each through its own check. */
function optional(from: Rec, to: Rec, checks: Record<string, (v: unknown) => unknown>): void {
  for (const [key, check] of Object.entries(checks)) if (Object.hasOwn(from, key)) to[key] = check(from[key]);
}

function attempt<T>(build: () => T): Result<T> {
  try {
    return { ok: true, value: build() };
  } catch (e) {
    if (e instanceof Invalid) return { ok: false, error: e.message };
    throw e;
  }
}

export function validateCertificate(input: unknown): Result<Certificate> {
  return attempt(() => {
    const c = record(input, 'certificate', ['id', 'title', 'issuer', 'date'], ['image', 'size', 'url', 'frame']);
    const out: Rec = {
      id: id(c.id),
      title: text(c.title, 'title', 120),
      issuer: text(c.issuer, 'issuer', 120),
      date: text(c.date, 'date', 40),
    };
    optional(c, out, {
      image: (v) => imagePath(v, 'image', 'certificates'),
      size: (v) => {
        const s = record(v, 'size', ['width', 'height']);
        return { width: num(s.width, 'size.width', 0.05, 1), height: num(s.height, 'size.height', 0.05, 1) };
      },
      url: (v) => url(v, 'url'),
      frame: (v) => {
        const f = record(v, 'frame', [], ['seed', 'moulding', 'width', 'mount', 'wear', 'tilt', 'dust']);
        const frame: Rec = {};
        optional(f, frame, {
          seed: (x) => num(x, 'frame.seed', 0, Number.MAX_SAFE_INTEGER),
          moulding: (x) => oneOf(x, 'frame.moulding', MOULDINGS),
          width: (x) => num(x, 'frame.width', 0.005, 0.2),
          mount: (x) => num(x, 'frame.mount', 0, 0.2),
          wear: (x) => num(x, 'frame.wear', 0, 1),
          tilt: (x) => num(x, 'frame.tilt', -0.2, 0.2),
          dust: (x) => num(x, 'frame.dust', 0, 1),
        });
        return frame;
      },
    });
    return out as unknown as Certificate;
  });
}

export function validateContact(input: unknown): Result<ContactEntry> {
  return attempt(() => {
    const c = record(input, 'contact', ['id', 'label', 'value', 'url']);
    const link = text(c.url, 'url', 500);
    return {
      id: id(c.id),
      label: text(c.label, 'label', 40),
      value: text(c.value, 'value', 80),
      url: isContactUrl(link) ? link : fail('url must start with https://, http://, mailto: or tel:'),
    };
  });
}

export function validateDisk(input: unknown): Result<Disk> {
  return attempt(() => {
    const d = record(input, 'disk', ['id', 'file', 'text'], ['game']);
    const file = text(d.file, 'file', 12);
    const out: Rec = {
      id: id(d.id),
      file: /^[A-Z0-9_-]{1,8}\.[A-Z0-9]{1,3}$/.test(file) ? file : fail('file must be an 8.3 name in capitals, such as WHOAMI.TXT'),
      text: text(d.text, 'text', 2000),
    };
    optional(d, out, { game: (v) => (typeof v === 'boolean' ? v : fail('game must be true or false')) });
    return out as unknown as Disk;
  });
}

export function validateTrack(input: unknown): Result<Track> {
  return attempt(() => {
    const t = record(input, 'track', ['id', 'title', 'src', 'volume']);
    return { id: id(t.id), title: text(t.title, 'title', 80), src: imagePath(t.src, 'src', 'audio'), volume: num(t.volume, 'volume', 0, 1) };
  });
}

function block(input: unknown, name: string): Block {
  const kind = (input as Rec | null)?.kind;
  const at = (v: unknown) => {
    const a = record(v, `${name}.at`, ['x', 'y', 'w', 'rot']);
    return { x: num(a.x, 'at.x', 0, 1), y: num(a.y, 'at.y', 0, 1), w: num(a.w, 'at.w', 0, 1), rot: num(a.rot, 'at.rot', -45, 45) };
  };
  if (kind === 'text') {
    const b = record(input, name, ['kind', 'text'], ['at']);
    const out: Rec = { kind, text: text(b.text, `${name}.text`, 600) };
    optional(b, out, { at });
    return out as unknown as Block;
  }
  if (kind === 'image') {
    const b = record(input, name, ['kind', 'src', 'alt'], ['caption', 'at']);
    const out: Rec = { kind, src: imagePath(b.src, `${name}.src`, 'projects'), alt: text(b.alt, `${name}.alt`, 200) };
    optional(b, out, { caption: (v) => text(v, `${name}.caption`, 120, 0), at });
    return out as unknown as Block;
  }
  return fail(`${name}.kind must be text or image`);
}

export function validateProject(input: unknown): Result<Project> {
  return attempt(() => {
    const p = record(input, 'project', ['id', 'title', 'summary', 'cover', 'pages', 'links']);
    const c = record(p.cover, 'cover', ['color'], ['height', 'thickness', 'binding', 'bands', 'label', 'tool', 'edges', 'wear', 'title']);
    const cover: Rec = { color: colour(c.color, 'cover.color') };
    optional(c, cover, {
      height: (v) => num(v, 'cover.height', 0.01, 0.5),
      thickness: (v) => num(v, 'cover.thickness', 0.01, 0.5),
      binding: (v) => oneOf(v, 'cover.binding', ['full', 'half', 'quarter']),
      bands: (v) => oneOf(v, 'cover.bands', [0, 3, 4, 5]),
      label: (v) => (v === null ? null : colour(v, 'cover.label')),
      tool: (v) => oneOf(v, 'cover.tool', ['lozenge', 'fleuron', 'star', 'rosette', 'none']),
      edges: (v) => oneOf(v, 'cover.edges', ['plain', 'sprinkled', 'gilt']),
      wear: (v) => num(v, 'cover.wear', 0, 1),
      title: (v) => oneOf(v, 'cover.title', ['across', 'along']),
    });
    return {
      id: id(p.id),
      title: text(p.title, 'title', 120),
      summary: text(p.summary, 'summary', 300),
      cover,
      pages: list(p.pages, 'pages', 1, 40).map((page, i) =>
        list(page, `page ${i + 1}`, 1, 6).map((b, j) => block(b, `page ${i + 1} block ${j + 1}`)),
      ),
      links: list(p.links, 'links', 0, 6).map((l, i) => {
        const link = record(l, `link ${i + 1}`, ['label', 'url']);
        return { label: text(link.label, `link ${i + 1} label`, 40), url: url(link.url, `link ${i + 1} url`) };
      }),
    } as unknown as Project;
  });
}

export function upsert<T extends { id: string }>(items: T[], item: T, mode: 'add' | 'edit'): Result<T[]> {
  const at = items.findIndex((x) => x.id === item.id);
  if (mode === 'add') return at >= 0 ? { ok: false, error: 'id already exists' } : { ok: true, value: [...items, item] };
  return at < 0 ? { ok: false, error: 'no such id' } : { ok: true, value: items.map((x, i) => (i === at ? item : x)) };
}

// ── uploads ──────────────────────────────────────────────

const startsWith = (bytes: Uint8Array, sig: number[], at = 0) => sig.every((b, i) => bytes[at + i] === b);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

/** The image type by its first bytes, never by its name. SVG is refused on purpose: it can carry script. */
export function detectImage(bytes: Uint8Array): 'png' | 'jpg' | 'webp' | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpg';
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8)) return 'webp';
  return null;
}

export const UPLOAD_FOLDER = { cert: 'certificates', project: 'projects' } as const;

/** Where an upload is written, or null. Only the slug of the browser's name survives. */
export function uploadTarget(root: string, kind: 'cert' | 'project', name: string, ext: string): string | null {
  const slug = slugify(name);
  if (!slug || !/^[a-z0-9]+$/.test(ext)) return null;
  const dir = path.resolve(root, 'public', UPLOAD_FOLDER[kind]);
  const target = path.resolve(dir, `${slug}.${ext}`);
  return path.dirname(target) === dir ? target : null;
}

// ── requests ─────────────────────────────────────────────

const LOOPBACK = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];

/**
 * Only this PC's own browser, talking to this dev server by its own name. The host check stops DNS
 * rebinding, the origin check stops other sites' pages, the address check stops the local network.
 */
export function requestAllowed(r: { method: string; host?: string; origin?: string; remoteAddress?: string }, port: number): boolean {
  const hosts = ['localhost', '127.0.0.1', '[::1]'].map((h) => `${h}:${port}`);
  if (!r.remoteAddress || !LOOPBACK.includes(r.remoteAddress)) return false;
  if (!r.host || !hosts.includes(r.host)) return false;
  if (r.origin === undefined) return r.method === 'GET';
  return hosts.some((h) => r.origin === `http://${h}`);
}

/** How long a login must wait after this many wrong passwords in a row. */
export function backoffMs(failures: number): number {
  return failures < 5 ? 0 : Math.min(60_000, 2000 * 2 ** (failures - 5));
}

const digest = (s: string) => createHash('sha256').update(s).digest();

/** Constant time, so the reply's timing says nothing about how close a guess was. */
export function passwordMatches(given: string, expected: string): boolean {
  return expected !== '' && timingSafeEqual(digest(given), digest(expected));
}
