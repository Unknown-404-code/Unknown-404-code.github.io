import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDevHandler } from '../scripts/devModePlugin';
import { MAX_IMAGE_BYTES } from '../scripts/devModeRules';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const cert = { id: 'aws', title: 'AWS', issuer: 'Amazon', date: '2026' };

let root: string;
let server: http.Server;
let base: string;
let clock: number;
let password: string;
let cookie: string;

const certFile = () => path.join(root, 'src/config/certificates.json');
const saved = () => JSON.parse(fs.readFileSync(certFile(), 'utf8'));

async function call(method: string, url: string, body?: BodyInit, headers: Record<string, string> = {}) {
  const res = await fetch(base + url, { method, body, headers: { origin: base, ...(cookie ? { cookie } : {}), ...headers } });
  return { status: res.status, headers: res.headers, json: (await res.json().catch(() => null)) as Record<string, unknown> | null };
}
const post = (url: string, data: unknown, headers?: Record<string, string>) => call('POST', url, JSON.stringify(data), headers);

async function login(pw = 'pw') {
  const res = await post('/__dev/login', { password: pw });
  const set = res.headers.get('set-cookie');
  if (res.status === 200 && set) cookie = set.split(';')[0];
  return res;
}

beforeEach(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'devmode-'));
  fs.mkdirSync(path.join(root, 'src/config'), { recursive: true });
  fs.writeFileSync(certFile(), '[]\n');
  fs.writeFileSync(path.join(root, 'src/config/projects.json'), '[]\n');
  clock = 1_000_000;
  password = 'pw';
  cookie = '';
  let port = 0;
  const handler = createDevHandler({ root, port: () => port, password: () => password, now: () => clock });
  server = http.createServer((req, res) => handler(req, res, () => res.writeHead(404).end()));
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  port = (server.address() as AddressInfo).port;
  base = `http://127.0.0.1:${port}`;
});

afterEach(async () => {
  await new Promise((done) => server.close(done));
  fs.rmSync(root, { recursive: true, force: true });
});

