# Projects Shelf Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the `projects` section into a bookcase beside the desk, where each project is a 3D book a visitor can pull out, take, and page through as a scrapbook.

**Architecture:** One real 3D book object goes from shelf to reading pose, driven by GSAP timelines. Pure modules (`shelfFlow`, `pageTurn`, `pageLayout`, `bookPages`, `bookPose`) hold all decisions and are unit-tested; thin three.js modules render their output. Page art is drawn to 2D canvases, the same pattern as the terminal.

**Tech Stack:** TypeScript, three.js 0.187, GSAP 3, Vite, Vitest; `@gltf-transform/*`, `draco3dgltf` and `sharp` for the asset build only. Node 22.16 runs the build script with `--experimental-strip-types`.

**Spec:** `docs/superpowers/specs/2026-11-08-projects-shelf-design.md`. Read it first: it holds the reasoning and every experience detail. This plan does not repeat them.

**Branch:** `feat/projects-shelf`. Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Global Constraints

- `assets-src/shelf/` is git-ignored. The model's original files, and any plain `.glb` of it, are never committed or put in `public/`.
- `public/models/bookshelf.bin` is the only shipped form of the model and desk wood.
- All durations come from `src/config/timings.ts`; no literal durations in animation code.
- All visitor-facing project content comes from `src/config/projects.ts`.
- No new lights. Paper must stay below the bloom threshold of 1.8.
- No per-frame allocations in `update` paths. Draw calls about 50 or fewer at any moment.
- Keep project conventions: world modules return `{ object3D, update?, dispose }`, pure modules import neither three.js nor the DOM, three.js addons import from `three/addons/...`.
- After each task: `npm test` and `npx tsc --noEmit` pass.
- Browser checks use `preview_start {name: "dev"}` (port 5173) with `?` query as noted, plus `window.__debug`.

## Review Focus

1. **Esc with the credits dialog open:** closes only the dialog; the book or camera does not move. Pinned in Task 6.
2. **Resize or phone rotation during a flight or while reading:** the book ends fully in view in the correct single-page or spread mode. Pinned in Task 10.
3. **Author-supplied extremes:** a 2,000-character text block, ten blocks on a page, a very long title, more than 8 projects, a 4000 × 400 px screenshot: nothing leaves the page, spine or shelf. Pinned in Tasks 4 and 8.
4. **Input during transitions:** rapid double-click on a book, clicks during a page turn, hover while a book is flying: one action only, and never a stuck state. Pinned in Tasks 5 and 7.
5. **Closing a book before its screenshots finish loading:** a late image does not draw into a recycled page or a disposed texture. Pinned in Task 9.

---

## File Structure

| File | Responsibility |
|---|---|
| `scripts/build-shelf.mjs` | Asset build: read source, strip, crop, downsize, pack |
| `scripts/shelfIslands.ts` | Pure: which triangles of the merged mesh to keep |
| `src/world/shelfPack.ts` | Pure: pack and unpack bytes |
| `src/world/plankUVs.ts` | Pure: plank UVs for box geometry |
| `src/world/bookcase.ts` | Load, unpack, place; web material; desk wood maps |
| `src/config/timings.ts`, `src/config/projects.ts` | Durations; project content |
| `src/book/bookPose.ts` | Pure: shelf slots, reading pose |
| `src/book/spineTitle.ts` | Pure: title fit on a spine |
| `src/book/bookPages.ts` | Pure: ordered faces, spreads |
| `src/book/pageTurn.ts` | Pure: drag, click and release decisions |
| `src/book/pageLayout.ts` | Pure: blocks to placed rectangles |
| `src/book/bookMesh.ts` | Covers, spine, paper blocks |
| `src/book/pageLeaf.ts` | Bending sheet |
| `src/book/pageCanvas.ts` | Draws one face to a canvas |
| `src/book/bookReader.ts` | Leaf pool, textures, current spread, turn timelines |
| `src/shelf/shelfFlow.ts` | Pure state machine |
| `src/shelf/shelfInput.ts` | Pointer, touch and keys to flow and reader |
| `src/shelf/shelfScene.ts` | Applies flow effects: timelines, room dimming, shadows |
| `src/ui/back.ts` | The "back" button |

---

### Task 1: Asset build

**Files:**
- Create: `scripts/build-shelf.mjs`, `scripts/shelfIslands.ts`, `src/world/shelfPack.ts`, `public/models/bookshelf.bin`
- Modify: `.gitignore`, `package.json`
- Test: `tests/shelfIslands.test.ts`, `tests/shelfPack.test.ts`

**Interfaces:**
- Produces: `packBytes(glb: Uint8Array): Uint8Array`, `unpackBytes(packed: Uint8Array): Uint8Array` (throws on a bad header). `keepMask(islands: IslandStat[]): boolean[]` where `IslandStat = { tris: number; minX: number; maxX: number; centerY: number }`.
- Produces: a packed GLB with nodes `Old_Dusty_Bookshelf`, `Old_Dusty_Bookshelf_Spiderwebs` and a one-triangle node `Desk_Wood` whose material holds the desk maps.

- [ ] **Step 1: Copy the source and ignore it.** Extract `Old_Dusty_Bookshelf.glb` from `C:\Users\user\Downloads\dusty_old_bookshelf_GLTF.zip` to `assets-src/shelf/`. Add `assets-src/shelf/` to `.gitignore`. Run `git status --short` and confirm the model does not appear.

- [ ] **Step 2: Write the failing tests.**

```ts
// tests/shelfIslands.test.ts
const island = (tris, minX, maxX, centerY) => ({ tris, minX, maxX, centerY });
it('keeps the frame and trim wherever they are', () => expect(keepMask([island(748, -0.49, 0.49, 1.1), island(528, -0.4, 0.4, 2.0)])).toEqual([true, true]));
it('keeps the project shelf board', () => expect(keepMask([island(10, -0.406, 0.407, 1.17)])).toEqual([true]));
it('removes books on the project shelf only', () => expect(keepMask([island(68, 0, 0.04, 1.31), island(6, 0, 0.03, 1.31), island(68, 0, 0.04, 1.63), island(68, 0, 0.04, 0.98)])).toEqual([false, false, true, true]));
it('keeps loose papers on the lowest shelf', () => expect(keepMask([island(32, 0, 0.3, 0.24)])).toEqual([true]));
// tests/shelfPack.test.ts
it('round-trips bytes', () => { const b = Uint8Array.from({ length: 1000 }, (_, i) => i % 251); expect(unpackBytes(packBytes(b))).toEqual(b); });
it('output does not start with the glTF magic or contain it at offset 4', () => { const glb = new TextEncoder().encode('glTF....rest'); const p = packBytes(glb); expect(new TextDecoder().decode(p.subarray(0, 4))).toBe('SHLF'); expect(new TextDecoder().decode(p.subarray(4, 8))).not.toBe('glTF'); });
it('rejects a file without the header', () => expect(() => unpackBytes(new Uint8Array(16))).toThrow());
```

