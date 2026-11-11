# Aged Models Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the project books, their pages, the room and the monitor look aged and well made, with each book a little different, at no extra runtime cost.

**Architecture:** Pure modules decide what each book is (`bookStyle`, `spineLayout`) and are unit-tested. Geometry builders make the shapes, canvas painters make the surfaces, and `bookMesh` assembles them behind its existing interface, so shelf and reader code barely change. Room surfaces and the desk move into their own modules. The monitor keeps its model; its asset build, materials, reflections and glass shader improve.

**Tech Stack:** TypeScript, three.js 0.187, GSAP 3, Vite, Vitest; `@gltf-transform/*` and `sharp` for asset builds only. Node runs build scripts with `--experimental-strip-types`.

**Spec:** `docs/superpowers/specs/2026-11-10-aged-models-design.md`. Read it first: it holds the reasoning, the reference findings and the look being aimed for. This plan does not repeat them.

**Branch:** `feat/aged-models`, created from `feat/projects-shelf`. Commit messages end with `Co-Authored-By: Claude <noreply@anthropic.com>`.

## Global Constraints

- No new runtime dependencies and no downloaded texture sets. The only new shipped asset is `public/fonts/IMFellEnglishSC-Regular.woff2`.
- Book and page motion, timings (`src/config/timings.ts`) and shelf interaction do not change.
- `BookMesh` keeps every existing member. `BOOK`, `PAPER_MARGIN`, `PAPER_W`, `DESK` and `ROOM` keep their values.
- `pageLayout.ts` output does not change: same rectangles for the same seed.
- Budget at the shelf, measured with `__debug.lookdev.measure()`: draw calls at most 53, triangles under 25,000, scene textures at most 123 MB. With a book open: at most 58 calls and 137 MB. Model files total at most 1.81 MB. Calls and triangles hold after every task. The texture total is judged from Task 10 on, because that task frees the memory the earlier ones spend.
- Generated textures are drawn during loading: under 250 ms in total on the development machine.
- Ink on any scrap stock has a contrast of at least 7:1. Paper stays below the bloom threshold of 1.8.
- Low tier (`q.textureScale === 0.5`) halves generated texture sizes; `q.reflections === false` skips the environment, plastic grain and phosphor mask.
- Keep project conventions: world modules return `{ object3D, update?, dispose }`, pure modules import neither three.js nor the DOM (geometry builders may import three.js), addons import from `three/addons/...`.
- No per-frame allocations in `update` paths.
- After each task: `npm test` and `npx tsc --noEmit` pass.
- Browser checks use `preview_start {name: "dev"}` (port 5173), `window.__debug` and `window.__debug.lookdev`. The Browser pane must be visible, or frames do not render.

## Review Focus

1. **Titles the typeface cannot draw** (Arabic, CJK, emoji) or of extreme length: the title falls back to another font, still fits its label, and never leaves the spine. Pinned in Tasks 3 and 6.
2. **Slimmed shelf:** with more than about 8 projects the shelf narrows every book. Bands, label and title still fit a spine at 60% width. Pinned in Task 3.
3. **Extreme cover colours** (`#ffffff`, `#000000`): the label still contrasts with the leather, and wear and gilt stay visible. Pinned in Tasks 2 and 6.
4. **Fonts arriving after the first draw, and repeated redraws:** covers redraw without leaking textures. Pinned in Task 6.
5. **Page turn hitch:** a 2048 px page with the new paper and scraps draws fast enough that turning does not stall. Pinned in Task 7.

---

## File Structure

| File | Responsibility |
|---|---|
| `src/core/random.ts` | Pure: `rng`, `hashString` |
| `src/core/color.ts` | Pure: hex parsing, distance, contrast, mixing |
| `src/core/noise.ts` | Pure: tiling value noise, height to normal |
| `src/core/textures.ts` | Canvas and data texture helpers |
| `src/dev/lookdev.ts` | Development only: fixed views, measurements |
| `src/book/bookStyle.ts` | Pure: one book's variation |
| `src/book/spineLayout.ts` | Pure: bands, label, title fit. Replaces `spineTitle.ts` |
| `src/book/bookGeometry.ts` | Board, spine and page block geometry |
| `src/book/leather.ts` | Grain normal map; leather, wear and gilt painting |
| `src/book/marbling.ts` | Marbled paper |
| `src/book/coverArt.ts` | Spine, board, pastedown and page-edge canvases |
| `src/book/bookMesh.ts` | Assembles and animates the parts |
| `src/book/stocks.ts` | Pure: scrap paper stocks and ink |
| `src/book/paper.ts` | Aged paper tiles, foxing, stains |
| `src/book/pageCanvas.ts` | Scraps, fastenings, photos, type |
| `src/world/surfaces.ts` | Plaster and floor maps, wall mesh, decals, skirting |
| `src/world/desk.ts` | Desk geometry and material |
| `src/world/environment.ts` | Generated reflection environment |
| `src/world/plasticGrain.ts` | Fine grain for the monitor's plastics |
| `scripts/build-crt.mjs` | Builds `public/models/crt.glb` |

## Baseline

Measured before any change on a 1280 × 800 viewport at pixel ratio 1.5 (reading on 1351 × 1313). Start-up generation took 23 ms. Scene textures total 123.4 MB in every view but reading.

| View | Calls | Triangles | Textures MB | Mean luminance |
|---|---|---|---|---|
| shelf | 53 | 9,990 | 123.4 | 16.05 |
| reading | 58 | 13,074 | 136.9 | not taken |
| doorway | 74 | 13,062 | 123.4 | 14.44 |
| monitor | 61 | 12,408 | 123.4 | 50.50 |
| terminal | 34 | 8,088 | 123.4 | 84.26 |
| desk | 40 | 9,348 | 123.4 | 47.86 |
| wall | 37 | 9,708 | 123.4 | 51.36 |
| books | 52 | 9,950 | 123.4 | 15.20 |

The `wall` view was moved to position 0.9, 1.5, −0.3 looking at −0.3, 1.45, −2.0, because the corner first chosen is almost black.

## Results

