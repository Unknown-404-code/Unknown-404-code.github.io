# Dev mode: design

Date: 2026-11-11. Status: awaiting review.

## Goal

A hidden way for the site owner to add and edit certificates and projects from inside the site,
instead of hand-editing config files. Typing `dev` in the CRT terminal opens a password box in the
middle of the screen. After the right password the site looks the same, but editing commands work.

Dev mode is **local only** for now: it exists only under `npm run dev` on the owner's PC. The
published build contains no dev code, no password and no save endpoint. A move to a live site with a
backend may come later and needs its own design and security review.

## What the owner said

- `dev` opens a password box in the middle of the screen.
- `dev` is not listed by `help`.
- After login everything stays similar, plus: add certifications, add projects, add project details.
- Dev mode must grow with every new part of the site.
- Find and close the ways an attacker could get into dev mode.

Assumptions (mine): editing existing entries is wanted as well as adding; delete and reorder are
not needed yet.

## Behaviour

### Entry

- `dev` typed at the terminal prompt opens a centred `<dialog>` with one masked password field,
  styled like the terminal (green phosphor, monospace).
- Right password: the dialog closes, the terminal prints `Dev mode on. Type dev help.` and a small
  `DEV` badge shows in a screen corner.
- Wrong password: the dialog closes and the terminal prints `Bad command or file name`, the same
  reply as any unknown command.
- No `DEV_PASSWORD` configured: `dev` replies `Bad command or file name`.
- `dev` is not in `site.help` and not in the menu. In the published build the command does not
  exist at all.
- Login survives a page reload. It ends on `logout` or when the dev server stops.

### Commands (only after login)

| Command | Does |
|---|---|
| `dev help` | Lists the dev commands |
| `add cert` | Opens an empty certificate form |
| `edit cert <id>` | Opens the form filled with that certificate |
| `add project` | Opens an empty project form |
| `edit project <id>` | Opens the form filled with that project |
| `logout` | Leaves dev mode |

Before login every one of these replies `Bad command or file name`.

### Forms

One `<dialog>` panel over the room, reusing the credits dialog pattern.

- Certificate: id (auto from the title on add, fixed on edit), title, issuer, date, verify link,
  image upload, paper size (A4 landscape, A4 portrait, or custom width and height in metres).
- Project: id (same rule), title, summary, cover colour, links (label and URL, add and remove rows),
  pages. Each page is a list of blocks; a block is a text scrap or an image (upload, alt text,
  caption). Pages and blocks can be added and removed.
- Save validates, writes, and the page reloads showing the new frame or book. Errors show in the
  form and nothing is written.

Frame options (`frame`) and the advanced cover options (`binding`, `bands`, ...) and block
placement (`at`) are kept if already present but have no form fields yet.

## Architecture

### Content moves to JSON

- `src/config/certificates.json` and `src/config/projects.json` hold the lists.
- `certificates.ts` and `projects.ts` keep the types, helpers and comments, and export the imported
  JSON with its type. Every consumer keeps importing from the `.ts` files, unchanged.
- Why: dev mode writes data with `JSON.stringify`. It never generates TypeScript, so content can
  never become code.

### Client (`src/dev/`)

- `devMode.ts`: handles the `dev` command and the dev commands, talks to the endpoints.
- `devLogin.ts`: the password dialog.
- `devForms.ts`: the certificate and project forms.
- `Terminal` gains one option, `onUnknown?: (raw: string) => boolean`. When it returns true the
  terminal skips its `Bad command` reply. The terminal knows nothing about dev mode.
- `main.ts` loads dev mode the way it already loads lookdev: `if (import.meta.env.DEV)` around a
  dynamic `import('./dev/devMode')`. Vite removes the whole branch from the published build.

### Server (`scripts/devModePlugin.ts`, a Vite plugin)

`apply: 'serve'`, so it is not part of `vite build` or `vite preview`.

