# web: the landscape site

Next.js, statically exported to `out/` and served at `/new/`. Full notes come with the finished site; see `docs/superpowers/specs/2026-12-12-landscape-site.md`.

```
npm ci
npm run dev     # http://localhost:3000/new/
npm test        # unit tests (Vitest)
npm run e2e     # builds, serves out/ like Netlify, drives Chrome (Playwright)
```