Measured after the last task on the same 1280 × 800 viewport at pixel ratio 1.5 (reading too, not on the baseline's taller viewport). Start-up generation took 176 ms against a limit of 250. Scene textures total 116.0 MB in every view but reading.

| View | Calls | Triangles | Textures MB | Mean luminance |
|---|---|---|---|---|
| shelf | 45 | 12,962 | 116.0 | 20.81 |
| reading | 52 | 16,104 | 127.8 | 113.65 |
| doorway | 60 | 16,342 | 116.0 | 14.67 |
| monitor | 53 | 14,734 | 116.0 | 54.03 |
| terminal | 34 | 9,806 | 116.0 | 84.41 |
| desk | 37 | 11,310 | 116.0 | 50.12 |
| wall | 36 | 11,414 | 116.0 | 50.61 |
| books | 43 | 12,514 | 116.0 | 14.22 |

Every budget measured was met: shelf 45 calls of 53 and 12,962 triangles of 25,000; reading 52 calls of 58; textures 116.0 MB of 123 and 127.8 MB of 137 when reading; `crt.glb` 0.48 MB and `bookshelf.bin` 0.58 MB, 1.06 MB of 1.81 together; the title font is 56 KB. Luminance is within 8% of the baseline at the doorway (+1.6%) and the monitor (+7.0%).

Not as planned, or not measured:

- The shelf is 30% brighter than the baseline (20.81 against 16.05). The books' gilt, labels and lighter leather cause it; the plan set no limit for this view.
- The phone tier's textures total 81.4 MB (88.0 when reading), 30% under the desktop figure rather than half: the monitor's and bookcase's own maps are not halved.
- `worstFrameMs` and the time to draw a page were not measured. The browser pane used for the checks throttles frames, so its timings mean nothing. Measure them in a visible window before relying on the 1536 px terminal canvas.

## After the review

The whole-branch review found three faults, all fixed: gold on a title along the spine kept the leather's roughness, a page turn drew two pages on its first frame, and a title with an emoji could be cut through the emoji.

Left for later, none of them urgent:

- The slimmed shelf squeezes each book's depth, but the spine layout still gets the full spine width (`src/main.ts`, where the books are made).
- Band count and title direction are fixed before the title font loads, so covers are painted twice (`src/main.ts`, `src/book/bookMesh.ts`).
- On pale leather the front board's title is gold straight on leather, about 1.9:1 against white, and not in capitals (`src/book/coverArt.ts`).
- Every book's pages have the same foxing: the seed is the page number alone (`src/book/pageArt.ts`). Add the book's `style.seed`.
- `#fff` and named colours are read wrongly without a warning (`src/core/color.ts`).
- Disposing one book would dispose the grain normal map all books share, and the plastic grain texture is never disposed (`src/world/types.ts`, `src/world/plasticGrain.ts`).
- The shadow mask still shows at about 80% strength when its stripes are two display pixels wide (`src/screen/crtMaterial.ts`). Not seen to shimmer in still views; not checked in motion.
- No test proves `scaleReflection` and `addPlasticGrain` change the shader.
- `tests/spineLayout.test.ts`: the across-title size check is looser than the code's 0.62 cap, and the stand-in `measure` counts code units.
- The frozen shadow map is not redrawn after the graphics context is restored (`src/main.ts`; call `bulb.freezeShadows()`). Older than this branch.
- A stray doc comment in `src/world/crt.ts`.
- The glass mirrors a point over the visitor's shoulder, not the bulb, so the uniform name `uBulbPos` no longer says what it holds.

Not checked: frame times for a page turn, for typing and for the glint under the pointer; Arabic titles with letter spacing; the low tier's look at half-size textures; whether the photo tint stays within the planned 8%.

---

### Task 1: Foundations

**Files:**
- Create: `src/core/random.ts`, `src/core/color.ts`, `src/core/noise.ts`, `src/core/textures.ts`, `src/dev/lookdev.ts`
- Modify: `src/config/quality.ts`, `src/book/pageLayout.ts` (use `rng(hashString(seed))`), `src/main.ts` (attach lookdev in DEV)
- Test: `tests/random.test.ts`, `tests/color.test.ts`, `tests/noise.test.ts`, `tests/quality.test.ts`

**Interfaces:**
- Produces:
  - `rng(seed: number): () => number` — Park–Miller, values in [0, 1). State starts at `Math.floor(Math.abs(seed)) % 2147483646 || 1`.
  - `hashString(s: string): number` — FNV-1a, unsigned 32-bit.
  - `parseHex(hex: string): [number, number, number]` (0–255), `colorDistance(a: string, b: string): number` (Euclidean in RGB), `contrastRatio(a: string, b: string): number` (WCAG), `mixHex(a: string, b: string, t: number): string`.
  - `tilingNoise(n: number, cells: number, octaves: number, seed: number): Float32Array` — `n × n` values in 0..1 that tile on both axes.
  - `heightToNormal(height: Float32Array, n: number, strength: number): Uint8ClampedArray` — RGBA, wraps at the edges.
  - `makeCanvas(w: number, h: number): HTMLCanvasElement`; `colorTexture(canvas, repeat?: boolean): THREE.CanvasTexture` (sRGB, anisotropy 8); `dataTexture(canvas, repeat?: boolean): THREE.CanvasTexture` (no colour space); `normalTexture(height: Float32Array, n: number, strength: number): THREE.DataTexture` (repeat wrapping, mipmaps).
  - `Quality` gains `textureScale: 1 | 0.5`, `reflections: boolean`, `shadowMapSize: number`. High: `1, true, 512`. Low: `0.5, false, 0`.
  - `window.__debug.lookdev`: `view(name)`, `unview()`, `measure(): Promise<{ calls, triangles, textureMB, textures, geometries, programs, worstFrameMs }>`, `luma(): number`, `startupMs: number`.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/random.test.ts
it('repeats for the same seed', () => { const a = rng(7), b = rng(7); expect([a(), a(), a()]).toEqual([b(), b(), b()]); });
it('stays in [0, 1)', () => { const r = rng(123); for (let i = 0; i < 1000; i++) { const v = r(); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); } });
it('accepts zero and negative seeds', () => { expect(rng(0)()).toBeGreaterThanOrEqual(0); expect(rng(-5)()).toBe(rng(5)()); });
it('hashes strings to stable unsigned ints', () => { expect(hashString('lantern')).toBe(hashString('lantern')); expect(hashString('lantern')).not.toBe(hashString('orchard')); expect(hashString('')).toBeGreaterThanOrEqual(0); });

