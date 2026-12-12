# web: the landscape site

Next.js (App Router), statically exported to `out/` and served at `/new/`. How it is
built, served, tested and moved to `/` is in the main README, under
"New site (web/)". The spec is `docs/superpowers/specs/2026-12-12-landscape-site.md`.

```
npm ci
npm run dev          # http://localhost:3000/new/
npm test             # unit tests (Vitest), via scripts/test.mjs
npx playwright test  # builds, serves out/ like Netlify, drives Chrome
```

Where things are:

- `app/`: the front page (newest day) and one static page per day, with link previews (`lib/meta.ts`).
- `lib/model.ts`: a digest becomes the day's model (slots, ranks, the finding).
- `lib/scene/`: the 3D landscape (`scene.ts`, three.js), its layout and camera maths (`layout.ts`), colours (`palette.ts`).
- `lib/skyline.ts`, `components/Skyline.tsx`: the flat landscape, for browsers without WebGL and the sticky strip.
- `components/DayApp.tsx`: the page's state, day changes in place, keys, the briefing.
- `e2e/`: Playwright specs; `serve.mjs` serves the build as Netlify does.