- [ ] **Step 3: Run `npx vitest run tests/shelfIslands.test.ts tests/shelfPack.test.ts`.** Expected: FAIL, modules not found.

- [ ] **Step 4: Implement.**
  - `keepMask`: structural when `tris >= 500`, or `tris === 10 && maxX - minX > 0.8`. Remove when not structural and `1.18 < centerY < 1.48`. Keep everything else.
  - `shelfPack`: 4-byte `SHLF` header, then each byte XORed with a repeating 16-byte key constant. Allocate one output array; no per-byte concatenation. No TS-only runtime syntax, because Node strips types here.

- [ ] **Step 5: Run the tests.** Expected: PASS.

- [ ] **Step 6: Write `scripts/build-shelf.mjs`.** Import from `./shelfIslands.ts` and `../src/world/shelfPack.ts` with explicit `.ts`. Steps in order:
  1. Read with `NodeIO`, `ALL_EXTENSIONS` and the Draco decoder (`draco3dgltf`), as in the session's probe.
  2. Weld vertices by position rounded to 1e-4, union-find across triangles, compute one `IslandStat` per island, and rewrite indices through `keepMask`.
  3. Crop desk maps from the 4096² base colour, normal and metallic-roughness: `left 1872, top 3745, width 2033, height 322`, resized to 1024 wide, WebP quality 80. Add a `Desk_Wood` material with these and a one-triangle node using it, so `prune` keeps them.
  4. Set webs alpha mode `BLEND` and double-sided. Downsize all other textures to `SHELF_TEX` (const, start 1024), WebP quality 80. Webs keep alpha.
  5. Dispose the Draco extension; apply `dedup` and `prune` from `@gltf-transform/functions`; `writeBinary`; `packBytes`; write `public/models/bookshelf.bin`; print triangle count and file size.

- [ ] **Step 7: Add deps and script.** `npm i -D @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 draco3dgltf sharp`. In `package.json`: `"build:shelf": "node --experimental-strip-types scripts/build-shelf.mjs"`.

- [ ] **Step 8: Run `npm run build:shelf`.** Expected: triangles below 7,610 and above 5,000, roughly 1 MB. Record both. Confirm `head -c 4 public/models/bookshelf.bin` prints `SHLF`.

- [ ] **Step 9: Commit** the scripts, tests, `src/world/shelfPack.ts`, `.gitignore`, `package.json`, `package-lock.json`, `public/models/bookshelf.bin`: `feat: build a packed bookcase asset from the source model`. Check `git diff --cached --stat` lists nothing under `assets-src/shelf/`.

---

### Task 2: Bookcase and desk wood in the room

**Files:**
- Create: `src/world/bookcase.ts`, `src/world/plankUVs.ts`
- Modify: `src/world/room.ts`, `src/world/bulb.ts`, `src/main.ts`, `src/config/site.ts`
- Test: `tests/plankUVs.test.ts`

**Interfaces:**
- Consumes: `unpackBytes` (Task 1).
- Produces: `plankUVs(pos: Float32Array, normal: Float32Array, grainAxis: 0|1|2, plankLength: number, plankWidth: number): Float32Array`.
- Produces: `PROJECT_SHELF = { boardTopY: 1.178, xMin: 1.24, xMax: 1.706, spineZ: -1.69, height: 0.30, depth: 0.22 }` and `loadBookcase(manager, q, room, onBytes?): Promise<Bookcase>`; `Bookcase extends World { deskWood: DeskWoodMaps }`; `DeskWoodMaps = { map; normalMap; roughnessMap; metalnessMap }`.
- Produces: `Room.setDeskWood(maps: DeskWoodMaps): void`; `Bulb.setShadowsLive(on: boolean): void`.

- [ ] **Step 1: Write the failing test.**

```ts
// A 1.4 × 0.04 × 0.7 box's top face, grain along X (axis 0), plank 1.4 × 0.2333
it('top face runs one plank along the width and three across the depth', () => {
  const uv = plankUVs(topFacePositions, topFaceNormals, 0, 1.4, 0.7 / 3);
  expect(rangeOf(uv, 0)).toBeCloseTo(1);   // u span
  expect(rangeOf(uv, 1)).toBeCloseTo(3);   // v span, mirrored wrap makes planks
});
it('a leg with grain along Y runs the grain up the leg', () => {
  const uv = plankUVs(legSideFacePositions, legSideFaceNormals, 1, 1.4, 0.7 / 3);
  expect(rangeOf(uv, 0)).toBeCloseTo(0.71 / 1.4, 2);
});
it('end-grain faces still get finite UVs', () => { /* face whose normal is the grain axis: no NaN */ });
```

- [ ] **Step 2: Run it.** Expected: FAIL, module not found.

- [ ] **Step 3: Implement `plankUVs`.** For each vertex: `u = pos[grainAxis] / plankLength`; `v = pos[otherAxis] / plankWidth`, where `otherAxis` is the non-grain axis the normal does not point along. For end-grain faces use the two non-grain axes.

- [ ] **Step 4: Run the test.** Expected: PASS.

- [ ] **Step 5: Implement `loadBookcase`.** Fetch `/models/bookshelf.bin` with `FileLoader` on `manager` (`responseType: 'arraybuffer'`), `unpackBytes`, `new GLTFLoader(manager).parseAsync(buffer, '')`. Place the group at `(1.30, 0, -1.79)` with `rotation.y = Math.PI`. Remove the `Desk_Wood` node from the scene and take its maps. For webs: `depthWrite = false`, no shadow casting. Bookcase body casts and receives when `q.shadows`; otherwise `room.addBlob(1.30, -1.79, 1.2, 0.6, 0.002)`. Keep `RepeatWrapping` on atlas maps. Throw on missing nodes.

- [ ] **Step 6: Add to `room.ts`.** Apply `plankUVs` to the desk top (grain 0) and legs (grain 1); keep flat colour until `setDeskWood`, which sets all four maps on `deskMat`, `MirroredRepeatWrapping` on each, sets `color` white, `metalness = 1` (the map carries it) and `needsUpdate = true`.

- [ ] **Step 7: Add to `bulb.ts`.** `setShadowsLive(on)`: when `castShadow`, `autoUpdate = on`; on `false` also `needsUpdate = true`.

