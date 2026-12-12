# Landscape Site Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the 3D news-landscape redesign as a statically exported Next.js app in `web/`, served at `/new/` on Netlify beside the current dashboard.

**Architecture:** Each day is a static page (`/new/<date>/`) whose server component reads `data/<date>.json` at build time and turns it into a serialisable `DayModel`; one client component (`DayApp`) owns all interaction. Changing day does not navigate: it fetches `/data/<date>.json`, builds the model with the same isomorphic code, morphs the scene and `pushState`s the day's real URL, so the WebGL scene survives. The three.js scene is a framework-free module behind a small API; pure maths (layout, morph plan, keyboard grid, briefing, funnel) lives in tested modules.

**Tech Stack:** Next.js 16.5 (App Router, `output: 'export'`), React 19, TypeScript, three.js r187 (ES modules), plain CSS ported from the prototype, `next/font/google`, Vitest, Playwright using the system Chrome.

**Spec:** `docs/superpowers/specs/2026-12-12-landscape-site.md`. Behaviour and look reference: `design/landscape-prototype/` (`index.html` CSS, `app.js` behaviour). When this plan says "port X", read the named function in `app.js` and keep its behaviour.

## Global Constraints

- Static export only: no server, no API routes reading requests, no Next `redirects`/`headers` config. Netlify serves it. Running cost zero.
- `basePath: '/new'`, `trailingSlash: true`, both read from one constant in `web/next.config.ts` so moving to `/` is a one-line change.
- Node 22 locally, in CI and on Netlify (`NODE_VERSION = "22"` in `netlify.toml`).
- The Python pipeline and `data/` contract are read-only in this plan.
- Every archive day must render, including digests without `also_links` or `topics`.
- Sector colours `ai_tech #3D7BFF`, `finance #00C48C`, `geopolitics #FF5A3C`, `frontier #A45CFF`, `entertainment #FF3D8B`; lid `#FFE7B0`; ink `#1A1438`.
- Height `0.42 + 1.15 * log2(max(1, outlets))`; glow `smoothstep(clamp((g - 0.4) / 0.5, 0, 1))`, `g = 1 - (rank - 1) / (n - 1)`.
- Copy: sentence case, no all-caps labels, actions named for what they do ("Read at IGN", "Choose outlet", "Play the briefing"); same copy as the prototype unless a task says otherwise.
- `prefers-reduced-motion` shows final states; visible keyboard focus everywhere; usable at 390 px wide.
- No cross-sector arcs and no "Day N of this story" (data does not exist yet).
- External requests at runtime: Umami only, and only when `NEXT_PUBLIC_UMAMI_WEBSITE_ID` is set at build.

## Review Focus

- A day whose sector has fewer than 10 stories, or none, renders that sector with its empty message and the scene leaves the block flat (Task 3 test `sector with no stories`, Task 6 e2e on a synthetic day).
- An archive day from before Dec 2026 (no `also_links`, no `topics`): rows open the article directly, no picker button (Task 4 e2e on `2026-08-06`).
- A headline with `<`, `&`, quotes, or a non-http URL: text shows literally, the link becomes inert (`href="#"`, no `target`) (Task 3 test `unsafe url`, Task 4 e2e).
- Fetching another day fails (offline, 404): the current day stays, a message says which day could not be loaded, the arrows still work (Task 9 e2e with a routed 404).
- The loudest story of the archive (28 outlets) and a day of all single-outlet stories both fit the camera without clipping (Task 7 test `fit keeps tallest column in frame`).

---

### Task 1: Keep the prototype as the reference

**Files:**
- Create: `design/landscape-prototype/extract.py` (copy of the scratch script that builds `data.js`; it lives outside the repo today)
- Create: `design/landscape-prototype/reference/{sunrise,night,flat,briefing,phone}.png`
- Create: `design/landscape-prototype/README.md`
- Add to git: `design/landscape-prototype/{index.html,app.js,data.js,thumb.png}`

