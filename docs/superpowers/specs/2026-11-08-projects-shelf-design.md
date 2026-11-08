# Projects Shelf — Design

Date: 2026-11-08
Status: Approved in conversation, pending written-spec review

## 1. Intent

The `projects` section of the CRT room portfolio becomes a physical bookcase. Each project is a book. A visitor flies to the shelf, hovers over spines, takes a book, watches it open and flip to the project's first page, then pages through a scrapbook of typed paper scraps and taped screenshots.

**Audience:** recruiters and fellow developers. **Success:** the movements are enjoyable and slow enough to follow, a visitor can open any project and read every page on a laptop and a phone, the text is comfortably legible, and the frame rate holds.

**What the user specified:**

- A shelf where each project has its own book, with the project as its title.
- The camera moves to the shelf. A hovered book pulls out a little, as if ready to be taken.
- Taking a book brings it to the viewer until it fills most of the screen, with pages flipping until they stop at the project's first page. A few pages flip first; the project does not start on the book's first page.
- Inside: pages to go through, with text and pictures or screenshots of the project.
- The text is not paragraphs. It is blobs of text, set at an angle.
- Animations should be a little longer, so visitors enjoy them and have time to recognise what is happening.
- The supplied bookshelf model, with its books removed, and its texture used on the table.

**Decisions made in brainstorming:**

| Topic | Decision |
|---|---|
| Rendering approach | Real 3D book in the scene: bending meshes with canvas-drawn textures |
| Bookcase position | Right of the desk, against the back wall |
| Page turning | Drag a corner, click a side, or arrow keys |
| Text blobs | Typed, torn paper scraps, tilted and taped; screenshots taped in like printed photos |
| Content | 5 placeholder books first, all in one config file; design holds up to about 8 |
| Filler | The model's own books stay on the other shelves; they are removed from the project shelf only |

**Assumptions the user may correct:** there is a way back from book to shelf to terminal; on phones the first tap pulls a book out and the second takes it; with reduced motion the flurry and curl are replaced by fades.

## 2. Out of scope

Real project content; sound; other room sections; deployment; the other props in the model's `_scene.glb` (chest, rocking chair, stool, picture frame).

## 3. The bookcase asset

**Source:** "Dusty Old Bookshelf" by BSW2142, <https://www.cgtrader.com/free-3d-models/furniture/other/dusty-old-booshelf>. The page states "Custom License (no AI)" and "Free for personal and commercial use". Use the file `Old_Dusty_Bookshelf.glb` (8.4 MB, Draco-compressed, 4096² textures).

**License handling.** CGTrader's terms (section 23B, building on 21B and 21A) prohibit resale or redistribution of a product unless it is an *Incorporated Product*: one that cannot be extracted and used stand-alone without reverse-engineering tools. A plain `.glb` served from a website is easy to download and reuse, so:

1. The original files live in `assets-src/shelf/`, which is **git-ignored** and never committed.
2. The build step outputs a single app-specific packed file, `public/models/bookshelf.bin`: books stripped, textures downsized, bytes transformed so it is not a loadable `.glb` on its own. The loader reverses the transform in memory. This also holds the desk wood crop.
3. Credits name the title, author, link and license.
4. The "no AI" clause concerns machine learning and training models, which this site does not do.

This is a good-faith reading, not legal advice. The user should confirm with the author if in doubt; the page lists a contact address.

**Geometry findings.** One mesh of 7,610 triangles and one material, split into 155 connected islands.

| Island | Triangles | Treatment |
|---|---|---|
| Frame (0.977 × 2.21 × 0.411 m) | 748 | Keep |
| Carved base and crown trim | 860, 528 | Keep |
| Five shelf boards, tops at about y = 0.53, 0.85, 1.18, 1.51, 1.83 | 10 each | Keep |
| Books: covers (68 each) and page blocks (6 each) | about 74 per book | Keep, except those on the project shelf |
| Loose papers on the lowest shelf (y ≈ 0.24) | 32 each | Keep as dressing |

An island is on the project shelf when it is not structural and its bounding-box centre lies between y = 1.18 and y = 1.48. Structural islands are the 500+ triangle pieces and the 10-triangle boards. The kept books stay in the same mesh, so all filler costs one draw call.

**Webs.** A second mesh of three quads uses a 4096² texture with alpha. Its material is declared `OPAQUE` in the file, so the loader forces `BLEND`, double-sided and no depth write. One web sits in the project shelf's left half as seen from the camera, covering model x = 0.06 to 0.43. Project books go in the remaining 0.46 m.

**Orientation and placement.** The model's front faces −Z. Rotate it 180° about Y so the front faces into the room. Scale is 1:1 in metres. Centre at about room x = 1.30, with its back against the wall, z ≈ −1.79. This leaves about 0.11 m to the desk and 0.21 m to the side wall. In the room, model +X becomes −X, so the web appears on the left and the project books on the right.