- [ ] **Step 8: Wire into `main.ts`.** Load after the CRT, before `compileAsync`, in `try/catch`: on failure log, keep `bookcase = null`, and continue. Split loader progress so CRT and bookcase share the 0–0.85 range. Add the credit to `site.ts`: title "Dusty Old Bookshelf", author "BSW2142", license "Custom License (no AI)", `sourceUrl` per the spec, `authorUrl` omitted.

- [ ] **Step 9: Browser check.** At `/` after the intro, use `__debug.camera` to view the doorway pose and the desk. Expected:
  - The bookcase stands right of the desk, front facing into the room, not intersecting desk or walls.
  - The project shelf is empty; the other shelves hold books; a web on the project shelf sits on its left.
  - The desk shows plank wood matching the bookcase.
  - The terminal still reads well; no console errors.
  - Take screenshots. With DevTools blocking `bookshelf.bin`, the site still reaches the terminal.

- [ ] **Step 10: Commit:** `feat: add the bookcase beside the desk and reuse its wood on the desk`.

---

### Task 3: Camera to the shelf and back

**Files:**
- Create: `src/config/timings.ts`, `src/ui/back.ts`
- Modify: `src/camera/framing.ts`, `src/camera/director.ts`, `src/config/site.ts`, `src/main.ts`, `index.html`, `src/styles/main.css`
- Test: `tests/framing.test.ts`, `tests/director.test.ts`

**Interfaces:**
- Produces: `timings = { flyToShelf: 2.8, flyToTerminal: 2.8, hoverSlide: 0.5, takePull: 0.8, takeTravel: 1.5, takeFlurry: 2, pageTurn: 1, closeReturn: 2.5, reducedFade: 0.25 }`.
- Produces: `computeShelfPose(aspect: number, fovDeg: number): { position; lookAt }` in `framing.ts`.
- Produces in the director:
  - `DirectorState` gains `'shelf'`.
  - `goTo(id, opts?: { duration?: number }): Promise<void>`.
  - `DirectorOptions.onTerminalReturn(): void`.
  - `reframe()` re-places at `stations.shelf` when the state is `'shelf'`.
- Produces: `createBackButton(root: HTMLElement, onBack: () => void): { show(label: string): void; hide(): void }`.

- [ ] **Step 1: Write the failing tests.**

```ts
// framing
it('landscape shows the whole shelf opening, centred on the bookcase', () => {
  const p = computeShelfPose(1.6, 40);
  expect(p.lookAt).toEqual({ x: 1.3, y: 1.33, z: -1.69 });
  expect(p.position.x).toBeCloseTo(1.3);
  expect(p.position.z).toBeCloseTo(-1.69 + 0.82, 1);
});
it('portrait centres on the project books and stays in the room', () => {
  const p = computeShelfPose(0.46, 40);
  expect(p.lookAt.x).toBeCloseTo(1.47);
  expect(p.position.z).toBeLessThan(2);
});
// director: add stations.shelf in the test setup via registerStation; add onTerminalReturn to make()
it('flies to the shelf, ends in state shelf, and ignores a second goTo while moving', async () => { /* skip intro; goTo('shelf',{duration:2.8}); goTo('terminal') → still heading to shelf; advance(3); state 'shelf'; camera at the station */ });
it('takes the requested duration', () => { /* advance(1): state 'moving'; advance(2): state 'shelf' */ });
it('returning to the terminal calls onTerminalReturn once and restores parallax base', () => {});
it('parallax works around the shelf station, within ±0.015', () => {});
it('reframe re-places the camera at the shelf station', () => {});
it('reduced motion moves through the fade, never along a path', () => { /* after half of the fade, camera still at start; after full, at station */ });
```

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement `computeShelfPose`.** Use `computeTerminalPose` with `normal (0,0,1)`, `fill 1`. Landscape frame: centre `(1.3, 1.33, -1.69)`, width 0.95, height 0.6. `aspect < 1`: centre x 1.47, width 0.55, height 0.6.

- [ ] **Step 4: Implement the director changes.**
  - Refuse `goTo` while `state === 'moving'`.
  - Path: Catmull-Rom through a midpoint raised 0.06 m and pushed 0.12 m toward +Z (the slight swing), `power2.inOut`.
  - Parallax uses the current station rather than always `terminal`.
  - Reduced motion: fade to black over `timings.reducedFade`, `place()`, fade back.
  - `goTo('terminal')` calls `onTerminalReturn` on completion.

- [ ] **Step 5: Run the tests.** Expected: PASS, including every existing director test.

- [ ] **Step 6: Wire it.**
  - `site.ts`: `station: 'shelf'` on projects; text `Walking over to the bookshelf...`.
  - `main.ts`: when the bookcase loaded, register `shelf` from `computeShelfPose` at start and in `onResize` before `director.reframe()`. When it did not load, clear `station` and set the text to `The bookshelf is out of reach right now. Type classic to read about my projects.`
  - `onEffect`: `director.goTo('shelf', { duration: timings.flyToShelf })`.
  - `index.html`: add `<div id="back"></div>`. `back.ts`: same quiet style as `.skip`, visible focus ring.
  - For this task the button returns straight to the terminal.
  - `onTerminalReturn`: `screenInput.focus()`.

- [ ] **Step 7: Browser check.** Type `projects`: the camera swings to the shelf in about 2.8 s and frames it. Back returns; typing works immediately without a click. Repeat at 375 × 812. Run with `?reducedMotion=1`: fades, no path. Take screenshots.

- [ ] **Step 8: Commit:** `feat: fly the camera between the terminal and the shelf`.

---

### Task 4: Project config and books on the shelf

**Files:**
- Create: `src/config/projects.ts`, `src/book/bookPose.ts`, `src/book/spineTitle.ts`, `src/book/bookMesh.ts`, `public/projects/sample-1.svg`, `sample-2.svg`, `sample-3.svg`
- Modify: `src/main.ts`
- Test: `tests/bookPose.test.ts`, `tests/spineTitle.test.ts`

**Interfaces:**
- Produces in `projects.ts`:

```ts
export interface Placement { x: number; y: number; w: number; rot: number } // page fractions, degrees
export type Block =
  | { kind: 'text'; text: string; at?: Placement }
  | { kind: 'image'; src: string; alt: string; caption?: string; at?: Placement };
export interface Project {
  id: string; title: string; summary: string;
  cover: { color: string; height?: number; thickness?: number };
  pages: Block[][];                    // one entry per content page
  links: { label: string; url: string }[];
}
export const projects: Project[];      // 5 placeholder projects
```

- Produces in `bookPose.ts`: `BOOK = { pageW: 0.2, pageH: 0.26, maxH: 0.27, minThick: 0.05, maxThick: 0.07 }`; `shelfSlots(thicknesses: number[], xMin: number, xMax: number): { x: number; thickness: number }[]`.
- Produces: `spineFontPx(title: string, spineLenPx: number, spineWidthPx: number): { px: number; text: string }`.
- Produces: `createBookMesh(project: Project, q: Quality): BookMesh`; `BookMesh extends World { project: Project; setCoverOpen(a: number): void; setBlocks(leftShare: number): void; hitTarget: THREE.Mesh }`.

