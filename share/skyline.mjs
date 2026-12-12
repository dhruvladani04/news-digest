/* Share image for one day of the digest, as a 1200x630 SVG.

   Same visual language as the dashboard redesign: one block of columns per
   sector, column height = how many outlets carried the story (log scale),
   white-gold lid = how high it ranks on the digest's score. Pure function of
   the digest JSON, no I/O, so the Next.js build can import it as is. */

export const WIDTH = 1200;
export const HEIGHT = 630;

export const SECTORS = {
  ai_tech: { name: "AI & Tech", color: "#3D7BFF" },
  finance: { name: "Finance", color: "#00C48C" },
  geopolitics: { name: "Geopolitics", color: "#FF5A3C" },
  frontier: { name: "Frontier", color: "#A45CFF" },
  entertainment: { name: "Entertainment", color: "#FF3D8B" },
};
const FALLBACK_COLOR = "#8C8AA8";
const LID = "#FFE7B0";
const FONT = "Schibsted Grotesk";

const PAD = 64;
const SKY_TOP = 340;   // tallest column reaches here
const SKY_BASE = 566;  // ground line
const SLOTS = 10;      // headline slots per sector block (the digest's top 10)
const CLUSTER = 3;     // columns drawn for a topic's slot

/* height and glow follow the prototype exactly, so the image matches the page */
export const heightOf = (outlets) => 0.42 + 1.15 * Math.log2(Math.max(1, outlets || 1));
export const glowOf = (g) => {
  const l = Math.min(1, Math.max(0, (g - 0.4) / 0.5));
  return l * l * (3 - 2 * l);
};

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

/* Headlines sometimes carry emoji the font cannot draw; drop them rather than
   render empty boxes. */
export function clean(s) {
  return String(s ?? "")
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/* Approximate advance width of Schibsted Grotesk, in ems. Good to a few
   percent, which is all the wrapping below needs: it keeps a safety margin. */
export function textWidth(text, size, weight = 500) {
  let em = 0;
  for (const ch of text) {
    if (ch === " ") em += 0.25;
    else if ("iljI.,:;'!|’‘".includes(ch)) em += 0.27;
    else if ("ftr()[]-\"“”".includes(ch)) em += 0.36;
    else if ("mwMW".includes(ch)) em += 0.84;
    else if (/[0-9]/.test(ch)) em += 0.57;
    else if (/[A-Z]/.test(ch)) em += 0.66;
    else em += 0.54;
  }
  return em * size * (weight >= 700 ? 1.05 : 1);
}

/* Greedy wrap into at most maxLines; the last line gets an ellipsis if cut. */
export function wrap(text, size, weight, maxWidth, maxLines) {
  const words = clean(text).split(" ").filter(Boolean);
  const lines = [];
  let line = "";
  let i = 0;
  for (; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i];
    if (textWidth(next, size, weight) <= maxWidth || !line) { line = next; continue; }
    lines.push(line);
    line = words[i];
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines && line) { lines.push(line); line = ""; i = words.length; }
  if (i < words.length || line) {
    let last = lines[maxLines - 1];
    while (last.includes(" ") && textWidth(`${last}…`, size, weight) > maxWidth) {
      last = last.slice(0, last.lastIndexOf(" "));
    }
    lines[maxLines - 1] = `${last.replace(/[\s,;:.–-]+$/, "")}…`;
  }
  return lines;
}

export function longDate(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  }).replace(",", "");
}

const n = (x) => Number(x || 0).toLocaleString("en-GB");
const plural = (k, word) => `${n(k)} ${word}${k === 1 ? "" : "s"}`;
const f1 = (x) => x.toFixed(1);

/* A sector's top as headline slots: a story, or a topic's stories (tagged
   "topic", consecutive), which share one slot as a cluster of thin columns. */