**Interfaces:**
- Produces: reference screenshots Task 8 compares against; a reproducible prototype.

- [ ] **Step 1:** Copy `C:/Users/DhruvAtulLadani/AppData/Local/Temp/claude/s/695527110339/scratchpad/extract.py` to `design/landscape-prototype/extract.py`; change its usage line to `python design/landscape-prototype/extract.py design/landscape-prototype/data.js`.
- [ ] **Step 2:** Capture the five references with headless Chrome against the prototype served from a local static server: 1240×900 at 9 Dec for `sunrise` and (`T` pressed) `night`; `flat` with `--disable-3d-apis`; `briefing` after pressing `P` with `--force-prefers-reduced-motion`; `phone` at 390 px (iframe wrapper, headless cannot go below ~500). Swiftshader flags: `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`.
- [ ] **Step 3:** Write the README: what the prototype is, that `web/` supersedes it, how to rebuild `data.js`, what each reference shows.
- [ ] **Step 4:** Commit: `design: keep the landscape prototype and reference renders`.

### Task 2: Scaffold `web/` and deploy it at `/new/`

**Files:**
- Create: `web/` via `create-next-app@16.5.1` (TypeScript, App Router, ESLint, no Tailwind, no `src/`, alias `@/*`, npm)
- Create: `web/next.config.ts`, `web/lib/data.ts`, `web/lib/types.ts`, `web/app/layout.tsx`, `web/app/page.tsx`, `web/app/[date]/page.tsx`
- Create: `web/vitest.config.ts`, `web/lib/data.test.ts`
- Create: `web/playwright.config.ts`, `web/e2e/serve.mjs`, `web/e2e/smoke.spec.ts`
- Create: `web/scripts/sync-data.mjs`
- Modify: `netlify.toml` (Node 22, build step), `.github/workflows/test.yml` (job `web`), `.gitignore` (`web/out/`, `web/.next/`, `web/node_modules/`, `web/public/data/`, `web/test-results/`)

**Interfaces:**
- Produces:
  - `BASE_PATH = '/new'` exported from `web/next.config.ts`
  - `listDates(): string[]` newest first, from `data/index.json`; `loadDigest(date: string): Digest` (raw JSON) in `web/lib/data.ts`; data dir = `process.env.DATA_DIR ?? path.join(process.cwd(), '..', 'data')`
  - `Digest`, `RawStory`, `RawSector` types in `web/lib/types.ts` mirroring README → Data contract (optional: `also_links`, `topics`, `topic`)
  - `DATA_URL = process.env.NEXT_PUBLIC_DATA_URL ?? '/data'` in `web/lib/data-url.ts` (client-safe)
  - `web/e2e/serve.mjs <port>`: serves `web/out` at `/new/*` and repo `data/` at `/data/*`, 404 otherwise — the same paths Netlify serves

- [ ] **Step 1: Write the failing test** `web/lib/data.test.ts`:
  - `listDates()` returns `"2026-12-11"` first and includes `"2026-08-06"`, and is sorted descending.
  - `loadDigest("2026-12-09").sectors.map(s => s.id)` equals `["ai_tech","finance","geopolitics","frontier","entertainment"]`.
  - `loadDigest("1999-01-01")` throws an error whose message contains `1999-01-01`.
