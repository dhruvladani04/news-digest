# Landscape prototype

A single-page prototype of the 3D "news landscape" redesign: one block of
columns per sector, one column per headline slot. Height is how many outlets
ran the story, glow is its rank on the digest's score. It was the working
reference for look and behaviour while the design was agreed (v3, approved
2026-12-11).

The real site is `web/` (Next.js, served at `/new/`). It supersedes this
folder; keep this only as the reference the port is checked against. The
prototype shows two things the site leaves out until the pipeline carries the
data: arcs between sectors (the same story in two sectors) and the "carried on
from the day before" sparkline.

## Files

- `index.html`: markup and all CSS.
- `app.js`: behaviour; the three.js scene is the `scene3` block. It loads
  three r128 from a CDN, so it needs a network connection.
- `data.js`: 7 archived days (4 to 10 Dec 2026) baked into one file, with
  cross-sector links from the project's headline embedder and one topic
  (9 Dec Finance, the Fed decision) grouped by rule.
- `extract.py`: rebuilds `data.js`. From the repo root, with the project's
  virtualenv (it uses `scripts/similarity.py` for the links):

  ```
  python design/landscape-prototype/extract.py design/landscape-prototype/data.js
  ```

- `thumb.png`: thumbnail used when it was published as an artifact.

## Reference renders (`reference/`)

All on 9 Dec 2026, headless Chrome with SwiftShader.

| File | What it shows |
| --- | --- |
| `sunrise.png` | 1240×900, the opening mood |
| `night.png` | 1240×900, night theme (page started in night mode) |
| `flat.png` | 1240×900 with WebGL disabled: the flat SVG skyline |
| `briefing.png` | 1240×900, "Play the briefing" at story 1 of 5, reduced motion |
| `phone.png` | 390 px wide |

Known prototype faults, not to be copied: switching to night while the page
is running renders the columns white under SwiftShader (the sun's
`castShadow` is turned off mid-session, which forces every material to
recompile); the "Stop the briefing" button keeps the play icon.