| Endpoint | Does |
|---|---|
| `POST /__dev/login` | Body `{ password }`. Sets the session cookie on success. |
| `GET /__dev/session` | `{ active: boolean }`, so the client knows after a reload. |
| `POST /__dev/logout` | Clears the session. |
| `POST /__dev/save` | Body `{ kind: 'cert' \| 'project', item }`. Validates, then adds or replaces by id in the JSON file. |
| `POST /__dev/upload?kind=cert\|project&name=...` | Raw image body. Returns the public path. |

Validation and path logic live in `scripts/devModeRules.ts` as pure functions so they can be unit
tested without a server.

## Security

The main defence is absence: the published site ships nothing of this. The rest protects the
owner's PC while the dev server runs.

| Threat | Defence |
|---|---|
| Dev code leaks into the published build | `import.meta.env.DEV` guard plus `apply: 'serve'`. A test builds the site and fails if `__dev`, `DEV_PASSWORD` or the dev module names appear in `dist/`. |
| Password readable in browser code | `DEV_PASSWORD` in `.env.local`, read only by the plugin in Node. No `VITE_` prefix, so Vite never exposes it. `.env*.local` added to `.gitignore`. Compared with `crypto.timingSafeEqual` on SHA-256 digests. |
| A website the owner visits calls `localhost:5173` (CSRF) | Session is a random 32-byte token in an `HttpOnly; SameSite=Strict; Path=/__dev` cookie. Every `/__dev` request must also carry an `Origin` equal to the dev server's own origin. |
| DNS rebinding | `Host` header must be `localhost`, `127.0.0.1` or `[::1]` with the server's port. |
| Someone on the same network (when run with `--host`) | Requests whose socket address is not loopback are refused. |
| Password guessing | After 5 wrong tries, each further try waits: 2 s, 4 s, 8 s, up to 60 s. Counter resets on success. |
| Path traversal or overwrite by upload | The client's file name is discarded except for a slug of `[a-z0-9-]`. Extension comes from the detected type. Target is always inside `public/certificates/` or `public/projects/`, checked after `path.resolve`. |
| Dangerous uploads | Only PNG, JPEG and WebP, detected by magic bytes. 5 MB cap. SVG refused, since it can carry script. |
| Oversized or malformed bodies | JSON body capped at 1 MB. Items validated field by field: known keys only, string length caps, numbers finite and in range, ids match `[a-z0-9-]+`. |
| `javascript:` or `data:` links | `url` fields must parse as `http:` or `https:`. Image paths must start with `/certificates/` or `/projects/`. |
| Script injected through content | Forms build DOM with `textContent` and escaped attributes. Saved data is JSON only. |
| Stolen or stale session | Token lives in server memory, dies when the dev server stops, cleared by `logout`. `HttpOnly` keeps page script from reading it. |
| Login state reveals that dev mode exists | Wrong password and unconfigured password give the ordinary `Bad command` reply. |

Known limit: anything already running as the owner's user on the PC can read `.env.local` and edit
the files directly. Dev mode does not defend against that and cannot.

## Tests

- `tests/terminal.test.ts`: `onUnknown` returning true suppresses `Bad command`; `help` output has no
  `dev`.
- `tests/devModeRules.test.ts`: item validation (good and bad certs and projects), URL scheme check,
  slug and path containment, magic-byte detection, origin and host checks, back-off timing.
- `tests/devModeBuild.test.ts`: production build contains no dev strings.
- Existing tests keep passing after the JSON move.
- Manual check in the browser: login, wrong password, add a cert with an image, add a project with
  two pages, reload, logout.

## Not in this version

- Delete and reorder of certificates and projects (edit the JSON by hand).
- Editing `site.ts` text: name, tagline, menu, contact links.
- Form fields for frame options, advanced cover options and block placement.
- Any dev mode on the published site.

## Keeping it current

README's "Add a new part of the room" section gains a step: give the new part's content a JSON file
and a dev mode form. Each future section design includes that step.
