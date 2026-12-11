/* Runs in the Netlify build, after data/*.json has been copied into public/.

   For every day in data/index.json it writes
     public/share/<date>.png     the 1200x630 share image
     public/d/<date>/index.html  a link-preview page: social sites read its
                                 tags; people are sent on to /?date=<date>
   plus public/share/latest.png for the home page's own preview.

   On Netlify it also finishes public/index.html: absolute preview URLs (social
   sites ignore relative ones) and, on production deploys only, the analytics
   website id from the UMAMI_WEBSITE_ID environment variable.

   Local run:  cd share && npm ci && node build.mjs
   Nothing here touches tracked files unless it runs on Netlify or is given
   --finish-index. */

import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import { shareSvg, summarize, esc, longDate, WIDTH, HEIGHT } from "./skyline.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};

const DATA = resolve(here, opt("data", "../data"));
const OUT = resolve(here, opt("out", "../public"));
const ON_NETLIFY = process.env.NETLIFY === "true";
const FINISH_INDEX = ON_NETLIFY || args.includes("--finish-index");
// Netlify sets URL to the site's main address; SITE_URL overrides it.
const SITE = (process.env.SITE_URL || process.env.URL || "").replace(/\/$/, "");
const PRODUCTION = process.env.CONTEXT === "production";
const UMAMI_ID = (process.env.UMAMI_WEBSITE_ID || "").trim();

const FONTS = ["500", "700", "800"].map((w) => join(here, "fonts", `SchibstedGrotesk-${w}.ttf`));

export function renderPng(svg) {
  const r = new Resvg(svg, {
    fitTo: { mode: "width", value: WIDTH },
    font: {
      fontFiles: FONTS,
      loadSystemFonts: false, // the bundled font only, so every build draws the same image
      defaultFontFamily: "Schibsted Grotesk",
    },
  });
  return r.render().asPng();
}

export function previewPage(sum, site) {
  const abs = (p) => `${site}${p}`;
  const target = `/?date=${sum.date}&from=share`;
  const image = abs(`/share/${sum.date}.png`);
  const page = abs(`/d/${sum.date}/`);
  const alt = sum.loudest
    ? `Five blocks of columns, one per sector, for ${longDate(sum.date)}. The tallest column is in ${sum.loudest.sector.name}: the loudest story, carried by ${sum.loudest.outlets} outlets.`
    : `Five blocks of columns, one per sector, for ${longDate(sum.date)}.`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(sum.title)}</title>
<meta name="description" content="${esc(sum.description)}">
<link rel="canonical" href="${esc(abs(`/?date=${sum.date}`))}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Daily Digest">
<meta property="og:title" content="${esc(sum.title)}">
<meta property="og:description" content="${esc(sum.description)}">
<meta property="og:url" content="${esc(page)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:width" content="${WIDTH}">
<meta property="og:image:height" content="${HEIGHT}">
<meta property="og:image:alt" content="${esc(alt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(sum.title)}">
<meta name="twitter:description" content="${esc(sum.description)}">
<meta name="twitter:image" content="${esc(image)}">
<meta name="robots" content="noindex">
<script>location.replace(${JSON.stringify(target)});</script>
</head>
<body>
<p><a href="${esc(target)}">Open the digest for ${esc(longDate(sum.date))}</a></p>
</body>
</html>
`;
}

/* Fill in the bits of public/index.html that depend on the deploy. */
export function finishIndex(html, { site, umamiId }) {
  let out = html;
  if (site) {
    out = out
      .replace(/(<meta property="og:image" content=")\/share\/latest\.png"/, `$1${site}/share/latest.png"`)
      .replace(/(<meta name="twitter:image" content=")\/share\/latest\.png"/, `$1${site}/share/latest.png"`)
      .replace(/(<meta property="og:url" content=")\/"/, `$1${site}/"`);
  }
  if (umamiId) {
    out = out.replace(/(<meta name="umami-website-id" content=")"/, `$1${esc(umamiId)}"`);
  }
  return out;
}

function main() {
  const index = JSON.parse(readFileSync(join(DATA, "index.json"), "utf8"));
  const dates = index.dates || [];
  mkdirSync(join(OUT, "share"), { recursive: true });

  let made = 0;
  const failed = [];
  const t0 = Date.now();
  for (const date of dates) {
    try {
      const digest = JSON.parse(readFileSync(join(DATA, `${date}.json`), "utf8"));
      writeFileSync(join(OUT, "share", `${date}.png`), renderPng(shareSvg(digest)));
      mkdirSync(join(OUT, "d", date), { recursive: true });
      writeFileSync(join(OUT, "d", date, "index.html"), previewPage(summarize(digest), SITE));
      made++;
    } catch (err) {
      failed.push(`${date}: ${err.message}`);
    }
  }

  const latest = join(OUT, "share", `${index.latest || dates[0]}.png`);
  if (existsSync(latest)) copyFileSync(latest, join(OUT, "share", "latest.png"));

  console.log(`share: ${made}/${dates.length} days in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  failed.forEach((f) => console.log(`share: FAILED ${f}`));

  if (FINISH_INDEX) {
    const file = join(OUT, "index.html");
    const umamiId = PRODUCTION ? UMAMI_ID : "";
    writeFileSync(file, finishIndex(readFileSync(file, "utf8"), { site: SITE, umamiId }));
    console.log(`share: index.html finished (site ${SITE || "unknown"}, analytics ${umamiId ? "on" : "off"})`);
  }

  // Images are a nice-to-have: only fail the deploy if none could be made.
  if (dates.length && !made) process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