**Book local frame (later tasks rely on this):** spine along local Y at `x = 0`. Pages extend to `+x` when closed; the front cover hinges at the spine and swings through `+z` to `-x`. Open pages face `+z`. On the shelf `rotation.y = Math.PI / 2`, so the spine faces room `+Z`.

- [ ] **Step 1: Write the failing tests.**

```ts
it('slots fit inside the free shelf width, in order, without overlap', () => {
  const s = shelfSlots([0.06, 0.05, 0.07, 0.06, 0.055], 1.24, 1.706);
  s.forEach((slot, i) => { if (i) expect(slot.x - s[i-1].x).toBeGreaterThanOrEqual((slot.thickness + s[i-1].thickness) / 2); });
  expect(s[0].x - s[0].thickness / 2).toBeGreaterThanOrEqual(1.24);
  expect(s.at(-1)!.x + s.at(-1)!.thickness / 2).toBeLessThanOrEqual(1.706);
});
it('more books than fit are slimmed uniformly to stay inside', () => { const s = shelfSlots(Array(14).fill(0.07), 1.24, 1.706); expect(s.at(-1)!.x + s.at(-1)!.thickness / 2).toBeLessThanOrEqual(1.706); expect(s[0].thickness).toBeLessThan(0.07); });
it('no books gives no slots', () => expect(shelfSlots([], 1.24, 1.706)).toEqual([]));
it('short titles get a large size', () => expect(spineFontPx('Atlas', 1024, 220).px).toBeGreaterThan(100));
it('a long title shrinks and fits', () => { const r = spineFontPx('A Very Long Project Title That Goes On And On Forever', 1024, 220); expect(r.px * 0.62 * r.text.length).toBeLessThanOrEqual(1024); });
it('an absurd title is ellipsised at the minimum size', () => { const r = spineFontPx('x'.repeat(500), 1024, 220); expect(r.text.endsWith('…')).toBe(true); expect(r.px * 0.62 * r.text.length).toBeLessThanOrEqual(1024); });
```

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement `shelfSlots` and `spineFontPx`.** Slots: 4 mm gaps, packed from `xMax` leftward, so books lean away from the web. Slim uniformly when the total exceeds the width. Minimum font 34 px at these inputs.

- [ ] **Step 4: Run the tests.** Expected: PASS.

- [ ] **Step 5: Write `projects.ts`.** Five clearly fake projects (title, summary, 4–6 content pages mixing text blocks of up to 40 words and images), two with links and one with none. Cover colours in dark leather tones: oxblood, bottle green, navy, tobacco, charcoal. Thickness from 0.05 to 0.07. Add three SVG sample screenshots with an explicit `width` and `height`, each labelled "sample screenshot".

- [ ] **Step 6: Implement `createBookMesh`.** `RoundedBoxGeometry` covers and spine, shared procedural leather canvas (per-book colour multiply). A canvas spine map shows `spineFontPx` title in gold, using a system serif until Task 9 loads the book font. Two page-block boxes whose x thickness comes from `setBlocks`. `hitTarget`: an invisible box the size of the closed book, for raycasting. Shadow flags from `q.shadows`.

- [ ] **Step 7: Wire into `main.ts`.** Create one `BookMesh` per project, positioned from `shelfSlots` at `PROJECT_SHELF` (y = `boardTopY + height/2`, `spineZ`). Add to the scene only if the bookcase loaded.

- [ ] **Step 8: Browser check.** Screenshot at the shelf: 5 distinct books right of the web, titles readable, resting on the board, spines facing the camera, none intersecting the board or back panel. Repeat at 375 × 812. Read `renderer.info.render.calls` and record it.

- [ ] **Step 9: Commit:** `feat: add project content config and books on the shelf`.

---

### Task 5: Shelf flow state machine

**Files:**
- Create: `src/shelf/shelfFlow.ts`
- Test: `tests/shelfFlow.test.ts`

**Interfaces:**

```ts
export type FlowState = 'left' | 'browsing' | 'hovering' | 'taking' | 'reading' | 'returning';
export type FlowEvent =
  | { type: 'enter' } | { type: 'hover'; id: string | null } | { type: 'press'; id: string; touch: boolean }
  | { type: 'focusStep'; dir: 1 | -1 } | { type: 'confirm' } | { type: 'back' }
  | { type: 'takeDone' } | { type: 'returnDone' };
export type FlowEffect =
  | { type: 'pull'; id: string } | { type: 'release'; id: string } | { type: 'take'; id: string }
  | { type: 'skipFlurry' } | { type: 'close'; id: string } | { type: 'leave' };
export interface ShelfFlow { readonly state: FlowState; readonly activeId: string | null; send(e: FlowEvent): FlowEffect[]; }
export function createShelfFlow(ids: string[]): ShelfFlow;
```

- [ ] **Step 1: Write the failing tests.** One `it` per line:

| From | Event | To | Effects |
|---|---|---|---|
| left | enter | browsing | none |
| left | hover a | left | none |
| browsing | hover a | hovering | pull a |
| hovering a | hover b | hovering | release a, pull b |
| hovering a | hover null | browsing | release a |
| hovering a | press a, mouse | taking | take a |
| browsing | press a, mouse | taking | take a |
| browsing | press a, touch | hovering | pull a |
| hovering a | press a, touch | taking | take a |
| hovering a | press b, touch | hovering | release a, pull b |
| browsing | focusStep 1 | hovering first | pull first |
| hovering first | focusStep -1 | hovering last (wraps) | release first, pull last |
| hovering a | confirm | taking | take a |
| browsing | confirm | browsing | none |
| taking | press, hover, confirm, focusStep | taking | none |
| taking | back | taking | skipFlurry |
| taking, after one back | back | taking | none |
| taking | takeDone | reading | none |
| reading | hover, press | reading | none |
| reading | back | returning | close a |
| returning | back, press, hover | returning | none |
| returning | returnDone | browsing | none |
| browsing | back | left | leave |
| hovering a | back | left | release a, leave |
| empty ids | focusStep, confirm | browsing | none |

Also: double press with mouse takes once; `activeId` is set from `take` to `returnDone`, and from `pull` while hovering.

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement.** A `switch` on state; no timers, no DOM.

- [ ] **Step 4: Run them.** Expected: PASS.

- [ ] **Step 5: Commit:** `feat: add the shelf interaction state machine`.

---

### Task 6: Selecting and taking a closed book