// tests/color.test.ts
it('black on white is 21:1', () => expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0));
it('distance is zero for equal colours', () => expect(colorDistance('#6b1f1f', '#6b1f1f')).toBe(0));
it('mixes halfway', () => expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080'));

// tests/noise.test.ts
it('is deterministic and in range', () => { const a = tilingNoise(64, 4, 3, 5); expect(a).toEqual(tilingNoise(64, 4, 3, 5)); expect(Math.min(...a)).toBeGreaterThanOrEqual(0); expect(Math.max(...a)).toBeLessThanOrEqual(1); });
it('tiles: the wrap step is no bigger than the largest interior step', () => { /* compare |h[y][0] - h[y][n-1]| with max |h[y][x] - h[y][x+1]|, both axes */ });
it('turns a flat field into a flat normal', () => { const n = heightToNormal(new Float32Array(16 * 16).fill(0.5), 16, 2); expect([n[0], n[1], n[2], n[3]]).toEqual([128, 128, 255, 255]); });
it('tilts the normal against a slope in x', () => { /* height = x / n: every interior red byte is below 128, green stays 128 */ });

// tests/quality.test.ts, added to the existing desktop and phone cases
expect(detectQuality(desktop)).toMatchObject({ textureScale: 1, reflections: true, shadowMapSize: 512 });
expect(detectQuality(phone)).toMatchObject({ textureScale: 0.5, reflections: false, shadowMapSize: 0 });
```

- [ ] **Step 2: Run `npm test`.** Expected: the new files fail to import.
- [ ] **Step 3: Implement the modules above.** `pageLayout.ts` drops its private generator for `rng(hashString(seed))`; its existing tests must pass unchanged, which proves the sequence is the same.
- [ ] **Step 4: Implement `createLookdev({ renderer, scene, camera, post }): Lookdev` in `src/dev/lookdev.ts`.** `main.ts` loads it with a dynamic import inside the existing `import.meta.env.DEV` block. Views swap `post.composer.passes[0].camera` for a private camera:

| Name | Position | Look at | fov |
|---|---|---|---|
| doorway | 0.3, 1.7, 1.7 | 0.5, 0.95, −1.8 | 55 |
| monitor | −0.55, 1.15, −0.75 | 0, 0.9, −1.65 | 40 |
| desk | 0.5, 1.25, −0.9 | 0.2, 0.75, −1.6 | 40 |
| wall | −0.6, 1.3, −0.6 | −1.4, 1.2, −2.0 | 40 |
| books | 1.2, 1.42, −1.2 | 1.48, 1.3, −1.7 | 40 |

`measure()` sets `renderer.info.autoReset = false`, resets, waits one frame, reads calls and triangles, sums `width × height × 4 × (mipmaps ? 1.33 : 1)` over every unique texture source on scene materials and shader uniforms, then samples 90 frames for the worst frame time. `luma()` calls `post.composer.render()` and, in the same task, draws the WebGL canvas onto a 64 × 64 2D canvas and returns the mean of `0.2126 R + 0.7152 G + 0.0722 B`. `startupMs` is set by `main.ts` from `performance.now()` around book, room and environment creation.

- [ ] **Step 5: Run `npm test` and `npx tsc --noEmit`.** Expected: pass.
- [ ] **Step 6: Fill the Baseline table.** In the browser, skip the intro, then record `measure()` and `luma()` for doorway, monitor, terminal (no view), shelf and reading. Save a screenshot of each view plus desk, wall and books for later comparison.
- [ ] **Step 7: Commit** `feat: add procedural texture helpers, quality fields and lookdev tools`.

---

### Task 2: Book style

**Files:**
- Create: `src/book/bookStyle.ts`
- Modify: `src/config/projects.ts` (cover fields and their doc comment)
- Test: `tests/bookStyle.test.ts`

**Interfaces:**
- Consumes: `hashString`, `rng`, `colorDistance`.
- Produces:

```ts
export type Binding = 'full' | 'half' | 'quarter';
export type Bands = 0 | 3 | 4 | 5;
export type Tool = 'lozenge' | 'fleuron' | 'star' | 'rosette' | 'none';
export type Edges = 'plain' | 'sprinkled' | 'gilt';
export interface BookStyle {
  seed: number;
  leather: string;
  binding: Binding;
  bands: Bands;
  /** Lettering-piece colour, or null when the title is tooled straight onto the spine. */
  label: string | null;
  tool: Tool;
  /** 0.25 to 0.9 unless set by hand. */
  wear: number;
  /** Spine sunning, 0.05 to 0.35. */
  fade: number;
  edges: Edges;
  marbling: [string, string, string, string];
  cloth: string;
}
export function bookStyle(project: Project, index: number): BookStyle;
```

`Project['cover']` becomes `{ color: string; height?: number; thickness?: number; binding?: Binding; bands?: Bands; label?: string | null; tool?: Tool; edges?: Edges; wear?: number; title?: 'across' | 'along' }`.

Cycles by index: binding `full, half, quarter` (period 3); bands `5, 0, 4, 3` (period 4); label `#1a1512, #6b1d1b, null, #20382a, #7a5a34` (period 5); tool `lozenge, rosette, fleuron, star, none` (period 5); edges `plain, sprinkled, gilt` (period 3); four marbling palettes (period 4). A label closer than 60 to the leather in `colorDistance` is replaced by the next one in the cycle that is not. `wear` and `fade` come from `rng(seed)`.

- [ ] **Step 1: Write the failing tests**

```ts
const p = (id: string, cover: Partial<Project['cover']> = {}): Project => ({ id, title: id, summary: '', cover: { color: '#6b1f1f', ...cover }, pages: [], links: [] });
it('is the same on every call', () => expect(bookStyle(p('a'), 2)).toEqual(bookStyle(p('a'), 2)));
it('neighbours differ in at least two of binding, bands, tool and edges', () => {
  for (let i = 0; i < 12; i++) {
    const a = bookStyle(p('x'), i), b = bookStyle(p('x'), i + 1);
    const same = (['binding', 'bands', 'tool', 'edges'] as const).filter((k) => a[k] === b[k]).length;
    expect(same).toBeLessThanOrEqual(2);
  }
});
it('keeps wear and fade in range', () => { for (const id of ['a', 'b', 'c', 'lantern']) { const s = bookStyle(p(id), 0); expect(s.wear).toBeGreaterThanOrEqual(0.25); expect(s.wear).toBeLessThanOrEqual(0.9); expect(s.fade).toBeGreaterThanOrEqual(0.05); expect(s.fade).toBeLessThanOrEqual(0.35); } });
it('lets the config override anything', () => expect(bookStyle(p('a', { binding: 'quarter', bands: 0, label: null, edges: 'gilt', wear: 0.1, tool: 'none' }), 0)).toMatchObject({ binding: 'quarter', bands: 0, label: null, edges: 'gilt', wear: 0.1, tool: 'none' }));
it('never picks a label close to the leather, even for black or white', () => {
  for (const color of ['#000000', '#ffffff', '#6b1d1b', '#20382a', '#1a1512', '#7a5a34']) for (let i = 0; i < 5; i++) {
    const s = bookStyle(p('a', { color }), i);
    if (s.label) expect(colorDistance(s.label, color)).toBeGreaterThanOrEqual(60);
  }
});
```

- [ ] **Step 2: Run `npx vitest run tests/bookStyle.test.ts`.** Expected: FAIL, module not found.
- [ ] **Step 3: Implement `bookStyle`** and extend the cover type. Document each new field in the `projects.ts` header comment in one line.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: derive each book's binding style from its project`.

---

### Task 3: Spine layout

**Files:**
- Create: `src/book/spineLayout.ts`
- Delete: `src/book/spineTitle.ts`, `tests/spineTitle.test.ts` (in Task 5, when `bookMesh` stops using them)
- Test: `tests/spineLayout.test.ts`

**Interfaces:**
- Consumes: `Bands`.
- Produces:

```ts
export interface SpineInput {
  heightPx: number;
  widthPx: number;
  bands: Bands;
  title: string;
  /** Width of `text` in em at the title's font. Injected so the module stays pure. */
  measure: (text: string) => number;
  /** Smallest font size, in px, at which a title may run across. */
  minAcrossPx: number;
  force?: 'across' | 'along';
}
export interface SpineLayout {
  /** Raised band centres, as fractions of the height from the top. Empty for a smooth spine. */
  bands: number[];
  /** Where pairs of gilt rules go: beside each band, or four places on a smooth spine. */
  rules: number[];
  /** The label or panel the title sits in: fractions of the height. */
  titleBox: { top: number; bottom: number };
  title: { mode: 'across' | 'along'; lines: string[]; px: number };
  /** Free compartments for a stamped tool: [top, bottom] fractions. */
  toolBoxes: [number, number][];
}
export const BAND_SHARE = 0.022;
export function spineLayout(input: SpineInput): SpineLayout;
```

Rules: with `n` bands the unit is `1 / (n + 1.3)`, bands sit at `(i + 1) × unit`, and the tail compartment is 1.3 units. A smooth spine uses the positions of four bands as rules. **Across:** the title goes in the second compartment on one line, or two when it has two or more words (split at the space nearest the middle); `px = min(0.8 × widthPx / widest line in em, 0.7 × box height / lines)`. It is used when `px ≥ minAcrossPx` or when forced. **Along:** only the first and last bands remain, the box spans everything between them, and `px = min(0.9 × box length / title em, 0.62 × widthPx)`; below `0.033 × heightPx` the title is cut with an ellipsis at that size. Tool boxes are the compartments the title does not use, at most three. An empty title yields no lines.

- [ ] **Step 1: Write the failing tests**

```ts
const mono = (text: string) => text.length * 0.7;
const base = { heightPx: 1024, widthPx: 260, bands: 5 as const, measure: mono, minAcrossPx: 34 };
it('puts five bands inside the spine, in order', () => { const l = spineLayout({ ...base, title: 'Lantern' }); expect(l.bands).toHaveLength(5); expect(l.bands[0]).toBeGreaterThan(BAND_SHARE); expect(l.bands[4]).toBeLessThan(1 - BAND_SHARE); expect([...l.bands].sort((a, b) => a - b)).toEqual(l.bands); });
it('runs a short title across the second compartment', () => { const l = spineLayout({ ...base, title: 'Lantern' }); expect(l.title.mode).toBe('across'); expect(l.titleBox.top).toBeGreaterThan(l.bands[0]); expect(l.titleBox.bottom).toBeLessThan(l.bands[1]); });
it('splits two words onto two lines', () => expect(spineLayout({ ...base, title: 'Paper Trail' }).title.lines).toEqual(['Paper', 'Trail']));
it('runs a long title along the spine and keeps two bands', () => { const l = spineLayout({ ...base, title: 'A Very Long Project Title' }); expect(l.title.mode).toBe('along'); expect(l.bands).toHaveLength(2); });
it('never lets the title leave its box', () => {
  for (const title of ['I', 'Lantern', 'Tidewatch', 'x'.repeat(500), 'مشروع', '']) for (const widthPx of [260, 156]) {
    const l = spineLayout({ ...base, widthPx, title });
    const boxPx = (l.titleBox.bottom - l.titleBox.top) * 1024;
    const widest = Math.max(0, ...l.title.lines.map(mono)) * l.title.px;
    if (l.title.mode === 'across') { expect(widest).toBeLessThanOrEqual(widthPx); expect(l.title.lines.length * l.title.px).toBeLessThanOrEqual(boxPx); }
    else { expect(widest).toBeLessThanOrEqual(boxPx); expect(l.title.px).toBeLessThanOrEqual(widthPx); }
  }
});
it('gives a smooth spine rules but no bands', () => { const l = spineLayout({ ...base, bands: 0, title: 'Orchard' }); expect(l.bands).toEqual([]); expect(l.rules).toHaveLength(4); });
it('obeys a forced mode', () => expect(spineLayout({ ...base, title: 'Lantern', force: 'along' }).title.mode).toBe('along'));
it('keeps tool boxes clear of the title box', () => { const l = spineLayout({ ...base, title: 'Lantern' }); for (const [top, bottom] of l.toolBoxes) expect(bottom <= l.titleBox.top || top >= l.titleBox.bottom).toBe(true); });
```

- [ ] **Step 2: Run `npx vitest run tests/spineLayout.test.ts`.** Expected: FAIL, module not found.
- [ ] **Step 3: Implement `spineLayout`.**
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: lay out bands, label and title on a spine`.

---

### Task 4: Book geometry

**Files:**
- Create: `src/book/bookGeometry.ts`
- Test: `tests/bookGeometry.test.ts`

**Interfaces:**
- Produces:

```ts
/** Leather grain repeats every this many metres. */
export const GRAIN_TILE = 0.045;
export interface BoardOptions {
  width: number; height: number; thickness: number;
  /** Corner radii in metres: top and bottom at the fore-edge, then bottom and top at the spine. */
  corners: [number, number, number, number];
  bevel: number;
  /** +1 for the front board (outer face toward +z), −1 for the back. */
  outward: 1 | -1;
}
/** x from 0 at the spine edge to `width`, y centred, z centred. `uv` reads left to right as seen from outside; `uv1` is metres / GRAIN_TILE. */
export function boardGeometry(o: BoardOptions): THREE.BufferGeometry;
export interface SpineOptions {
  height: number; thickness: number; bulge: number;
  /** Band centres as fractions from the top. */
  bands: number[];
  bandHeight: number; bandRise: number;
}
/** An arc from z = −T/2 through x = −bulge to z = +T/2, along y. `uv.x` runs 0 to 1 from −z to +z, `uv.y` 0 at the tail to 1 at the head. Has `uv1`. */
export function spineGeometry(o: SpineOptions): THREE.BufferGeometry;
export function spineArcLength(thickness: number, bulge: number): number;
/** x from 0 to `width`, y centred, z from 0 to 1. One material, no groups. On the three outer edges `uv.y` runs from 0.25 to 1 along z; the top, bottom and spine-side faces keep `uv.y` under 0.25, the plain part of the edge texture. */
export function blockGeometry(width: number, height: number, seed: number): THREE.BufferGeometry;
```

Build notes that the tests do not settle: the board is rings of a rounded-rectangle outline (5 segments per corner) at `(inset, z)` of `(bevel, ±t/2)` and `(0, ±(t/2 − bevel))`, with the two faces triangulated by `THREE.ShapeUtils.triangulateShape`, then `computeVertexNormals` so the bevel shades smoothly. The spine has 9 columns across the arc and 5 rows per band (a raised-cosine ridge), plus a 1 mm flare over the last 4 mm at head and tail, and a flat cap sunk 1.5 mm at each end. Ridge and flare push outward along the arc's normal, scaled by a profile that is 1 across the middle 70% of the arc and falls to 0 at each joint, so nothing rises past the boards. The block has 10 rows along z; each row's fore-edge moves by up to ±0.4 mm and its head and tail by ±0.3 mm from `rng(seed)`, except the first and last rows.

- [ ] **Step 1: Write the failing tests**

```ts
const box = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!; };
const board = { width: 0.2, height: 0.26, thickness: 0.004, corners: [0.004, 0.006, 0.003, 0.003] as [number, number, number, number], bevel: 0.0015 };
it('builds a board of the asked size', () => { const b = box(boardGeometry({ ...board, outward: 1 })); expect(b.min.x).toBeCloseTo(0, 5); expect(b.max.x).toBeCloseTo(0.2, 5); expect(b.max.y).toBeCloseTo(0.13, 5); expect(b.max.z).toBeCloseTo(0.002, 5); });
it('keeps board UVs on the texture and adds grain UVs', () => { const g = boardGeometry({ ...board, outward: 1 }); const uv = g.attributes.uv.array; expect(Math.min(...uv)).toBeGreaterThanOrEqual(0); expect(Math.max(...uv)).toBeLessThanOrEqual(1); expect(g.attributes.uv1.count).toBe(g.attributes.uv.count); });
it('faces the back board the other way and mirrors its u', () => { /* the vertex nearest (0.1, 0, −0.002) has normal z < −0.9; u at x = 0 is 1 */ });
const spine = { height: 0.26, thickness: 0.06, bulge: 0.006, bands: [0.2, 0.5, 0.8], bandHeight: 0.006, bandRise: 0.0015 };
it('bulges the spine and raises its bands', () => { const b = box(spineGeometry(spine)); expect(b.min.x).toBeCloseTo(-0.0075, 3); expect(b.max.z).toBeCloseTo(0.03, 3); expect(b.max.y).toBeCloseTo(0.13, 3); });
it('reports an arc longer than the thickness', () => { expect(spineArcLength(0.06, 0.006)).toBeGreaterThan(0.06); expect(spineArcLength(0.06, 0.006)).toBeLessThan(0.066); });
it('builds a unit-thick block in one piece', () => { const g = blockGeometry(0.193, 0.246, 3); const b = box(g); expect(b.min.z).toBeCloseTo(0); expect(b.max.z).toBeCloseTo(1); expect(b.max.x).toBeLessThanOrEqual(0.1935); expect(g.groups).toHaveLength(0); });
it('keeps the block’s top face on the plain part of the edge texture', () => { /* every vertex with normal z > 0.9 has uv.y < 0.25 */ });
it('keeps every part under its triangle budget', () => { /* board ≤ 320, spine ≤ 600, block ≤ 140 */ });
```

- [ ] **Step 2: Run `npx vitest run tests/bookGeometry.test.ts`.** Expected: FAIL, module not found.
- [ ] **Step 3: Implement the three builders and `spineArcLength`.**
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: build rounded boards, a banded spine and a leafed page block`.

