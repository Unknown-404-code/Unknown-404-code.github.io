# Handoff: aged models

Written 2026-11-10 so the session can be compacted. Delete this file when the branch is finished.

## Goal

Make every model in the CRT room portfolio look aged and well made, at no extra runtime cost:

- Project books: old leather bindings, each a little different. Keep the motion, replace the look.
- Pages and torn paper scraps: aged.
- Walls, floor, desk: refined.
- Monitor: higher quality.

The user's words: the books "look way too fresh and new", the cover "looks way too sharp", "take inspiration from old leather books", "a little difference between each book", "without ignoring the processing load".

## Where things are

| What | Path |
|---|---|
| Design spec (approved) | `docs/superpowers/specs/2026-11-10-aged-models-design.md` |
| Implementation plan (13 tasks, has the Baseline table) | `docs/superpowers/plans/2026-11-10-aged-models.md` |
| Ledger of progress and rulings (git-ignored) | `.superpowers/sdd/2026-11-10-aged-models/progress.md` |
| Per-task briefs (git-ignored, cut from the plan) | `.superpowers/sdd/2026-11-10-aged-models/task-N-brief.md` |
| Book assembly and motion | `src/book/bookMesh.ts` |
| Book shapes | `src/book/bookGeometry.ts` |
| Per-book variation | `src/book/bookStyle.ts` |
| Bands, label, title fit | `src/book/spineLayout.ts` |
| Leather, wear, gilt painting | `src/book/leather.ts` |
| Spine, board, pastedown, page-edge canvases | `src/book/coverArt.ts` |
| Marbled paper | `src/book/marbling.ts` |
| Pages still to restyle | `src/book/pageCanvas.ts`, `src/book/pageArt.ts` |
| Room, still to rework | `src/world/room.ts`, `src/world/bulb.ts` |
| Monitor, still to rework | `src/world/crt.ts`, `src/screen/crtMaterial.ts`, `src/screen/terminalCanvas.ts` |
| Room reflection (already added) | `src/world/environment.ts` |
| Shared helpers | `src/core/random.ts`, `src/core/color.ts`, `src/core/noise.ts`, `src/core/textures.ts` |
| Dev-only views and measurements | `src/dev/lookdev.ts` |
| Project content and cover options | `src/config/projects.ts` |
| Quality tiers | `src/config/quality.ts` |

Branch: `feat/aged-models`, cut from `feat/projects-shelf`. Nothing is pushed.

## Task list

| # | Task | State |
|---|---|---|
| 1 | Foundations: helpers, quality fields, lookdev, baselines | done |
| 2 | Book style | done |
| 3 | Spine layout | done |
| 4 | Book geometry | done |
| 5 | Assemble the new book | done, all checks passed |
| 6 | Book surfaces and title font | **in progress**, see below |
| 7 | Pages and scraps | remaining |
| 8 | Walls, skirting and floor | remaining |
| 9 | Desk and ceiling rose | remaining |
| 10 | Monitor and bookcase assets rebuilt | remaining |
| 11 | Reflections and plastic grain | remaining (the environment half is already done) |
| 12 | Glass, screen sharpness, shadow trial | remaining |
| 13 | Finish: phones, reduced motion, production build, measured results | remaining |

After task 13: one fresh-context review of the whole branch, one fix pass, then the finishing-a-development-branch skill.

### Task 6 state

Task 6 had already been started when the request to stop before it arrived. Its work so far is committed as work in progress.

Done:

- IM Fell English SC font in `public/fonts/`, with its licence, `@font-face`, load wait in `main.ts` and credits entry.
- `leather.ts`, `marbling.ts` (with test), `coverArt.ts`, wired into `bookMesh.ts`.
- Seen in the browser at the shelf: grain, bands, gilt rules, labels, tools, wear; titles legible; no console errors. Start-up generation 151 ms (budget 250).

Not done (plan steps 8 to 11 of task 6):

- Look at the finer, darker marbling. The last change to `marbling.ts` has not been looked at.
- Take each book and look at boards, pastedowns and page edges as the cover opens.
- Title legibility at 1280 × 800 at the shelf: smallest across title needs capitals at least 9 CSS px tall. "LANTERN" is the smallest and looked borderline. If too small, raise `MIN_ACROSS` in `bookMesh.ts`.
- Temporary checks, then revert: one title in Arabic and one of 80 characters stay inside the label; covers `#ffffff` and `#000000` still show label, wear and gilt.
- `__debug.books.forEach(b => b.redrawTitles())` five times: `renderer.info.memory.textures` unchanged.
- `lookdev.measure()`: calls and triangles in budget, book textures add at most 10 MB.
- Then `task-done` for task 6 with base `574fded`.

## How to run and verify

```bash
npm run dev
```

```bash
npm test
```

```bash
npx tsc --noEmit
```

