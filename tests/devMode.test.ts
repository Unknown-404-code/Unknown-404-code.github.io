import { describe, expect, it, vi } from 'vitest';
import { createDevMode, type DevModeDeps } from '../src/dev/devMode';

/** Lets the promise chain behind onUnknown('dev') settle. */
const settle = () => new Promise((done) => setTimeout(done, 0));

function make(over: { password?: string | null; loginOk?: boolean | Error; session?: boolean } = {}) {
  const printed: string[] = [];
  const deps = {
    api: {
      session: vi.fn(async () => over.session ?? false),
      login: vi.fn(async () => {
        if (over.loginOk instanceof Error) throw over.loginOk;
        return over.loginOk ?? true;
      }),
      logout: vi.fn(async () => {}),
      save: vi.fn(),
      remove: vi.fn(),
      upload: vi.fn(),
    },
    askPassword: vi.fn(async () => (over.password === undefined ? 'pw' : over.password)),
    print: (text: string) => printed.push(text),
    forms: { cert: vi.fn(), project: vi.fn(), contact: vi.fn(), disk: vi.fn(), track: vi.fn(), ambience: vi.fn(), sfx: vi.fn() },
    badge: vi.fn(),
    certIds: () => ['sample-1'],
    projectIds: () => ['lantern'],
    contactIds: () => ['email'],
    diskIds: () => ['whoami'],
    trackIds: () => ['jazz'],
    ambienceIds: () => ['room-tone'],
    sfxIds: () => ['key'],
  } satisfies DevModeDeps;
  return { dev: createDevMode(deps), deps, printed };
}

async function loggedIn() {
  const m = make();
  m.dev.onUnknown('dev');
  await settle();
  m.printed.length = 0;
  return m;
}

describe('dev mode, logged out', () => {
  it.each(['add cert', 'dev help', 'logout', 'edit project lantern', 'add project'])('does not know "%s"', (cmd) => {
    const { dev, printed, deps } = make();
    expect(dev.onUnknown(cmd)).toBe(false);
    expect(printed).toEqual([]);
    expect(deps.forms.cert).not.toHaveBeenCalled();
    expect(deps.forms.project).not.toHaveBeenCalled();
  });

  it('answers a wrong password like any unknown command', async () => {
    const { dev, printed, deps } = make({ password: 'bad', loginOk: false });
    expect(dev.onUnknown('dev')).toBe(true);
    await settle();
    expect(printed).toEqual(['Bad command or file name']);
    expect(deps.badge).not.toHaveBeenCalledWith(true);
    expect(dev.onUnknown('add cert')).toBe(false);
  });

  it('says nothing when the password box is cancelled', async () => {
    const { dev, printed, deps } = make({ password: null });
    dev.onUnknown('dev');
    await settle();
    expect(printed).toEqual([]);
    expect(deps.api.login).not.toHaveBeenCalled();
  });

  it('answers a failed request like any unknown command', async () => {
    const { dev, printed } = make({ loginOk: new Error('network') });
    dev.onUnknown('dev');
    await settle();
    expect(printed).toEqual(['Bad command or file name']);
  });

  it('turns on with the right password', async () => {
    const { dev, printed, deps } = make();
    expect(dev.onUnknown('  DEV ')).toBe(true);
    await settle();
    expect(deps.api.login).toHaveBeenCalledWith('pw');
    expect(printed).toEqual(['Dev mode on. Type dev help.']);
    expect(deps.badge).toHaveBeenCalledWith(true);
  });

  it('opens one password box at a time', async () => {
    const { dev, deps } = make();
    dev.onUnknown('dev');
    dev.onUnknown('dev');
    await settle();
    expect(deps.askPassword).toHaveBeenCalledTimes(1);
  });
});

