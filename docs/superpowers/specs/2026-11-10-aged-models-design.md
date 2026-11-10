# Aged Models — Design

Date: 2026-11-10
Status: Approved in conversation, pending written-spec review

## 1. Intent

Every model in the room gets a quality pass: the project books and their pages, the walls, floor and desk, and the monitor. The books and pages are the main complaint. They look sharp-edged, flat and brand new, and should instead look like old leather-bound books that have been handled for a century, each one a little different from its neighbours.

**Audience:** recruiters and fellow developers visiting the portfolio. **Success:** the books read as old leather bindings at the shelf and in the hand, the pages and scraps read as aged paper while staying comfortably legible, the room and monitor hold up at every camera position, and the site is no heavier to run than it is today.

**What the user specified:**

- Go through every model and perfect it: walls, table, books, pages.
- Increase the quality of the monitor.
- Keep the motion of the book and its pages. Replace the look of the book, the pages and the torn paper scraps.
- Give them age. They look far too fresh and new.
- The cover is too sharp. Take inspiration from old leather books.
- Make each book a little different.
- Do not ignore the processing load.

**Decisions made in brainstorming:**

| Topic | Decision |
|---|---|
| Material source | Everything generated in code: canvas-drawn textures and built geometry. No downloaded texture sets |
| Monitor | Keep the current model and improve it. Its source textures are 1024 px at most, so the gains come from compression, filtering, reflections and the glass |
| Titles | Stay on the spine at about today's size. Short titles run across a label, long ones run along a panel |
| Bookcase | Left as it is, apart from filtering and trimming two wasted textures |
| Screenshots | A light warm tint only, so project images stay readable |

**Still open:** whether to add a period typeface for the gilt titles (section 4.5). It is a download, so it needs an explicit yes.

## 2. Out of scope

Book and page motion and timings; shelf interaction; project content; new props such as a rug or pictures; replacing the monitor or bookcase models; the classic view and the screen-reader mirror, which draw nothing from these models.

## 3. Reference findings

Photos of old bindings (Merton College library and others on Wikimedia Commons) and binders' and booksellers' glossaries agree on what makes a book look old:

- **Structure.** A rounded spine with raised bands, usually five, dividing it into compartments. Boards slightly larger than the pages. Corners knocked round by use.
- **Decoration.** Gilt lines either side of each band, a small tool stamped in each compartment, and a title on a label of contrasting leather in the second compartment. Boards carry a tooled frame, not a large title.
- **Cheaper bindings.** Half binding puts leather on the spine and corners with marbled paper or cloth sides. Quarter binding puts leather on the spine only.
- **Wear.** Leather rubbed pale along edges, corners, bands and the head and tail of the spine. Spines faded by light. Cracks along the joints. Gilt dulled and partly worn away.
- **Paper.** Toned browner toward the edges, foxed with rust-coloured spots, occasional water stains. The fore-edge is uneven, leaf by leaf. Endpapers are often marbled.

## 4. Books

`BookMesh` keeps its interface, so `bookReader`, `shelfScene`, `shelfInput` and `main` need no changes beyond those listed in section 9. It gains one method, `setReadingMix`.

### 4.1 Variation (`bookStyle.ts`, pure)

`bookStyle(project, index)` returns everything that makes one book differ from the next. Attributes cycle with the book's shelf index on different periods, so neighbours always differ in several ways and adding a project never changes the books before it. A hash of the project id adds small jitter. Any attribute can be set by hand in `projects.ts`.

| Attribute | Values |
|---|---|
| Binding | full leather; half leather with marbled sides; quarter leather with cloth sides |
| Spine | 3, 4 or 5 raised bands, or smooth with pairs of gilt rules |
| Title label | contrasting leather (red, black, green, tan), or lettered straight onto the spine |
| Compartment tool | lozenge, fleuron, star, rosette, or none |
| Wear | 0.25 to 0.9, driving rubbing, fading, cracks and gilt loss |
| Page edges | plain, red-sprinkled, or dull gilt |
| Endpapers | a marbling palette of four colours |

