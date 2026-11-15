/**
 * Dev mode: the hidden `dev` command and what it unlocks. Development only. main.ts loads this
 * behind import.meta.env.DEV, so none of it is in the published site, and the password is checked
 * by the dev server (scripts/devModePlugin.ts), never here.
 *
 * Adding a new part to the site? Give its content a JSON file and add its commands and form here.
 */
import type { Disk } from '../config/about';
import type { Track } from '../config/radio';
import type { Certificate } from '../config/certificates';
import type { ContactEntry } from '../config/contact';
import type { Project } from '../config/projects';
import type { Terminal } from '../screen/terminal';
import type { DevApi } from './devApi';

export interface DevForms {
  cert(id?: string): void;
  project(id?: string): void;
  track(id?: string): void;
  ambience(id?: string): void;
  sfx(id?: string): void;
  contact(id?: string): void;
  disk(id?: string): void;
}

export interface DevModeDeps {
  api: DevApi;
  askPassword: () => Promise<string | null>;
  print: (text: string) => void;
  forms: DevForms;
  badge: (on: boolean) => void;
  certIds: () => string[];
  projectIds: () => string[];
  contactIds: () => string[];
  diskIds: () => string[];
  trackIds: () => string[];
  ambienceIds: () => string[];
  sfxIds: () => string[];
}

export interface DevMode {
  /** Terminal hook: true when dev mode took the command. */
  onUnknown(raw: string): boolean;
  /** Picks the session back up after a reload. */
  restore(): Promise<void>;
  /** The server no longer knows us (it restarted, or the session was replaced). */
  sessionLost(): void;
}

// The same words the terminal uses, so a wrong password looks like a command that does not exist.
const UNKNOWN = 'Bad command or file name';
const HELP = [
  '  dev help            List the dev commands',
  '  list certs          Show the certificate ids',
  '  list projects       Show the project ids',
  '  list contacts       Show the contact line ids',
  '  list disks          Show the floppy disk ids',
  '  list tracks         Show the radio tune ids',
  '  add cert            Hang a new certificate',
  '  edit cert <id>      Change a certificate',
  '  add project         Shelve a new project',
  '  edit project <id>   Change a project',
  '  add contact         Type a new line on the contact card',
  '  edit contact <id>   Change a line on the contact card',
  '  add disk            Put a new floppy disk on the desk',
  '  edit disk <id>      Change what a floppy disk holds',
  '  add track           Give the radio another tune',
  '  edit track <id>     Change a tune on the radio, or its volume',
  '  list ambience       Show the room sound ids',
  '  edit ambience <id>  Change a room sound, or its volume',
  '  list sfx            Show the screen sound ids',
  '  edit sfx <id>       Change a screen sound, or its volume',
  '  logout              Leave dev mode',
];