---

### Task 5: Assemble the new book

**Files:**
- Modify: `src/book/bookMesh.ts`, `src/book/bookReader.ts` (pass the reading mix to the book), `src/main.ts` (`projects.map((p, i) => createBookMesh(p, i, q))`)
- Delete: `src/book/spineTitle.ts`, `tests/spineTitle.test.ts`

**Interfaces:**
- Consumes: `bookStyle`, `spineLayout`, `boardGeometry`, `spineGeometry`, `spineArcLength`, `blockGeometry`.
- Produces: `createBookMesh(project: Project, index: number, q: Quality): BookMesh`. `BookMesh` gains `style: BookStyle` and `setReadingMix(m: number): void`. `BOOK_FONT` stays exported.

Values: cover thickness 0.004; bevel 0.0015; corner radius `0.002 + 0.006 × wear × r` per corner, with the two fore-edge corners using `r` from `rng(seed)` in 0.5..1 and the spine corners 0.3; bulge 0.006; band height 0.006, rise 0.0015; fan 0.0045.

Motion, all driven by the existing `setCoverOpen(a)` and `setBlocks(share)`:
- Front board hinge: unchanged.
- Spine: child of a pivot at `(0, 0, −T/2)`; `pivot.rotation.y = −(π/2) × a`. No scaling.
- Pastedowns: one quad inside each board, 3 mm in from its edges, `visible = a > 0.01`.
- Blocks: `matrixAutoUpdate = false`. Right block: `x' = x + fan × a × (1 − z)`, `z' = base + depth × z`. The left block is the mirror in x. `blockTop` is unchanged.
- `setReadingMix(m)`: sets `emissiveIntensity = 0.35 × m` on the block, pastedown and board materials, each using its own colour map as `emissiveMap`.