describe('dev mode server', () => {
  it('refuses a save without a login', async () => {
    expect((await post('/__dev/save', { kind: 'cert', mode: 'add', item: cert })).status).toBe(401);
    expect(saved()).toEqual([]);
  });

  it('refuses a wrong password', async () => {
    expect((await login('nope')).status).toBe(401);
  });

  it('gives a locked-down cookie for the right password', async () => {
    const res = await login();
    expect(res.status).toBe(200);
    const set = res.headers.get('set-cookie')!;
    expect(set).toMatch(/^dev_session=[0-9a-f]{64};/);
    expect(set).toContain('HttpOnly');
    expect(set).toContain('SameSite=Strict');
    expect(set).toContain('Path=/__dev');
  });

  it('refuses every login when no password is configured', async () => {
    password = '';
    expect((await login('')).status).toBe(401);
  });

  it('makes a guesser wait after five wrong passwords', async () => {
    for (let i = 0; i < 5; i++) expect((await login('nope')).status).toBe(401);
    const early = await login();
    expect(early.status).toBe(429);
    expect(early.json?.retryAfterMs).toBe(2000);
    clock += 2000;
    expect((await login()).status).toBe(200);
  });

  it('checks one password at a time, so guesses sent together cannot slip past the wait', async () => {
    // Each guess sends its headers first and its body a moment later, so all ten are open at once.
    const guess = () =>
      new Promise<number>((done, fail) => {
        const req = http.request(base + '/__dev/login', { method: 'POST', headers: { origin: base } }, (res) => {
          res.resume();
          done(res.statusCode ?? 0);
        });
        req.on('error', fail);
        req.flushHeaders();
        setTimeout(() => req.end(JSON.stringify({ password: 'nope' })), 60);
      });
    const all = await Promise.all(Array.from({ length: 10 }, guess));
    expect(all.filter((s) => s === 401)).toHaveLength(1);
    expect(all.filter((s) => s === 429)).toHaveLength(9);
  });

  it('reports the session', async () => {
    expect((await call('GET', '/__dev/session')).json).toEqual({ ok: true, active: false });
    await login();
    expect((await call('GET', '/__dev/session')).json).toEqual({ ok: true, active: true });
  });

  it('adds, refuses a duplicate, then edits in place', async () => {
    await login();
    expect((await post('/__dev/save', { kind: 'cert', mode: 'add', item: cert })).status).toBe(200);
    expect(saved()).toEqual([cert]);
    const again = await post('/__dev/save', { kind: 'cert', mode: 'add', item: cert });
    expect(again.status).toBe(400);
    expect(again.json?.error).toBe('id already exists');
    expect((await post('/__dev/save', { kind: 'cert', mode: 'edit', item: { ...cert, title: 'AWS 2' } })).status).toBe(200);
    expect(saved()).toEqual([{ ...cert, title: 'AWS 2' }]);
    expect(fs.readFileSync(certFile(), 'utf8').endsWith(']\n')).toBe(true);
  });

  it('deletes one entry by id and leaves the rest', async () => {
    await login();
    await post('/__dev/save', { kind: 'cert', mode: 'add', item: cert });
    await post('/__dev/save', { kind: 'cert', mode: 'add', item: { ...cert, id: 'other' } });
    expect((await post('/__dev/delete', { kind: 'cert', id: 'aws' })).status).toBe(200);
    expect(saved()).toEqual([{ ...cert, id: 'other' }]);
  });

  it('refuses to delete an id that is not there, or not a string', async () => {
    await login();
    await post('/__dev/save', { kind: 'cert', mode: 'add', item: cert });
    const none = await post('/__dev/delete', { kind: 'cert', id: 'nope' });
    expect(none.status).toBe(400);
    expect(none.json?.error).toBe('no such id');
    expect((await post('/__dev/delete', { kind: 'cert', id: ['aws'] })).status).toBe(400);
    expect((await post('/__dev/delete', { kind: 'nope', id: 'aws' })).status).toBe(400);
    expect(saved()).toEqual([cert]);
  });

  it('refuses a delete without a login', async () => {
    await login();
    await post('/__dev/save', { kind: 'cert', mode: 'add', item: cert });
    cookie = '';
    expect((await post('/__dev/delete', { kind: 'cert', id: 'aws' })).status).toBe(401);
    expect(saved()).toEqual([cert]);
  });

  it('refuses a javascript: link and writes nothing', async () => {
    await login();
    expect((await post('/__dev/save', { kind: 'cert', mode: 'add', item: { ...cert, url: 'javascript:x' } })).status).toBe(400);
    expect(saved()).toEqual([]);
  });

  it('refuses an unknown kind and a body that is not JSON', async () => {
    await login();
    expect((await post('/__dev/save', { kind: 'site', mode: 'add', item: cert })).status).toBe(400);
    expect((await call('POST', '/__dev/save', '{nope')).status).toBe(400);
  });

  it('saves a contact line but takes no upload for one', async () => {
    const file = path.join(root, 'src/config/contact.json');
    fs.writeFileSync(file, '[]\n');
    const line = { id: 'email', label: 'Email', value: 'me@example.com', url: 'mailto:me@example.com' };
    await login();
    expect((await post('/__dev/save', { kind: 'contact', mode: 'add', item: { ...line, url: 'javascript:x' } })).status).toBe(400);
    expect((await post('/__dev/save', { kind: 'contact', mode: 'add', item: line })).status).toBe(200);
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual([line]);
    expect((await call('POST', '/__dev/upload?kind=contact&name=x', PNG)).status).toBe(400);
    expect((await call('POST', '/__dev/upload?kind=toString&name=x', PNG)).status).toBe(400);
  });

  it('refuses another site, even with the session cookie', async () => {
    await login();
    expect((await post('/__dev/save', { kind: 'cert', mode: 'add', item: cert }, { origin: 'http://evil.com' })).status).toBe(403);
    expect(saved()).toEqual([]);
  });

  it('refuses a made-up session token', async () => {
    await login();
    cookie = `dev_session=${'0'.repeat(64)}`;
    expect((await post('/__dev/save', { kind: 'cert', mode: 'add', item: cert })).status).toBe(401);
  });

  it('stores a PNG under a slug of the given name', async () => {
    await login();
    const res = await call('POST', '/__dev/upload?kind=cert&name=My%20Cert', PNG);
    expect(res.status).toBe(200);
    expect(res.json?.path).toBe('/certificates/my-cert.png');
    expect(fs.readFileSync(path.join(root, 'public/certificates/my-cert.png'))).toEqual(Buffer.from(PNG));
  });

  it('refuses an SVG upload', async () => {
    await login();
    expect((await call('POST', '/__dev/upload?kind=cert&name=x', '<svg xmlns="http://www.w3.org/2000/svg">')).status).toBe(400);
    expect(fs.existsSync(path.join(root, 'public/certificates'))).toBe(false);
  });

  it('refuses an upload without a login', async () => {
    expect((await call('POST', '/__dev/upload?kind=cert&name=x', PNG)).status).toBe(401);
  });

  it('refuses an upload over the size cap', async () => {
    await login();
    const big = new Uint8Array(MAX_IMAGE_BYTES + 1);
    big.set(PNG);
    const res = await call('POST', '/__dev/upload?kind=cert&name=x', big).catch(() => ({ status: 413 }));
    expect(res.status).toBe(413);
    expect(fs.existsSync(path.join(root, 'public/certificates/x.png'))).toBe(false);
  });

  it('ends the session on logout', async () => {
    await login();
    expect((await post('/__dev/logout', {})).status).toBe(200);
    expect((await post('/__dev/save', { kind: 'cert', mode: 'add', item: cert })).status).toBe(401);
  });

  it('passes other paths on', async () => {
    expect((await call('GET', '/index.html')).status).toBe(404);
  });
});
