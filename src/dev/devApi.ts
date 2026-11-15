/** Calls to the dev server's /__dev endpoints. The session rides in an HttpOnly cookie this code never sees. */

export type ApiFailure = { ok: false; error: string; status: number };

export interface DevApi {
  session(): Promise<boolean>;
  login(password: string): Promise<boolean>;
  logout(): Promise<void>;
  save(kind: 'cert' | 'project' | 'contact' | 'disk' | 'track' | 'ambience' | 'sfx', mode: 'add' | 'edit', item: unknown): Promise<{ ok: true } | ApiFailure>;
  remove(kind: 'cert' | 'project' | 'contact' | 'disk' | 'track' | 'ambience' | 'sfx', id: string): Promise<{ ok: true } | ApiFailure>;
  upload(kind: 'cert' | 'project', name: string, file: Blob): Promise<{ ok: true; path: string } | ApiFailure>;
}

async function call<T extends object>(method: 'GET' | 'POST', path: string, body?: BodyInit): Promise<({ ok: true } & T) | ApiFailure> {
  try {
    const res = await fetch(`/__dev/${path}`, { method, body, credentials: 'same-origin', cache: 'no-store' });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.ok) return data;
    return { ok: false, error: typeof data?.error === 'string' ? data.error : `The dev server said ${res.status}`, status: res.status };
  } catch {
    return { ok: false, error: 'The dev server did not answer', status: 0 };
  }
}

export const devApi: DevApi = {
  async session() {
    const r = await call<{ active: boolean }>('GET', 'session');
    return r.ok && r.active;
  },
  async login(password) {
    return (await call('POST', 'login', JSON.stringify({ password }))).ok;
  },
  async logout() {
    await call('POST', 'logout', '{}');
  },
  save: (kind, mode, item) => call('POST', 'save', JSON.stringify({ kind, mode, item })),
  remove: (kind, id) => call('POST', 'delete', JSON.stringify({ kind, id })),
  upload: (kind, name, file) => call<{ path: string }>('POST', `upload?kind=${kind}&name=${encodeURIComponent(name)}`, file),
};