For this task the surfaces stay simple: today's leather canvas on boards and spine, the title drawn with `spineLayout` at `minAcrossPx = 34`, flat paper colour on the blocks.

- [ ] **Step 1: Rewrite `createBookMesh`** as described. Keep `hitTarget` as today's invisible box.
- [ ] **Step 2: `bookReader.ts`:** `applyMix` also calls `book?.setReadingMix(m)`; `close()` resets it to 0.
- [ ] **Step 3: Run `npm test` and `npx tsc --noEmit`.** Expected: pass.
- [ ] **Step 4: Check in the browser.** For each of the five books: hover, take, watch the flurry, turn two pages forward and one back by click and by drag, close. Expected: no console errors; closed books show a rounded spine with bands; the spine is not visible from the reading view; the fanned page edges show as a band down both outer sides; pages sit flush on the blocks with no flicker. Repeat one book at 375 × 812 and with `?reducedMotion=1`: nothing is clipped.
- [ ] **Step 5: `lookdev.measure()` at the shelf and while reading.** Expected: calls and triangles within the budget in Global Constraints.
- [ ] **Step 6: Commit** `feat: assemble books from rounded boards, a banded spine and fanned pages`.

---

### Task 6: Book surfaces

**Files:**
- Create: `src/book/leather.ts`, `src/book/marbling.ts`, `src/book/coverArt.ts`, `public/fonts/IMFellEnglishSC-Regular.woff2`, `public/fonts/LICENSE-im-fell.txt`
- Modify: `src/book/bookMesh.ts`, `src/styles/main.css` (`@font-face`, `font-display: block`), `src/main.ts` (wait for the font with the others), `src/config/site.ts` (credit)
- Test: `tests/marbling.test.ts`

**Interfaces:**
- Consumes: `BookStyle`, `SpineLayout`, `tilingNoise`, `normalTexture`, `makeCanvas`, `rng`, `mixHex`.
- Produces:

```ts
// leather.ts
export const GOLD = '#c9a24e';
export const TITLE_FONT = '"IM Fell English SC", "Palatino Linotype", "Book Antiqua", Georgia, serif';
/** Shared by every book. 256² (128² at textureScale 0.5), repeat wrapping, `channel = 1`. */
export function grainNormalMap(q: Quality): THREE.Texture;
export interface PartArt { color: HTMLCanvasElement; data: HTMLCanvasElement }
/** Draws colour and data together. Data: green is roughness, blue is metalness. */
export interface Painter { color: CanvasRenderingContext2D; data: CanvasRenderingContext2D; w: number; h: number; random: () => number; metalGilt: boolean }
export function createPainter(w: number, h: number, seed: number, metalGilt: boolean): Painter & { art: PartArt };
export function paintLeather(p: Painter, hex: string): void;
export function paintCloth(p: Painter, hex: string): void;
export function paintWear(p: Painter, amount: number, zones: { x: number; y: number; w: number; h: number }[]): void;
export function blindLine(p: Painter, x0: number, y0: number, x1: number, y1: number, width: number): void;
/** Draws `draw` in gold on colour and as metal on data, then wears gaps into both. */
export function gilt(p: Painter, wear: number, draw: (ctx: CanvasRenderingContext2D) => void): void;
// marbling.ts
/** Pure plan of the blobs, so the pattern can be tested without a canvas. */
export function marblingBlobs(count: number, seed: number): { x: number; y: number; r: number; color: 0 | 1 | 2 | 3 }[];
export function drawMarbling(ctx: CanvasRenderingContext2D, w: number, h: number, palette: readonly string[], seed: number): void;
// coverArt.ts
export interface CoverSizes { height: number; width: number; thickness: number; arc: number; scale: number }
export function spineArt(project: Project, style: BookStyle, layout: SpineLayout, size: CoverSizes, metalGilt: boolean): PartArt;
export function boardArt(side: 'front' | 'back', project: Project, style: BookStyle, size: CoverSizes, metalGilt: boolean): PartArt;
export function pastedownArt(style: BookStyle, size: CoverSizes): HTMLCanvasElement;
/** One per edge style, cached. 64 × 128. The lower quarter is plain paper for the block's top face. */
export function edgeArt(edges: Edges): HTMLCanvasElement;
```

Sizes at `scale` 1: spine colour 1024 px tall by `round(1024 × arc / height)`; front board 512 px wide; back board and pastedown 256 px wide; every data canvas half its colour canvas. Roughness: handled leather 0.5, rubbed leather 0.85, cloth 0.95, marbled paper 0.8, gilt 0.35 with metalness 1 when `metalGilt`, else gilt is paint at roughness 0.5. `metalGilt = q.reflections`.

Materials: one `MeshStandardMaterial` per part with `map`, `roughnessMap` and `metalnessMap` (both the data texture), `roughness: 1`, `metalness: 1`, `normalMap: grainNormalMap(q)`, `normalScale` 0.6. The title's `measure` is `ctx.measureText` at the title font divided by the font size, and the title is drawn in upper case with 0.08 em letter spacing.

- [ ] **Step 1: Add the font.** Run `npm install --no-save @fontsource/im-fell-english-sc`, copy `files/im-fell-english-sc-latin-400-normal.woff2` and `LICENSE` from the package into `public/fonts/` under the names above, add the `@font-face`, add `document.fonts.load('16px "IM Fell English SC"')` to `fontReady`, and add a credits entry (title "IM Fell English SC", author Igino Marini, licence SIL OFL 1.1). Expected: `git status` shows no change to `package.json`.
- [ ] **Step 2: Write the failing test**

```ts
it('plans the same blobs for the same seed, inside the sheet', () => {
  const blobs = marblingBlobs(200, 9);
  expect(blobs).toEqual(marblingBlobs(200, 9));
  expect(blobs).toHaveLength(200);
  for (const b of blobs) { expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x).toBeLessThanOrEqual(1); expect(b.r).toBeGreaterThan(0); expect(b.r).toBeLessThan(0.2); }
  expect(new Set(blobs.map((b) => b.color)).size).toBe(4);
});
```

