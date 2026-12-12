import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { shareSvg, summarize, wrap, clean, textWidth, longDate } from "./skyline.mjs";
import { previewPage, finishIndex, renderPng } from "./build.mjs";

const story = (title, outlets, score, extra = {}) => ({
  title, url: "https://example.com/" + encodeURIComponent(title), source: "Example",
  corroboration: outlets, score, ...extra,
});

const digest = (over = {}) => ({
  date: "2026-12-09",
  meta: { items_published: 175, items_fetched: 1077 },
  sectors: [
    { id: "ai_tech", name: "AI & Tech", top: [story("Chip export rules tighten", 3, 20)] },
    { id: "finance", name: "Finance", top: [story("Markets wait for the Fed", 5, 18)] },
    { id: "geopolitics", name: "Geopolitics", top: [story("Ceasefire talks resume", 9, 25)] },
    { id: "frontier", name: "Frontier", top: [] },
    { id: "entertainment", name: "Entertainment", top: [story("Trailer <drops> & breaks records", 15, 22)] },
  ],
  ...over,
});

test("the loudest story is the one most outlets carried, ties broken by score", () => {
  const s = summarize(digest());
  assert.equal(s.loudest.title, "Trailer <drops> & breaks records");
  assert.equal(s.loudest.sector.id, "entertainment");

  const tie = digest();
  tie.sectors[2].top[0].corroboration = 15;   // Geopolitics now ties at 15, with the higher score
  assert.equal(summarize(tie).loudest.sector.id, "geopolitics");
});

test("glow follows score rank: the top score gets g = 1, the bottom g = 0", () => {
  const s = summarize(digest());
  const byTitle = Object.fromEntries(s.all.map((it) => [it.title, it]));
  assert.equal(byTitle["Ceasefire talks resume"].g, 1);
  assert.equal(byTitle["Markets wait for the Fed"].g, 0);
});

test("the SVG is 1200x630 and escapes headline text", () => {
  const svg = shareSvg(digest());
  assert.match(svg, /^<svg[^>]+width="1200" height="630"/);
  assert.ok(svg.includes("Trailer &lt;drops&gt; &amp; breaks records"));
  assert.ok(!svg.includes("<drops>"));
});

test("a day with an empty sector, or no stories at all, still draws", () => {
  assert.doesNotThrow(() => shareSvg(digest()));
  const empty = digest({ sectors: digest().sectors.map((s) => ({ ...s, top: [] })) });
  const svg = shareSvg(empty);
  assert.ok(!svg.includes("Loudest today"));
  assert.ok(svg.includes("Wednesday 9 December 2026"));
});

test("long headlines wrap to two lines and end in an ellipsis", () => {
  const long = "Ryan Murphy Says He ‘Just Finished the Script’ for a ‘Glee’ Reboot and Has Spoken to the Original Cast: ‘They All Were Very Enthusiastic’";
  const lines = wrap(long, 32, 700, 1032, 2);
  assert.equal(lines.length, 2);
  assert.ok(lines[1].endsWith("…"));
  lines.forEach((l) => assert.ok(textWidth(l, 32, 700) <= 1032, l));
});

test("short headlines are left alone", () => {
  assert.deepEqual(wrap("Sonic 4 trailer", 32, 700, 1032, 2), ["Sonic 4 trailer"]);
});

test("emoji are dropped because the font cannot draw them", () => {
  assert.equal(clean("Launch day 🚀🚀 is here"), "Launch day is here");
});

test("dates read like the dashboard's, without a comma", () => {
  assert.equal(longDate("2026-12-09"), "Wednesday 9 December 2026");
});

test("the preview page carries absolute image URLs and sends people to the day", () => {
  const html = previewPage(summarize(digest()), "https://digest.example");
  assert.ok(html.includes('content="https://digest.example/share/2026-12-09.png"'));
  assert.ok(html.includes('content="summary_large_image"'));
  assert.ok(html.includes('location.replace("/?date=2026-12-09&from=share")'));
  assert.ok(!html.includes('http-equiv="refresh"'), "a meta refresh would send crawlers to the home page's tags");
});

test("finishIndex makes preview URLs absolute and fills the analytics id", () => {
  const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const done = finishIndex(html, { site: "https://digest.example", umamiId: "abc-123" });
  assert.ok(done.includes('<meta property="og:image" content="https://digest.example/share/latest.png"'));
  assert.ok(done.includes('<meta name="twitter:image" content="https://digest.example/share/latest.png"'));
  assert.ok(done.includes('<meta name="umami-website-id" content="abc-123"'));

  const off = finishIndex(html, { site: "", umamiId: "" });
  assert.equal(off, html, "with nothing to fill in, the page is unchanged");
});

test("the renderer turns the SVG into a PNG with the bundled font", () => {
  const png = renderPng(shareSvg(digest()));
  assert.deepEqual([...png.subarray(1, 4)], [0x50, 0x4e, 0x47]); // "PNG"
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
});

test("a topic is drawn as a cluster of its best 3 inside one slot, and every slot is drawn", () => {
  const fed = [1, 2, 3, 4].map((k) => story(`Fed story ${k}`, 2, 30 - k, { topic: "finance-1" }));
  const singles = Array.from({ length: 9 }, (_, k) => story(`Single ${k}`, 1, 10 - k));
  const d = digest();
  d.sectors[1] = { id: "finance", name: "Finance", top: [...fed, ...singles],
                   topics: [{ id: "finance-1", label: "Fed", size: 4 }] };
  const svg = shareSvg(d);
  const bars = [...svg.matchAll(/<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)" height="[\d.]+" rx="2" fill="#00C48C" fill-opacity/g)]
    .map((m) => ({ x: Number(m[1]), w: Number(m[2]) }));
  assert.equal(bars.length, 12, "the topic's best 3 + 9 single stories");
  const [a, b, c] = bars;
  assert.ok(a.w >= 3, "each topic column stays visible");
  assert.ok(a.w < bars[3].w, "topic columns are thinner than a single story's");
  assert.ok(c.x + c.w <= bars[3].x, "the cluster fits in the first slot");
  assert.ok(b.x > a.x);
});