function slotted(top) {
  const slots = [];
  for (const it of top) {
    const last = slots[slots.length - 1];
    if (it.topic && last && last[0].topic === it.topic) last.push(it);
    else slots.push([it]);
  }
  // A topic draws its best CLUSTER stories (top is in score order); twelve
  // columns in one slot would be hairlines.
  return slots.slice(0, SLOTS).flatMap((members, slot) => {
    const shown = members.slice(0, CLUSTER);
    return shown.map((it, k) => ({ it, slot, k, of: shown.length }));
  });
}

/* What the image says, separate from how it is drawn: the build also uses it
   for the link preview's title and description. */
export function summarize(digest) {
  const sectors = (digest.sectors || []).map((s) => ({
    id: s.id,
    name: SECTORS[s.id]?.name || s.name || s.id,
    color: SECTORS[s.id]?.color || FALLBACK_COLOR,
    items: slotted(s.top || []).map(({ it, slot, k, of }) => ({
      title: clean(it.title),
      source: it.source,
      outlets: Math.max(1, it.corroboration || 1),
      score: Number(it.score) || 0,
      slot, k, of,
    })),
  }));

  const all = sectors.flatMap((s) => s.items.map((it) => Object.assign(it, { sector: s })));
  const byScore = [...all].sort((a, b) => b.score - a.score);
  byScore.forEach((it, i) => {
    it.rank = i + 1;
    it.g = all.length > 1 ? 1 - i / (all.length - 1) : 1;
  });
  const loudest = [...all].sort((a, b) => b.outlets - a.outlets || b.score - a.score)[0] || null;

  const m = digest.meta || {};
  const date = digest.date;
  const title = `Daily Digest for ${longDate(date)}`;
  const description = loudest
    ? `The loudest story reached ${plural(loudest.outlets, "outlet")}, in ${loudest.sector.name}: ` +
      `"${loudest.title}". ${n(m.items_published)} stories from ${n(m.items_fetched)} articles across five sectors.`
    : `${n(m.items_published)} stories from ${n(m.items_fetched)} articles across five sectors.`;

  return {
    date, sectors, all, loudest, title, description,
    stats: `${n(m.items_published)} stories from ${n(m.items_fetched)} articles`,
  };
}

function background() {
  return `
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#1B1352"/>
    <stop offset=".45" stop-color="#33186F"/>
    <stop offset="1" stop-color="#4E1A78"/>
  </linearGradient>
  <radialGradient id="glow" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1"
    gradientTransform="translate(840 590) scale(720 441)">
    <stop offset="0" stop-color="#FFAA5C" stop-opacity=".95"/>
    <stop offset=".38" stop-color="#FF4F8B" stop-opacity=".7"/>
    <stop offset=".72" stop-color="#FF4F8B" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="cool" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1"
    gradientTransform="translate(168 630) scale(540 346)">
    <stop offset="0" stop-color="#3D7BFF" stop-opacity=".55"/>
    <stop offset=".7" stop-color="#3D7BFF" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="halo">
    <stop offset="0" stop-color="${LID}" stop-opacity=".75"/>
    <stop offset="1" stop-color="${LID}" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity=".22"/>
    <stop offset=".35" stop-color="#fff" stop-opacity="0"/>
    <stop offset="1" stop-color="#140A3C" stop-opacity=".35"/>
  </linearGradient>
</defs>
<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#sky)"/>
<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#glow)"/>
<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#cool)"/>`;
}

