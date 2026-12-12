# Landscape site: the 3D redesign as a Next.js app

Decisions made with the project owner between 2026-12-10 and 2026-12-12. The
working reference for look and behaviour is the prototype in
`design/landscape-prototype/` (published as a private artifact, v3).

## What it is

The daily digest rebuilt around a 3D "news landscape": one block of columns per
sector, one column per headline slot. It replaces the current dashboard in
`public/` once the owner is happy; until then both are live.

Audience: the owner and a few people now, a public portfolio piece later
("showing PM skills"). Every visual choice should be defensible as a product
decision, not decoration.

## Hard requirements

- Next.js, statically exported, hosted on Netlify. Total running cost stays zero.
- Lives in `web/`. Served at `/new/` beside the current dashboard until the
  owner switches it to `/`; switching must be a config change, not a rewrite.
- Reads the existing data contract (`data/YYYY-MM-DD.json`, `data/index.json`,
  README → Data contract) and changes nothing in the Python pipeline.
- Works for every day in the archive, including digests from before Dec 2026
  that have no `also_links` and no `topics`.

## The landscape

- Height = how many outlets carried the story, log scale
  (`0.42 + 1.15 * log2(outlets)`). Glow = rank on the digest's score
  (white-gold lid and halo, smoothstep of rank between 0.4 and 0.9). Two
  channels, explained by a legend.
- A topic (pipeline `topics`, see README → Topics) is one slot drawn as a
  cluster of small columns.
- Colour: vivid sector colours AI #3D7BFF, Finance #00C48C, Geopolitics
  #FF5A3C, Frontier #A45CFF, Entertainment #FF3D8B; lids #FFE7B0. Opening mood
  "sunrise": full-bleed violet sky band (#1B1352 → #4E1A78) with a pink-orange
  horizon glow and drifting light motes. "Night" is the same scene in neon on
  #05041A → #17104C. The story list below stays calm on white (ink #1A1438).
  Fonts: Schibsted Grotesk (UI, headings), Literata (summaries).
- Motion: columns rise on first load, tallest first; changing day morphs
  (continuing slots glide, ended ones sink, new ones rise). The owner approved
  this pacing as it is in the prototype. Heavy motion stays in the hero; the
  list is calm. Reduced motion shows final states.
- No WebGL: a flat SVG skyline with the same encoding replaces the scene.

## Interaction

- Clicking a headline opens the article. The outlet meter opens the outlet
  picker (every outlet's own article, from `also_links`).
- Tapping or hovering a row highlights its column and turns the camera to it;
  tapping a column selects its story. A probe panel describes the selection.
- Keyboard: Tab into the landscape, arrows move between columns, Home/End,
  Enter goes to the story's link, Esc clears. ← → change day, T theme,
  P briefing, J/K move through stories.
- "Play the briefing": the 5 biggest stories (by outlets, then score), 8 s
  each, camera flying to each; pause, next, stop.
- Day navigation without a reload; every day also has its own static page
  (shareable, with its own link-preview image from `share/build.mjs`).
- Share sheet (picture, copy link, download, system share) and Umami
  analytics as on the current dashboard (README → Sharing, Analytics).
- "How it works" section with the day's real numbers (feeds, articles,
  after dedupe, shown), the ranking trade-offs, and the success metric:
  readers returning 4+ days a week.

## Later (not in this build)

- Cross-sector arcs and "Day N of this story" need pipeline fields that do
  not exist yet (same story in two sectors; story threads across days).
  The site must not show either until the data carries them.
- Images.
