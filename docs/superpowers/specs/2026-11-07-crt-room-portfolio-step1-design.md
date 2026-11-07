# CRT Room Portfolio — Step 1 Design

Date: 2026-11-07
Status: Approved in conversation, pending written-spec review

## 1. Intent

An immersive personal portfolio: a dark, dusty, nostalgic 3D study. A single bulb flickers on above an old CRT computer, the camera pushes in to the screen, and a green phosphor terminal becomes the home of the site. Later, each portfolio section (projects, certifications, about, contact) will be a different spot in the room that the camera flies to.

**Audience:** recruiters and fellow developers. **Success for Step 1:** a visitor reaches a readable, usable terminal menu within ~10 s without touching anything (or immediately via Skip), on a mid-range laptop and on a phone, with no console errors, and the mood reads as "dark room, one warm bulb, green screen glow".

**What the user specified:** dark room; bulb flicker intro with warm cone, soft shadows, dust; camera push-in; canvas-texture terminal with CRT look (scanlines, curvature, phosphor glow/bloom, flicker, light chromatic aberration, vignette), green on black; boot sequence → ASCII welcome for `[YOUR NAME]` + `[YOUR TAGLINE]` → menu (projects, certifications, about, contact → "coming soon"); Skip intro visible from the start; loading screen with progress; credits for the model; Vite + plain Three.js + GSAP, no React; modular; stations hooks; performance on laptop + phone; reduced motion; classic-view stub; correct color management; content in one config file.

**Decisions made in brainstorming:**

| Topic | Decision |
|---|---|
| Terminal input | Both: real typed commands **and** clickable/tappable/arrow-key menu |
| Final framing | Curved screen fills the viewport, thin bezel sliver at edges, subtle mouse parallax |
| Intro length | ~7 s from black to boot text; menu visible by ~9–10 s |
| Mobile | Same scene, lighter effects |
| Room plan | ~4 × 4 m cluttered study; only the desk is built now |
| Screen rendering | Approach A: 2D canvas → CanvasTexture → CRT ShaderMaterial on the model's own screen mesh; lean global bloom |
| Language | TypeScript |

**Assumptions:** the site is a static deploy (no backend). Placeholders `[YOUR NAME]` / `[YOUR TAGLINE]` stay until the user edits `src/config/site.ts`.

## 2. Out of scope for Step 1

Other room sections and their props (shelf, certificates wall, corkboard, phone); real section content; sound; analytics; a full classic view (stub only); deployment.

## 3. Asset findings (input model)

`assets-src/crt/` — "Retro CRT Computer (1990s Desktop PC)" by MadeByYeshe, CC-BY-4.0, glTF 2.0 + .bin + 20 textures (~2.6 MB), 2,416 triangles, 11 meshes, 7 materials.

- Screen: mesh `Object_7` (node `Monitor_002.007_1` child), material `Monitor_Glass`; 25 vertices / 40 triangles, a gently curved grid. Its baked "green code" is only in `Monitor_Glass_emissive.jpeg` (emissiveStrength 6.0). **The screen is already a separate surface**, so the terminal material replaces `Monitor_Glass` on that mesh directly.
- Fallback (only if its UVs prove unsuitable): add our own curved plane just in front of the glass and set the original glass to a dark, non-emissive material.
- Other parts: keyboard (`Object_4`, 1,088 tris), monitor shell, mouse, system unit (3 meshes), 4 cables. Local axes are rotated (screen depth on X, height on Z); the Sketchfab root matrix handles it. We normalise scale on load.

## 4. Architecture

```
src/
  main.ts                 boot: quality tier → renderer → load → intro or skip
  config/
    site.ts               the one file the user edits: name, tagline, menu, command texts, links, credits
    stations.ts           camera stations { id, position, lookAt, fov } — 'doorway', 'terminal' now
    quality.ts            'high' | 'low' tier + effect flags (mobile / low memory / reduced motion)
  core/
    renderer.ts           WebGLRenderer, tone mapping, pixel-ratio cap, resize bus, context-loss handling
    loop.ts               THREE.Timer + renderer.setAnimationLoop; subscribers receive (dt, t)
    composer.ts           RenderPass → UnrealBloomPass → OutputPass
  world/
    room.ts               walls, floor, ceiling, desk (code-built), fog, contact-shadow blob
    bulb.ts               cord + bulb mesh + warm PointLight + light cone; flicker / setLevel API
    dust.ts               Points with a soft sprite shader, visible only inside the cone
    crt.ts                loads crt.glb, normalises scale, places it, exposes screen mesh
  screen/
    terminal.ts           pure text model: lines, typing queue, prompt, input, history, menu, commands
    asciiLogo.ts          block-font generator: string → CP437 shaded ASCII art (wide + compact)
    terminalCanvas.ts     renders terminal state to a 2D canvas on a fixed glyph grid
    crtMaterial.ts        ShaderMaterial: curvature, scanlines, chromatic aberration, flicker, vignette, glare
    screenMapping.ts      inverse curvature: screen UV hit → terminal (col,row)
    screenInput.ts        hidden <input>, keyboard handling, raycast click/tap → menu row
  camera/
    director.ts           GSAP intro timeline, goTo(stationId), skip(), parallax
  ui/
    loader.ts, skip.ts, credits.ts, a11yMirror.ts, fallback.ts
  styles/main.css         overlay styles + tokens
public/
  models/crt.glb          optimised model
  fonts/                  Px437 IBM VGA 9x16 (woff2)
classic.html              plain-HTML classic view stub (Vite multi-page entry)
```