- [ ] **Step 2:** `cd web && npx vitest run lib/data.test.ts` → FAIL (module missing).
- [ ] **Step 3:** Implement `lib/data.ts`, `lib/types.ts`; `next.config.ts` with `output: 'export'`, `basePath: BASE_PATH`, `trailingSlash: true`, `images.unoptimized: true`.
- [ ] **Step 4:** Vitest → PASS.
- [ ] **Step 5:** Placeholder pages: `app/[date]/page.tsx` with `generateStaticParams = listDates().map(date => ({ date }))`, `export const dynamicParams = false`, rendering `<h1>` = `prettyDay(date)` (put `prettyDay` in `web/lib/format.ts`: `"Wednesday 9 December"`) and each sector's top titles; `app/page.tsx` renders the same for `listDates()[0]`. Layout loads Schibsted Grotesk (400, 600, 700, 800) and Literata (400, 500) with `next/font/google` as CSS variables `--font-ui`, `--font-read`.
- [ ] **Step 6: e2e smoke** `web/e2e/smoke.spec.ts`: `/new/` shows the latest day's `<h1>`; `/new/2026-12-09/` shows "Wednesday 9 December" and "Trump aide Natalie Harp emailed Fed officials to demand rate cut" (first Finance story); no `console.error` on either. Playwright config: `use.channel: 'chrome'`, `webServer.command: 'npm run build && node e2e/serve.mjs 4321'`, `baseURL: 'http://localhost:4321'`.
- [ ] **Step 7:** `npx playwright test` → PASS.
- [ ] **Step 8:** `scripts/sync-data.mjs` copies `../data/*.json` into `public/data/`; `package.json` scripts: `"predev": "node scripts/sync-data.mjs"`, `"dev": "NEXT_PUBLIC_DATA_URL=/new/data next dev"` (use `cross-env` if needed on Windows), `"test": "vitest run"`, `"e2e": "playwright test"`.
- [ ] **Step 9:** `netlify.toml`: `NODE_VERSION = "22"`; append to the build command `(cd web && npm ci --no-audit --no-fund && NEXT_PUBLIC_UMAMI_WEBSITE_ID="$([ "$CONTEXT" = production ] && echo "$UMAMI_WEBSITE_ID")" npm run build && rm -rf ../public/new && cp -r out ../public/new) || echo 'new site skipped'`. `test.yml`: job `web` (setup-node 22 with npm cache on `web/package-lock.json`, `npm ci`, `npm test`, `npx playwright test`), triggered also on `web/**`.
- [ ] **Step 10:** Commit: `web: scaffold the Next.js site, statically exported at /new/`.

### Task 3: Day model

**Files:**
- Create: `web/lib/model.ts`, `web/lib/encoding.ts`, `web/lib/model.test.ts`; extend `web/lib/types.ts`, `web/lib/format.ts`

**Interfaces:**
- Consumes: `Digest` (Task 2).
- Produces (in `types.ts`):
  - `SectorId = 'ai_tech' | 'finance' | 'geopolitics' | 'frontier' | 'entertainment'`
  - `Outlet = { source: string; url: string; title: string }`
  - `Story = { id: string; title: string; url: string; source: string; sector: SectorId; outlets: number /* = raw corroboration */; score: number; published: string | null; summary: string; links: Outlet[]; topic: string | null; rank: number; g: number }` — `id` = `` `${sector}-${indexInTop}` ``; `url` already made safe
  - `Slot = { kind: 'story'; id: string; sector: SectorId; story: Story } | { kind: 'topic'; id: string; sector: SectorId; label: string; stories: Story[] }` — slot `id` = id of its first story
  - `SectorModel = { id: SectorId; name: string; blurb: string; count: number; slots: Slot[]; more: Story[] }`
  - `DayMeta = { feedsOk: number; feedsTotal: number; fetched: number; commerce: number; unique: number; published: number; shown: number; failedFeeds: string[] }`
  - `DayMeta` comes from raw `meta`: `feeds_ok`, `feeds_total`, `items_fetched`, `commerce_filtered` (absent in old digests → 0), `items_published`, `failed_feeds[].feed`; `unique` = sum of sector `count`; `shown` = stories in slots
  - `DayModel = { date: string; generatedAt: string; sectors: SectorModel[]; loudest: Story | null; meta: DayMeta }`
- Produces (functions): `buildModel(d: Digest): DayModel`; `finding(m: DayModel): string`; `allStories(m: DayModel): Story[]` (slot order); `heightOf(outlets: number): number`, `glowOf(g: number): number`, `SECTOR_COLOR: Record<SectorId, string>`, `SECTOR_SHORT`, `SECTOR_TINY` (copy from prototype lines 6-8) in `encoding.ts`; `safeUrl(u: string): string` (`'#'` unless http(s)).