**Files:**
- Create: `src/shelf/shelfInput.ts`, `src/shelf/shelfScene.ts`
- Modify: `src/book/bookPose.ts`, `src/main.ts`, `src/styles/main.css`
- Test: `tests/bookPose.test.ts`, `tests/shelfInput.test.ts`

**Interfaces:**
- Consumes: `createShelfFlow`, `BookMesh`, `timings`, `Bulb.setShadowsLive`, `createBackButton`.
- Produces: `computeReadingPose(aspect: number, fovDeg: number, pageW: number, pageH: number, fill = 0.85): { distance: number; singlePage: boolean }`. `singlePage` when `aspect < 1`.
- Produces: `shouldHandleKey(key: string, dialogOpen: boolean): boolean`, exported from `shelfInput.ts` and pure.
- Produces: `createShelfScene({ camera, q, books, bulb, setRoomLight, flow, onLeave }): ShelfScene`; `ShelfScene { apply(effects: FlowEffect[]): void; update(dt): void; reframe(): void; readingBook(): BookMesh | null }`.
- Produces: `attachShelfInput({ canvas, camera, flow, scene, active: () => boolean }): ShelfInput`; `ShelfInput { back(): void; dispose(): void }`.

- [ ] **Step 1: Write the failing tests.**

```ts
it('landscape spread fills 85% of the height', () => { const p = computeReadingPose(1.6, 40, 0.2, 0.26); expect(p.singlePage).toBe(false); expect(p.distance).toBeCloseTo(0.26 / 0.85 / 2 / Math.tan((20 * Math.PI) / 180), 2); });
it('wide-but-short viewports are limited by the spread width', () => { const p = computeReadingPose(1.1, 40, 0.2, 0.26); expect(p.distance).toBeCloseTo(0.4 / 0.85 / 2 / (Math.tan((20 * Math.PI) / 180) * 1.1), 2); });
it('portrait shows one page, width-limited', () => { const p = computeReadingPose(0.46, 40, 0.2, 0.26); expect(p.singlePage).toBe(true); expect(p.distance).toBeCloseTo(0.2 / 0.85 / 2 / (Math.tan((20 * Math.PI) / 180) * 0.46), 2); });
it('reading distance stays beyond the camera near plane', () => expect(computeReadingPose(3, 40, 0.2, 0.26).distance).toBeGreaterThan(0.05));
it('Esc is left to the credits dialog while it is open', () => { expect(shouldHandleKey('Escape', true)).toBe(false); expect(shouldHandleKey('ArrowRight', true)).toBe(false); expect(shouldHandleKey('Escape', false)).toBe(true); });
it('ignores unrelated keys', () => expect(shouldHandleKey('a', false)).toBe(false));
```

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement both pure functions.**

- [ ] **Step 4: Run them.** Expected: PASS.

- [ ] **Step 5: Implement `shelfScene`.**
  - `pull`: GSAP on the book's position toward room `+Z` by 0.07 m with a 4° tilt, over `timings.hoverSlide`, overwriting any running tween on that book.
  - `release`: tween back to its slot pose.
  - `take`: pull over `takePull`, then travel over `takeTravel` to the reading pose, overlapping by 0.2 s. The reading pose is on the camera's forward axis at `distance` and faces the camera with the book's `+z` toward it. A closed book is centred on the page, not the spine. Bulb goes to level 0.6 through `setRoomLight` over the travel, shadows live during pull and travel. For now `takeDone` fires when travel ends.
  - `skipFlurry`: finish the running timeline at once.
  - `close`: reverse to the slot pose over `closeReturn`; room light back to 1; then `returnDone` and shadows frozen.
  - `leave`: call `onLeave`.
  - `reframe`: if reading, recompute and set the pose directly.
  - Reduced motion: no tweened movement. Fade `#fade` to black over `timings.reducedFade`, place the book at its end pose, fade back.

- [ ] **Step 6: Implement `shelfInput`.**
  - Raycast `hitTarget`s on `pointermove` (mouse only), sending `hover`.
  - `pointerup` within 10 px of `pointerdown`: `press` on a hit, with `touch: e.pointerType === 'touch'`. In `reading`, a click off the book sends `back`; **at the shelf, an empty click does nothing**.
  - Set the `pointer` cursor over books. Window `keydown`, gated by `active()` and `shouldHandleKey(e.key, !!document.querySelector('dialog[open]'))`: `ArrowLeft/Right` → `focusStep`, `Enter` → `confirm`, `Escape` → `back`.
  - `active()` is true when `director.state === 'shelf'`.
  - The hidden terminal input may still have focus: it is already gated by `enabled()`, so call `preventDefault` on handled keys and leave it alone.

- [ ] **Step 7: Wire `main.ts`.**
  - After `goTo('shelf')`: `flow.send({type:'enter'})`, show back labelled `back to terminal`.
  - Flow `leave`: `director.goTo('terminal', {duration: timings.flyToTerminal})`.
  - Back button label follows state: `close book` while reading.
  - `setRoomLight`: `bulb.setLevel`, `dust.setLevel`, `crtMat.uniforms.uReflection`.
  - `loop.add` calls `scene.update`; `onResize` calls `scene.reframe`.

- [ ] **Step 8: Browser check.**
  - Hover slides out in about 0.5 s; moving across books releases and pulls.
  - Click flies the closed book to fill most of the view; the room dims.
  - Esc, the back button or an off-book click returns it to its exact slot.
  - Esc at the shelf goes back to the terminal.
  - Open credits while at the shelf and press Esc: only the dialog closes.
  - Rapid double-click takes once.
  - Touch emulation at 375 × 812: first tap pulls, second takes.
  - Take screenshots; no console errors.

- [ ] **Step 9: Commit:** `feat: pull out, take and return a closed book`.

---

### Task 7: Bending pages, flurry, drag and click

**Files:**
- Create: `src/book/bookPages.ts`, `src/book/pageTurn.ts`, `src/book/pageLeaf.ts`, `src/book/bookReader.ts`
- Modify: `src/book/bookMesh.ts`, `src/shelf/shelfScene.ts`, `src/shelf/shelfInput.ts`, `src/main.ts`
- Test: `tests/bookPages.test.ts`, `tests/pageTurn.test.ts`

**Interfaces:**
- Produces in `bookPages.ts`:

```ts
export const FILLER_LEAVES = 6;
export type Face = { kind: 'endpaper' | 'blank' | 'title' } | { kind: 'content'; blocks: Block[] } | { kind: 'links' };
export function buildFaces(project: Project): Face[];       // even length; leaf n owns faces 2n (front) and 2n+1 (back)
export function spreadFaces(spread: number): [left: number, right: number];   // [2s-1, 2s]
export function firstSpread(): number;                      // FILLER_LEAVES
export function lastSpread(faces: Face[]): number;
```