**Textures.** The base map is a packed atlas, with UVs running past 1.0, so wrapping stays `RepeatWrapping`. Start at 1024², WebP. Compare with 1536² at the shelf view and keep the smaller size that looks acceptable. A test build at 1024² with JPEG was 1.11 MB.

## 4. Desk wood

The atlas cannot be applied to the desk directly, because it would show scrambled patches. The build step crops one dark wood strip from the base colour, normal and roughness maps: at 4096² scale about x = 1872, y = 3745, width 2033, height 322.

`room.ts` applies the crop with custom UVs. The grain runs along the desk's 1.4 m width and the strip repeats mirrored across the depth, which reads as three planks. Legs use the same material with the grain running vertically. Since the textures are loaded asynchronously, the desk keeps its current flat colour until they are ready. `room.ts` exposes `setDeskWood(maps)` for this.

## 5. Experience

All durations live in `src/config/timings.ts`.

| Movement | Duration |
|---|---|
| Camera, terminal to shelf | 2.8 s |
| Hovered book slides out (about 7 cm, slight tilt) | 0.5 s |
| Take: pull 0.8 s, travel 1.5 s, flurry 2 s, overlapping | about 4 s total |
| One page turn after a click or key | 1 s |
| Book closes and returns to its slot | 2.5 s |
| Camera, shelf to terminal | 2.8 s |

**Shelf.** The camera flies along a gentle curve with a slight swing, and ends square-on to the project shelf at eye height. Its distance is computed so the shelf fits the viewport on any aspect ratio. Subtle pointer parallax continues there. Project books have thick spines of 5–7 cm, up to 0.27 m tall, with large stamped titles readable from the camera.

**Selecting.** Hover slides a book out and it eases back when the pointer leaves. On touch, the first tap pulls out and the second takes. With a keyboard, arrow keys move between books and Enter takes one. Only project books respond.

**Taking.** The book pulls out, floats to a pose in front of the camera and turns face-on, while its cover begins to lift. Then 6–8 filler leaves (endpaper, blank, title page, blank) flurry past, fast at first and then each one slower, until the last settles on the project's first spread. A click or Esc during the flurry jumps straight to that spread.

