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

## How it fits together

| Area | Files |
|---|---|
| Content and stations | `src/config/site.ts`, `src/config/stations.ts`, `src/config/quality.ts` |
| Renderer, loop, bloom | `src/core/` |
| Room, bulb, dust, CRT model | `src/world/` |
| Terminal model, canvas, CRT shader, input | `src/screen/` |
| Camera intro and moves | `src/camera/` |
| Loader, skip, credits, fallback, screen-reader mirror | `src/ui/` |

## Add a new part of the room

1. Add a camera pose to `stations` in `src/config/stations.ts`, e.g.
   `shelf: { id: 'shelf', position: {…}, lookAt: {…} }`.
2. Build its props in a new `src/world/<thing>.ts` that returns `{ object3D, update?, dispose }`,
   and add it to the scene in `src/main.ts`.
3. In `src/config/site.ts`, set `station: 'shelf'` on the menu entry. Choosing that entry in the
   terminal now flies the camera there (`director.goTo('shelf')`).

## The 3D model

`public/models/crt.glb` is built from the Sketchfab source in `assets-src/crt/`:

```bash
sh scripts/build-model.sh
```

It converts textures to WebP (max 1024 px) and keeps every mesh separate. The terminal is drawn
on the `Monitor_Glass` mesh, so that mesh must survive the pipeline.

## Credits

- "Retro CRT Computer (1990s Desktop PC)" by [MadeByYeshe](https://sketchfab.com/MadeByYeshe),
  [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/),
  [source](https://sketchfab.com/3d-models/retro-crt-computer-1990s-desktop-pc-ea9faf1298d24497b916c27a4ea38636).
- Px437 IBM VGA 9x16 from [The Ultimate Oldschool PC Font Pack](https://int10h.org/oldschool-pc-fonts/)
  by VileR, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- [three.js](https://threejs.org/) (MIT) and [GSAP](https://gsap.com/).