function skyline(sum) {
  const width = WIDTH - PAD * 2;
  const gap = 28;
  const gw = (width - gap * 4) / 5;
  const slot = gw / SLOTS;
  const bar = slot * 0.74;
  // A fixed scale up to 16 outlets, so a quiet day looks quiet next to a loud one.
  const maxH = Math.max(heightOf(16), ...sum.all.map((it) => heightOf(it.outlets)));

  let halos = "";
  let bars = "";
  let lids = "";
  let labels = "";
  sum.sectors.forEach((s, si) => {
    const gx = PAD + si * (gw + gap);
    s.items.forEach((it) => {
      const h = Math.max(4, (heightOf(it.outlets) / maxH) * (SKY_BASE - SKY_TOP));
      // a topic's stories split their slot's column into thinner ones
      const w = it.of > 1 ? bar / it.of - 1 : bar;
      const x = gx + it.slot * slot + (slot - bar) / 2 + it.k * (bar / it.of);
      const y = SKY_BASE - h;
      const lit = glowOf(it.g);
      const op = 0.62 + 0.38 * it.g;
      bars += `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" rx="2" fill="${s.color}" fill-opacity="${op.toFixed(2)}"/>`;
      bars += `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" rx="2" fill="url(#shade)"/>`;
      if (lit > 0.05) {
        lids += `<rect x="${f1(x)}" y="${f1(y - 4)}" width="${f1(w)}" height="5" rx="1.5" fill="${LID}" fill-opacity="${lit.toFixed(2)}"/>`;
      }
      if (lit > 0.6) {
        halos += `<circle cx="${f1(x + w / 2)}" cy="${f1(y - 2)}" r="${f1(bar * 1.7)}" fill="url(#halo)" opacity="${lit.toFixed(2)}"/>`;
      }
      if (it === sum.loudest) {
        labels += `<text x="${f1(x + w / 2)}" y="${f1(y - 14)}" text-anchor="middle" font-size="22" font-weight="800" fill="#FFE1A0">${it.outlets}</text>`;
      }
    });
    const name = esc(s.name);
    const lw = textWidth(s.name, 20, 700) + 18;
    const lx = gx + gw / 2 - lw / 2;
    labels += `<rect x="${f1(lx)}" y="${SKY_BASE + 22}" width="11" height="11" rx="2" fill="${s.color}"/>`;
    labels += `<text x="${f1(lx + 18)}" y="${SKY_BASE + 33}" font-size="20" font-weight="700" fill="#fff">${name}</text>`;
  });

  return `
<line x1="${PAD - 16}" y1="${SKY_BASE + 0.5}" x2="${WIDTH - PAD + 16}" y2="${SKY_BASE + 0.5}" stroke="#fff" stroke-opacity=".35"/>
${halos}${bars}${lids}${labels}`;
}

function masthead(sum) {
  const width = WIDTH - PAD * 2;
  const dateText = longDate(sum.date);
  let dateSize = 60;
  while (textWidth(dateText, dateSize, 800) > width - 300 && dateSize > 40) dateSize -= 2;

  let out = `
<text x="${PAD}" y="86" font-size="24" font-weight="700" fill="#fff" fill-opacity=".8">Daily Digest</text>
<text x="${WIDTH - PAD}" y="86" text-anchor="end" font-size="22" font-weight="500" fill="#fff" fill-opacity=".8">${esc(sum.stats)}</text>
<text x="${PAD}" y="152" font-size="${dateSize}" font-weight="800" letter-spacing="-1.2" fill="#fff">${esc(dateText)}</text>`;

  const lead = sum.loudest;
  if (lead) {
    out += `
<rect x="${PAD}" y="192" width="12" height="12" rx="2" fill="${lead.sector.color}"/>
<text x="${PAD + 22}" y="204" font-size="22" font-weight="500" fill="#fff" fill-opacity=".85">Loudest today, in ${esc(lead.sector.name)}: ${esc(plural(lead.outlets, "outlet"))}</text>`;
    wrap(lead.title, 32, 700, width - 40, 2).forEach((line, i) => {
      out += `
<text x="${PAD}" y="${248 + i * 40}" font-size="32" font-weight="700" letter-spacing="-.3" fill="#fff">${esc(line)}</text>`;
    });
  }
  return out;
}

export function shareSvg(digest) {
  const sum = summarize(digest);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" font-family="${FONT}">
${background()}
${skyline(sum)}
${masthead(sum)}
</svg>`;
}