- [ ] **Step 1: Write the failing tests** `model.test.ts` (real archive via `loadDigest`):
  - `2026-12-09`: every sector has 10 slots, all `kind: 'story'`; `loudest.outlets === 15` and `loudest.sector === 'entertainment'`; ranks are 1..50 with no gaps; the top-score story has `g === 1`.
  - topics: a synthetic digest (9 Dec finance with `topic: 'finance-1'` on its 2nd-8th stories and `topics: [{id:'finance-1', label:'Fed', size:7}]`) gives finance 4 slots, the 2nd being `{kind:'topic', label:'Fed'}` with 7 stories.
  - `links`: a story with `also_links` lists its own outlet first then each other outlet once (dedupe by url); `2026-08-06` stories have `links.length === 1`.
  - `sector with no stories`: synthetic digest with `frontier.top = []` → `slots.length === 0` and `buildModel` does not throw.
  - `unsafe url`: `url: 'javascript:alert(1)'` → `story.url === '#'`; title `'<b>&</b>'` kept verbatim (React escapes).
  - `meta` for 2026-12-09: `{ feedsOk: 65, feedsTotal: 71, fetched: 1077, commerce: 11, unique: 855, published: 175, shown: 50 }`, `failedFeeds` contains `"IGN"`.
  - `2026-12-08`: `loudest.outlets === 28` (the archive maximum).
  - `finding()` for 2026-12-09 starts `"The loudest story reached 15 outlets, in Entertainment."` and contains `"Every Frontier story came from a single outlet."` (port `renderHead` from `app.js`, minus the cross-sector and carried-on clauses).
- [ ] **Step 2:** `npx vitest run lib/model.test.ts` → FAIL.
- [ ] **Step 3:** Implement. Rank over all stories in slots by score descending; `g` per spec.
- [ ] **Step 4:** Vitest → PASS.
- [ ] **Step 5:** Commit: `web: build a day model from a digest`.

### Task 4: The page: masthead, list, rail, legend, footer

