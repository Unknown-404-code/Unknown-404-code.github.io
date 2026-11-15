/**
 * Dev mode's server half: checks the password, holds the one session, and writes certificates,
 * projects, their images, the contact lines and the floppy disks into the repo. It runs only inside `npm run dev` (apply: 'serve'), so
 * the published site has no endpoint to attack. Rules live in devModeRules.ts.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { loadEnv, type Plugin } from 'vite';
import {
  MAX_IMAGE_BYTES,
  MAX_JSON_BYTES,
  UPLOAD_FOLDER,
  backoffMs,
  detectImage,
  passwordMatches,
  requestAllowed,
  uploadTarget,
  upsert,
  validateCertificate,
  validateContact,
  validateDisk,
  validateTrack,
  validateProject,
  type Result,
} from './devModeRules';

export interface DevHandlerOptions {
  root: string;
  port: () => number;
  /** Read on every login, so the plugin can load it late. '' means dev mode is off. */
  password: () => string;
  now?: () => number;
}

const COOKIE = 'dev_session';
const KINDS = {
  cert: { file: 'src/config/certificates.json', validate: validateCertificate as (v: unknown) => Result<{ id: string }> },
  project: { file: 'src/config/projects.json', validate: validateProject as (v: unknown) => Result<{ id: string }> },
  contact: { file: 'src/config/contact.json', validate: validateContact as (v: unknown) => Result<{ id: string }> },
  disk: { file: 'src/config/about.json', validate: validateDisk as (v: unknown) => Result<{ id: string }> },
  track: { file: 'src/config/radio.json', validate: validateTrack as (v: unknown) => Result<{ id: string }> },
  ambience: { file: 'src/config/ambience.json', validate: validateTrack as (v: unknown) => Result<{ id: string }> },
  sfx: { file: 'src/config/sfx.json', validate: validateTrack as (v: unknown) => Result<{ id: string }> },
};
const isKind = (v: unknown): v is keyof typeof KINDS => typeof v === 'string' && Object.hasOwn(KINDS, v);

/** The whole body, or null once it passes `max`. Keeps reading past the cap so the reply can be sent cleanly. */
function readBody(req: IncomingMessage, max: number): Promise<Buffer | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size <= max) chunks.push(chunk);
    });
    req.on('end', () => resolve(size <= max ? Buffer.concat(chunks) : null));
    req.on('error', reject);
  });
}