- Produces in `pageTurn.ts`:

```ts
export const CORNER_ZONE = 0.18;
export type PressKind = 'corner' | 'side' | 'off';
export function classifyPress(bookX: number, pageW: number): PressKind;        // bookX is book-local x
export function dragProgress(bookX: number, pageW: number): number;            // +pageW → 0, -pageW → 1, clamped
export function releaseOutcome(progress: number, velocityPerSec: number): 'finish' | 'fallback';
export function turnFor(bookX: number, spread: number, first: number, last: number): -1 | 0 | 1;
export function acceptTurn(busy: boolean, dir: -1 | 0 | 1): boolean;           // dropped, never queued
```

- Produces in `pageLeaf.ts`: `createPageLeaf(): PageLeaf`; `PageLeaf { object3D; setProgress(p, curl, twist): void; setFaces(front: Texture, back: Texture): void; setReadingMix(m): void; dispose(): void }`.
- Produces in `bookReader.ts`: `createBookReader(q): BookReader`; `BookReader { open(project, book): void; flurry(duration): Promise<void>; finishFlurry(): void; turn(dir: 1|-1): void; dragStart(bookX): boolean; dragMove(bookX): void; dragEnd(): void; close(): void; readonly busy: boolean; spread: number }`.

- [ ] **Step 1: Write the failing tests.**

```ts
// bookPages
it('front matter is endpaper, blank, title, then blanks', () => { const f = buildFaces(sample); expect(f.slice(0, 5).map((x) => x.kind)).toEqual(['endpaper', 'endpaper', 'blank', 'blank', 'title']); });
it('the project starts on the first spread, after the filler leaves', () => { const f = buildFaces(sample); const [l, r] = spreadFaces(firstSpread()); expect(f[l].kind).toBe('content'); expect(f[r].kind).toBe('content'); expect(firstSpread()).toBeGreaterThanOrEqual(6); });
it('faces are even and the links face is on the right of the last spread', () => { const f = buildFaces(sample); expect(f.length % 2).toBe(0); expect(f[spreadFaces(lastSpread(f))[1]].kind).toBe('links'); });
it('holds for an odd number of content pages', () => { /* 3 pages: even length, links on the right */ });
it('an empty project still has a title and links spread', () => { const f = buildFaces({ ...sample, pages: [], links: [] }); expect(f.some((x) => x.kind === 'title')).toBe(true); expect(f[spreadFaces(lastSpread(f))[1]].kind).toBe('links'); });
// pageTurn
it('classifies the outer 18% as a corner', () => { expect(classifyPress(0.19, 0.2)).toBe('corner'); expect(classifyPress(-0.19, 0.2)).toBe('corner'); expect(classifyPress(0.1, 0.2)).toBe('side'); expect(classifyPress(0.25, 0.2)).toBe('off'); });
it('maps drag position to progress and clamps', () => { expect(dragProgress(0.2, 0.2)).toBe(0); expect(dragProgress(0, 0.2)).toBeCloseTo(0.5); expect(dragProgress(-0.5, 0.2)).toBe(1); });
it('release finishes past half, falls back before it, and flicks override', () => { expect(releaseOutcome(0.6, 0)).toBe('finish'); expect(releaseOutcome(0.4, 0)).toBe('fallback'); expect(releaseOutcome(0.2, 1.5)).toBe('finish'); expect(releaseOutcome(0.8, -1.5)).toBe('fallback'); });
it('turn stops at both ends', () => { expect(turnFor(0.1, 6, 6, 9)).toBe(1); expect(turnFor(-0.1, 6, 6, 9)).toBe(0); expect(turnFor(0.1, 9, 6, 9)).toBe(0); expect(turnFor(-0.1, 9, 6, 9)).toBe(-1); });
it('a turn request while busy is dropped', () => { expect(acceptTurn(true, 1)).toBe(false); expect(acceptTurn(false, 1)).toBe(true); expect(acceptTurn(false, 0)).toBe(false); });
```

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement `bookPages` and `pageTurn`.** Flick threshold: `|velocity| >= 1.2`. Filler is 11 faces plus the first left content face at index 11: endpaper ×2, blank ×2, title, blank ×6. Pad a blank before `links` when needed, then a final blank back.

- [ ] **Step 4: Run them.** Expected: PASS.

- [ ] **Step 5: Implement `pageLeaf`.** `MeshStandardMaterial` with `onBeforeCompile` injecting the bend, on two meshes sharing a `PlaneGeometry(pageW, pageH, 24, 16)` shifted so `x = 0` is the spine: `FrontSide` with the front map, `BackSide` with the back map, whose UV `u` is flipped. Uniforms `uProgress`, `uCurl`, `uTwist`, `uWidth`. The bend, replacing `begin_vertex` and `beginnormal_vertex`:

```glsl
// s: 0 at spine, 1 at outer edge. y01: 0..1 up the spine.
float base = 3.14159 * (uProgress + uTwist * (y01 - 0.5) * sin(3.14159 * uProgress));
float k = uCurl * sin(3.14159 * uProgress);          // total extra angle along the sheet
float a = base + k * s;
vec2 xz = abs(k) < 1e-3
  ? uWidth * s * vec2(cos(base), sin(base))
  : (uWidth / k) * vec2(sin(a) - sin(base), cos(base) - cos(a));
transformed = vec3(xz.x, position.y, xz.y);
objectNormal = vec3(-sin(a), 0.0, cos(a));
```

  Default `uCurl = 0.9`. `setReadingMix(m)`: `color` scales by `1 - m`, `emissiveMap = map`, `emissive` white, `emissiveIntensity = m * READING_GAIN` (const, tuned in Task 9). No shadow casting. Disable frustum culling.

- [ ] **Step 6: Implement `bookReader`.**
  - Pool of 5 leaves: 2 rest sheets at `p = 0` and `p = 1`, offset 0.5 mm on `z`; 3 turning sheets.
  - For now, faces use a plain paper canvas texture. Task 9 replaces the source through one `faceTexture(index)` function.
  - `turn`: drop if `busy`. Set rest and turning faces, tween progress over `timings.pageTurn`, then swap.
  - `flurry`: flip filler leaves in sequence with a stagger easing out, so the gap between starts grows; at most 3 in flight; total `timings.takeFlurry`; each flip shortens to fit. `finishFlurry` kills it and shows `firstSpread()`.
  - `dragStart`: true only for a `corner` press that has a next or previous spread and when not `busy`. `dragMove` sets progress and `twist = (grabY - 0.5) * 0.5`. `dragEnd`: `releaseOutcome`, tweening the remainder over a share of `pageTurn`.
  - `BookMesh.setBlocks(leftShare)` follows the spread.
  - Reduced motion: `turn` cross-fades, with a flat sheet showing the new faces going from opacity 0 to 1 over `timings.reducedFade` and no curl; `flurry` resolves at once.