**Files:**
- Create: `web/app/globals.css` (port the prototype's `<style>`; drop rules for arcs, threads, sparkline), `web/components/DayApp.tsx` (client root), `Masthead.tsx`, `StoryList.tsx`, `StoryRow.tsx`, `TopicRow.tsx`, `Rail.tsx`, `Legend.tsx`, `Footer.tsx`
- Modify: `web/app/page.tsx`, `web/app/[date]/page.tsx` (render `<DayApp initial={buildModel(loadDigest(date))} dates={listDates()} />`)
- Test: `web/e2e/page.spec.ts`

**Interfaces:**
- Consumes: `DayModel`, `finding`, `allStories` (Task 3).
- Produces: `DayApp` props `{ initial: DayModel; dates: string[] }`; row DOM contract used by later e2e tests: each story row `[data-story-id]`, headline link `a.hl`, meter button `button.meter` (only when `links.length > 1`), topic row `[data-slot-id]` with toggle `button.topic-toggle`.

- [ ] **Step 1: Write the failing e2e** `page.spec.ts` on `/new/2026-12-09/`: 5 sections in order with the sector names; 50 `[data-story-id]` rows; first AI headline `a.hl` has `target="_blank"` and the story's URL; `h1` text "Wednesday 9 December"; the finding sentence visible; the rail lists 5 sectors with links to section ids; footer mentions "65 of 71 feeds". On `/new/2026-08-06/`: no `button.meter`. On a page whose headline contains `&`: the text shows `&`.
- [ ] **Step 2:** `npx playwright test e2e/page.spec.ts` → FAIL.
- [ ] **Step 3:** Implement the components as server-rendered markup inside the client root (no interaction yet beyond the topic toggle, which uses `aria-expanded`). Port markup and classes from the prototype's `row`, `topicRow`, `renderList`, `renderRail`, `renderHead`.
- [ ] **Step 4:** e2e → PASS. Screenshot `/new/2026-12-09/` at 1240 px and 390 px; compare by eye with `reference/sunrise.png` and `reference/phone.png` (list and masthead only; the scene comes in Task 8).
- [ ] **Step 5:** Commit: `web: render the day: masthead, story list, rail, legend`.

### Task 5: Outlet picker, share sheet, theme, analytics

**Files:**
- Create: `web/components/OutletPicker.tsx`, `ShareSheet.tsx`, `ThemeButton.tsx`, `Analytics.tsx`, `web/lib/track.ts`, `web/lib/state.ts`, `web/lib/state.test.ts`
- Modify: `DayApp.tsx`, `app/layout.tsx` (inline script setting `data-theme` from `localStorage['landscape-theme']` before paint)
- Test: `web/e2e/dialogs.spec.ts`

**Interfaces:**
- Produces:
  - `type Theme = 'sunrise' | 'night'`
  - `pinned` and `hovered` are slot ids everywhere (a topic is selected as a whole; hovering a row selects that row's slot)
  - `type State = { model: DayModel; dates: string[]; pinned: string | null; hovered: string | null; theme: Theme; brief: BriefState | null; loading: string | null; error: string | null }`; `type BriefState = { stops: string[]; i: number; paused: boolean }`
  - `reducer(s: State, a: Action): State` with `Action = {type:'select', id: string|null, via: string} | {type:'hover', id: string|null} | {type:'theme'} | {type:'day', model: DayModel} | {type:'loading', date: string} | {type:'error', message: string} | {type:'brief', op: 'start'|'next'|'pause'|'resume'|'stop', stops?: string[]}`
  - `track(name: string, props?: Record<string, string|number|boolean>): void` (Umami when loaded; logs when `localStorage.digestTrackDebug === '1'`); event names as in the current dashboard README → Analytics plus `landscape_select`, `briefing_start`, `briefing_complete`, `briefing_stop`.
- [ ] **Step 1: Write failing unit tests** `state.test.ts`: `select` sets `pinned` and clears `hovered`; `select` with `null` clears; `theme` toggles sunrise↔night; `day` replaces model and clears `pinned`, `brief`, `error`; `brief start` with 5 stops → `i: 0`, `next` → 1, `next` on the last → `brief: null`; `pause` sets `paused`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement `state.ts`. **Step 4:** Run → PASS.
- [ ] **Step 5: Write failing e2e** `dialogs.spec.ts` on 9 Dec: clicking a `button.meter` opens a dialog listing each outlet with a link; Esc closes it; Share opens a sheet with `img[src$="/share/2026-12-09.png"]` and a link ending `/new/2026-12-09/`; the theme button switches `html[data-theme]` to `night` and it survives a reload; with `digestTrackDebug` set, clicking a headline logs `story_open`.
- [ ] **Step 6:** Implement (port `openPicker`, the share sheet from `public/app.js`, `toggleTheme`). **Step 7:** e2e → PASS.
- [ ] **Step 8:** Commit: `web: outlet picker, share sheet, theme and analytics`.

### Task 6: Flat skyline, sticky strip, selection and probe

**Files:**
- Create: `web/lib/skyline.ts`, `web/lib/skyline.test.ts`, `web/components/FlatSkyline.tsx`, `Strip.tsx`, `Probe.tsx`, `Figure.tsx`
- Test: `web/e2e/flat.spec.ts`

**Interfaces:**
- Consumes: `State`, `reducer` (Task 5).
- Produces:
  - `skylineBars(m: DayModel, W: number, H: number, labels: boolean): Bar[]` with `Bar = { slotId: string; storyId: string; x: number; y: number; w: number; h: number; color: string; lit: number }`; `hitSlot(m: DayModel, W: number, x: number): string | null` — port `skyGeom`, `skyline`, `hitSky`
  - `Figure` props `{ state: State; dispatch: Dispatch<Action> }`: renders the scene host (Task 8) or `FlatSkyline` when `createScene` returns null
  - `Probe` shows the pinned/hovered story or, with nothing selected, the loudest (port `probe()` minus `threadLine`/`spark`)
- [ ] **Step 1: Failing unit tests**: 9 Dec at 1000×300 → 50 bars; bars of a sector lie inside its block; the tallest bar is the loudest story; a topic slot's stories share the slot's width; `hitSlot` at a block gap returns `null`; a sector with no stories yields no bars and no error.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Failing e2e** `flat.spec.ts`, Chrome launched with `--disable-3d-apis`: the figure shows an `svg` with 50 bars and the note that 3D is unavailable; clicking a bar selects it (probe headline changes, its row gets `.on`); hovering a row lights its bar; scrolling past the figure shows the sticky strip; on a synthetic day with an empty Frontier, the Frontier block is empty and the page has no errors (serve a fixture file at `/data/` via `page.route`, and for the static page use a fixture date added to `DATA_DIR` in a test-only data dir `web/e2e/fixtures/data/`).
- [ ] **Step 6:** Implement. **Step 7:** e2e → PASS.
- [ ] **Step 8:** Commit: `web: flat skyline fallback, sticky strip, selection and probe`.

### Task 7: Scene layout and morph plan (pure)

**Files:**
- Create: `web/lib/scene/layout.ts`, `web/lib/scene/layout.test.ts`

**Interfaces:**
- Produces:
  - constants `STEP = 3.7`, `LANE = 0.62`, `ROWZ = 1.2` (prototype line 371)
  - `type Column = { key: string; slotId: string; storyId: string; sector: SectorId; x: number; z: number; w: number; d: number; h: number; g: number }` — `key` = slot id, or `` `${slotId}:${k}` `` for a topic's k-th story
  - `layoutDay(m: DayModel): Column[]` — port the column placement of `scene3` (two lanes per sector block, rows front to back, topic minis inside one slot)
  - `type Move = { key: string; kind: 'glide' | 'sink' | 'rise'; from: number; to: number; delay: number; dur: number }`
  - `planMorph(prev: Column[] | null, next: Column[]): Move[]` — no `prev`: all rise, tallest first, 22 ms stagger, 650 ms; key in both: glide (delay 120, 800 ms); only in prev: sink (0, 450 ms); only in next: rise (380, 650 ms)
  - `fitRadius(cols: Column[], aspect: number, fovDeg: number, el: number, az: number): number` — port `fitR()` (binary search on projected corners)
- [ ] **Step 1: Failing tests**: 9 Dec layout has 50 columns, 10 per sector, x within each block's band; topic slot of 7 gives 7 columns sharing one slot footprint; `planMorph(null, cols)` puts the loudest first; `planMorph(a, b)` on 9→10 Dec gives glide for every slot id present in both, sink/rise for the rest; `fit keeps tallest column in frame`: a synthetic 28-outlet column and an all-1-outlet day both project inside [-1, 1] at the returned radius.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit: `web: scene layout, morph plan and camera fit`.

### Task 8: The 3D scene

**Files:**
- Create: `web/lib/scene/scene.ts`, `web/lib/scene/palette.ts`
- Modify: `web/components/Figure.tsx` (mount via `useEffect`, `next/dynamic` not needed: the module is only imported inside the effect)
- Test: `web/e2e/scene.spec.ts`

**Interfaces:**
- Consumes: `layoutDay`, `planMorph`, `fitRadius` (Task 7); `glowOf`, `SECTOR_COLOR` (Task 3).
- Produces: `createScene(host: HTMLElement, opts: { reducedMotion: boolean; onPick(slotId: string | null): void; onHover(slotId: string | null): void }): SceneApi | null` with `SceneApi = { selected(): string | null; show(m: DayModel): void; setTheme(t: Theme): void; select(slotId: string | null): void; focus(slotId: string): void; home(): void; labels(): { slotId: string; x: number; y: number }[]; dispose(): void }`. Returns `null` when WebGL is unavailable.

- [ ] **Step 1:** Port the `scene3` block (prototype `app.js` ~341-690) to `scene.ts` with `import * as THREE from 'three'`, minus arcs and bead. r128 → r187 changes to make: lighting is physically based (start from the prototype's intensities × π for hemisphere and directional lights, then tune); colours are sRGB-managed (keep hex colours, `renderer.outputColorSpace` default); if `PCFSoftShadowMap` warns as deprecated, use `PCFShadowMap` with `shadow.radius`. Palettes for sunrise/night go in `palette.ts` (prototype `PAL`).
- [ ] **Step 2: Failing e2e** `scene.spec.ts` (swiftshader flags, `reducedMotion: 'reduce'`): a `canvas` is present in the figure; clicking the canvas at the projected position of the loudest column (via `window.__landscape.labels()`, exposed only when `NEXT_PUBLIC_E2E=1`) selects it; hovering a story row selects its slot in the scene (the probe follows and `window.__landscape.selected()` returns that slot id); pressing T repaints without console errors; screenshots `sunrise` and `night` written to `test-results/`.
- [ ] **Step 3:** Run → FAIL. **Step 4:** Implement until PASS.
- [ ] **Step 5:** Compare the two screenshots with `design/landscape-prototype/reference/{sunrise,night}.png` by eye; tune `palette.ts` and light intensities until column colours, lid glow and shadow depth match. Record the final intensities in a comment in `palette.ts`.
- [ ] **Step 6:** Commit: `web: the 3D landscape (three r187)`.

### Task 9: Change day without a reload

**Files:**
- Create: `web/lib/fetch-day.ts`, `web/lib/fetch-day.test.ts`
- Modify: `DayApp.tsx`, `Masthead.tsx` (prev/next buttons)
- Test: `web/e2e/days.spec.ts`

**Interfaces:**
- Produces: `fetchModel(date: string, f?: typeof fetch): Promise<DayModel>` (`${DATA_URL}/${date}.json` → `buildModel`; rejects with an `Error` naming the date on non-OK); `neighbour(dates: string[], date: string, step: -1 | 1): string | null` (dates are newest first; `+1` = older).
- [ ] **Step 1: Failing unit tests**: `fetchModel` with a stub fetch returning 9 Dec JSON yields a model dated 2026-12-09; a 404 stub rejects with a message containing the date; `neighbour` at the newest date with `-1` is `null`, with `+1` the next older.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Failing e2e** `days.spec.ts`: on `/new/2026-12-10/`, clicking the "9 Dec" button changes the URL to `/new/2026-12-09/` without a document reload (a `window` marker set before the click survives), the `h1` and rows update, Back returns to 10 Dec; ← and → keys do the same, throttled to one change per 700 ms; with `/data/2026-12-08.json` routed to 404, going older shows "Couldn't load 8 December" and stays on 9 Dec.
- [ ] **Step 6:** Implement (`pushState`, `popstate`, `track('day_change', { via })`). **Step 7:** e2e → PASS.
- [ ] **Step 8:** Commit: `web: change day in place, with real URLs`.

### Task 10: Keyboard

**Files:**
- Create: `web/lib/nav.ts`, `web/lib/nav.test.ts`
- Modify: `Figure.tsx`, `DayApp.tsx`
- Test: `web/e2e/keys.spec.ts`

**Interfaces:**
- Produces: `moveSelection(m: DayModel, from: string | null, key: 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End'): string | null` — grid `gx = sectorIndex * 2 + lane`, `gy = row`, as the prototype's `navItems`; `from = null` returns the loudest slot.
- [ ] **Step 1: Failing unit tests**: on 9 Dec, ArrowRight from a geopolitics lane-1 slot lands on the frontier lane-0 slot in the same row; ArrowDown from row 0 moves to row 1 in the same lane; `from = null` returns the 15-outlet Entertainment slot; Home → first AI slot; End → last Entertainment slot; ArrowLeft at the first column stays.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Failing e2e** `keys.spec.ts`: Tab reaches the figure and selects the loudest; arrows move the selection and the probe follows; Enter focuses the probe's "Read" link; Esc clears; T toggles theme; J/K move to next/previous story row with focus; keys are ignored while a dialog is open or focus is in an input.
- [ ] **Step 6:** Implement. **Step 7:** e2e → PASS.
- [ ] **Step 8:** Commit: `web: keyboard navigation`.

### Task 11: Play the briefing

**Files:**
- Create: `web/lib/brief.ts`, `web/lib/brief.test.ts`, `web/components/BriefControls.tsx`
- Modify: `DayApp.tsx`, `Probe.tsx`
- Test: `web/e2e/brief.spec.ts`

**Interfaces:**
- Produces: `briefStops(m: DayModel): string[]` — 5 slot ids by outlets desc, then score desc; a topic counts as its best story; `STOP_MS = 8000`.
- [ ] **Step 1: Failing unit tests**: 9 Dec stops start with the 15-outlet Entertainment slot; 5 distinct slot ids; a day with 3 stories gives 3 stops.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Failing e2e** `brief.spec.ts` with `page.clock`: "Play the briefing" (or P) shows "Story 1 of 5" and the first stop in the probe; advancing 8 s shows 2 of 5; Pause stops the clock-driven advance; Next skips; Stop or Esc ends it and returns the camera home; finishing all 5 logs `briefing_complete`.
- [ ] **Step 6:** Implement (port `startBrief`…`endBrief`; the scene's `focus()` per stop). **Step 7:** e2e → PASS.
- [ ] **Step 8:** Commit: `web: play the briefing`.

### Task 12: How it works

**Files:**
- Create: `web/lib/how.ts`, `web/lib/how.test.ts`, `web/components/HowItWorks.tsx`
- Test: `web/e2e/how.spec.ts`

**Interfaces:**
- Produces: `funnel(m: DayModel): { label: string; value: number }[]` in order: articles fetched, after deal pages removed, unique stories after dedupe, published, shown.
- [ ] **Step 1: Failing unit test**: 9 Dec funnel values `[1077, 1066, 855, 175, 50]` with the labels above.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Failing e2e** `how.spec.ts`: the "How it works" link scrolls to the section; it shows the 5 funnel numbers formatted `1,077`; it states the north-star metric "readers who come back 4 or more days a week" (port `renderHow()`, dropping its threads/arcs paragraphs).
- [ ] **Step 6:** Implement. **Step 7:** e2e → PASS.
- [ ] **Step 8:** Commit: `web: how it works, with the day's numbers`.

### Task 13: Link previews, docs, release check

**Files:**
- Modify: `web/app/[date]/page.tsx`, `web/app/page.tsx` (`generateMetadata`), `README.md` (new section "New site (web/)"), `web/README.md`
- Test: `web/e2e/meta.spec.ts`

**Interfaces:**
- Consumes: `share/build.mjs` output at `/share/<date>.png`; `SITE_URL = process.env.URL ?? ''` (Netlify sets `URL` at build).
- [ ] **Step 1: Failing e2e** `meta.spec.ts`: `/new/2026-12-09/` has `og:image` ending `/share/2026-12-09.png`, `twitter:card = summary_large_image`, `og:title` "Daily Digest for Wednesday 9 December 2026", and a description starting with the finding.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** README: how the site is built and served, how to run it (`cd web && npm run dev`, tests, e2e), how to move it from `/new/` to `/` (change `BASE_PATH` to `''`, publish `web/out` as the site root, keep `public/data` and `public/share` copies, retire `public/d/`).
- [ ] **Step 6:** Full check: `npm test`, `npx playwright test`, the repo's `pytest` and `share` tests; a production-style build into a scratch folder with the Netlify command; screenshots at 1240 and 390 px in both themes.
- [ ] **Step 7:** Commit: `web: link previews and docs`.