`cover.color`, `height` and `thickness` keep their meaning. New optional fields: `binding`, `bands`, `label`, `edges`, `wear`.

### 4.2 Geometry (`bookGeometry.ts`)

- **Boards.** A rounded rectangle with a bevelled edge, built ring by ring. Each corner has its own radius, larger with wear. About 250 triangles each. The inner face is a separate quad (the pastedown), hidden while the book is closed.
- **Spine.** A section of a cylinder, bulging about 6 mm, with the raised bands as real ridges and a slight flare at head and tail. About 500 triangles. As the cover opens it swings a quarter turn about the back joint and ends up flat beneath the front board, out of sight. This replaces today's squash to 4% thickness.
- **Page block.** A box with rows along its thickness so leaves sit unevenly, textured with leaf lines. When the book opens, each block shears so its lower leaves stick out up to 4.5 mm past the top sheet. From the reading camera this shows as a striped band down each outer side, which is what gives an open book its thickness. Closed, the block is square.

Board, spine and block sizes stay tied to `BOOK` and `PAPER_MARGIN`, so page sizes, framing and hit-testing are unchanged.

### 4.3 Surfaces (`coverArt.ts`, `leather.ts`)

Each book part gets a colour canvas and a half-size data canvas (roughness in green, metalness in blue). One shared, tiling leather-grain normal map serves every book through a second UV set, so grain stays crisp at any distance without per-book normal maps.

Painted per book:

- **Leather:** base colour mottled with low-frequency noise, darker where hands go, pale where rubbed, with scratches and joint cracks. The spine fades toward the head by the book's fade amount.
- **Tooling:** blind lines as a dark stroke with a thin highlight. Gilt lines, tools and lettering in gold, then partly erased by a wear mask.
- **Spine:** gilt rules beside each band, the label, the title, a tool in each remaining compartment.
- **Boards:** full leather gets a tooled frame, corner tools and the title in a small panel on the front only. Half binding gets a leather strip and triangular corners over marbled paper. Quarter binding gets a leather strip over cloth.
- **Pastedowns and endpapers:** marbled paper from the book's palette, with leather turn-ins around the pastedown.
- **Data:** rubbed leather is rougher, handled leather shinier, gilt is metal at roughness 0.35, paper and cloth are matte.

Gilt is true metal only where reflections are on (section 8). Elsewhere it is painted gold.

### 4.4 Title placement (`spineLayout.ts`, pure)

Given the spine's pixel size, band count and title, it returns the band positions, the label rectangle, and how the title sits. A title runs across the spine on one or two lines when its letters would be at least as tall as a set minimum at the shelf view. Otherwise it runs along the spine inside a long central panel, top to bottom, at about today's size. Nothing overflows the spine; absurd titles are cut with an ellipsis as now. This replaces `spineTitle.ts`.

### 4.5 Typeface (open)

Courier Prime looks like a typewriter, which suits the scraps but not gilt lettering. The proposal is IM Fell English SC (SIL OFL 1.1), a revival of a 17th-century face: one self-hosted woff2 file of about 30 KB, with its licence text in `public/fonts/` and a credits entry, the same way Courier Prime was added. If declined, titles stay in Courier Prime and nothing else changes.

### 4.6 Reading light

`setReadingMix` gives the block edges, pastedowns and boards a share of the page's reading light, so the frame around the open pages does not fall to black when the room dims.

## 5. Pages and scraps

Layout is untouched: `pageLayout.ts` places the same rectangles, so link hit-testing and legibility rules hold.

- **Paper (`paper.ts`).** A few aged-paper tiles are drawn once: warm tone, uneven blotches, browner edges, faint laid lines. Each page draws a tile scaled to size, then adds its own foxing spots from a small sprite and, on some pages, a water stain. This keeps the per-page cost to a handful of image draws.
- **Scraps.** Varied stock chosen by seed: cream, yellowed, ledger-ruled, graph, kraft. Two edges torn with a pale fibrous lip, two cut straight. Fold creases and the odd stain. Type is drawn letter by letter with slight differences in ink weight and height, at the same fixed advance the layout already assumes.
- **Fastenings.** Chosen by seed: yellowed tape with darker edges, cream paper tape, or a rusted pin with its stain.
- **Photos.** A cream border that has yellowed, held by black album corners or tape. The image gets a light warm tint and a faint vignette.
- **Endpapers.** Marbled, as in 4.3.
- **Legibility.** Ink keeps a contrast of at least 7:1 against the stock it is typed on, which limits how dark the kraft and yellowed stocks may go.