describe('dev mode, logged in', () => {
  it('opens an empty certificate form', async () => {
    const { dev, deps } = await loggedIn();
    expect(dev.onUnknown('add cert')).toBe(true);
    expect(deps.forms.cert).toHaveBeenCalledWith(undefined);
  });

  it('opens a filled certificate form', async () => {
    const { dev, deps } = await loggedIn();
    expect(dev.onUnknown('edit cert sample-1')).toBe(true);
    expect(deps.forms.cert).toHaveBeenCalledWith('sample-1');
  });

  it('says so when the certificate does not exist', async () => {
    const { dev, deps, printed } = await loggedIn();
    expect(dev.onUnknown('edit cert nope')).toBe(true);
    expect(printed).toEqual(['No such certificate: nope']);
    expect(deps.forms.cert).not.toHaveBeenCalled();
  });

  it('ignores case and extra spaces', async () => {
    const { dev, deps } = await loggedIn();
    expect(dev.onUnknown('EDIT  Project  lantern')).toBe(true);
    expect(deps.forms.project).toHaveBeenCalledWith('lantern');
  });

  it('opens an empty project form', async () => {
    const { dev, deps } = await loggedIn();
    dev.onUnknown('add project');
    expect(deps.forms.project).toHaveBeenCalledWith(undefined);
  });

  it('says so when the project does not exist', async () => {
    const { dev, printed } = await loggedIn();
    dev.onUnknown('edit project nope');
    expect(printed).toEqual(['No such project: nope']);
  });

  it('opens the contact line forms', async () => {
    const { dev, deps, printed } = await loggedIn();
    expect(dev.onUnknown('add contact')).toBe(true);
    expect(deps.forms.contact).toHaveBeenLastCalledWith(undefined);
    expect(dev.onUnknown('edit contact email')).toBe(true);
    expect(deps.forms.contact).toHaveBeenLastCalledWith('email');
    expect(dev.onUnknown('edit contact nope')).toBe(true);
    expect(printed).toEqual(['No such contact line: nope']);
  });

  it.each([
    ['list certs', 'sample-1'],
    ['list projects', 'lantern'],
    ['list contacts', 'email'],
    ['list disks', 'whoami'],
    ['list cert', 'sample-1'],
  ])('"%s" prints the ids', async (cmd, id) => {
    const { dev, printed } = await loggedIn();
    expect(dev.onUnknown(cmd)).toBe(true);
    expect(printed).toEqual([`  ${id}`]);
  });

  it('does not list ids when logged out', () => {
    const { dev, printed } = make();
    expect(dev.onUnknown('list certs')).toBe(false);
    expect(printed).toEqual([]);
  });

  it('lists its commands', async () => {
    const { dev, printed } = await loggedIn();
    expect(dev.onUnknown('dev help')).toBe(true);
    for (const cmd of ['add cert', 'edit cert <id>', 'add project', 'edit project <id>', 'add contact', 'edit contact <id>', 'logout'])
      expect(printed.some((l) => l.includes(cmd))).toBe(true);
  });

  it('does not ask for the password again', async () => {
    const { dev, deps, printed } = await loggedIn();
    expect(dev.onUnknown('dev')).toBe(true);
    expect(printed).toEqual(['Dev mode is on. Type dev help.']);
    expect(deps.askPassword).toHaveBeenCalledTimes(1);
  });

  it('leaves other unknown commands to the terminal', async () => {
    const { dev } = await loggedIn();
    expect(dev.onUnknown('add nonsense')).toBe(false);
    expect(dev.onUnknown('edit cert')).toBe(false);
  });

  it('logs out', async () => {
    const { dev, deps, printed } = await loggedIn();
    expect(dev.onUnknown('logout')).toBe(true);
    await settle();
    expect(deps.api.logout).toHaveBeenCalled();
    expect(printed).toEqual(['Dev mode off.']);
    expect(deps.badge).toHaveBeenLastCalledWith(false);
    expect(dev.onUnknown('add cert')).toBe(false);
  });

  it('drops out when the session is lost', async () => {
    const { dev, deps, printed } = await loggedIn();
    dev.sessionLost();
    expect(printed).toEqual(['Dev session ended. Type dev to log in again.']);
    expect(deps.badge).toHaveBeenLastCalledWith(false);
    expect(dev.onUnknown('add cert')).toBe(false);
  });
});

describe('dev mode after a reload', () => {
  it('comes back on when the server still holds the session', async () => {
    const { dev, deps, printed } = make({ session: true });
    await dev.restore();
    expect(deps.badge).toHaveBeenCalledWith(true);
    expect(printed).toEqual([]);
    expect(dev.onUnknown('add project')).toBe(true);
    expect(deps.askPassword).not.toHaveBeenCalled();
  });

  it('stays off when there is no session', async () => {
    const { dev } = make({ session: false });
    await dev.restore();
    expect(dev.onUnknown('add project')).toBe(false);
  });
});