- Dev server: `http://localhost:5173`. In the Claude app use `preview_start {name: "dev"}`.
- `window.__debug` (dev only) exposes `director`, `terminal`, `books`, `reader`, `shelfFlow`, `renderer`, `gsap`, `lookdev`.
- Get to the shelf: `__debug.director.skip()`, wait, `__debug.terminal.run('projects')`, wait 4 s.
- Keys at the shelf: Left and Right focus a book, Enter takes it, Left and Right turn pages, Escape closes.
- `__debug.lookdev.view('books' | 'doorway' | 'monitor' | 'desk' | 'wall')`, `unview()`, `await measure()`, `luma()`, `textureList()`, `startupMs`.

Checks that must pass after every book or page change:

1. **Desktop:** take a book, turn two pages forward and one back, close. No console errors.
2. **Phone:** 375 × 812, reload, same run. Single-page mode, nothing clipped.
3. **Reduced motion:** `?reducedMotion=1`, same run. Fades only, book fully drawn.
4. `npm test` and `npx tsc --noEmit` pass.

Budget, from the plan: at the shelf at most 53 draw calls, under 25,000 triangles, 123 MB of scene textures; with a book open at most 58 calls and 137 MB; model files at most 1.81 MB; start-up generation under 250 ms. The texture total is judged from task 10 on. Last measured after task 5: shelf 44 calls and 11,882 triangles, reading 51 calls and 15,024 triangles.

## Skills

The user had two skills installed in `.claude/skills/` and wants them used for all remaining tasks:

- **caveman:** terse replies. Chat only. Code, comments, commits, docs and questions to the user stay in plain prose.
- **ponytail:** the smallest change that fully solves the task. End replies with what was skipped or not checked.

Invoke both with the Skill tool at the start of the next session. The plan is run with the superpowers `executing-plans` skill: per task, `task-start PLAN N`, do the steps test-first, commit, `task-done PLAN N BASE -- npm test`.

## Rulings made so far

1. No separate worktree. The dev server config and the git-ignored `assets-src/shelf/` (needed by task 10) live in this checkout.
2. Baselines were taken at 1280 × 800 with `resize_window`, because the pane's size keeps changing. Set the size in the same batch as each luminance reading.
3. The lookdev `wall` view was moved to position 0.9, 1.5, −0.3 looking at −0.3, 1.45, −2.0. The corner first planned is almost black.
4. A title running along the spine may shrink to 0.024 × spine height before it is cut, not 0.033. At 0.033 a 25-character title was cut.
5. Open page stacks fan by 0.7 × their depth, not the spec's fixed 4.5 mm. The reading camera is close, so a smaller fan hides behind the top sheet. The lowest leaves overhang the back board, which only a side-on camera could see.
6. The frame's share of the reading light is 0.8, not 0.35. At 0.35 boards and page edges were black beside the lit pages.
7. The room reflection (`environment.ts`, task 11 step 1) was pulled forward into task 6, because gilt as metal cannot be judged without it. Task 11 still owes the mood check, plastic grain, context-loss check and low-tier check.
8. Spine bulge is 4 mm, not 6. The bulb lights the shelf from the side, and at 6 mm the far half of every title fell into shadow.
9. Gilt is metalness 0.55 at roughness 0.38 in colour `#dcb65e`, not full metal. Full metal was too dull in the dim room to read.
10. `spineArt` takes no `project` argument. It needs only the style and layout.

## Gotchas

- **The Browser pane must be visible.** Hidden, the page runs at about 2 frames a second and camera moves appear stuck in state `moving`. `__debug.gsap.ticker.lagSmoothing(0)` makes animations finish in real time anyway. Do not trust frame timings from a hidden pane.
- **Viewport emulation is cleared** whenever the pane's width changes. Re-apply it before a measurement.
- **Line endings are mixed.** Some source files are CRLF. A scripted text replace that matches `\n` silently fails on them. Use the Edit tool, or normalise first.
- **Flaky test:** `tests/director.test.ts` "flies to the shelf and ignores another goTo while moving" failed once and passed on three reruns. It predates this branch.
- **Font size:** the woff2 is 57 KB, not the 30 KB estimated in the spec.
- **`@fontsource/im-fell-english-sc`** was installed with `--no-save` only to copy the file. It is not a dependency and need not stay in `node_modules`.
- **Draw calls differ by view.** The doorway view is 74 calls today against the shelf's 53. Judge each view against its own row in the plan's Baseline table.
- **`BookMesh` interface** is unchanged apart from two additions: `style` and `setReadingMix(m)`. `createBookMesh(project, index, q)` now takes the index and quality.
- **`PageArt.open`** will need the book's style in task 7 for marbled endpapers: `bookReader.open` should pass `target.style`.
- **Commit trailer** for this branch: `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