- [ ] **Step 3: Run it.** Expected: FAIL, module not found. Implement `marblingBlobs` (large blobs first, radius falling from 0.12 to 0.008) and `drawMarbling`. Run again. Expected: PASS.
- [ ] **Step 4: Implement `leather.ts`.** Grain height: `tilingNoise` for creases plus a few hundred soft pores; strength tuned so the grain is visible at the `books` view and gone by the `doorway` view.
- [ ] **Step 5: Implement `coverArt.ts`** to spec section 4.3. Spine order: leather, fade toward the head, shading above and below each band, wear on bands and at head and tail, rules, label, title, tools, joint cracks down both long edges. Boards by binding as the spec lists; wear zones are the four corners and three outer edges.
- [ ] **Step 6: Wire into `bookMesh.ts`.** `redrawTitles()` redraws spine and front art and disposes the textures it replaces.
- [ ] **Step 7: Run `npm test` and `npx tsc --noEmit`.** Expected: pass.
- [ ] **Step 8: Check in the browser against the spec's reference findings.** At the `books` view and the shelf: every spine shows bands or rules, a legible title, pale rubbing at head, tail and bands; no two neighbours share binding and band count; gilt glints as a book travels. Take each book and look at its boards and pastedowns as the cover opens.
- [ ] **Step 9: Pin the Review Focus items.**
  - Title legibility: at 1280 × 800 at the shelf, the smallest across title has capitals at least 9 CSS px tall. If not, raise `minAcrossPx` until those titles run along, and note the value.
  - Temporarily set one title to `'مشروع تجريبي'` and one to 80 characters: both stay inside their label or panel. Revert.
  - Temporarily set one cover to `#ffffff` and one to `#000000`: label, wear and gilt are all visible. Revert.
  - Run `__debug.books.forEach(b => b.redrawTitles())` five times: `renderer.info.memory.textures` is the same before and after.
- [ ] **Step 10: `lookdev.measure()` and `lookdev.startupMs`.** Expected: calls and triangles within budget; book textures add no more than 10 MB; start-up under 250 ms.
- [ ] **Step 11: Commit** `feat: age the bindings with worn leather, gilt tooling and marbled paper`.

---

### Task 7: Pages and scraps

**Files:**
- Create: `src/book/stocks.ts`, `src/book/paper.ts`
- Modify: `src/book/pageCanvas.ts`, `src/book/pageArt.ts`, `src/book/bookReader.ts` (pass the style to `art.open`)
- Test: `tests/stocks.test.ts`

**Interfaces:**
- Consumes: `contrastRatio`, `rng`, `drawMarbling`, `BookStyle`, `tilingNoise`.
- Produces:

```ts
// stocks.ts
export const INK = '#2a231a';
export interface Stock { name: 'cream' | 'yellowed' | 'ledger' | 'graph' | 'kraft'; paper: string; rule?: string }
export const STOCKS: Stock[];
export const PAPER = '#dccb9f';
export const PHOTO_BORDER_COLOR = '#e6dcc0';
// paper.ts
/** Three cached 512 × 690 tiles of toned, blotched paper. */
export function paperTile(variant: 0 | 1 | 2): HTMLCanvasElement;
export function drawPaper(ctx: CanvasRenderingContext2D, W: number, H: number, spineOnLeft: boolean, seed?: number): void;
// pageArt.ts
PageArt.open(project: Project, faces: Face[], style: BookStyle): void;
```

`drawPaper` draws a tile (chosen and mirrored by seed), the gutter shadow as today, 6 to 18 foxing spots from a cached sprite weighted toward the edges, and on one page in five a water stain in a corner. `drawFace` keeps its signature. Endpapers become two 512 px marbled textures drawn in `open` from `style.marbling` and disposed in `close`. Scraps, fastenings and photos follow spec section 5. Type is drawn one character at a time at the fixed 0.6 em advance, each with alpha 0.78 to 1 and a vertical offset of up to 0.02 em from the page's seed.

- [ ] **Step 1: Write the failing test**

```ts
it('keeps ink readable on every stock, the page and the photo border', () => {
  for (const paper of [...STOCKS.map((s) => s.paper), PAPER, PHOTO_BORDER_COLOR]) expect(contrastRatio(INK, paper)).toBeGreaterThanOrEqual(7);
});
it('offers five different stocks', () => expect(new Set(STOCKS.map((s) => s.paper)).size).toBe(5));
```

- [ ] **Step 2: Run it.** Expected: FAIL, module not found. Implement `stocks.ts`. Run again. Expected: PASS.
- [ ] **Step 3: Implement `paper.ts`** and move `drawPaper` there; `pageCanvas.ts` imports it.
- [ ] **Step 4: Restyle `pageCanvas.ts`:** stocks, torn and cut edges with a fibrous lip, creases, per-character type, three fastenings, photo borders with corners or tape, the warm tint (multiply, 8%) and vignette on images. `Placed` rectangles are used exactly as before.
- [ ] **Step 5: Marbled endpapers** in `pageArt.ts`; `bookReader.open` passes `target.style`.
- [ ] **Step 6: Run `npm test` and `npx tsc --noEmit`.** Expected: pass, including the unchanged `pageLayout` tests.
- [ ] **Step 7: Check in the browser.** Read every page of two books. Expected: paper is visibly toned and foxed but text reads easily; scraps differ in stock and fastening; screenshots are clear; links still open when clicked; marbled endpapers flip past in the flurry.
- [ ] **Step 8: Pin the page turn hitch.** In DEV, `pageArt.paint` wraps its work in `performance.measure('page-draw')`. Open a book at a viewport tall enough for 2048 px pages, turn four pages, then read `performance.getEntriesByName('page-draw')`. Expected: every entry under 25 ms, and `measure().worstFrameMs` during a turn within 2 ms of the baseline.
- [ ] **Step 9: Commit** `feat: age the pages, scraps and photos`.

---

### Task 8: Walls, skirting and floor

**Files:**
- Create: `src/world/surfaces.ts`
- Modify: `src/world/room.ts`
- Test: `tests/surfaces.test.ts`

**Interfaces:**
- Consumes: `tilingNoise`, `normalTexture`, `colorTexture`, `dataTexture`, `rng`, `Quality`.
- Produces:

```ts
export interface SurfaceMaps { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap?: THREE.Texture }
/** One 1.5 m tile: 512² colour and normal (256² at textureScale 0.5). */
export function plasterMaps(q: Quality): SurfaceMaps;
/** One 2 m tile: 1024² colour, 512² normal and roughness (halved at textureScale 0.5). */
export function floorMaps(q: Quality): SurfaceMaps;
/** How much a point on a wall is darkened, 0 to 1. `along` and `up` are 0..1 across the wall. Pure. */
export function wallShade(along: number, up: number, wall: number): number;
/** All four walls in one geometry, facing inward, with `uv` in tiles and a `color` attribute. */
export function wallsGeometry(room: { width: number; height: number; depth: number }): THREE.BufferGeometry;
export function skirtingGeometry(room: { width: number; depth: number }): THREE.BufferGeometry;
/** Cracks and one water streak on one transparent mesh, 1 mm off the walls. */
export function createDecals(room: { width: number; height: number; depth: number }, q: Quality): THREE.Mesh;
```

Values: each wall is 16 × 10 segments; `wallShade` reaches about 0.45 at a floor corner and stays under 0.08 in the middle, with low-frequency blotches of up to 0.12 from `tilingNoise`; vertex colour is `1 − shade`. Skirting is 0.11 m tall and 0.016 m deep with a rounded top, dark wood. Floor: 10 planks per tile, end joints staggered by `rng`, gaps 3 mm and dark, four to six knots per tile. Decals: three cracks and one streak on a 512² canvas (256² low), `depthWrite: false`, `polygonOffset` on.

- [ ] **Step 1: Write the failing tests**