## 6. Room

- **Walls (`surfaces.ts`).** One merged mesh for all four walls with UVs in metres, replacing four meshes and four materials. A tiling plaster colour and normal map carry the fine surface. Vertex colours on a subdivided wall carry what must not repeat: darkening toward floor, ceiling and corners, and large uneven stains. One extra mesh of decals holds a few cracks and a water streak.
- **Skirting board.** A moulded profile run along all four walls, one mesh.
- **Floor.** Longer planks with staggered ends, per-plank tone, knots, dark gaps and worn patches, with a normal map and a roughness map.
- **Desk (`desk.ts`).** Rounded top edge, apron rails, a drawer front with a brass knob, tapered legs. All wood merged into one mesh using the existing plank UVs and bookcase wood; the knob is a second mesh. `deskTopY`, `deskCenter`, `addBlob` and `setDeskWood` are unchanged.
- **Ceiling.** A small rose where the bulb's cord meets it.

## 7. Monitor

- **Asset (`scripts/build-crt.mjs`).** Replaces the one-line shell script. Colour and normal maps stay at 1024 px with gentler WebP compression. Roughness maps drop to 512 px. The glass textures are removed, because the code replaces that material. The keyboard's specular map is a constant 0.5 across the whole image, so it is removed and the material's specular factor set to 0.5.
- **Filtering.** Anisotropy 8 on its maps, and on the bookcase and floor.
- **Reflections (`environment.ts`).** A tiny generated environment: a dark room with one warm source where the bulb hangs. It gives plastic a soft sheen and gilt something to reflect. Its strength follows the bulb level, so the flicker and the reading dim still work. The room's darkness must look the same as today in side-by-side screenshots.
- **Plastic grain.** A fine grain added to the cream plastics' normals and roughness in the shader, visible only close up, where the 1024 px textures run out.
- **Glass (`crtMaterial.ts`).** The painted highlight becomes a reflection computed from the bulb's real position, so it shifts with the camera, plus a faint sheen at grazing angles. A phosphor mask adds fine structure up close and fades out with distance to avoid moiré.
- **Screen sharpness.** The terminal canvas may be up to 1536 px wide on capable devices, up from 1024.
- **Shadows.** Try a 1024 px shadow map. Keep it only if it is visibly better and the memory total in section 8 still holds; it costs about 18 MB.

## 8. Performance

Measured today on a 1351 × 1313 viewport at pixel ratio 1.5:

| Measure | Shelf | Book open | Target |
|---|---|---|---|
| Draw calls | 53 | 58 | no higher; expected about 40 at the shelf |
| Triangles | 9,990 | 13,074 | under 25,000 |
| Scene textures, uncompressed | 123 MB | 137 MB | no higher |
| Model files | 1.31 MB | | within 0.5 MB |

How the budget is met:

- **Draw calls.** Walls 4 to 1, desk 5 to 2, closed books 6 to 4 each. New: skirting, decals, ceiling rose.
- **Textures.** Freed: about 21 MB from the monitor's roughness and specular maps, about 9 MB from the spider web's unused normal map and oversized colour map (the shelf file is rebuilt). Added: about 8 MB for books, 8 MB for the floor, 4 MB for walls and decals.
- **Start-up.** All generated textures are drawn during loading. Target: under 250 ms in total on the development machine, measured and reported.
- **Quality tiers.** `Quality` gains `textureScale` (1 or 0.5), `reflections` and `shadowMapSize`. The low tier halves generated textures and skips the environment, plastic grain and phosphor mask.

Real numbers are measured again at the end and reported against this table, including any target that was missed.

