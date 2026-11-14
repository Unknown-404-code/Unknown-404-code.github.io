# CRT room portfolio

A dark 3D study where a bare bulb flickers on above an old CRT computer, the camera pushes in
to the screen, and a green phosphor terminal becomes the home page. Built with Vite, plain
three.js and GSAP.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (Vitest)
npm run build      # production build in dist/
npm run preview    # serve dist/ at http://localhost:4173
```

Useful URLs while developing:

- `/?reducedMotion=1` forces the reduced-motion intro (no flicker, no camera flight).
- `/classic.html` is the plain-HTML classic view.
- Every load plays the full intro; press Skip intro (or Esc) to jump straight to the terminal.

## Make it yours

Everything a visitor reads lives in [`src/config/site.ts`](src/config/site.ts): your name (the
block-letter logo is generated from it), tagline, menu entries and their "coming soon" text,
command help, contact links and credits. Also update the `<title>` and description in
`index.html` and `classic.html`.

## Your projects

Each project is a book on the shelf. Edit [`src/config/projects.json`](src/config/projects.json),
or use [dev mode](#dev-mode): title, cover colour, a list of blocks per page, and links. The options
are described in [`src/config/projects.ts`](src/config/projects.ts). Put screenshots in `public/projects/` and give
each one alt text. The book, its layout and the classic view all come from that file. Certificates work the same way,
from [`src/config/certificates.json`](src/config/certificates.json) and `public/certificates/`. The current
entries are samples.

`cover.color` is the leather. Each book is also bound a little differently, chosen from its place
on the shelf. To choose yourself, add any of these to `cover`:

| Option | Values |
|---|---|
| `binding` | `'full'` (all leather), `'half'` (leather spine and corners, marbled sides), `'quarter'` (leather spine, cloth sides) |
| `bands` | `5`, `4` or `3` raised bands across the spine, or `0` for a smooth spine with gilt lines |
| `label` | the title label's colour, such as `'#6b1d1b'`, or `null` to letter the spine itself |
| `tool` | the ornament on the spine: `'lozenge'`, `'fleuron'`, `'star'`, `'rosette'` or `'none'` |
| `edges` | the page edges: `'plain'`, `'sprinkled'` or `'gilt'` |
| `wear` | `0` for nearly new to `1` for badly rubbed |
| `title` | `'across'` the spine or `'along'` it |

Every shelf and book duration is in [`src/config/timings.ts`](src/config/timings.ts).

## Dev mode

A hidden editor for the site owner. It exists only while `npm run dev` is running on your own PC.
The published site contains none of it: no command, no password, no way to save.

1. Create `.env.local` next to `package.json` with one line: `DEV_PASSWORD=your-password`. Git ignores
   this file. Restart `npm run dev` after changing it.
2. In the terminal on the CRT, type `dev` and enter the password. `help` does not list this command.
3. A `DEV` mark appears in the corner and these commands work:

| Command | Does |
|---|---|
| `dev help` | Lists the dev commands |
| `list certs`, `list projects`, `list contacts` | Shows the ids that `edit` takes |
| `add cert` | Hangs a new certificate |
| `edit cert <id>` | Changes a certificate |
| `add project` | Shelves a new project |
| `edit project <id>` | Changes a project |
| `logout` | Leaves dev mode |

Saving writes `src/config/certificates.json` or `projects.json` and puts images in
`public/certificates/` or `public/projects/`; the page reloads to show the result. Commit and deploy
as usual. To delete an entry, open it with `edit` and press Delete; it asks before it does. Its images stay
on disk. To reorder entries, edit the JSON file.

The dev server answers dev mode requests only from this PC and this page, makes a guesser wait after
five wrong passwords, accepts only PNG, JPEG and WebP images up to 5 MB, and checks every field
before it writes. `npm test` builds the site and fails if any dev mode code is in it.

## How it fits together

| Area | Files |
|---|---|
| Content and stations | `src/config/site.ts`, `src/config/stations.ts`, `src/config/quality.ts` |
| Renderer, loop, bloom | `src/core/` |
| Room, bulb, dust, CRT model | `src/world/` |
| Terminal model, canvas, CRT shader, input | `src/screen/` |
| Camera intro and moves | `src/camera/` |
| A book: covers, bending pages, layout, page art | `src/book/` |
| Selecting, taking and reading a book | `src/shelf/` |
| Loader, skip, credits, fallback, screen-reader mirror | `src/ui/` |
| Dev mode: commands, forms, server rules | `src/dev/`, `scripts/devModePlugin.ts`, `scripts/devModeRules.ts` |

## Add a new part of the room

1. Add a camera pose to `stations` in `src/config/stations.ts`, e.g.
   `shelf: { id: 'shelf', position: {…}, lookAt: {…} }`.
2. Build its props in a new `src/world/<thing>.ts` that returns `{ object3D, update?, dispose }`,
   and add it to the scene in `src/main.ts`.
3. In `src/config/site.ts`, set `station: 'shelf'` on the menu entry. Choosing that entry in the
   terminal now flies the camera there (`director.goTo('shelf')`).
4. Keep its content in a JSON file under `src/config/` and make it editable in dev mode: a validator
   in `scripts/devModeRules.ts`, a kind in `scripts/devModePlugin.ts`, and a form and commands in
   `src/dev/`.

## The 3D model

`public/models/crt.glb` is built from the Sketchfab source in `assets-src/crt/`:

```bash
sh scripts/build-model.sh
```

It converts textures to WebP at 1024 px and keeps every mesh separate. The terminal is drawn on the
`Monitor_Glass` mesh, so that mesh must survive the pipeline.

## The bookcase

`public/models/bookshelf.bin` is built from "Dusty Old Bookshelf". Download it, put
`Old_Dusty_Bookshelf.glb` in `assets-src/shelf/`, then:

```bash
npm run build:shelf
```

It removes the books from the project shelf, shrinks the textures, crops the wood the desk uses and
packs the result into the site's own format. **Keep `assets-src/shelf/` out of git**: the model's
license only allows it to be distributed built into the site, so neither the source nor a plain
`.glb` of it should be published.

## Credits

- "Retro CRT Computer (1990s Desktop PC)" by [MadeByYeshe](https://sketchfab.com/MadeByYeshe),
  [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/),
  [source](https://sketchfab.com/3d-models/retro-crt-computer-1990s-desktop-pc-ea9faf1298d24497b916c27a4ea38636).
- "Dusty Old Bookshelf" by BSW2142, Custom License (no AI),
  [source](https://www.cgtrader.com/free-3d-models/furniture/other/dusty-old-booshelf).
- [Courier Prime](https://github.com/quoteunquoteapps/CourierPrime), SIL Open Font License 1.1.
- [IM Fell English SC](https://fonts.google.com/specimen/IM+Fell+English+SC) by
  [Igino Marini](https://iginomarini.com/fell/), SIL Open Font License 1.1.
- Px437 IBM VGA 9x16 from [The Ultimate Oldschool PC Font Pack](https://int10h.org/oldschool-pc-fonts/)
  by VileR, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- [three.js](https://threejs.org/) (MIT) and [GSAP](https://gsap.com/).