```ts
const room = { width: 4, height: 2.6, depth: 4 };
it('darkens corners and the floor line more than the middle of a wall', () => { expect(wallShade(0.5, 0.5, 0)).toBeLessThan(0.08); expect(wallShade(0.01, 0.01, 0)).toBeGreaterThan(0.3); expect(wallShade(0.5, 0.01, 0)).toBeGreaterThan(wallShade(0.5, 0.5, 0)); });
it('stays between 0 and 1', () => { for (let w = 0; w < 4; w++) for (let a = 0; a <= 1; a += 0.1) for (let u = 0; u <= 1; u += 0.1) { const s = wallShade(a, u, w); expect(s).toBeGreaterThanOrEqual(0); expect(s).toBeLessThanOrEqual(1); } });
it('builds four walls that fill the room and face inward', () => { const g = wallsGeometry(room); g.computeBoundingBox(); expect(g.boundingBox!.min.toArray()).toEqual([-2, 0, -2]); expect(g.boundingBox!.max.toArray()).toEqual([2, 2.6, 2]); /* a vertex on the back wall (z = −2) has normal z = 1 */ expect(g.attributes.color).toBeDefined(); });
it('runs the skirting round the room at floor level', () => { const g = skirtingGeometry(room); g.computeBoundingBox(); expect(g.boundingBox!.min.y).toBeCloseTo(0); expect(g.boundingBox!.max.y).toBeCloseTo(0.11); });
```

- [ ] **Step 2: Run `npx vitest run tests/surfaces.test.ts`.** Expected: FAIL, module not found.
- [ ] **Step 3: Implement `surfaces.ts`.** `room.ts` builds one wall mesh (`vertexColors: true`, colour `#9a9a88`, roughness 0.95), the skirting, the decals and the floor from these, and drops its own `woodTexture`, `plasterTexture` and `rng`.
- [ ] **Step 4: Run `npm test` and `npx tsc --noEmit`.** Expected: pass.
- [ ] **Step 5: Check in the browser** at the `doorway`, `wall` and `monitor` views and through the full intro. Expected: plaster has relief under the bulb's raking light and no visible tiling; corners and the floor line are darker; floor planks show gaps and knots; no z-fighting on decals; shadows still fall on walls and floor. `lookdev.luma()` at `doorway` is within 10% of the baseline; if not, adjust the wall and floor colours, not the lights.
- [ ] **Step 6: `lookdev.measure()`.** Expected: calls and triangles within budget; room textures add no more than 13 MB.
- [ ] **Step 7: Commit** `feat: give the walls and floor relief, grime and a skirting board`.

---

### Task 9: Desk and ceiling rose

**Files:**
- Create: `src/world/desk.ts`
- Modify: `src/world/room.ts` (use it; keep `export { DESK }`), `src/world/bulb.ts`
- Test: `tests/desk.test.ts`

**Interfaces:**
- Consumes: `plankUVs`, `RoundedBoxGeometry`, `mergeGeometries`.
- Produces:

```ts
export const DESK = { width: 1.4, depth: 0.7, topY: 0.75, thickness: 0.04 } as const;
/** Every wooden part in one geometry with plank UVs. Origin at the desk's centre on the floor. */
export function deskGeometry(): THREE.BufferGeometry;
export function createDesk(q: Quality): { object3D: THREE.Group; wood: THREE.MeshStandardMaterial };
```

Values: top is a `RoundedBoxGeometry` with radius 0.006 and 2 segments; apron rails 0.08 tall and 0.02 thick, set 0.045 in from the top's edge; drawer front 0.46 × 0.062 × 0.012 centred on the front rail and 0.004 proud; legs taper from 0.055 square at the top to 0.034 at the floor, set 0.05 in; knob is a brass sphere of radius 0.011 flattened to 70% on a short stem, its own mesh (`metalness: 1`, `roughness: 0.4`, colour `#8a6a2f`). Grain runs along x on the top, rails and drawer, along y on the legs. The rose is a cylinder of radius 0.045 and height 0.012 at the ceiling, merged into the socket's geometry so it adds no draw call.

- [ ] **Step 1: Write the failing tests**

```ts
it('fills exactly the desk’s footprint and height', () => { const g = deskGeometry(); g.computeBoundingBox(); const b = g.boundingBox!; expect(b.min.x).toBeCloseTo(-0.7, 4); expect(b.max.x).toBeCloseTo(0.7, 4); expect(b.min.y).toBeCloseTo(0, 4); expect(b.max.y).toBeCloseTo(0.75, 4); expect(b.min.z).toBeCloseTo(-0.35, 4); expect(b.max.z).toBeCloseTo(0.354, 3); });
it('is one drawable piece with UVs and normals', () => { const g = deskGeometry(); expect(g.groups.length).toBeLessThanOrEqual(1); expect(g.attributes.uv.count).toBe(g.attributes.position.count); expect(g.attributes.normal).toBeDefined(); });
it('stays under 900 triangles', () => { const g = deskGeometry(); expect((g.index ? g.index.count : g.attributes.position.count) / 3).toBeLessThan(900); });
```

- [ ] **Step 2: Run `npx vitest run tests/desk.test.ts`.** Expected: FAIL, module not found.
- [ ] **Step 3: Implement `desk.ts`;** `room.ts` places it at the old desk position and `setDeskWood` applies the maps to `wood` as today. Add the rose to `bulb.ts`.
- [ ] **Step 4: Run `npm test` and `npx tsc --noEmit`.** Expected: pass.
- [ ] **Step 5: Check in the browser** at the `desk`, `monitor` and `doorway` views. Expected: the monitor, keyboard and mouse still sit on the top with their shadows; the top's edge catches a highlight; rails, drawer, knob and tapered legs read clearly from the doorway; wood grain direction is right on every part.
- [ ] **Step 6: Commit** `feat: rebuild the desk with rails, a drawer and tapered legs`.

---

### Task 10: Monitor and bookcase assets

**Files:**
- Create: `scripts/build-crt.mjs`, `tests/crtAsset.test.ts`
- Modify: `scripts/build-shelf.mjs`, `package.json` (`"build:crt"`), `src/world/crt.ts`, `src/world/bookcase.ts`, `README.md`
- Delete: `scripts/build-model.sh`
- Rebuild: `public/models/crt.glb`, `public/models/bookshelf.bin`

**Interfaces:**
- Produces: `npm run build:crt` writes `public/models/crt.glb` and prints its size.

Settings in `build-crt.mjs`, by texture slot: base colour WebP quality 90 at source size; normal WebP quality 92 with `smartSubsample`; metallic-roughness resized to 512 at quality 85. Every texture on `Monitor_Glass` is removed. The keyboard's specular texture is removed and its `specularFactor` set to 0.5. Then `dedup()` and `prune()`. Meshes are not joined, flattened or simplified. In `build-shelf.mjs` the web's colour map is resized to 512 and its normal texture removed.

- [ ] **Step 1: Write the failing test**

```ts
// Reads public/models/crt.glb with NodeIO and ALL_EXTENSIONS.
it('keeps the meshes the site looks up by material name', () => { for (const name of ['Monitor_Glass', 'Monitor_Cream']) expect(materials.some((m) => m.getName() === name)).toBe(true); });
it('ships no textures on the glass', () => { /* every texture slot of Monitor_Glass is null */ });
it('ships no texture above 1024 px and no roughness map above 512', () => { /* check getSize() per texture and slot */ });
it('ships no specular texture', () => { /* no material has a KHR_materials_specular texture */ });
```

