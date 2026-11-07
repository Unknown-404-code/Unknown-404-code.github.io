# CRT Room Portfolio — Step 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Vite + Three.js site where a bulb flickers on in a dark study, the camera pushes in to a CRT, and a green phosphor terminal (typed commands + clickable menu) becomes the home page.

**Architecture:** Small TypeScript modules: pure logic (terminal model, ASCII logo, screen mapping, framing, quality tier, storage) is unit-tested with Vitest; Three.js/DOM modules (renderer, room, bulb, dust, CRT, screen material, director, overlays) are verified in the browser with screenshots. The terminal is drawn to a 2D canvas used as a `CanvasTexture` on the model's own screen mesh with a CRT `ShaderMaterial`; global post is RenderPass → UnrealBloomPass → OutputPass.

**Tech Stack:** Vite 8, TypeScript 5.x (vite's bundled tsc via `typescript@^5`), three 0.187.0, gsap 3.15, Vitest 4, @gltf-transform/cli 4 (dev, via npx).

**Spec:** `docs/superpowers/specs/2026-11-07-crt-room-portfolio-step1-design.md`

## Global Constraints

- three.js APIs per the project skills in `.claude/skills/threejs-*` (they target r186; we pin `three@0.187.0` — if a console deprecation warning appears, follow it): `THREE.Timer` + `timer.connect(document)` (never `Clock`), `renderer.setAnimationLoop`, `PCFShadowMap` (never `PCFSoftShadowMap`), imports from `three/addons/...`, `OutputPass` last in the composer, `renderer.compileAsync` during loading.
- Color: `ACESFilmicToneMapping`; leave `outputColorSpace` default; `CanvasTexture.colorSpace = SRGBColorSpace`; every `ShaderMaterial` fragment ends with `#include <tonemapping_fragment>` then `#include <colorspace_fragment>`.
- Pixel ratio: `min(dpr, 2)` high tier, `min(dpr, 1.5)` low tier. ≤ 2 lights + ambient ≈ 0.02. < 30 draw calls. No allocations inside per-frame update functions.
- Units are metres. Room 4 w × 2.6 h × 4 d; desk top 0.75 m; monitor ~0.38 m wide.
- Palette tokens (canvas and CSS): text `#8CFF5A`, bright `#D4FFB8`, dim `#3C9B3A`, tube `#030A04`; menu selection = inverse video.
- All user-facing copy lives in `src/config/site.ts`; placeholders `[YOUR NAME]`, `[YOUR TAGLINE]`.
- Unknown command output is exactly `Bad command or file name`.
- Every `localStorage` access goes through `src/core/storage.ts` (try/catch).
- Commit after each task with the attribution trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Browser verification uses the built-in browser via `preview_start` with the `dev` config from `.claude/launch.json` (`npm run dev`, port 5173); desktop and `resize_window` preset `mobile` (375×812); always read console errors; reset to `desktop` afterwards.

## Review Focus

1. **Resize / orientation change at the terminal** — the screen must stay framed and readable; the grid may switch 64×22 ↔ 40×18 without losing output. Tests: `framing.test.ts › portrait fits width, landscape fits height`; `terminal.test.ts › resize rewraps and keeps history`.
2. **Input before the prompt is ready, and Skip pressed repeatedly or after the intro** — keystrokes during boot are ignored (no garbage on the prompt); `finishTyping()` and `director.skip()` are idempotent. Tests: `terminal.test.ts › ignores typing while busy`, `› finishTyping twice is harmless`.
3. **Over-long typed or pasted input** — input is capped so prompt + input fits one row; long output lines wrap at `cols`. Tests: `terminal.test.ts › caps input length`, `› wraps long output`.
4. **Storage unavailable** (private mode, blocked cookies → `localStorage` throws) — intro still plays, no exception. Test: `storage.test.ts › returns fallback when storage throws`.
5. **Names the block font can't draw** (lowercase, accents, digits, very long names) — logo never exceeds `cols`, unknown glyphs degrade to plain uppercase text. Tests: `asciiLogo.test.ts › never exceeds maxCols`, `› falls back to plain text for unsupported characters`.

---

## File Map

| File | Responsibility |
|---|---|
| `index.html`, `classic.html`, `vite.config.ts`, `tsconfig.json`, `package.json` | Scaffold; multi-page build |
| `.claude/launch.json` | Dev server config for browser verification |
| `src/styles/main.css` | Tokens + overlay styles (loader, skip, credits, fallback, a11y mirror) |
| `src/config/site.ts` | All content/copy (`SiteContent`) |
| `src/config/stations.ts` | `Station` type + static stations (`doorway`) |
| `src/config/quality.ts` | `detectQuality()`, `chooseGrid()` |
| `src/core/storage.ts` | `safeGet`, `safeSet` |
| `src/core/renderer.ts` | Renderer, resize bus, context loss |
| `src/core/loop.ts` | Timer + animation loop subscribers |
| `src/core/composer.ts` | Bloom post chain |
| `src/world/room.ts`, `bulb.ts`, `dust.ts`, `crt.ts` | Scene content |
| `src/world/screenUV.ts` | `planarUVs()` pure helper |
| `src/screen/terminal.ts` | Terminal model |
| `src/screen/asciiLogo.ts` | Block-font logo |
| `src/screen/terminalCanvas.ts` | Canvas renderer for terminal state |
| `src/screen/crtMaterial.ts` | CRT ShaderMaterial + `CURVATURE` constant |
| `src/screen/screenMapping.ts` | `barrel()`, `uvToCell()` |
| `src/screen/screenInput.ts` | Hidden input, keys, pointer raycast |
| `src/camera/framing.ts` | `computeTerminalPose()` pure |
| `src/camera/director.ts` | GSAP intro, `goTo`, `skip`, parallax |
| `src/ui/loader.ts`, `skip.ts`, `credits.ts`, `a11yMirror.ts`, `fallback.ts` | Overlays |
| `src/main.ts` | Composition root |
| `tests/*.test.ts` | Vitest unit tests |
| `public/models/crt.glb`, `public/fonts/Web437_IBM_VGA_9x16.woff`, `public/fonts/LICENSE-oldschool-pc-fonts.txt` | Assets |

---

### Task 1: Scaffold, content config, storage helper

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `classic.html`, `src/main.ts`, `src/styles/main.css`, `src/config/site.ts`, `src/core/storage.ts`, `.claude/launch.json`
- Test: `tests/storage.test.ts`

**Interfaces:**
- Produces:
  - `interface MenuEntry { id: 'projects'|'certifications'|'about'|'contact'; label: string; station?: string; comingSoon: string }`
  - `interface Credit { title: string; author: string; authorUrl?: string; license: string; licenseUrl?: string; sourceUrl?: string }`
  - `interface SiteContent { name: string; tagline: string; prompt: string; menu: MenuEntry[]; help: Record<string,string>; whoami: string; contactLinks: {label:string; url:string}[]; credits: Credit[]; classicUrl: string }`
  - `export const site: SiteContent`
  - `safeGet(key: string, fallback: string|null = null, storage?: Storage): string|null`, `safeSet(key: string, value: string, storage?: Storage): boolean` (default `storage` = `globalThis.localStorage`, access itself wrapped in try/catch)

- [ ] **Step 1:** Write `package.json` by hand (the folder is not empty, so no `npm create vite`) with scripts `dev: vite`, `build: tsc --noEmit && vite build`, `preview: vite preview`, `test: vitest run`; then `npm i three@0.187.0 gsap@3.15.1` and `npm i -D vite@8 typescript@5 vitest@4 @types/three@0.187`.
- [ ] **Step 2:** `vite.config.ts` with `build.rollupOptions.input = { main: 'index.html', classic: 'classic.html' }`; `tsconfig.json` strict, `moduleResolution: "bundler"`, `target: "ES2022"`, include `src`, `tests`.
- [ ] **Step 3:** `site.ts` with `name: '[YOUR NAME]'`, `tagline: '[YOUR TAGLINE]'`, `prompt: 'C:\\>'`, four menu entries (labels `projects`, `certifications`, `about`, `contact`; `comingSoon: '<label>: coming soon. This part of the room is still dark.'`), help text per command from spec §7, `classicUrl: '/classic.html'`, credits: CRT model (title `Retro CRT Computer (1990s Desktop PC)`, author `MadeByYeshe`, authorUrl `https://sketchfab.com/MadeByYeshe`, license `CC BY 4.0`, licenseUrl `http://creativecommons.org/licenses/by/4.0/`, sourceUrl `https://sketchfab.com/3d-models/retro-crt-computer-1990s-desktop-pc-ea9faf1298d24497b916c27a4ea38636`), Px437 IBM VGA 9x16 (VileR, `https://int10h.org/oldschool-pc-fonts/`, CC BY-SA 4.0), three.js (MIT), GSAP (GSAP Standard License).
- [ ] **Step 4: Write failing tests** `tests/storage.test.ts`: `returns stored value`, `returns fallback when key missing`, `returns fallback when storage throws` (stub whose `getItem`/`setItem` throw), `safeSet returns false when storage throws`.
- [ ] **Step 5:** `npm test` → FAIL (module missing). Implement `storage.ts`. `npm test` → 4 passed.
- [ ] **Step 6:** `index.html`: `<canvas id="scene">`, overlay roots `#loader`, `#skip`, `#hud` (credits + classic links), `<dialog id="credits">`, `#a11y` (visually hidden), `<noscript>` link to classic view; `main.ts` logs nothing and imports CSS. `classic.html` placeholder heading. `main.css`: `:root` tokens from Global Constraints, `body{margin:0;background:#000;overflow:hidden}`, `.visually-hidden` utility.
- [ ] **Step 7:** `.claude/launch.json` with config `{ name: "dev", runtimeExecutable: "npm", runtimeArgs: ["run","dev"], port: 5173 }`. Start preview, confirm black page, zero console errors.
- [ ] **Step 8:** Commit `chore: scaffold vite + three project with site config and storage helper`.

### Task 2: Assets — optimised model and VGA font

**Files:**
- Create: `public/models/crt.glb`, `public/fonts/Web437_IBM_VGA_9x16.woff`, `public/fonts/LICENSE-oldschool-pc-fonts.txt`, `scripts/build-model.sh`

**Interfaces:**
- Produces: `/models/crt.glb` containing a mesh named `Object_7` with material `Monitor_Glass` (screen) as a separate mesh; `/fonts/Web437_IBM_VGA_9x16.woff` with CSS family name `"VGA"` (declared in Task 8).

- [ ] **Step 1:** `npx @gltf-transform/cli inspect assets-src/crt/scene.gltf` → record sizes.
- [ ] **Step 2:** `scripts/build-model.sh`: `npx @gltf-transform/cli optimize assets-src/crt/scene.gltf public/models/crt.glb --texture-compress webp --texture-size 1024 --compress false --join false --flatten false --instance false --simplify false`.
- [ ] **Step 3:** Run it; `inspect public/models/crt.glb` → expected: one file < 1 MB, a mesh using material `Monitor_Glass` still present on its own, triangles ≈ 2,416.
- [ ] **Step 4:** Download the Ultimate Oldschool PC Font Pack (https://int10h.org/oldschool-pc-fonts/download/ — the `oldschool_pc_font_pack` zip) into the scratchpad, extract `Web437_IBM_VGA_9x16.woff` and the license text into `public/fonts/`. Expected: woff present, license mentions CC BY-SA 4.0.
- [ ] **Step 5:** Commit `chore: add optimised CRT glb and VGA font`.

### Task 3: Quality tier and framing math (pure)

**Files:**
- Create: `src/config/quality.ts`, `src/camera/framing.ts`
- Test: `tests/quality.test.ts`, `tests/framing.test.ts`

**Interfaces:**
- Produces:
  - `type Tier = 'high'|'low'`; `interface Quality { tier: Tier; pixelRatio: number; shadows: boolean; dustCount: number; bloomStrength: number; reducedMotion: boolean; parallax: boolean }`
  - `detectQuality(i: { dpr: number; coarsePointer: boolean; minSide: number; deviceMemory?: number; reducedMotion: boolean }): Quality`
  - `chooseGrid(viewportW: number, viewportH: number, screenAspect: number): { cols: number; rows: number }`
  - `computeTerminalPose(screen: { center: Vector3Like; normal: Vector3Like; width: number; height: number }, aspect: number, fovDeg: number, fill = 0.96): { position: Vector3Like; lookAt: Vector3Like }` where `Vector3Like = {x:number;y:number;z:number}`

- [ ] **Step 1: Failing tests.** quality: `desktop is high` (dpr 1, fine pointer, minSide 900 → tier high, pixelRatio 1, shadows true, dustCount 400, bloomStrength 0.6); `phone is low` (dpr 3, coarse, minSide 375 → low, pixelRatio 1.5, shadows false, dustCount 150, bloomStrength 0.45); `low memory forces low` (deviceMemory 2); `reduced motion disables parallax`; `high caps pixelRatio at 2` (dpr 3, fine, minSide 1000). grid: `wide viewport → 64×22` (1440×900, aspect 1.21); `narrow → 40×18` (375×812). framing: `camera sits on the screen normal` (center (0,1,0), normal (0,0,1) → position.x≈0, y≈1, z>0, lookAt = center); `portrait fits width, landscape fits height` (width 0.3, height 0.25, fov 40: distance for aspect 0.46 > distance for aspect 1.6, and for aspect 1.6 the visible height at that distance = height/fill ±1e-6).
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement. Low tier when `coarsePointer && minSide < 768` or `deviceMemory <= 2`. Grid narrow when `min(viewportW, viewportH*screenAspect) < 640`. Framing: `distH = (height/fill)/2 / tan(fov/2)`, `distW = (width/fill)/2 / (tan(fov/2)*aspect)`, distance = max; position = center + normal·distance.
- [ ] **Step 4:** `npm test` → all pass. Commit `feat: quality tiers, grid choice and terminal framing math`.

### Task 4: Renderer, loop, composer, room

**Files:**
- Create: `src/core/renderer.ts`, `src/core/loop.ts`, `src/core/composer.ts`, `src/world/room.ts`
- Modify: `src/main.ts`

**Interfaces:**
- Consumes: `Quality` (Task 3).
- Produces:
  - `createRenderer(canvas: HTMLCanvasElement, q: Quality): { renderer: WebGLRenderer; onResize(cb: (w:number,h:number)=>void): void; onContextLost(cb:()=>void): void; onContextRestored(cb:()=>void): void }` — sets ACES, exposure (initial 1.0, tuned later), shadows enabled iff `q.shadows` with `PCFShadowMap`.
  - `createLoop(renderer: WebGLRenderer): { add(fn:(dt:number,t:number)=>void): () => void; setRender(fn:()=>void): void; pause(): void; resume(): void }` — pauses (`setAnimationLoop(null)`) on `document.hidden`, resumes on visible.
  - `createComposer(renderer, scene, camera, q): { composer: EffectComposer; bloom: UnrealBloomPass; setSize(w,h): void }` — RenderPass → UnrealBloomPass(strength `q.bloomStrength`, radius 0.4, threshold 0.85) → OutputPass. No manual half-res target (the composer resizes passes to its own size, and UnrealBloomPass already starts its mip chain at half resolution); the low tier's cheaper bloom comes from its lower pixel ratio.
  - `World = { object3D: Object3D; update?(dt:number,t:number): void; dispose(): void }`
  - `createRoom(q: Quality): World & { deskTopY: number; deskCenter: Vector3 }` — walls/floor/ceiling (`MeshStandardMaterial`, colors walls `#3b3d35`, floor procedural wood canvas texture sRGB, desk `#2a1c14`), `scene.fog` set by main (`Fog('#000000', 3, 9)`), low tier adds blob shadow planes (placed later by `crt.ts` via `addBlob(x,z,size)` method on the returned object).
- [ ] **Step 1:** Implement the four modules; `main.ts` builds scene + `PerspectiveCamera(40, aspect, 0.05, 20)` at a temporary overview pose with a temporary `PointLight` so the room is visible.
- [ ] **Step 2: Verify in browser:** screenshot desktop — room box, desk against back wall visible, not washed out; console clean; log `renderer.info.render.calls` once (< 15).
- [ ] **Step 3:** Commit `feat: renderer, loop, bloom composer and code-built room`.

### Task 5: Bulb, light cone, dust

**Files:**
- Create: `src/world/bulb.ts`, `src/world/dust.ts`
- Modify: `src/main.ts` (remove temporary light)

**Interfaces:**
- Produces:
  - `createBulb(q: Quality, opts: { ceilingY: number; hangY: number; x: number; z: number }): World & { light: PointLight; setLevel(v: number): void; level: number }` — `setLevel(0..1)` drives light intensity (`MAX_CD` constant, start 25, tune in browser), bulb emissive intensity, cone opacity together. Color `#ffb36b`, `distance 6`, `decay 2`; high tier `castShadow`, `shadow.mapSize 512`, `shadow.bias -0.0005`, `shadow.normalBias 0.02`.
  - `freezeShadows(): void` on the bulb (sets `light.shadow.autoUpdate=false; light.shadow.needsUpdate=true`).
  - `createDust(q: Quality, cone: { apex: Vector3; axisLength: number; radius: number }): World & { setLevel(v:number): void }` — `Points` + `ShaderMaterial` (additive, `depthWrite:false`), count `q.dustCount`, drift via `uTime` uniform in vertex shader (no CPU per-particle work), fragment fades by distance from cone axis and by `uLevel`.
- [ ] **Step 1:** Implement; hang bulb at `hangY = 1.65` over desk center; cone = open `ConeGeometry` with additive `MeshBasicMaterial` warm, opacity ≤ 0.06 at level 1.
- [ ] **Step 2: Verify:** screenshot at level 1 — warm pool of light on desk, dark corners, visible faint dust in cone; at level 0 — pitch black (temporarily call `setLevel(0)`). Console clean.
- [ ] **Step 3:** Commit `feat: hanging bulb with light cone and dust`.

### Task 6: CRT model, screen UVs, loader overlay, fallback

**Files:**
- Create: `src/world/screenUV.ts`, `src/world/crt.ts`, `src/ui/loader.ts`, `src/ui/fallback.ts`
- Test: `tests/screenUV.test.ts`
- Modify: `src/main.ts`, `src/styles/main.css`

**Interfaces:**
- Produces:
  - `planarUVs(positions: ArrayLike<number>, uAxis: 0|1|2, vAxis: 0|1|2, flipU: boolean, flipV: boolean): Float32Array` — normalises the two chosen position axes to 0..1 over the vertex bounds.
  - `loadCrt(manager: LoadingManager, q: Quality, room: ReturnType<typeof createRoom>): Promise<World & { screen: Mesh; screenInfo: { center: Vector3; normal: Vector3; width: number; height: number; aspect: number } }>` — scales so the monitor is 0.38 m wide, places on desk (`deskTopY`), shadows on for high tier, replaces the screen's `uv` attribute with `planarUVs(...)` (axes chosen so u runs left→right and v bottom→top as seen from the front; verify visually in Task 8), sets a temporary dark `MeshBasicMaterial` on the screen.
  - `createLoader(root: HTMLElement): { manager: LoadingManager; progress(p:number): void; done(): Promise<void> }` — filament line + percentage; `done()` fades out (300 ms).
  - `showFallback(reason: 'webgl'|'load'|'context', root: HTMLElement): void` — terminal-voiced copy: webgl/load → `Tube failed to warm up.` + link to `site.classicUrl`; context → `Signal lost. Reconnecting…`.
- [ ] **Step 1: Failing tests** `screenUV.test.ts`: `maps min/max to 0/1` (4 corner verts on axes y,z), `flipU reverses u`, `degenerate axis returns 0.5` (all equal values → no NaN).
- [ ] **Step 2:** `npm test` → FAIL. Implement `planarUVs`. → PASS.
- [ ] **Step 3:** Implement `crt.ts`, loader, fallback; `main.ts`: WebGL2 check (`canvas.getContext('webgl2')` probe) → fallback; await font + model through the manager; `await renderer.compileAsync(scene, camera)` before revealing.
- [ ] **Step 4: Verify:** screenshot — CRT on desk, sensible scale vs desk, keyboard in front; loader visible on throttled reload; rename `crt.glb` URL temporarily → fallback message shows, no uncaught error. Console clean otherwise.
- [ ] **Step 5:** Commit `feat: load optimised CRT with rebuilt screen UVs, loader and fallback`.

### Task 7: Terminal model and ASCII logo (pure)

**Files:**
- Create: `src/screen/terminal.ts`, `src/screen/asciiLogo.ts`
- Test: `tests/terminal.test.ts`, `tests/asciiLogo.test.ts`

**Interfaces:**
- Consumes: `SiteContent` (Task 1).
- Produces:
  - `renderLogo(text: string, maxCols: number): string[]` — wide 5-row block font (A–Z, `[`, `]`, `-`, `.`, space), pixels `█`, drop shadow `░` at (+1,+1) where that cell is empty; one line if it fits, else wrap by words, else 3-row compact font, else `[text.toUpperCase()]` wrapped at maxCols. Lowercase input is uppercased first; any unsupported char after uppercasing → plain fallback.
  - `type LineKind = 'text'|'dim'|'bright'|'logo'`; `interface TermLine { text: string; kind: LineKind }`
  - `type TerminalEffect = { type: 'goto'; station: string } | { type: 'credits' } | { type: 'classic' }`
  - `class Terminal`:
    - `constructor(o: { cols: number; rows: number; site: SiteContent; onEffect: (e: TerminalEffect) => void; now?: () => Date })`
    - readonly: `cols`, `rows`, `busy: boolean`, `input: string`, `menuIndex: number` (−1 when menu not shown), `cursorOn: boolean`, `version: number` (increments on every visible change)
    - `boot(): void` (queues boot lines: memory count-up `MEMORY TEST: 640K OK` style ~4 lines dim, 2 drive lines, `LOADING PORTFOLIO.EXE`, blank, logo lines (kind `logo`), tagline, blank, menu, prompt)
    - `tick(ms: number): void` — releases queued lines at `charsPerSecond = 900` for text, one line per 40 ms for logo; toggles cursor every 530 ms
    - `finishTyping(): void`
    - `typeChar(s: string): void`, `backspace(): void`, `submit(): void`, `historyUp(): void`, `historyDown(): void`, `moveMenu(delta: number): void`, `selectMenu(i: number): void`
    - `run(command: string): void`
    - `resize(cols: number, rows: number): void`
    - `view(): TermLine[]` — last `rows - 1` wrapped lines; the prompt row (`prompt + input`) is the final element when not busy; menu rows are lines prefixed `  > label` (selected) / `    label` with kind `bright` for selected
    - `menuRowOf(i: number): number | null` / `menuAtRow(row: number): number | null` — map between menu index and its row in `view()`
- [ ] **Step 1: Failing tests** — asciiLogo: `wide logo fits 64 cols for "[YOUR NAME]"` (every line length ≤ 64, ≥ 5 lines), `compact logo fits 40 cols`, `never exceeds maxCols` (names `'A'.repeat(40)`, `'José García'`, `'x'`), `only uses block characters` (wide output ⊂ `█░ `), `falls back to plain text for unsupported characters` (`'José'` → contains `JOS`), `lowercase is uppercased`.
  terminal (use a `site` fixture and `vi.fn()` effect): `boot ends with prompt and menu` (after `boot(); finishTyping()`, last view line starts with `C:\>`, menu labels present, `menuIndex === 0`); `ignores typing while busy` (boot without finishing, `typeChar('x')` → `input === ''`); `finishTyping twice is harmless`; `unknown command` (`run('foo')` → a line `Bad command or file name`); `commands are trimmed and case-insensitive` (`'  ABOUT '` prints about's comingSoon); `section without station emits no goto`; `section with station emits goto` (fixture entry with `station:'shelf'` → `onEffect({type:'goto',station:'shelf'})`); `credits emits credits effect`; `clear empties output but keeps prompt`; `history up/down recalls commands`; `arrow keys move menu when input empty and Enter runs it`; `caps input length` (typing 200 chars → `prompt.length + input.length <= cols - 1`); `wraps long output` (a 150-char line at cols 64 → 3 view lines, none longer than 64); `resize rewraps and keeps history` (run 3 commands, `resize(40,18)` → their outputs still present, no line > 40); `menuAtRow inverts menuRowOf`; `version increments on change`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement both modules. Store unwrapped lines; wrap in `view()`. `date` prints `now()` as `Current date is Sat 11-07-2026`; `whoami` prints `site.whoami`; `help` prints command list from `site.help`; `classic` → effect `classic`.
- [ ] **Step 4:** `npm test` → all pass. Commit `feat: terminal model and block-font ASCII logo`.

### Task 8: Terminal canvas and CRT screen material

**Files:**
- Create: `src/screen/screenMapping.ts`, `src/screen/terminalCanvas.ts`, `src/screen/crtMaterial.ts`
- Test: `tests/screenMapping.test.ts`
- Modify: `src/main.ts`, `src/styles/main.css` (`@font-face { font-family: "VGA"; src: url(/fonts/Web437_IBM_VGA_9x16.woff) format("woff"); font-display: block; }`)

**Interfaces:**
- Consumes: `Terminal.view()`, `Terminal.version`, `Terminal.cursorOn` (Task 7); `screen`, `screenInfo` (Task 6).
- Produces:
  - `const CURVATURE = 0.06` (shared by shader and mapping)
  - `barrel(u: number, v: number, k: number): [number, number]` — `c = uv*2-1; c *= 1 + k*dot(c,c); return c*0.5+0.5` (same formula in GLSL)
  - `const SCREEN_PAD = 0.04` (fraction of canvas left blank on each side)
  - `uvToCell(u: number, v: number, cols: number, rows: number, k = CURVATURE, pad = SCREEN_PAD): { col: number; row: number } | null` — barrel first; null if outside 0..1 or inside the padding; v=1 is the top, row 0 = top
  - `createTerminalCanvas(maxWidth: number, aspect: number): { canvas: HTMLCanvasElement; texture: CanvasTexture; draw(t: Terminal): void }` — canvas width ≤ 1024, height = width/aspect; text area inset by `SCREEN_PAD`; cell size from cols/rows; integer-snapped glyph positions; font `VGA`, fallback `monospace`; tube color `#030A04` background.
  - `createCrtMaterial(map: Texture, q: Quality): ShaderMaterial & { uniforms: { uMap; uTime; uFlicker; uCurvature; uAberration; uScanlines; uBrightness; uGlow } }` — effects per spec §7; `uFlicker = 0` when `q.reducedMotion`.
  - `screenGlow: PointLight` in main, green `#8CFF5A`, intensity 0.3 cd × `uBrightness`.
- [ ] **Step 1: Failing tests** screenMapping: `barrel keeps center fixed` (0.5,0.5 → 0.5,0.5); `barrel pushes corners outward` (u of (0.9,0.9) > 0.9); `center maps to middle cell` (64×22 → col 32, row 11, ±1); `top-left inner corner maps to 0,0` (u,v just inside pad at top-left, k 0 → col 0, row 0); `outside tube returns null` (0.999,0.999 with k 0.06); `padding returns null` (u 0.01, v 0.5, k 0).
- [ ] **Step 2:** `npm test` → FAIL. Implement `screenMapping.ts` → PASS.
- [ ] **Step 3:** Implement canvas + material; main: build `Terminal` with `chooseGrid`, `document.fonts.load('16px VGA')` (catch → continue), `boot(); finishTyping()` for now, redraw when `version` or `cursorOn` changes (texture `needsUpdate`), screen mesh gets the CRT material.
- [ ] **Step 4: Verify** with a temporary camera at the terminal pose (`computeTerminalPose`): screenshot desktop and mobile — text upright and not mirrored (fix `planarUVs` flips if wrong), readable, logo intact, scanlines/curvature/vignette visible but subtle, glow blooms, faint green spill on keyboard. Console clean. Draw calls < 30.
- [ ] **Step 5:** Commit `feat: canvas terminal on CRT shader screen`.

### Task 9: Input — keyboard, pointer, accessible mirror

**Files:**
- Create: `src/screen/screenInput.ts`, `src/ui/a11yMirror.ts`
- Modify: `src/main.ts`

**Interfaces:**
- Consumes: `Terminal` methods (Task 7), `uvToCell` (Task 8), `screen` mesh, camera.
- Produces:
  - `attachScreenInput(o: { terminal: Terminal; canvas: HTMLCanvasElement; camera: Camera; screen: Mesh; enabled: () => boolean }): { focus(): void; dispose(): void }` — hidden `<input aria-label="Terminal command">` (off-screen, `autocapitalize="off" autocomplete="off" spellcheck=false`); keydown: printable → `typeChar`, Backspace, Enter → `submit` (or run selected menu when input empty), ArrowUp/Down → history or menu per Terminal rules; `pointermove` raycasts (`Raycaster` reused) → hovered menu row → `selectMenu` without running; `pointerup`/tap on a menu row → `selectMenu` + run; tap on prompt row → `focus()` (opens mobile keyboard).
  - `createA11yMirror(root: HTMLElement, terminal: Terminal, site: SiteContent): { sync(): void }` — visually hidden: `<h1>` name, tagline, `<nav>` with one `<button>` per menu entry calling `terminal.run(id)`, and an `aria-live="polite"` log of the last output lines (only appended lines, not the full screen).
- [ ] **Step 1:** Implement both; wire in main; cursor style `pointer` when hovering a menu row.
- [ ] **Step 2: Verify:** type `help`, `about`, `foo`, use ↑ history, arrow through menu + Enter, click `contact` on the screen — each response correct in screenshot; mobile viewport tap on menu row works; accessibility tree (`read_page`) shows the mirror nav buttons and live region. Console clean.
- [ ] **Step 3:** Commit `feat: keyboard, pointer and screen-reader access to the terminal`.

### Task 10: Camera director, intro, skip, reduced motion

**Files:**
- Create: `src/config/stations.ts`, `src/camera/director.ts`, `src/ui/skip.ts`
- Modify: `src/main.ts`

**Interfaces:**
- Consumes: `computeTerminalPose` (Task 3), bulb `setLevel` / `freezeShadows`, dust `setLevel` (Task 5), `Terminal.boot` / `finishTyping` (Task 7), `safeGet`/`safeSet` (Task 1), `bloom` (Task 4).
- Produces:
  - `interface Station { id: string; position: Vector3Like; lookAt: Vector3Like; fov?: number }`; `stations: Record<string, Station>` with `doorway` (position (0, 1.6, 1.8) relative to room center, lookAt desk center + 0.25 m up); `terminal` registered at runtime via `registerStation(s: Station)`.
  - `createDirector(o: { camera: PerspectiveCamera; bulb; dust; terminal: Terminal; bloom: UnrealBloomPass; q: Quality; onTerminalReady: () => void }): { playIntro(short: boolean): void; skip(): void; goTo(id: string): Promise<void>; update(dt: number, t: number): void; setPointer(nx: number, ny: number): void; reframe(): void }`
  - `createSkip(root: HTMLElement, onSkip: () => void): { hide(): void }` — `<button>Skip intro</button>`, Esc key, hidden after skip or when intro ends.
- [ ] **Step 1:** Implement the GSAP timeline from spec §6: 0–1.0 s black; 1.0–2.5 s flicker keyframes on bulb level `[0,1,0,0.35,1,0.1,0.8,0,1]` with uneven durations; dust/ambient follow; 2.5–4.0 s doorway hold with ±2 cm drift; 4.0–7.0 s push to `terminal` along a `CatmullRomCurve3` (doorway → mid point raised 10 cm → terminal) driven by a tweened `t`, `power2.inOut`, lookAt tweened doorway target → screen center; bloom strength +0.15; at 7.0 s `terminal.boot()` then `onTerminalReady()` (focus input, `bulb.freezeShadows()`, `safeSet('crt.seenIntro','1')`). Short intro (returning): 0.3 s black, 0.6 s fade-on, 1.1 s push. Reduced motion: bulb fade 0.6 s, camera cut via 0.5 s overlay cross-fade, no parallax. `skip()` idempotent: `tl.progress(1)`, kill, set final states, `terminal.finishTyping()`. `reframe()` recomputes `terminal` station on resize and snaps camera if at terminal. Parallax: damped offset ≤ 1.5 cm toward pointer, only when `q.parallax` and at terminal.
- [ ] **Step 2: Verify:** fresh load (clear storage) — screenshots at ~0.5 s (black), ~1.8 s (mid flicker), ~3 s (room revealed from doorway), ~7 s (screen fills view), ~10 s (menu visible). Reload → short intro. Click Skip at 1 s → terminal immediately with menu, pressing Esc again harmless. Reduced motion: `main.ts` passes `reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches || params.has('reducedMotion')` into `detectQuality`; load `/?reducedMotion=1` → no flicker, no flight. Resize desktop ↔ mobile at terminal → stays framed. Console clean.
- [ ] **Step 3:** Commit `feat: intro sequence, camera stations, skip and reduced motion`.

### Task 11: Credits dialog, HUD links, classic view, context loss

**Files:**
- Create: `src/ui/credits.ts`
- Modify: `classic.html`, `src/main.ts`, `src/styles/main.css`

**Interfaces:**
- Consumes: `site.credits`, `site.classicUrl`, `TerminalEffect` (Task 7), renderer `onContextLost/Restored` (Task 4), `showFallback` (Task 6).
- Produces: `createCredits(dialog: HTMLDialogElement, credits: Credit[]): { open(): void }` — `<dialog>` with a list, each credit: title (linked to `sourceUrl`), author (linked), license (linked), close button; opens on HUD `credits` link and on the `credits` effect; focus returns to the hidden input on close.
- [ ] **Step 1:** Implement credits + HUD (bottom-left: `credits` · `classic view` as two separate links, not a dot-joined string; VGA font, dim color, visible focus ring). Effect `classic` navigates to `site.classicUrl`.
- [ ] **Step 2:** `classic.html` + `src/classic.ts`: renders `site` into semantic HTML (h1 name, p tagline, section per menu entry with its comingSoon text, contact links, credits list) styled with the same tokens; no three.js import (check build chunk).
- [ ] **Step 3:** Context loss: on lost → pause loop + `showFallback('context')`; on restored → hide overlay, resume (three.js re-uploads).
- [ ] **Step 4: Verify:** credits dialog open/close via link, `credits` command and Esc; keyboard focus visible; `/classic.html` renders content with no console errors; force context loss via `renderer.forceContextLoss()` in `javascript_tool` → overlay; `WEBGL_lose_context.restoreContext()` → recovers.
- [ ] **Step 5:** Commit `feat: credits dialog, classic view stub and context-loss handling`.

### Task 12: Tuning, performance and build verification

**Files:**
- Modify: whichever tuning constants need it (`bulb.ts` `MAX_CD`, `renderer.ts` exposure, `composer.ts` bloom, `crtMaterial.ts` defaults)

- [ ] **Step 1:** Tune in browser against the mood: corners near black, desk warmly lit, screen readable with soft bloom, no blown-out white bulb halo. Screenshot desktop + mobile at doorway and terminal.
- [ ] **Step 2:** Measure: `renderer.info.render.calls` at doorway and terminal (< 30); low tier confirms shadows off, pixel ratio ≤ 1.5, dust 150; hide the tab (`document.dispatchEvent` cannot fake it, so switch tabs in the pane) → no frames rendered while hidden, intro resumes correctly.
- [ ] **Step 3:** `npm test` → all pass. `npm run build` → succeeds with no type errors; report `dist/` sizes (gzip) against the 1.2 MB budget.
- [ ] **Step 4:** `npm run preview` in the browser → full intro once more, console clean.
- [ ] **Step 5:** Write `README.md` (run, build, edit `src/config/site.ts`, rebuild the model via `scripts/build-model.sh`, add a station). Commit `chore: tune lighting, verify performance and build`.