export function createDevMode(d: DevModeDeps): DevMode {
  let on = false;
  let asking = false;

  const set = (next: boolean) => {
    on = next;
    d.badge(next);
  };

  async function login(): Promise<void> {
    if (asking) return;
    asking = true;
    try {
      const password = await d.askPassword();
      if (password === null) return;
      if (await d.api.login(password)) {
        set(true);
        d.print('Dev mode on. Type dev help.');
      } else d.print(UNKNOWN);
    } catch {
      d.print(UNKNOWN);
    } finally {
      asking = false;
    }
  }

  function edit(what: string, id: string): boolean {
    if (what === 'cert') {
      if (d.certIds().includes(id)) d.forms.cert(id);
      else d.print(`No such certificate: ${id}`);
    } else if (what === 'project') {
      if (d.projectIds().includes(id)) d.forms.project(id);
      else d.print(`No such project: ${id}`);
    } else if (what === 'disk') {
      if (d.diskIds().includes(id)) d.forms.disk(id);
      else d.print(`No such disk: ${id}`);
    } else if (what === 'track') {
      if (d.trackIds().includes(id)) d.forms.track(id);
      else d.print(`No such track: ${id}`);
    } else if (what === 'ambience') {
      if (d.ambienceIds().includes(id)) d.forms.ambience(id);
      else d.print(`No such room sound: ${id}`);
    } else if (what === 'sfx') {
      if (d.sfxIds().includes(id)) d.forms.sfx(id);
      else d.print(`No such screen sound: ${id}`);
    } else {
      if (d.contactIds().includes(id)) d.forms.contact(id);
      else d.print(`No such contact line: ${id}`);
    }
    return true;
  }

  /** The ids `edit` takes, one a line. */
  function list(what: string): boolean {
    const ids = what === 'cert' ? d.certIds() : what === 'project' ? d.projectIds() : what === 'disk' ? d.diskIds() : what === 'track' ? d.trackIds() : what === 'ambience' ? d.ambienceIds() : what === 'sfx' ? d.sfxIds() : d.contactIds();
    if (ids.length) ids.forEach((id) => d.print('  ' + id));
    else d.print('None yet.');
    return true;
  }

  return {
    onUnknown(raw) {
      const words = raw.trim().toLowerCase().split(/\s+/);
      const cmd = words.join(' ');
      if (!on) {
        if (cmd !== 'dev') return false;
        void login();
        return true;
      }
      if (cmd === 'dev') d.print('Dev mode is on. Type dev help.');
      else if (cmd === 'dev help') HELP.forEach(d.print);
      else if (cmd === 'add cert') d.forms.cert(undefined);
      else if (cmd === 'add project') d.forms.project(undefined);
      else if (cmd === 'add contact') d.forms.contact(undefined);
      else if (cmd === 'add disk') d.forms.disk(undefined);
      else if (cmd === 'add track') d.forms.track(undefined);
      else if (words.length === 3 && words[0] === 'edit' && ['cert', 'project', 'contact', 'disk', 'track', 'ambience', 'sfx'].includes(words[1])) return edit(words[1], words[2]);
      else if (words.length === 2 && words[0] === 'list' && ['cert', 'project', 'contact', 'disk', 'track', 'ambience', 'sfx'].includes(words[1].replace(/s$/, ''))) return list(words[1].replace(/s$/, ''));
      else if (cmd === 'logout') {
        set(false);
        void d.api.logout().catch(() => {});
        d.print('Dev mode off.');
      } else return false;
      return true;
    },
    async restore() {
      if (await d.api.session().catch(() => false)) set(true);
    },
    sessionLost() {
      set(false);
      d.print('Dev session ended. Type dev to log in again.');
    },
  };
}

/** Wires dev mode to the real terminal, server and page. Returns the terminal's onUnknown hook. */
export async function initDevMode(ctx: {
  terminal: Terminal;
  certificates: Certificate[];
  projects: Project[];
  contacts: ContactEntry[];
  disks: Disk[];
  tracks: Track[];
  ambience: Track[];
  sfx: Track[];
}): Promise<(raw: string) => boolean> {
  await import('../styles/dev.css');
  const [{ devApi }, { askPassword }, { createDevForms }] = await Promise.all([
    import('./devApi'),
    import('./devLogin'),
    import('./devForms'),
  ]);

  const badge = document.createElement('div');
  badge.className = 'dev-badge';
  badge.textContent = 'DEV';
  badge.setAttribute('aria-hidden', 'true');
  badge.hidden = true;
  document.body.append(badge);

  const dev: DevMode = createDevMode({
    api: devApi,
    askPassword,
    print: (text) => ctx.terminal.print(text),
    forms: createDevForms({ api: devApi, certificates: ctx.certificates, projects: ctx.projects, contacts: ctx.contacts, disks: ctx.disks, tracks: ctx.tracks, ambience: ctx.ambience, sfx: ctx.sfx, onSessionLost: () => dev.sessionLost() }),
    badge: (on) => (badge.hidden = !on),
    certIds: () => ctx.certificates.map((c) => c.id),
    projectIds: () => ctx.projects.map((p) => p.id),
    contactIds: () => ctx.contacts.map((c) => c.id),
    diskIds: () => ctx.disks.map((d) => d.id),
    trackIds: () => ctx.tracks.map((t) => t.id),
    ambienceIds: () => ctx.ambience.map((t) => t.id),
    sfxIds: () => ctx.sfx.map((t) => t.id),
  });
  await dev.restore();
  return dev.onUnknown;
}