**Unit boundaries.** `terminal.ts`, `asciiLogo.ts`, `screenMapping.ts` and `quality.ts` are pure (no Three.js, no DOM) and unit-tested. `terminalCanvas.ts` depends only on terminal state + a canvas. World modules each export a factory returning `{ object3D, update?(dt,t), dispose() }`. The director knows stations and the camera, not the terminal.

**Data flow.** `site.ts` → terminal model → `changed` event → `terminalCanvas` redraws → `texture.needsUpdate = true`. Menu choice / command → terminal prints response → if the section's station exists, `director.goTo(id)`; in Step 1 sections print "coming soon" and no station exists yet for them. Hook point: `site.ts` menu entries carry an optional `station` id.

**Adding a section later:** add a station to `stations.ts`, content to `site.ts`, an optional `world/<prop>.ts`, and set the menu entry's `station`. No existing module is rewritten.

## 5. Scene and lighting

- **Units:** metres. Room 4 (w) × 2.6 (h) × 4 (d). Desk ~1.4 × 0.7 m top at 0.75 m, against the back wall. CRT scaled so the monitor is ~0.38 m wide, centred on the desk; keyboard and mouse in front.
- **Materials:** `MeshStandardMaterial`. Walls: muted warm grey-green plaster, rough. Floor: dark worn wood via a small procedural canvas texture (sRGB). Desk: dark walnut. Ceiling: dark, near-black.
- **Bulb:** `PointLight` ~2700 K (`#ffb36b`), candela intensity tuned in-browser (expected range 5–40 cd at ~1 m), `distance` ~6, `decay` 2, ~0.9 m above the desk on a cord from the ceiling; emissive bulb mesh; faint additive cone mesh (no depth write).
  - High tier: `castShadow`, `PCFShadowMap`, 512² map, `shadow.autoUpdate = false` after the intro with one `needsUpdate` refresh.
  - Low tier: no shadow maps; radial-gradient blob planes under CRT and keyboard.
- **Screen glow light:** dim green `PointLight` just in front of the glass, intensity tied to terminal brightness. Total lights: 2 (+ ambient ≈ 0.02). No environment map.
- **Renderer:** `ACESFilmicToneMapping`, exposure tuned in-browser; default `outputColorSpace` (sRGB); GLTFLoader-assigned texture color spaces untouched; canvas textures `SRGBColorSpace`; custom shaders end with `#include <tonemapping_fragment>` and `#include <colorspace_fragment>`. Pixel ratio `min(dpr, 2)` high / `min(dpr, 1.5)` low. `scene.fog` dark, subtle.
- **Dust:** `Points`, ~400 high / ~150 low, soft round sprite, slow noise drift, alpha fades by distance from the cone axis and with bulb level.

## 6. Intro, camera, motion

- **Stations (`stations.ts`):** `doorway` (standing eye height near the front of the room, looking at the desk) and `terminal` (screen fills the viewport; fov/distance computed from screen bounds and viewport aspect so the screen width fits on portrait and height fits on landscape).
- **Timeline (GSAP):**
  - 0–1.0 s: black (loader already faded; Skip visible).
  - 1.0–2.5 s: scripted uneven flicker (on, off, dim, on, buzz, off, steady ramp) driving light intensity, bulb emissive, cone opacity together; CRT already shows a faint idle glow.
  - 2.5–4.0 s: hold at `doorway` with slight drift.
  - 4.0–7.0 s: push-in along a gentle curve to `terminal`, `power2.inOut`; bloom eases up slightly.
  - 7.0 s: terminal boot starts; hidden input focused.
- **Parallax** at `terminal`: small damped offset from pointer position (desktop only).
- **Skip** (button or Esc): kill the timeline, bulb steady, camera at `terminal`, boot text fast-forwarded.
- **Reduced motion:** no flicker (0.6 s fade-on), no flight (short cross-fade to `terminal`), no parallax, no screen flicker/roll; scanlines kept.
- **Returning visitors:** `localStorage` flag (read/write in try/catch) → shortened ~2 s intro.

## 7. CRT screen and terminal

