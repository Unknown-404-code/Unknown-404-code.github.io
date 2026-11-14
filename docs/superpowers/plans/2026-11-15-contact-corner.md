# Contact Corner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `contact` flies the camera to a phone, index card, pen and mug on the desk; the card's lines are links, editable from dev mode.

**Architecture:** Contact entries live in `src/config/contact.json`. A pure layout module places the card's rows and hit-tests them; `src/contact/contactCorner.ts` loads the three props, draws the card on a canvas, registers the `contact` camera station and handles hover, click and Escape, in the shape of `src/wall/certWall.ts`. Dev mode gains a third kind, `contact`, on the existing save path.

**Tech Stack:** three.js 0.187 (GLTFLoader + meshopt decoder), gsap, vitest, gltf-transform CLI.

**Spec:** `docs/superpowers/specs/2026-11-15-contact-corner-design.md`

## Global Constraints

- `url` in a contact entry may only be `https://`, `http://`, `mailto:` or `tel:`.
- Uploads stay limited to kinds `cert` and `project`.
- No dev mode word may reach the published build (`tests/devModeBuild.test.ts`).
- Models are CC BY 4.0: each gets an entry in `site.credits`.
- No new npm dependency.

## Review Focus

- A prop model fails to load: the card and the station must still work.
- A `javascript:` or `data:` link sent to `/__dev/save`: refused.
- A long value (a 45 character LinkedIn path): shrinks to fit the card, never clipped.
- Portrait phone: the card fills the view width enough to read.
- `/__dev/upload?kind=contact`: refused with 400, no file written.

---

### Task 1: Contact content

**Files:** Create `src/config/contact.json`, `src/config/contact.ts`. Modify `src/config/site.ts`, `src/classic.ts`, `src/ui/a11yMirror.ts`, `src/main.ts` (mirror call), `tests/terminal.test.ts` (fixture).

**Interfaces — Produces:** `interface ContactEntry { id: string; label: string; value: string; url: string }`, `export const contacts: ContactEntry[]`.

- [ ] `contact.json`: email (`mailto:`), phone (`tel:+971509974470`), github, linkedin.
- [ ] Remove `contactLinks` from `SiteContent` and `site`. Menu entry `contact` gets `station: 'contact'`, `comingSoon: 'Reaching for the phone...'`.
- [ ] Classic page and the a11y mirror list `contacts` as anchors (`label: value`).
- [ ] Add three credits (phone by Skyice, pen by chemicalX, mug by symbol aughhhh).
- [ ] `npm test` and `npx tsc --noEmit` pass. Commit.

### Task 2: Models

**Files:** Create `scripts/build-props.sh`, `assets-src/{phone,pen,mug}/license.txt`, `public/models/{phone,pen,mug}.glb`. Modify `.gitignore`.

- [ ] Copy sources into `assets-src/`; ignore everything there but `license.txt` for the three props.
- [ ] `build-props.sh`: gltf-transform `optimize` per model, `--texture-compress webp --texture-size 1024 --compress meshopt`; phone also `--simplify-ratio 0.25 --simplify-error 0.0005`.
- [ ] Phone output under 2 MB. Commit.

### Task 3: Card layout (pure)

**Files:** Create `src/contact/cardLayout.ts`, `tests/cardLayout.test.ts`.

**Interfaces — Produces:**
`export const CARD = { width: 0.203, height: 0.127 }` (metres);
`cardRows(count: number): { top: number; bottom: number; baseline: number }[]` in card fractions 0..1 from the top, below a heading band;
`rowAt(v: number, count: number): number` (−1 when between or outside rows);
`fitText(width: (size: number) => number, max: number, start: number): number` largest size ≤ start whose measured width ≤ max.

- [ ] Tests: rows are in order, do not overlap, stay inside 0..1; `rowAt` of each row's middle returns its index; `rowAt(0.01, 4) === -1`; `fitText` halves a too-wide line and leaves a fitting one alone.
- [ ] Implement, run, commit.

### Task 4: The corner in the room

**Files:** Create `src/contact/contactCorner.ts`, `src/contact/cardArt.ts`. Modify `src/camera/director.ts` (state `'contact'` in `DirectorState`, `STANDING`, `update`, `reframe`), `src/main.ts`, `tests/director.test.ts` if it lists states.

**Interfaces — Produces:**
`createContactCorner(o: { contacts: ContactEntry[]; q: Quality; camera; canvas; manager: THREE.LoadingManager; room: Room; fly(duration: number): Promise<void>; active(): boolean; onView(open: boolean): void; onLeave(): void; open(url: string): void }): World & { enter(): void; back(): void; readonly open: boolean; reframe(): void; redraw(): void }`.

- [ ] `cardArt.ts`: draws the ruled card (cream stock, blue rules, red head rule, heading, label and value per row, underline on the hovered row) to a canvas.
- [ ] `contactCorner.ts`: card mesh on the desk now; props added when each GLB arrives (a failed load is logged and skipped). Glass material: `transmission = 0`, transparent. Raycast the card, `uv.y` → `rowAt`. Station `contact` from `computeTerminalPose` with a tilted normal; portrait frames the card alone.
- [ ] `main.ts`: build it, `goToContact()` from `onEffect`, back button and Escape, `reframe` on resize, redraw after fonts load.
- [ ] Browser check: positions, framing wide and portrait, hover, click, back. Commit.

### Task 5: Dev mode

**Files:** Modify `scripts/devModeRules.ts`, `scripts/devModePlugin.ts`, `src/dev/devApi.ts`, `src/dev/devMode.ts`, `src/dev/devForms.ts`, `src/main.ts`, tests `devModeRules`, `devModePlugin`, `devMode`, `devModeBuild` (LEAKS gains `add contact`).

**Interfaces — Produces:** `validateContact(input: unknown): Result<ContactEntry>`; `isContactUrl(s: string): boolean` in `src/dev/shared.ts`; `DevForms.contact(id?: string)`; `DevModeDeps.contactIds()`.

- [ ] Tests first: `validateContact` accepts the four schemes, refuses `javascript:alert(1)`, `data:`, unknown keys, empty label; plugin saves kind `contact` and refuses `upload?kind=contact`; `add contact` / `edit contact <id>` open the form only when logged in.
- [ ] Implement. `label` ≤ 40, `value` ≤ 80, `url` ≤ 500.
- [ ] `npm test`, `npm run build`. Commit.