export function createDevHandler(o: DevHandlerOptions): (req: IncomingMessage, res: ServerResponse, next: () => void) => void {
  const now = o.now ?? Date.now;
  let token: Buffer | null = null;
  let failures = 0;
  let lastFailure = 0;
  let checking = false; // one password at a time, or guesses sent together would all slip past the wait

  const send = (res: ServerResponse, status: number, body: Record<string, unknown>, headers: Record<string, string> = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
    res.end(JSON.stringify(body));
  };
  const refuse = (res: ServerResponse, status: number, error: string, extra: Record<string, unknown> = {}) =>
    send(res, status, { ok: false, error, ...extra });
  const cookie = (value: string, extra = '') => ({ 'Set-Cookie': `${COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/__dev${extra}` });

  const active = (req: IncomingMessage): boolean => {
    const sent = /(?:^|;\s*)dev_session=([0-9a-f]{64})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
    return !!token && !!sent && timingSafeEqual(Buffer.from(sent, 'hex'), token);
  };

  async function login(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const wait = lastFailure + backoffMs(failures) - now();
    if (wait > 0 || checking) return refuse(res, 429, 'Too many tries', { retryAfterMs: Math.max(wait, 0) });
    checking = true;
    const body = await readBody(req, MAX_JSON_BYTES).finally(() => (checking = false));
    let given: unknown;
    try {
      given = JSON.parse(body?.toString('utf8') ?? '')?.password;
    } catch {
      given = undefined;
    }
    if (typeof given !== 'string' || !passwordMatches(given, o.password())) {
      failures++;
      lastFailure = now();
      return refuse(res, 401, 'Not allowed');
    }
    failures = 0;
    token = randomBytes(32);
    send(res, 200, { ok: true }, cookie(token.toString('hex')));
  }

  async function save(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const body = await readBody(req, MAX_JSON_BYTES);
    if (!body) return refuse(res, 413, 'Too large');
    let data: { kind?: unknown; mode?: unknown; item?: unknown };
    try {
      data = JSON.parse(body.toString('utf8')) ?? {};
    } catch {
      return refuse(res, 400, 'Body is not JSON');
    }
    if (!isKind(data.kind)) return refuse(res, 400, 'kind must be cert, project, contact, disk, track, ambience or sfx');
    if (data.mode !== 'add' && data.mode !== 'edit') return refuse(res, 400, 'mode must be add or edit');
    const { file, validate } = KINDS[data.kind];
    const item = validate(data.item);
    if (!item.ok) return refuse(res, 400, item.error);
    const target = path.join(o.root, file);
    const next = upsert(JSON.parse(fs.readFileSync(target, 'utf8')) as { id: string }[], item.value, data.mode);
    if (!next.ok) return refuse(res, 400, next.error);
    fs.writeFileSync(target, JSON.stringify(next.value, null, 2) + '\n');
    send(res, 200, { ok: true });
  }

  /** Takes one entry out of its list. Its images stay on disk: another entry may still use them. */
  async function remove(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const body = await readBody(req, MAX_JSON_BYTES);
    if (!body) return refuse(res, 413, 'Too large');
    let data: { kind?: unknown; id?: unknown };
    try {
      data = JSON.parse(body.toString('utf8')) ?? {};
    } catch {
      return refuse(res, 400, 'Body is not JSON');
    }
    if (!isKind(data.kind)) return refuse(res, 400, 'kind must be cert, project, contact, disk, track, ambience or sfx');
    const target = path.join(o.root, KINDS[data.kind].file);
    const list = JSON.parse(fs.readFileSync(target, 'utf8')) as { id: string }[];
    const rest = list.filter((x) => x.id !== data.id);
    if (typeof data.id !== 'string' || rest.length === list.length) return refuse(res, 400, 'no such id');
    fs.writeFileSync(target, JSON.stringify(rest, null, 2) + '\n');
    send(res, 200, { ok: true });
  }

  async function upload(req: IncomingMessage, res: ServerResponse, query: URLSearchParams): Promise<void> {
    const kind = query.get('kind');
    if (kind !== 'cert' && kind !== 'project') return refuse(res, 400, 'kind must be cert or project');
    const body = await readBody(req, MAX_IMAGE_BYTES);
    if (!body) return refuse(res, 413, 'Image is larger than 5 MB');
    const ext = detectImage(body);
    if (!ext) return refuse(res, 400, 'Only PNG, JPEG and WebP images are accepted');
    const target = uploadTarget(o.root, kind, query.get('name') ?? '', ext);
    if (!target) return refuse(res, 400, 'The image needs a name with letters or digits');
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, body);
    send(res, 200, { ok: true, path: `/${UPLOAD_FOLDER[kind]}/${path.basename(target)}` });
  }

  return (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://x');
    if (!url.pathname.startsWith('/__dev/')) return next();
    const method = req.method ?? 'GET';
    const allowed = requestAllowed(
      { method, host: req.headers.host, origin: req.headers.origin, remoteAddress: req.socket.remoteAddress },
      o.port(),
    );
    if (!allowed) return refuse(res, 403, 'Not allowed');

    const route = `${method} ${url.pathname.slice('/__dev/'.length)}`;
    const run = (work: Promise<void>) =>
      void work.catch(() => {
        if (!res.headersSent) refuse(res, 500, 'Dev server error');
      });

    if (route === 'GET session') return send(res, 200, { ok: true, active: active(req) });
    if (route === 'POST login') return run(login(req, res));
    if (route === 'POST logout') {
      if (active(req)) token = null;
      return send(res, 200, { ok: true }, cookie('', '; Max-Age=0'));
    }
    if (route === 'POST save' || route === 'POST upload' || route === 'POST delete') {
      if (!active(req)) return refuse(res, 401, 'Not logged in');
      return run(route === 'POST save' ? save(req, res) : route === 'POST delete' ? remove(req, res) : upload(req, res, url.searchParams));
    }
    refuse(res, 404, 'No such dev endpoint');
  };
}

export function devModePlugin(): Plugin {
  let password = '';
  return {
    name: 'dev-mode',
    apply: 'serve',
    configResolved(config) {
      // '' as the prefix reads every key; DEV_PASSWORD has no VITE_ prefix so Vite never ships it.
      password = loadEnv(config.mode, config.envDir || config.root, '').DEV_PASSWORD ?? '';
    },
    configureServer(server) {
      const port = () => {
        const address = server.httpServer?.address();
        return typeof address === 'object' && address ? address.port : (server.config.server.port ?? 5173);
      };
      server.middlewares.use(createDevHandler({ root: server.config.root, port, password: () => password }));
    },
  };
}