**Type and color.** Font: Px437 IBM VGA 9×16 (Ultimate Oldschool PC Font Pack by VileR, CC BY-SA 4.0), self-hosted, awaited via `document.fonts.load` before the first draw; glyphs drawn on integer pixel positions. Tokens: text `#8CFF5A`, bright `#D4FFB8`, dim `#3C9B3A`, unlit tube `#030A04`, menu selection inverse video. These tokens are shared with the HTML overlays.

**ASCII logo.** Generated from `site.name` by `asciiLogo.ts` using an embedded block font rendered with CP437 shade characters (░▒▓█): a wide version (desktop grid) and a compact version (phone grid). The tagline prints below in `text` color.

**Grid.** 64 × 22 (high / landscape) or 40 × 18 (narrow viewports), chosen so a glyph is ≥ ~9 CSS px on screen. Canvas sized to the screen's on-screen pixel size, capped at 1024 px wide, matching the screen mesh aspect.

**Boot sequence** (fast, ~2 s): POST-style memory count-up, two drive-detection lines, `LOADING PORTFOLIO.EXE`, logo, tagline, menu, prompt.

**Commands.** `help`, `projects`, `certifications`, `about`, `contact`, `credits`, `classic`, `clear`, `whoami`, `date`. Section commands print "coming soon" (text from `site.ts`) and call the station hook if a station exists. `credits` prints credits and opens the credits dialog; `classic` links to the classic view. Unknown → `Bad command or file name`. Input history with ↑/↓ while typing; with an empty input, ↑/↓ moves the menu selection and Enter runs it.

**CRT shader (`crtMaterial.ts`).** Uniforms: terminal texture, time, flicker amount, curvature, aberration, scanline count, brightness, glow gain. Effects: subtle barrel distortion with black outside the tube edge; scanlines aligned to text rows; ~1–1.5 px radial chromatic aberration; 2–3 % flicker noise and a slow rolling band; vignette; soft glass glare gradient plus a faint warm bulb reflection; output glow > 1.0 for bloom. Redraw only on change and cursor blink.

**Input & accessibility.** Hidden focused `<input>` (aria-label) captures keys; tapping the prompt opens the mobile keyboard. Click/tap raycasts onto the screen mesh; `screenMapping.ts` inverts the curvature to a (col,row); rows map to menu items. `a11yMirror.ts`: visually hidden semantic copy with real buttons/links per menu item and an `aria-live="polite"` output log. A small visible "Classic view" link in a corner. Visible focus rings on all overlay controls.

## 8. Loading, overlays, errors

- **Loading:** one `LoadingManager` across the .glb and font; overlay = thin warm filament line filling with progress + dim percentage in the VGA font; then `renderer.compileAsync(scene, camera)` before the intro.
- **Skip button:** bottom-right, quiet text, brightens on hover/focus, visible from frame 1, Esc shortcut.
- **Credits:** accessible `<dialog>` from a small "credits" link and the `credits` command. Entries: CRT model (title, MadeByYeshe, CC BY 4.0, Sketchfab link and author link), Px437 font (VileR, CC BY-SA 4.0), three.js (MIT), GSAP (its standard license).
- **Classic view:** `classic.html`, semantic HTML built from `site.ts` content; stub sections.
- **Errors:** no WebGL2 or model load failure → terminal-voiced message with a link to the classic view; WebGL context lost → pause overlay, rebuild on restore. Font load failure → fall back to a system monospace stack and continue.

## 9. Asset pipeline

`npx @gltf-transform/cli optimize assets-src/crt/scene.gltf public/models/crt.glb --texture-compress webp --texture-size 1024 --compress false` (no Draco: geometry is tiny and it avoids a decoder download). Inspect before/after; keep the screen mesh and its UVs intact (no join/flatten that merges the screen into other meshes — verify node/mesh survives). Sources stay in `assets-src/`.

## 10. Performance budget

Pixel ratio caps as above; ≤ 2 lights; at most one shadow map, frozen after the intro; < 30 draw calls; bloom at half resolution on low tier; no per-frame allocations; rendering paused while the tab is hidden; total transfer target < ~1.2 MB gzipped (three.js + GSAP + app + model + font).

## 11. Testing and verification

- **Vitest (TDD)** for pure units: terminal model (typing queue, command parsing, unknown command, history, menu selection, clear), `asciiLogo` (width per grid, placeholder name, character set), `screenMapping` (centre and corner mapping, outside-tube rejection), `quality` (tier from inputs).
- **Browser verification at each stage** in the built-in browser: Vite dev server, screenshots at desktop and 375 × 812, console error check, `renderer.info.render.calls` read; explicit checks of Skip, reduced motion (emulated), returning-visitor short intro, and credits dialog.
- **Before completion:** `vite build` succeeds; production preview checked; bundle and asset sizes reported against the budget.

## 12. Content placeholders

All user-facing strings live in `src/config/site.ts`: `name: "[YOUR NAME]"`, `tagline: "[YOUR TAGLINE]"`, menu labels, "coming soon" text, command help texts, contact links (empty), credits list.