- [ ] **Step 2: Run `npx vitest run tests/crtAsset.test.ts`.** Expected: FAIL on the glass, roughness and specular cases.
- [ ] **Step 3: Write `scripts/build-crt.mjs`** in the style of `build-shelf.mjs`, add the npm script, delete the shell script, run `npm run build:crt`. Expected: the tests pass and the file is at most 0.9 MB. If larger, lower the normal quality in steps of 2 until it fits.
- [ ] **Step 4: Trim the web in `build-shelf.mjs`** and run `npm run build:shelf`. Expected: `bookshelf.bin` is no larger than before.
- [ ] **Step 5: Filtering.** In `crt.ts` and `bookcase.ts`, set `anisotropy = 8` on every map of every material after loading.
- [ ] **Step 6: Check in the browser** at the `monitor` view and the terminal against the baseline screenshots. Expected: no banding or blockiness on the plastic, the keyboard's sheen unchanged, sharper texture at grazing angles on the bookcase. `measure().textureMB` at the shelf is at least 25 MB below the previous task's figure.
- [ ] **Step 7: Update `README.md`:** the monitor section names `npm run build:crt`.
- [ ] **Step 8: Commit** `chore: rebuild the monitor and bookcase assets with less waste and better filtering`.

---

### Task 11: Reflections and plastic grain

**Files:**
- Create: `src/world/environment.ts`, `src/world/plasticGrain.ts`
- Modify: `src/main.ts`, `src/world/crt.ts`

**Interfaces:**
- Consumes: `Quality.reflections`, `tilingNoise`.
- Produces:

```ts
export const ENV_INTENSITY = 0.35;
/** A dark box with one warm emissive sphere at `bulb`, prefiltered with PMREMGenerator. */
export function createEnvironment(renderer: THREE.WebGLRenderer, bulb: THREE.Vector3): { texture: THREE.Texture; dispose(): void };
/** Adds fine grain to the material's normal and roughness, fading out between 0.5 and 1.6 m from the camera. */
export function addPlasticGrain(material: THREE.MeshStandardMaterial): void;
```

When `q.reflections`: `scene.environment` is the texture, and `scene.environmentIntensity = ENV_INTENSITY × level` wherever `main.ts` sets the bulb level (`setLight` and `setDim`). `onContextRestored` rebuilds it. `addPlasticGrain` uses `onBeforeCompile` with its own `customProgramCacheKey`, samples one shared 64² noise texture at 90 repeats, and is applied to the materials named `Monitor_Cream`, `PC_Cream`, `PC_Front_Cream`, `Ucupaint_Keyboard_Creme` and `Mouse_Cream`. It perturbs the normal only where the mesh has tangents.

- [ ] **Step 1: Implement `environment.ts` and wire it in `main.ts`** before the existing `compileAsync`.
- [ ] **Step 2: Implement `plasticGrain.ts` and apply it in `crt.ts`.**
- [ ] **Step 3: Run `npm test` and `npx tsc --noEmit`.** Expected: pass.
- [ ] **Step 4: Check the mood.** `lookdev.luma()` at `doorway` and `monitor` is within 8% of the baseline; lower `ENV_INTENSITY` until it is. Play the intro: the room is still black before the bulb comes on, and reflections flicker with it.
- [ ] **Step 5: Check the gains** at the `monitor`, terminal and `books` views. Expected: a soft highlight rolls over the bezel and keys as the camera moves; plastic shows fine grain at the terminal view and none from the doorway; gilt on the books glints.
- [ ] **Step 6: Check context loss.** Run `const e = __debug.renderer.getContext().getExtension('WEBGL_lose_context'); e.loseContext(); setTimeout(() => e.restoreContext(), 500)`. Expected: the scene returns with reflections and no console errors.
- [ ] **Step 7: Check the low tier** with the mobile viewport preset and a reload. Expected: `scene.environment` is null, books still show painted gold, no errors.
- [ ] **Step 8: Commit** `feat: add a generated room reflection and fine grain to the monitor's plastic`.

---

### Task 12: Glass, screen sharpness and shadows

**Files:**
- Modify: `src/screen/crtMaterial.ts`, `src/screen/terminalCanvas.ts`, `src/main.ts`, `src/world/bulb.ts`, `src/config/quality.ts`

**Interfaces:**
- Produces: `createCrtMaterial(map: THREE.Texture, q: Quality, rows: number, bulb: THREE.Vector3): CrtMaterial` with new uniforms `uBulbPos`, `uMaskStrength` (0.14 when `q.reflections`, else 0) and `uTexSize`. `createTerminalCanvas(maxWidth: number, aspect: number, cap?: number)` with `cap` defaulting to 1024; `main.ts` passes 1536 on the high tier. `bulb.ts` reads `q.shadowMapSize`.

Shader: the vertex stage passes world position and world normal. The bulb reflection is `pow(max(dot(reflect(−view, n), toBulb), 0), 220)` plus a halo at power 24 scaled by 0.06, in the existing warm colour; the sheen is `0.05 × pow(1 − dot(n, view), 3)`. All three are multiplied by `uReflection`, replacing today's `glare` and `spot`. The mask multiplies the phosphor by an RGB triad at one triad per texture pixel, mixed in by `uMaskStrength × (1 − smoothstep(0.35, 0.9, fwidth(uv.x × uTexSize.x)))`, with brightness scaled up by `1 + 0.5 × uMaskStrength` to compensate.

- [ ] **Step 1: Change the shader and its factory;** update the call in `main.ts`.
- [ ] **Step 2: Add the canvas cap** and pass it from `main.ts`.
- [ ] **Step 3: Run `npm test` and `npx tsc --noEmit`.** Expected: pass (the `screenMapping` tests are unaffected).
- [ ] **Step 4: Check in the browser.** At the terminal: text is sharper than the baseline screenshot, the mask is visible only on close inspection, and there is no moiré at the `monitor` or `doorway` views. Move the pointer: the bulb's reflection slides across the glass. Reload and time the boot text: `measure().worstFrameMs` while it types is within 3 ms of the baseline; if not, lower the cap to 1280.
- [ ] **Step 5: Try the larger shadow map.** Set the high tier's `shadowMapSize` to 1024 and compare the `monitor` and `desk` views with 512. Keep 1024 only if the shadow edges are visibly cleaner and `measure().textureMB + 18` is still at most 123. Otherwise return to 512. Update the `quality` test to the value kept.
- [ ] **Step 6: Commit** `feat: reflect the bulb in the glass and sharpen the screen`.

---

### Task 13: Finish

**Files:**
- Modify: `README.md`, `docs/superpowers/plans/2026-11-10-aged-models.md` (results table), anything the checks below turn up

- [ ] **Step 1: Every book, every state.** Take, read to the last page, follow a link, and close each of the five books. Expected: no console errors, no stuck states.
- [ ] **Step 2: Phone and low tier** at 375 × 812 after a reload: intro, terminal, shelf, one book read in single-page mode. Expected: everything in view, titles legible, textures at half size (`measure().textureMB` well below the desktop figure).
- [ ] **Step 3: Reduced motion** with `?reducedMotion=1`: shelf, open, turn, close. Expected: fades only, book fully drawn.
- [ ] **Step 4: Compare every baseline view** with a fresh screenshot. Expected: each named complaint in the spec's intent is visibly answered, and nothing looks worse.
- [ ] **Step 5: Measure** shelf and reading with `lookdev.measure()`, `lookdev.startupMs`, and the sizes of `crt.glb`, `bookshelf.bin` and the font. Add a Results table under Baseline with the same columns and state plainly any budget that was missed.
- [ ] **Step 6: `README.md`:** the new cover options in "Your projects", the two asset build commands, the font credit.
- [ ] **Step 7: Run `npm test`, `npx tsc --noEmit` and `npm run build`.** Expected: all pass. Start the `preview` server and repeat Step 1 for one book on the production build.
- [ ] **Step 8: Commit** `chore: verify the aged models and record the measurements`.