- [ ] **Step 7: Wire.**
  - `shelfScene`: during `take`, the cover opens over the second half of travel, then `reader.flurry`, then `takeDone`. The pose moves from closed-centred to open-centred with the spine at screen centre (spread mode). `skipFlurry` calls `finishFlurry`. `close`: the reader closes all pages, the cover shuts, then the return flight.
  - `shelfInput`, in `reading`, intersects the ray with the book's plane and uses `book.worldToLocal`. `pointerdown`: `dragStart`, with pointer capture on success. `pointermove`: `dragMove`. `pointerup`: `dragEnd`, or for a click, `turnFor` and `reader.turn`. `ArrowLeft/Right` → `turn`. A click with `classifyPress === 'off'` → `back`.
  - While `active()`, set `canvas.style.touchAction = 'none'`, and restore on leaving, so a page drag on a phone doesn't scroll or zoom.

- [ ] **Step 8: Browser check.** On blank paper:
  - The cover lifts, then about 6 leaves flip, slowing down, and settle on an open spread. Total from click about 4 s.
  - Corner drag follows the pointer with a visible curl; release before and after halfway falls back and finishes.
  - Click sides and arrow keys turn in about 1 s; no z-fighting at rest.
  - Clicks during a turn are ignored. Stops at both ends.
  - Esc during the flurry jumps to the spread; Esc again closes. No page clips through the cover while closing.
  - Read draw calls. Take screenshots mid-turn.

- [ ] **Step 9: Commit:** `feat: open the book with a page flurry and turn pages by drag or click`.

---

### Task 8: Page layout

**Files:**
- Create: `src/book/pageLayout.ts`
- Test: `tests/pageLayout.test.ts`

**Interfaces:**

```ts
export interface Placed {
  block: Block | { kind: 'link'; label: string; url: string };
  x: number; y: number; w: number; h: number; rot: number;   // page fractions, centre-based, degrees
  lines?: string[]; fontPx?: number; clipped?: boolean;
}
export interface PageSize { w: number; h: number; basePx: number }
export function wrapLines(text: string, maxChars: number): string[];
export function layoutFace(blocks: Placed['block'][], size: PageSize, seed: string, imageAspect: (src: string) => number): Placed[];
```

- [ ] **Step 1: Write the failing tests.**

```ts
const inside = (p, size) => corners(p, size).every(([x, y]) => x >= 0 && x <= size.w && y >= 0 && y <= size.h);
it('every block stays on the page, rotation included', () => { /* mixed 5 blocks, each placed is inside */ });
it('rotation is within ±6° and never exactly zero for all blocks', () => {});
it('the same seed gives the same layout; a different seed differs', () => {});
it('blocks do not overlap by more than 15% of the smaller area', () => {});
it('respects a block override exactly', () => { /* at: {x:.5,y:.5,w:.5,rot:3} */ });
it('wraps text on word boundaries; a word longer than a line is hard-split', () => {});
it('a 2,000-character block shrinks type, stays inside, and marks clipped only at minimum size', () => {});
it('ten blocks on one page all stay inside', () => {});
it('a 4000×400 image stays inside, keeping its aspect', () => {});
it('an empty block list gives an empty layout', () => {});
```

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement.** A seeded PRNG from the string (the same multiplicative generator as `room.ts`). Courier Prime character width: `0.6 × fontPx`. Algorithm:
  1. Compute each block's natural height at `basePx` for its target width (0.72–0.86 of the page).
  2. Stack with staggered x offsets.
  3. If total height exceeds the page, scale all blocks and type by the same factor, down to a minimum of 55% of `basePx`.
  4. Past that, reduce lines and set `clipped`, ending the last line with `…`.
  5. Rotate ±1.5–6° with random sign, then shift each block inward until its rotated corners fit.

- [ ] **Step 4: Run them.** Expected: PASS.

- [ ] **Step 5: Commit:** `feat: lay out scraps and screenshots on a page`.

---

### Task 9: Page art, reading light, screenshots, links

**Files:**
- Create: `src/book/pageCanvas.ts`, `public/fonts/CourierPrime-Regular.woff2`, `public/fonts/LICENSE-courier-prime.txt`
- Modify: `src/book/bookReader.ts`, `src/book/bookMesh.ts`, `src/book/pageLeaf.ts`, `src/shelf/shelfInput.ts`, `src/shelf/shelfScene.ts`, `src/styles/main.css`, `src/config/site.ts`
- Test: `tests/imageCache.test.ts`

**Interfaces:**
- Consumes: `layoutFace`, `Face`.
- Produces: `drawFace(ctx, face: Face, project: Project, placed: Placed[], images: ImageSource): void`, with `ImageSource = { get(src: string): CanvasImageSource | 'loading' | 'failed' }`.
- Produces: `createImageCache(load: (src: string) => Promise<HTMLImageElement>): ImageCache`, exported from `pageCanvas.ts`; `ImageCache extends ImageSource { want(src: string, onReady: () => void): () => void }`. The returned function cancels that callback.
- Produces: `BookReader.linkAt(bookX: number, bookY: number): string | null`.

- [ ] **Step 1: Write the failing tests.**

```ts
it('reports loading, then the image, and calls back once', async () => {});
it('reports failed and calls back when loading rejects', async () => {});
it('a cancelled callback never runs even if the image arrives later', async () => { /* close book before resolve */ });
it('two requests for one src load it once', async () => {});
```

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement `createImageCache`.** Put `pageCanvas.ts`'s image cache above any DOM use, so the module is importable in Vitest without a canvas.

- [ ] **Step 4: Run them.** Expected: PASS.

- [ ] **Step 5: Add the font.** `npm i -D @fontsource/courier-prime`. Copy its `files/courier-prime-latin-400-normal.woff2` and license to the paths above. Confirm the license is SIL OFL; stop and report if it isn't. Add `@font-face` to `main.css`; load before first page draw, falling back to `monospace`. Add the credit. Use it for spine titles too, stamped in gold.

- [ ] **Step 6: Implement `drawFace`.**
  - Paper base with grain and subtle edge darkening, seeded.
  - Scraps: lighter, slightly varied paper with irregular torn edge paths, soft shadow, tape strip in translucent yellow.
  - Text in Courier Prime at `fontPx`.
  - Image: white photo border, tape at corners, optional caption. `loading` shows an empty taped frame; `failed` shows a scrap reading `photo missing`.
  - Title face: project title and summary, centred. Link scraps: typed label with underline.