## 9. Code structure

| File | Job |
|---|---|
| `src/core/random.ts` | Pure: one seeded generator and string hash, replacing three copies |
| `src/core/noise.ts` | Pure: tiling value noise and height-to-normal conversion |
| `src/book/bookStyle.ts` | Pure: a book's variation from its project and index |
| `src/book/spineLayout.ts` | Pure: bands, label and title placement. Replaces `spineTitle.ts` |
| `src/book/bookGeometry.ts` | Boards, spine and page block geometry |
| `src/book/leather.ts` | Shared grain normal map; leather, wear and gilt painting helpers |
| `src/book/coverArt.ts` | Spine, board and pastedown canvases for a style |
| `src/book/marbling.ts` | Marbled paper |
| `src/book/paper.ts` | Aged paper tiles, foxing, stains |
| `src/book/bookMesh.ts` | Assembles the parts and animates them. Smaller than today |
| `src/book/pageCanvas.ts` | Scraps, fastenings, photos, type |
| `src/world/surfaces.ts` | Plaster and floor maps, wall mesh, decals, skirting |
| `src/world/desk.ts` | Desk geometry, moved out of `room.ts` |
| `src/world/environment.ts` | The generated reflection environment |
| `scripts/build-crt.mjs` | Builds `crt.glb` |

**Changes to existing files:** `room.ts` (uses `surfaces` and `desk`), `crt.ts` and `crtMaterial.ts` (section 7), `bulb.ts` (shadow size, ceiling rose), `quality.ts` (new fields), `projects.ts` (optional cover fields and their documentation), `bookReader.ts` (passes the reading mix to the book), `pageArt.ts` (endpaper and paper textures), `terminalCanvas.ts` (width cap), `main.ts` (environment, quality wiring), `build-shelf.mjs` (web textures), `site.ts` and `README.md` (credits, build steps, cover options).

## 10. Errors and edge cases

- **Fonts not loaded yet:** covers are drawn once at start and redrawn when fonts arrive, as today.
- **Font fails or is declined:** fall back to Courier Prime, then the system serif stack.
- **Many books:** the shelf already slims books to fit. Spine layout must still place bands and title on a spine 60% of its natural width.
- **Very long or empty titles:** ellipsis or no title, never overflow.
- **Context loss:** canvas textures re-upload automatically. The environment is regenerated on restore.
- **Reduced motion:** unchanged paths, checked with the new geometry.

## 11. Testing

- **Vitest (TDD) for pure units:**
  - `random`, `noise`: deterministic, in range, tiles seamlessly, flat height gives a flat normal.
  - `bookStyle`: same input gives same style, neighbours differ, overrides win, values in range.
  - `spineLayout`: bands and label inside the spine, across or along chosen correctly, no overflow at 60% width.
  - `bookGeometry`, `desk`: bounding boxes match `BOOK` and `DESK`, UVs in range, expected groups.
  - `quality`: new fields per tier.
- **In-browser checks per stage,** desktop and 375 × 812: console errors, fixed-camera screenshots before and after (doorway, monitor close, terminal, shelf, book in flight, book open, wall close), draw calls, triangles, texture memory, frame timing during the flurry and during terminal typing, open and close on each of the five books, reduced motion, low tier.
- **Before completion:** `npm run build` and `npm test` pass, the production preview is checked, and the numbers are reported against section 8.

## 12. Build order

Each stage leaves something to look at in the browser:

1. **Foundations:** quality fields, `random`, `noise`.
2. **Book shape:** `bookStyle`, `spineLayout`, new geometry with plain materials. Open, close and flurry still work.
3. **Book surfaces:** leather, wear, gilt, bindings, pastedowns, page edges, typeface if approved.
4. **Pages:** aged paper, marbled endpapers, scraps, fastenings, photos.
5. **Room:** walls, skirting, floor, decals, desk.
6. **Monitor:** rebuilt assets, environment, plastic grain, glass, screen sharpness.
7. **Finish:** mood check against today's screenshots, phones and low tier, reduced motion, performance report, README and credits.