**Reading.** The book fills about 85% of the limiting viewport dimension. Drag from a corner region (the outer 18% of a page's width) and the sheet follows the pointer, then finishes or falls back on release according to progress and flick speed. A click elsewhere on a side, or an arrow key, plays a full turn. Turning stops at the first and last spreads. The last spread holds the project's links as clickable scraps. In portrait viewports, the book shows one page at a time by shifting sideways after each page.

**Going back.** Esc, a quiet "back" button or a click outside the book closes it and returns it to its slot. From the shelf, Esc or the button flies back to the terminal, with typing focused again. A click on empty space at the shelf does nothing, so a missed click on a book doesn't send the visitor away.

**Reduced motion.** No flight, flurry or curl. The camera cuts through the existing fade; the book fades in open at its first page; pages change with a short cross-fade.

## 6. The book

**Covers and block (`bookMesh.ts`).** Thin rounded covers and a spine with a procedural leather canvas texture, and the title stamped in gold. Colour, height and thickness vary per book, from config. A solid paper block on each side grows and shrinks with reading progress.

**Turning (`pageLeaf.ts`).** A finely subdivided sheet, about 24 × 16 segments, bent in a vertex shader around the spine. Inputs are turn progress and, while dragging, the grabbed corner position. The shader derives normals so the curl shades correctly. A pool of about 5 sheets serves both single turns and the flurry; both faces have their own texture.

**Page art.** `pageLayout.ts` is pure: given a project's blocks and a page size, it returns placed rectangles with rotations of up to ±6°. The layout is seeded per project, so it looks hand-placed yet stays identical on every visit. Any block may override its position. `pageCanvas.ts` draws the result: paper grain, torn-edge scraps, tape, soft shadows, typed text and framed screenshots.

Canvas height is the page's on-screen pixel height, capped at 2048. Only visible and neighbouring pages keep a canvas, about 6 at once.

**Type.** Courier Prime (SIL OFL), self-hosted, loaded before the first page draw and added to the credits. If the font fails, use the system monospace stack.

**Screenshots.** They load only when their book opens. An empty taped frame shows until each image arrives; a failed image becomes a "photo missing" scrap.

## 7. Lighting and shadows

- **Reading mix:** page materials blend from room-lit to their own steady, gently shaded look as the book arrives, by trading the material's lit colour for emissive output of the same page texture. The room dims to about 60% of bulb level at the same time. No light is added, so nothing recompiles.
- **Colour:** `OutputPass` applies ACES to everything, which shifts colours. Tune the paper and compensate screenshots while testing with real images. Paper must stay below the bloom threshold of 1.8.
- **Shadows:** the frozen bulb shadow map refreshes only while a book is moving near the shelf (high tier). The low tier adds a blob under the bookcase.
- **Compile:** bookcase, book and page materials are in the scene before the existing `compileAsync` so the first interaction does not stall.

## 8. Code structure

| File | Job |
|---|---|
| `src/config/projects.ts` | **The file the user edits:** title, cover, text scraps, screenshots, links |
| `src/config/timings.ts` | Every duration above |
| `src/world/bookcase.ts` | Loads and unpacks `bookshelf.bin`, places it, fixes the web material, exposes desk wood maps |
| `src/world/plankUVs.ts`, `src/world/shelfPack.ts` | Pure: desk plank UVs; pack and unpack bytes |
| `src/book/bookPages.ts`, `src/book/spineTitle.ts` | Pure: faces and spreads; title fit on a spine |
| `src/book/bookReader.ts` | Sheet pool, page textures, current spread, turn timelines |
| `src/shelf/shelfScene.ts` | Applies flow effects: timelines, room dimming, shadows |
| `src/ui/back.ts` | The "back" button |
| `src/book/bookMesh.ts` | Covers, spine, page blocks |
| `src/book/pageLeaf.ts` | Bending sheet and shader |
| `src/book/pageLayout.ts` | Pure: blocks to placed rectangles |
| `src/book/pageCanvas.ts` | Draws a layout to a canvas |
| `src/book/pageTurn.ts` | Pure: drag or click to progress; finish or fall back on release |
| `src/book/bookPose.ts` | Pure: reading pose from viewport aspect and fov, spread or single page |
| `src/shelf/shelfFlow.ts` | Pure state machine: `browsing`, `hovering`, `taking`, `reading`, `returning` |
| `src/shelf/shelfInput.ts` | Pointer, touch and keyboard to `shelfFlow` events |
| `scripts/build-shelf.mjs` | Strip project-shelf books, downsize, crop desk wood, pack |

**Changes to existing files:**

- `director.ts`: a `shelf` state, a duration option on `goTo`, parallax around any station, and focus returning to the terminal when flying back. The current `goTo` only sets `terminal` or `idle`, and does not refocus.
- `stations.ts`: a computed `shelf` station, re-registered on resize like `terminal`.
- `site.ts`: `station: 'shelf'` on `projects`, its text updated so it no longer says "coming soon", and the new credits.
- `room.ts`: `setDeskWood`, desk UVs.
- `main.ts`: wire in the bookcase, the shelf flow, and input routing by director state. Terminal input already requires `state === 'terminal'`.
- `a11yMirror.ts`, `classic.ts`: project content, so it is readable without WebGL.
- `.gitignore`: `assets-src/shelf/`.
- `README.md`: the shelf build step, how to edit projects, and the credit.

**Data flow.** `projects.ts` → `pageLayout` → `pageCanvas` → textures on `pageLeaf`. Pointer and keys → `shelfInput` → `shelfFlow` → GSAP timelines from `timings.ts` → `bookMesh`, `pageLeaf`, director. `shelfFlow` holds no graphics, and rejects or queues events that do not fit its current state.

## 9. Errors and edge cases

- **Bookcase fails to load:** not fatal. The room and terminal keep working, and `projects` prints a message with a link to the classic view.
- **Esc during any transition:** ends in a defined state. During `taking` it jumps to the first spread on the first press; during `returning` it does nothing.
- **Resize while reading:** recompute the pose and redraw canvases at the new size.
- **Context loss:** the existing pause and restore path applies; canvas textures re-upload automatically.
- **Empty project** (no blocks): still shows a title page and a last spread.

## 10. Performance

- One draw call for the bookcase and all filler books, one for webs, about two per project book, plus active sheets. Raise the budget from under 30 draw calls to about 50, and report the real number.
- Shelf file target: about 1 MB, which takes total transfer past the earlier 1.2 MB target. Report the real figure, and lazy-load only what is not visible on load.
- Frame rate target: no sustained drop on a mid-range laptop during the flurry, checked with `renderer.info` and frame timing.

## 11. Testing

- **Vitest (TDD) for pure units:**
  - `pageLayout`: blocks stay on the page, rotation within limits, same seed gives same layout, overrides respected.
  - `pageTurn`: finish or fall back on release, flick handling, stops at ends.
  - `shelfFlow`: every allowed transition, and Esc in each state.
  - `bookPose`: fills about 85% at landscape and portrait, spread or single page.
- **In-browser checks per stage,** desktop and 375 × 812: console errors, draw calls, frame timing, screenshots of shelf and open book, drag, click, keys, touch sequence, Esc in each state, reduced motion, return to terminal with typing focused, screen-reader mirror content, classic view.
- **Before completion:** `npm run build` and `npm test` pass, the production preview is checked, and sizes are reported against section 10.

## 12. Build order

Each stage leaves something to try in the browser:

1. **Shelf:** build step, bookcase in the room, desk wood, camera there and back, placeholder spines.
2. **Selection:** hover, pull out, take, return, with a closed book.
3. **Book and turning:** bending pages, flurry, drag and click, on blank paper.
4. **Page art:** scraps, tape, screenshots, reading light, clickable links.
5. **Finish:** phones, reduced motion, screen-reader and classic content, performance, timing pass.