- [ ] **Step 7: Wire into `bookReader`.**
  - `faceTexture(index)` keeps an LRU of 6 canvases and `CanvasTexture`s, with `SRGBColorSpace`, mipmaps, anisotropy 8.
  - Canvas height: page's on-screen pixel height, capped at 2048.
  - `want` per image on the face; `onReady` redraws that face only if still mapped to the same index. All cancels run on `close()` and when a canvas is recycled.
  - On `close()` keep the cache but dispose canvases.

- [ ] **Step 8: Implement `linkAt`, and in `shelfInput`.** A click on a link scrap calls `window.open(url, '_blank', 'noopener')` instead of turning. The pointer cursor shows over links. Keyboard users reach links through the screen-reader mirror (Task 11).

- [ ] **Step 9: Tune reading light.** Tween `setReadingMix` from 0 to 1 over `takeTravel`. Tune `READING_GAIN` so paper reads as warm off-white on screen and `post.composer` shows no bloom on paper. Compare a sample screenshot's colours in the book with the SVG in a plain tab; adjust gain or apply a canvas-side colour lift until they look close. Record final values.

- [ ] **Step 10: Browser check.**
  - All 5 books: every spread legible at 1440 × 900; scraps tilted; screenshots look natural.
  - A throttled network shows empty frames that fill in. A deliberately broken `src` shows `photo missing`.
  - Close a book mid-load: no errors, and the next book's pages are correct.
  - A link opens in a new tab.
  - Take screenshots.

- [ ] **Step 11: Commit:** `feat: draw scrapbook pages with screenshots, links and reading light`.

---

### Task 10: Phones, reduced motion, resize

**Files:**
- Modify: `src/book/bookReader.ts`, `src/shelf/shelfScene.ts`, `src/shelf/shelfInput.ts`
- Test: `tests/pageTurn.test.ts`

**Interfaces:**
- Produces in `pageTurn.ts`: `singlePageView(step: number, spread: number): { spread: number; side: 'left' | 'right' }` and `stepAfter(step: number, dir: 1|-1, min: number, max: number): number`. `step` counts visible faces from the first spread's left face.

- [ ] **Step 1: Write the failing tests.**

```ts
it('steps left then right within a spread, then to the next spread', () => {});
it('clamps at both ends', () => {});
it('a resize from spread to single page keeps the current spread\'s left face', () => {});
```

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement them.**

- [ ] **Step 4: Run them.** Expected: PASS.

- [ ] **Step 5: Implement single-page mode.** When `computeReadingPose().singlePage`: the book shifts in local `x` by `±pageW / 2` so the visible page is centred. Moving between left and right within a spread tweens that shift only; moving to the next spread turns the leaf, then shifts. A tap on the right half goes forward and on the left half goes back.

- [ ] **Step 6: Handle resize.** `scene.reframe()` in any state:
  - `reading`: recompute the pose and mode, set directly, redraw canvases only when the on-screen height changes by more than 20%.
  - `taking` or `returning`: complete the timeline against updated targets by recomputing the end pose at completion, so the book never ends off-screen.
  - At the shelf: `director.reframe()` covers the camera.

- [ ] **Step 7: Reduced motion.** Confirm every path in `?reducedMotion=1`: fade to the open first spread; pages swap with no curl; close fades to the shelf; flights fade.

- [ ] **Step 8: Browser check at 375 × 812 and 812 × 375 with touch.**
  - Tap, tap, read; drag a corner without the page scrolling or zooming; single-page stepping.
  - Rotate by changing the emulated size while reading, and again during a flight: the book ends fully in view.
  - Low tier has no shadow errors.
  - Take screenshots.

- [ ] **Step 9: Commit:** `feat: support phones, reduced motion and resizing while reading`.

---

### Task 11: Readable without the 3D

**Files:**
- Modify: `src/ui/a11yMirror.ts`, `src/classic.ts`, `src/styles/classic.css`, `src/config/site.ts`, `README.md`
- Test: `tests/projectsText.test.ts`

**Interfaces:**
- Produces in `projects.ts`: `projectPlainText(p: Project): { title: string; summary: string; items: ({ text: string } | { src: string; alt: string; caption?: string })[]; links: Project['links'] }`.

- [ ] **Step 1: Write the failing tests.**

```ts
it('flattens pages in order, with every text and image', () => {});
it('keeps image alt text', () => {});
it('handles a project with no pages or links', () => {});
```

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement `projectPlainText`.**

- [ ] **Step 4: Run them.** Expected: PASS.

- [ ] **Step 5: Update the mirror and classic view.** In the mirror, add a `Projects` section with an `h2` per project, its text, image alt text as text, and real links. In `classic.ts`, render the projects section from `projectPlainText` with real `<img loading="lazy">`, instead of the `comingSoon` line. Other sections stay unchanged.

- [ ] **Step 6: Update `README.md`.** Cover: editing `src/config/projects.ts`; putting screenshots in `public/projects/`; how to run `npm run build:shelf` (source goes in `assets-src/shelf/`, not committed, and why); the new credits.

- [ ] **Step 7: Browser check.** `/classic.html` shows all projects with no WebGL. In the main page, the `#a11y` region contains project text and working links. Confirm through `read_page`.

- [ ] **Step 8: Commit:** `feat: make project content readable without the 3D view`.

---

### Task 12: Performance and final checks

**Files:**
- Modify: `src/config/timings.ts` and others only as findings require

- [ ] **Step 1: Measure in the production preview.** Run `npm run build`, then `preview_start {name: "preview"}`. In each of the states shelf, flurry, reading, mid-turn, record `renderer.info.render.calls`, triangles and programs. Expected: calls at or under about 50. Confirm `renderer.info.programs.length` does not grow on first take compared with after load; if it does, add the missing materials to the pre-compile pass in `main.ts`.

- [ ] **Step 2: Frame timing.** Sample `requestAnimationFrame` deltas across a full take and three page turns. Expected: no sustained frames over 33 ms on the dev machine. Fix any stall found, likely canvas redraw or texture upload, by drawing ahead during idle.

- [ ] **Step 3: Sizes.** Record `bookshelf.bin` and the total transfer against section 10 of the spec. Compare `SHELF_TEX` at 1024 and 1536 at the shelf view and keep the smaller acceptable size; rebuild if it changes.

- [ ] **Step 4: Full run-through,** desktop and 375 × 812: intro, `projects`, hover, take, read every page, drag, links, close, second book, back to terminal, type a command. Check Skip intro and the credits dialog still work. Console clean.

- [ ] **Step 5: Run `npm test` and `npm run build`.** Expected: all pass, no type errors. Run `git ls-files assets-src/shelf` and expect no output.

- [ ] **Step 6: Commit** any fixes: `chore: tune shelf performance and sizes`.
