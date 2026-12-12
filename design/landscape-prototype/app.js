/* News landscape prototype. Reads window.DIGESTS (data.js): seven archived days. */
{
const $ = (id) => document.getElementById(id);
const D = window.DIGESTS || [];
const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
const SHORT = { ai_tech: "AI & Tech", finance: "Finance", geopolitics: "Geopolitics", frontier: "Frontier", entertainment: "Entertainment" };
const TINY = { ai_tech: "AI", finance: "Finance", geopolitics: "Geo.", frontier: "Frontier", entertainment: "Ent." };
const SECCOL = { ai_tech: 0x3D7BFF, finance: 0x00C48C, geopolitics: 0xFF5A3C, frontier: 0xA45CFF, entertainment: 0xFF3D8B };
const HEX = (n) => "#" + n.toString(16).padStart(6, "0");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const href = (u) => (/^https?:\/\//i.test(u || "") ? esc(u) : "#");
const plural = (n, w) => `${n} ${n === 1 ? w : w.replace(/y$/, "ie") + "s"}`;
const ord = (n) => n + (["th", "st", "nd", "rd"][(n % 100 > 10 && n % 100 < 14) ? 0 : (n % 10 < 4 ? n % 10 : 0)] || "th");
const fmt = (n) => Number(n || 0).toLocaleString("en-GB");
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => 1 - Math.pow(1 - t, 3);
const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const hOf = (n) => 0.42 + 1.15 * Math.log2(Math.max(1, n));
const litOf = (g) => { const l = clamp((g - 0.4) / 0.5, 0, 1); return l * l * (3 - 2 * l); };

/* ------------------------------------------------------------------ tracking
   One function. The full build points it at cookie-free analytics; here it
   only counts this tab's visit, shown in "How success is measured". */
let visit = {};
try { visit = JSON.parse(sessionStorage.getItem("landscape-visit") || "{}"); } catch (e) {}
function track(name, props) {
  visit[name] = (visit[name] || 0) + 1;
  try { sessionStorage.setItem("landscape-visit", JSON.stringify(visit)); } catch (e) {}
  window.dispatchEvent(new CustomEvent("digest:track", { detail: { name, props: props || {} } }));
  renderVisit();
}

let READ = new Set();
try { READ = new Set(JSON.parse(localStorage.getItem("landscape-read") || "[]")); } catch (e) {}
function markRead(u) { READ.add(u); try { localStorage.setItem("landscape-read", JSON.stringify([...READ])); } catch (e) {} paintRead(); }

/* ------------------------------------------------------- stories across days */
const THREADS = new Map();
D.forEach((day, i) => day.sectors.forEach((s) => [...s.top, ...s.more, ...(s.topic ? s.topic.items : [])].forEach((x) => {
  let a = THREADS.get(x.th);
  if (!a) THREADS.set(x.th, (a = new Array(D.length).fill(0)));
  a[i] = Math.max(a[i], x.c);
})));
const runOf = (th, i) => { const a = THREADS.get(th) || []; let n = 0; while (i - n >= 0 && a[i - n] > 0) n++; return n; };

/* -------------------------------------------------------------- day model */
const ymd = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const prettyDay = (s) => ymd(s).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const shortDay = (s) => ymd(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function buildModel(day) {
  const builtMs = Date.parse(day.built.replace(/(\.\d{3})\d+/, "$1"));
  const secs = day.sectors.map((s) => {
    const slots = s.top.map((it, i) => ({ kind: "story", it, id: `${s.id}-${i}`, sec: s.id }));
    if (s.topic) slots.splice(s.topic.at, 0, { kind: "topic", topic: s.topic, id: `${s.id}-topic`, sec: s.id });
    return { ...s, slots: slots.slice(0, 10) };
  });
  const byId = {}, slotOf = new Map();
  secs.forEach((s) => s.slots.forEach((sl, i) => {
    sl.slot = i; byId[sl.id] = sl;
    (sl.kind === "story" ? [sl.it] : sl.topic.items).forEach((x) => slotOf.set(x, sl));
  }));
  const all = [...slotOf.keys()];
  const sorted = [...all].sort((a, b) => b.k - a.k);
  all.forEach((x) => { x._rank = sorted.indexOf(x) + 1; x._g = all.length > 1 ? 1 - (x._rank - 1) / (all.length - 1) : 1; });
  const parent = {};
  const find = (a) => (parent[a] === a ? a : (parent[a] = find(parent[a])));
  const arcs = [], also = {}, dupOf = {};
  for (const l of day.links) {
    const ida = l.a[1] === "top" ? `${l.a[0]}-${l.a[2]}` : null;
    const idb = l.b[1] === "top" ? `${l.b[0]}-${l.b[2]}` : null;
    if (ida && idb && byId[ida] && byId[idb]) {
      parent[ida] ??= ida; parent[idb] ??= idb; parent[find(ida)] = find(idb);
    } else {
      const top = byId[ida] ? ida : byId[idb] ? idb : null;
      const other = top === ida ? l.b : l.a;
      if (top && other[1] === "more") (also[top] ??= []).push({ sec: other[0], anchor: `${other[0]}-m${other[2]}` });
    }
  }
  const groups = {};
  Object.keys(parent).forEach((id) => (groups[find(id)] ??= []).push(id));
  Object.values(groups).forEach((ids) => {
    const best = ids.reduce((p, c) => { const a = byId[p].it, b = byId[c].it; return (b.c > a.c || (b.c === a.c && b.k > a.k)) ? c : p; });
    ids.filter((id) => id !== best && byId[id].sec !== byId[best].sec).forEach((id) => {
      dupOf[id] = best; arcs.push([best, id]);
      (also[best] ??= []).push({ sec: byId[id].sec, anchor: id });
    });
  });
  const loud = all.reduce((p, c) => (c.c > p.c || (c.c === p.c && c.k > p.k) ? c : p), all[0]);
  return { day, secs, byId, slotOf, all, arcs, also, dupOf, loud, builtMs };
}
const MODELS = D.map(buildModel);
let di = Math.max(0, D.findIndex((d) => d.date === "2026-12-09"));
const fromHash = D.findIndex((d) => "#" + d.date === location.hash);
if (fromHash >= 0) di = fromHash;
const M = () => MODELS[di];
const slotIdOf = (it) => M().slotOf.get(it)?.id;

function ago(it) {
  const t = Date.parse(it.p);
  if (!t) return "";
  const h = Math.round((M().builtMs - t) / 3600000);
  if (h < 1) return "under an hour before the build";
  return h < 24 ? `${h} h before the build` : `${Math.round(h / 24)} d before the build`;
}

/* ------------------------------------------------------------- the list */
const ticks = (n) => `<span class="ticks">${"<i></i>".repeat(Math.min(n, 30))}</span>`;
function meter(it, key) {
  const lamp = it._g >= 0.75 ? `<span class="lamp" title="Ranks ${ord(it._rank)} today"></span>` : "";
  const multi = (it.a && it.a.length) || it.c > 1;
  return `<button class="meter" ${multi ? `data-pick="${esc(key)}" aria-haspopup="dialog" aria-label="${it.c} outlets ran this; choose one"` : "disabled aria-label=\"1 outlet\""}>${ticks(it.c)}<small>${lamp}${plural(it.c, "outlet")}</small></button>`;
}
const PICK = {};
function row(it, key, opts = {}) {
  PICK[key] = it;
  const m = M();
  let note = "";
  if (opts.dup) {
    const p = m.byId[opts.dup];
    note = `<p class="x">Fuller coverage in ${esc(SHORT[p.sec])}, ${plural(p.it.c, "outlet")}: <button data-jump="${esc(opts.dup)}">go to story</button></p>`;
  } else if (m.also[key]) {
    note = `<p class="x">Also in ${m.also[key].map((a) => `<button data-jump="${esc(a.anchor)}">${esc(SHORT[a.sec])}</button>`).join(", ")}</p>`;
  }
  const sum = opts.lead && it.m ? `<p class="sum" title="Show the whole summary">${esc(it.m)}</p>` : "";
  const when = ago(it), run = runOf(it.th, di);
  const thread = run >= 2 ? ` <em>Day ${run} of this story.</em>` : "";
  return `<article class="row${opts.lead ? " lead" : ""}${opts.dup ? " dup" : ""}${READ.has(it.u) ? " read" : ""}" id="st-${esc(key)}" data-key="${esc(key)}" data-u="${esc(it.u)}">
  ${meter(it, key)}
  <div><h3><a href="${href(it.u)}" target="_blank" rel="noopener noreferrer">${esc(it.t)}</a></h3>
  <p class="by">${esc(it.s)}${when ? ", " + esc(when) : ""}.${thread}</p>${sum}${note}</div></article>`;
}
function topicRow(sl) {
  const t = sl.topic;
  const outlets = t.items.reduce((n, x) => n + x.c, 0);
  const srcs = [...new Set(t.items.map((x) => x.s))].join(", ");
  return `<details class="topic" id="st-${esc(sl.id)}" data-key="${esc(sl.id)}">
  <summary><span class="stack" aria-hidden="true">${"<i></i>".repeat(t.items.length)}</span>
  <div><h3>${esc(t.name)}</h3><p>${plural(t.items.length, "story")} from ${esc(srcs)}, ${plural(outlets, "outlet")} in all. <span class="open">Show the stories</span></p></div></summary>
  ${t.items.map((x, j) => row(x, `${sl.id}-${j}`)).join("")}</details>`;
}
function renderList() {
  const m = M();
  $("list").innerHTML = m.secs.map((s) => {
    const rows = s.slots.map((sl, i) => sl.kind === "topic" ? topicRow(sl)
      : row(sl.it, sl.id, { lead: i < 3 && !m.dupOf[sl.id], dup: m.dupOf[sl.id] })).join("");
    const more = s.more.length ? `<details class="more"><summary>${s.more.length} more from ${esc(s.name)}</summary>${s.more.map((x, j) => row(x, `${s.id}-m${j}`)).join("")}</details>` : "";
    return `<section class="sec s-${esc(s.id)}" id="sec-${esc(s.id)}"><div class="sh"><h2>${esc(s.name)}</h2><p>${esc(s.blurb)}. ${s.count} found, top 10 shown.</p></div>${rows}${more}</section>`;
  }).join("");
  railObs.disconnect();
  document.querySelectorAll(".sec").forEach((s) => railObs.observe(s));
}
function unread(s) {
  let n = 0;
  s.slots.forEach((sl) => (sl.kind === "story" ? [sl.it] : sl.topic.items).forEach((x) => { if (!READ.has(x.u)) n++; }));
  return n;
}
function renderRail() {
  $("rail").innerHTML = M().secs.map((s) => { const u = unread(s); return `<a class="s-${esc(s.id)}" href="#sec-${esc(s.id)}" data-sec="${esc(s.id)}"><i></i>${esc(SHORT[s.id])}<span>${u ? u + " new" : "all read"}</span></a>`; }).join("") + `<a href="#how" class="howl">How it works</a>`;
}
function paintRead() {
  document.querySelectorAll(".row[data-u]").forEach((r) => r.classList.toggle("read", READ.has(r.dataset.u)));
  renderRail();
}
const railObs = new IntersectionObserver((es) => es.forEach((en) => {
  if (en.isIntersecting) document.querySelectorAll(".rail a").forEach((a) => a.classList.toggle("on", "sec-" + a.dataset.sec === en.target.id));
}), { rootMargin: "-30% 0px -60% 0px" });

function renderHead() {
  const m = M(), d = m.day;
  $("day").textContent = prettyDay(d.date);
  const quiet = m.secs.filter((s) => s.slots.every((sl) => (sl.kind === "story" ? sl.it.c : Math.max(...sl.topic.items.map((x) => x.c))) <= 1));
  const loudSec = m.slotOf.get(m.loud).sec;
  let f = `The loudest story reached <b>${plural(m.loud.c, "outlet")}</b>, in ${esc(SHORT[loudSec])}.`;
  if (quiet.length) f += ` Every ${quiet.map((s) => esc(SHORT[s.id])).join(" and ")} story came from a single outlet.`;
  if (m.arcs.length) f += ` ${plural(m.arcs.length, "story")} crossed into a second sector.`;
  const cont = m.all.filter((x) => runOf(x.th, di) >= 2).length;
  if (di > 0 && cont) f += ` ${cont} carried on from the day before.`;
  $("finding").innerHTML = f;
  const time = (d.built.match(/T(\d\d:\d\d)/) || [])[1] || "";
  $("health").textContent = `${fmt(d.meta.published)} stories from ${d.meta.ok} of ${d.meta.total} feeds, ${fmt(d.meta.scanned)} headlines scanned, built ${time} IST.` +
    (d.meta.failed.length ? ` No answer from ${d.meta.failed.join(", ")}.` : "");
  $("prev").disabled = di === 0; $("next").disabled = di === D.length - 1;
  $("prevL").textContent = di > 0 ? shortDay(D[di - 1].date) : ""; $("nextL").textContent = di < D.length - 1 ? shortDay(D[di + 1].date) : "";
  $("prev").setAttribute("aria-label", di > 0 ? `Previous day, ${prettyDay(D[di - 1].date)}` : "No earlier day");
  $("next").setAttribute("aria-label", di < D.length - 1 ? `Next day, ${prettyDay(D[di + 1].date)}` : "No later day");
}

/* -------------------------------------------------- story card (probe) */
const brief = { on: false, i: 0, stops: [], timer: 0, paused: false, start: 0, left: 8000 };
let pinned = null, hovered = null;

function spark(th) {
  const a = THREADS.get(th);
  if (!a) return "";
  const W = 150, H = 36, n = a.length, max = Math.max(...a, 1);
  const x = (i) => 4 + i * (W - 8) / (n - 1), y = (v) => H - 6 - (v / max) * (H - 12);
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><line x1="4" y1="${H - 6}" x2="${W - 4}" y2="${H - 6}" stroke="rgba(255,255,255,.3)"/>` +
    `<polyline points="${a.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}" fill="none" stroke="#FFE1A0" stroke-width="1.8" stroke-linejoin="round"/>` +
    a.map((v, i) => (v > 0 ? `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="${i === di ? 3.8 : 2.2}" fill="${i === di ? "#fff" : "#FFE1A0"}"/>` : "")).join("") + `</svg>`;
}
function threadLine(it) {
  const a = THREADS.get(it.th) || [];
  const days = a.filter((v) => v > 0).length, run = runOf(it.th, di);
  const later = a.slice(di + 1).filter((v) => v > 0).length;
  let t;
  if (run >= 2) t = `Day ${run} of this story`;
  else if (later) t = `First seen today; ran ${plural(later, "more day")}`;
  else t = "Only covered today";
  const peak = a.indexOf(Math.max(...a));
  if (days > 1) t += `. Most outlets on ${shortDay(D[peak].date)}`;
  return `<p class="thread">${days > 1 ? spark(it.th) : ""}<span>${esc(t)}.</span></p>`;
}
function probe() {
  const m = M(), el = $("probe");
  const id = (!brief.on && hovered) || pinned;
  const sl = id ? m.byId[id] : null;
  if (sl && sl.kind === "topic") {
    const t = sl.topic;
    el.className = `probe s-${sl.sec}`;
    el.innerHTML = `<p class="pk"><i></i>Topic in ${esc(SHORT[sl.sec])}</p><h2>${esc(t.name)}</h2><p class="why">${plural(t.items.length, "story")} grouped into one row so the top 10 has room for other news.</p><div class="acts"><button class="btn go" data-jump="${esc(sl.id)}">Show in list</button></div>`;
    return;
  }
  const it = sl ? sl.it : m.loud;
  const sec = sl ? sl.sec : m.slotOf.get(it).sec;
  const key = sl ? sl.id : slotIdOf(it);
  const last = brief.i === brief.stops.length - 1;
  const head = brief.on ? `Briefing, story ${brief.i + 1} of ${brief.stops.length}, ${SHORT[sec]}` : `${sl ? "" : "Loudest today in "}${SHORT[sec]}`;
  const others = it.c - 1;
  const why = `${esc(it.s)}${others ? ` and ${plural(others, "other outlet")}` : " only"}. Ranks ${ord(it._rank)} of ${m.all.length} on the digest's score.`;
  const prog = brief.on ? `<div class="prog" aria-hidden="true">${brief.stops.map((_, k) => `<i class="${k < brief.i ? "done" : k === brief.i ? "now" : ""}"></i>`).join("")}</div>` : "";
  const read = `<a class="btn go" href="${href(it.u)}" target="_blank" rel="noopener noreferrer" data-u="${esc(it.u)}">Read at ${esc(it.s)}</a>`;
  const acts = brief.on
    ? `${read}<button class="btn" data-brief="pause">${brief.paused ? "Resume" : "Pause"}</button><button class="btn" data-brief="next">${last ? "Finish" : "Next story"}</button><button class="btn" data-brief="stop">Stop</button>`
    : `${read}${(it.a && it.a.length) ? `<button class="btn" data-pick="${esc(key)}">Choose outlet</button>` : ""}<button class="btn" data-jump="${esc(key)}">Show in list</button>`;
  el.className = `probe s-${sec}${brief.paused ? " paused" : ""}`;
  el.innerHTML = `${prog}<p class="pk"><i></i>${esc(head)}</p><h2><a href="${href(it.u)}" target="_blank" rel="noopener noreferrer" data-u="${esc(it.u)}">${esc(it.t)}</a></h2><p class="why">${why}</p>${threadLine(it)}<div class="acts">${acts}</div>`;
}

/* ---------------------------------------------------------- outlet picker */
function openPicker(key) {
  const it = PICK[key];
  if (!it) return;
  const links = [{ s: it.s, u: it.u }, ...(it.a || [])];
  const named = new Set(links.map((l) => l.s));
  const bare = (it.n || []).filter((n) => !named.has(n));
  $("picker").className = `s-${key.split("-")[0]}`;
  $("pkk").textContent = `${plural(it.c, "outlet")} ran this story`;
  $("pt").textContent = it.t;
  $("pll").innerHTML = links.map((l) => `<li><a href="${href(l.u)}" target="_blank" rel="noopener noreferrer" data-u="${esc(l.u)}"><b>${esc(l.s)}</b>${l.t ? `<em>${esc(l.t)}</em>` : ""}</a></li>`).join("") +
    bare.map((n) => `<li><span><b>${esc(n)}</b><em>Counted, but no link was kept</em></span></li>`).join("");
  $("picker").showModal();
  track("picker_open", { outlets: it.c });
}
function jump(key) {
  const el = $("st-" + key);
  if (!el) return;
  const det = el.closest("details");
  if (det) det.open = true;
  if (el.tagName === "DETAILS") el.open = true;
  el.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "center" });
  el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
}

/* -------------------------------------------------------------- selection */
function litRows() {
  document.querySelectorAll(".lit").forEach((r) => r.classList.remove("lit"));
  const id = hovered || pinned;
  if (id) $("st-" + id)?.classList.add("lit");
}
function refreshSel() { probe(); if (scene3) scene3.paintAll(); drawStrip(); drawFlat(); litRows(); }
function select(id, via) {
  if (!M().byId[id]) return;
  if (brief.on) endBrief(false);
  pinned = id; hovered = null;
  if (scene3) scene3.aim(id);
  refreshSel();
  if (via) track("landscape_select", { via });
}
function clearSel() { pinned = null; hovered = null; if (scene3) scene3.home(); refreshSel(); }
function setHover(id) {
  if (brief.on || id === hovered) return;
  hovered = id; refreshSel();
}

/* ----------------------------------------------- the landscape drawn flat
   Fallback when WebGL is missing, and the sticky strip once the 3D view
   scrolls away. The full build can render this same SVG at build time for
   each day's share image. */
function skyGeom(W) { const gap = Math.max(8, W * 0.025); return { gap, gw: (W - gap * 4) / 5 }; }
function skyline(m, W, H, labels) {
  const top = labels ? 26 : 3, base = H - (labels ? 34 : 3);
  const { gap, gw } = skyGeom(W), sw0 = gw / 10;
  let max = 0;
  m.all.forEach((x) => { max = Math.max(max, hOf(x.c)); });
  const sel = hovered || pinned;
  let out = `<line x1="0" y1="${base + 0.5}" x2="${W}" y2="${base + 0.5}" stroke="rgba(255,255,255,.35)"/>`;
  m.secs.forEach((s, si) => {
    const gx = si * (gw + gap), col = HEX(SECCOL[s.id]);
    s.slots.forEach((sl, i) => {
      const items = sl.kind === "story" ? [sl.it] : sl.topic.items;
      const sw = (sw0 * 0.8) / items.length, on = sel === sl.id;
      items.forEach((x, j) => {
        const h = Math.max(2, (hOf(x.c) / max) * (base - top));
        const bx = gx + i * sw0 + sw0 * 0.1 + j * sw, by = base - h, lit = litOf(x._g);
        out += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${Math.max(1, sw - 1).toFixed(1)}" height="${h.toFixed(1)}" fill="${col}" opacity="${(sel && !on ? 0.4 : 0.6 + 0.4 * x._g).toFixed(2)}"${on ? ' stroke="#fff" stroke-width="1.5"' : ""}/>`;
        if (lit > 0.05) out += `<rect x="${bx.toFixed(1)}" y="${(by - 3).toFixed(1)}" width="${Math.max(1, sw - 1).toFixed(1)}" height="3" fill="#FFE7B0" opacity="${lit.toFixed(2)}"/>`;
        if (labels && x === m.loud) out += `<text x="${(bx + sw / 2).toFixed(1)}" y="${(by - 8).toFixed(1)}" text-anchor="middle" fill="#FFE1A0" font-size="14" font-weight="800">${x.c}</text>`;
      });
    });
    if (labels) out += `<text x="${(gx + gw / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle" fill="#fff" font-size="14" font-weight="600">${esc(W < 640 ? TINY[s.id] : SHORT[s.id])}</text>`;
  });
  return out;
}
function hitSky(e, svg) {
  const r = svg.getBoundingClientRect(), x = e.clientX - r.left, { gap, gw } = skyGeom(r.width);
  const si = clamp(Math.floor(x / (gw + gap)), 0, 4), local = x - si * (gw + gap);
  if (local < 0 || local > gw) return null;
  const s = M().secs[si];
  return s.slots[clamp(Math.floor(local / (gw / 10)), 0, s.slots.length - 1)]?.id || null;
}
let stripOn = false;
function drawStrip() {
  if (!stripOn) return;
  const s = $("stripSvg"), W = s.clientWidth, H = s.clientHeight;
  if (!W) return;
  s.setAttribute("viewBox", `0 0 ${W} ${H}`);
  s.innerHTML = skyline(M(), W, H, false);
  $("stripDay").textContent = shortDay(M().day.date);
}
function drawFlat() {
  const s = $("flat");
  if (!s) return;
  const W = s.clientWidth, H = s.clientHeight;
  s.setAttribute("viewBox", `0 0 ${W} ${H}`);
  s.innerHTML = skyline(M(), W, H, true);
}

/* =============================================================== 3D scene */
const scene3 = (() => {
  const fig = $("fig");
  if (!window.THREE) return null;
  const T = THREE;
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { return null; }
  if (!renderer.getContext()) return null;
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const cv = renderer.domElement;
  fig.prepend(cv);
  cv.setAttribute("aria-hidden", "true");

  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(30, 1, 0.1, 200);
  const hemi = new T.HemisphereLight(0xffffff, 0x222222, 0.8);
  const sun = new T.DirectionalLight(0xffb48a, 1);
  const moon = new T.DirectionalLight(0x9fb4ff, 0);
  const rim = new T.DirectionalLight(0x6fd0ff, 0.7);
  rim.position.set(-6, 6, -14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 60 });
  sun.shadow.bias = -0.0008;
  scene.add(hemi, sun, moon, rim);
  const ground = new T.Mesh(new T.PlaneGeometry(80, 80), new T.ShadowMaterial({ opacity: 0.3 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

  const STEP = 3.7, LANE = 0.62, ROWZ = 1.2;
  const bandX = (si) => (si - 2) * STEP;
  const slotPos = (si, i) => ({ x: bandX(si) + (i % 2 ? LANE : -LANE), z: 2.4 - Math.floor(i / 2) * ROWZ });
  const MINI = [[0, 0], [0.27, 0], [-0.27, 0], [0.135, 0.235], [-0.135, 0.235], [0.135, -0.235], [-0.135, -0.235]];
  const box = new T.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
  const capG = new T.BoxGeometry(1, 0.06, 1);
  const halo = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(255,244,214,1)"); r.addColorStop(0.3, "rgba(255,200,120,.5)"); r.addColorStop(1, "rgba(255,180,90,0)");
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c);
  })();
  // two moods of one scene: sunrise (0) and night (1)
  const PAL = {
    light: { band: 0.55, bg: new T.Color(0x2B1866), arc: new T.Color(0xFFFFFF), hs: new T.Color(0xFFD6E8), hg: new T.Color(0x2A1660), hi: 0.75, em: 0.28, rim: new T.Color(0x6FD0FF), ri: 0.7, mote: new T.Color(0xFFD9A8), mute: 0.45, sh: 0.34 },
    dark: { band: 0.5, bg: new T.Color(0x0C0A2E), arc: new T.Color(0xE6E0FF), hs: new T.Color(0x6C5BD6), hg: new T.Color(0x070516), hi: 0.45, em: 0.6, rim: new T.Color(0xFF3D8B), ri: 0.6, mote: new T.Color(0x9FE7FF), mute: 0.32, sh: 0.45 },
  };
  const SOD = new T.Color(0xFFE7B0), WHITE = new T.Color(0xFFFFFF);
  const SECC = Object.fromEntries(Object.entries(SECCOL).map(([k, v]) => [k, new T.Color(v)]));
  let tt = document.documentElement.dataset.theme === "dark" ? 1 : 0;
  const bgNow = new T.Color();

  /* motes of light drifting over the model */
  const NM = 260, mp = new Float32Array(NM * 3), mv = new Float32Array(NM);
  let seed = 7;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < NM; k++) { mp[k * 3] = (rnd() - 0.5) * 24; mp[k * 3 + 1] = rnd() * 8; mp[k * 3 + 2] = (rnd() - 0.5) * 10; mv[k] = 0.004 + rnd() * 0.01; }
  const mg = new T.BufferGeometry(); mg.setAttribute("position", new T.BufferAttribute(mp, 3));
  const motes = new T.Points(mg, new T.PointsMaterial({ size: 0.16, map: halo, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false }));
  scene.add(motes);
  function drift() {
    for (let k = 0; k < NM; k++) { mp[k * 3 + 1] += mv[k]; mp[k * 3] += Math.sin(mp[k * 3 + 1] * 0.8 + k) * 0.004; if (mp[k * 3 + 1] > 8) mp[k * 3 + 1] = 0; }
    mg.attributes.position.needsUpdate = true;
  }

  /* columns: a pool of 20 per sector so a continuing story can glide while
     an ended one sinks and a new one rises; seven thin ones per slot for topics */
  const bands = [], mains = [], minis = [];
  function mk(si, w, main) {
    const mesh = new T.Mesh(box, new T.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05 }));
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.visible = false; scene.add(mesh);
    const c = { mesh, si, w, main, h: 0, g: 0, to: 0, tg: 0, from: 0, fg: 0, x: 0, z: 0, fx: 0, fz: 0, tx: 0, tz: 0, d0: 0, dd: 700, it: null, id: null, th: null, ending: false };
    if (main) {
      c.cap = new T.Mesh(capG, new T.MeshBasicMaterial());
      c.halo = new T.Sprite(new T.SpriteMaterial({ map: halo, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
      c.halo.scale.set(1.8, 1.8, 1);
      scene.add(c.cap, c.halo);
    }
    mesh.userData.c = c;
    return c;
  }
  for (let si = 0; si < 5; si++) {
    const plate = new T.Mesh(new T.BoxGeometry(3.0, 0.14, 6.1), new T.MeshStandardMaterial({ roughness: 0.9 }));
    plate.position.set(bandX(si), 0.07, 0); plate.receiveShadow = true; scene.add(plate); bands.push(plate);
    for (let k = 0; k < 20; k++) mains.push(mk(si, 0.78, true));
    for (let i = 0; i < 10; i++) MINI.forEach(([dx, dz], j) => {
      const c = mk(si, 0.22, false), p = slotPos(si, i);
      c.x = c.tx = p.x + dx; c.z = c.tz = p.z + dz; c.i = i; c.j = j; minis.push(c);
    });
  }
  const cols = mains.concat(minis);

  function linkedLit(id) { const f = hovered || pinned; return !!f && arcs.some((a) => (a.a === f && a.b === id) || (a.b === f && a.a === id)); }
  function paint(c) {
    const P = PAL.light, Q = PAL.dark, sc = SECC[M().secs[c.si].id];
    const hot = !!c.id && ((hovered && c.id === hovered) || (!hovered && pinned && c.id === pinned) || linkedLit(c.id));
    const lit = litOf(c.g);
    c.mesh.material.color.copy(sc).lerp(bgNow, hot ? 0 : (1 - c.g) * lerp(P.mute, Q.mute, tt));
    c.mesh.material.emissive.copy(sc).multiplyScalar(hot ? 0.55 : lerp(0.06, 0.22, tt) + lit * lerp(P.em, Q.em, tt));
    const s = Math.max(0.001, c.h), k = hot ? 1.12 : 1;
    c.mesh.visible = c.h > 0.01;
    c.mesh.scale.set(c.w * k, s, c.w * k);
    c.mesh.position.set(c.x, 0.14, c.z);
    if (c.cap) {
      c.cap.visible = c.mesh.visible;
      c.cap.position.set(c.x, 0.14 + s + 0.03, c.z);
      c.cap.scale.set(c.w * k * 1.001, 1, c.w * k * 1.001);
      c.cap.material.color.copy(sc).lerp(WHITE, 0.3).lerp(bgNow, (1 - c.g) * 0.4).lerp(SOD, hot ? 1 : lit);
      c.halo.visible = c.mesh.visible && lit > 0.05;
      c.halo.position.set(c.x, 0.14 + s + 0.25, c.z);
      c.halo.material.opacity = lit * lerp(0.6, 0.95, tt);
    }
  }
  function paintWorld() {
    const P = PAL.light, Q = PAL.dark;
    bgNow.copy(P.bg).lerp(Q.bg, tt);
    bands.forEach((b, si) => { const sc = SECCOL[M().secs[si].id]; b.material.color.set(sc).lerp(bgNow, lerp(P.band, Q.band, tt)); b.material.emissive.set(sc).multiplyScalar(0.12); });
    hemi.color.copy(P.hs).lerp(Q.hs, tt); hemi.groundColor.copy(P.hg).lerp(Q.hg, tt); hemi.intensity = lerp(P.hi, Q.hi, tt);
    rim.color.copy(P.rim).lerp(Q.rim, tt); rim.intensity = lerp(P.ri, Q.ri, tt);
    motes.material.color.copy(P.mote).lerp(Q.mote, tt); motes.material.opacity = lerp(0.65, 0.9, tt);
    const a = lerp(0.12, -0.25, tt) * Math.PI;   // a low sunrise sun that sinks away at night
    sun.position.set(15 * Math.cos(a), Math.max(0.4, 7 + 10 * Math.sin(a)), 10);
    sun.intensity = 1.25 * Math.max(0, 1 - tt * 1.15);
    sun.castShadow = tt < 0.85;
    moon.position.set(-10, 14, -4); moon.intensity = 0.55 * tt;
    ground.material.opacity = lerp(P.sh, Q.sh, tt);
    arcs.forEach((x) => { x.mesh.material.color.copy(P.arc).lerp(Q.arc, tt); });
    cols.forEach(paint);
  }

  /* where each story goes on a new day */
  function targets(m, first) {
    cols.forEach((c) => { c.from = c.h; c.fg = c.g; c.fx = c.x; c.fz = c.z; if (c.h < 0.01) c.ending = false; });
    let total = 0;
    const timing = (c, d0, dd) => { c.d0 = d0; c.dd = dd; total = Math.max(total, d0 + dd); };
    m.secs.forEach((s, si) => {
      const pool = mains.filter((c) => c.si === si), used = new Set(), fresh = [];
      const place = (c, sl, i) => { used.add(c); const p = slotPos(si, i); c.tx = p.x; c.tz = p.z; c.to = hOf(sl.it.c); c.tg = sl.it._g; c.it = sl.it; c.id = sl.id; c.th = sl.it.th; c.ending = false; };
      s.slots.forEach((sl, i) => {
        if (sl.kind !== "story") return;
        const c = !first && pool.find((x) => !used.has(x) && !x.ending && x.to > 0 && x.th === sl.it.th);
        if (c) { place(c, sl, i); timing(c, 120, 800); } else fresh.push([sl, i]);
      });
      pool.forEach((c) => { if (!used.has(c) && c.to > 0) { c.to = 0; c.tg = c.g; c.it = null; c.id = null; c.th = null; c.tx = c.x; c.tz = c.z; c.ending = true; timing(c, 0, 450); } });
      fresh.forEach(([sl, i]) => {
        const c = pool.find((x) => !used.has(x) && !x.ending && x.h < 0.02) || pool.find((x) => !used.has(x) && !x.ending) || pool.find((x) => !used.has(x));
        const p = slotPos(si, i);
        c.x = c.fx = p.x; c.z = c.fz = p.z; c.h = c.from = 0; c.g = c.fg = sl.it._g;
        place(c, sl, i); timing(c, first ? 0 : 380, first ? 750 : 650);
      });
      minis.filter((c) => c.si === si).forEach((c) => {
        const sl = s.slots[c.i], x = sl && sl.kind === "topic" ? sl.topic.items[c.j] : null;
        if (x) { c.to = hOf(x.c); c.tg = x._g; c.it = x; c.id = sl.id; timing(c, first ? 0 : 380, first ? 750 : 650); }
        else { if (c.to > 0) timing(c, 0, 450); c.to = 0; c.it = null; c.id = null; }
      });
    });
    if (first) {   // the biggest stories rise first
      const order = cols.filter((c) => c.to > 0).sort((a, b) => b.to - a.to);
      order.forEach((c, k) => timing(c, k * 22, 750));
    }
    return total;
  }

  /* arcs: same story in two sectors */
  let arcs = [];
  const bead = new T.Mesh(new T.SphereGeometry(0.11, 16, 12), new T.MeshBasicMaterial({ color: 0xFFE7B0 }));
  bead.visible = false; scene.add(bead);
  function colOf(id) {
    const c = mains.find((x) => x.id === id && x.to > 0);
    if (c) return c;
    const g = minis.filter((x) => x.id === id && x.to > 0);
    if (!g.length) return null;
    return { tx: g.reduce((n, x) => n + x.tx, 0) / g.length, tz: g.reduce((n, x) => n + x.tz, 0) / g.length, to: Math.max(...g.map((x) => x.to)), si: g[0].si };
  }
  function buildArcs(m) {
    arcs.forEach((a) => { scene.remove(a.mesh); a.mesh.geometry.dispose(); });
    arcs = m.arcs.map(([a, b]) => {
      const ca = colOf(a), cb = colOf(b);
      if (!ca || !cb) return null;
      const p = new T.Vector3(ca.tx, 0.14 + ca.to + 0.08, ca.tz), q = new T.Vector3(cb.tx, 0.14 + cb.to + 0.08, cb.tz);
      const mid = p.clone().add(q).multiplyScalar(0.5); mid.y = Math.max(p.y, q.y) + 1.6 + p.distanceTo(q) * 0.12;
      const curve = new T.QuadraticBezierCurve3(p, mid, q);
      const geo = new T.TubeGeometry(curve, 64, 0.035, 6, false);
      const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ transparent: true, opacity: 0.85 }));
      geo.setDrawRange(0, 0); scene.add(mesh);
      return { a, b, curve, mesh, n: geo.index.count };
    }).filter(Boolean);
    paintWorld();
  }
  const litArc = () => { const f = hovered || pinned; return arcs.find((a) => a.a === f || a.b === f); };

  /* camera: an overview fitted to the model, a gentle aim at a selected
     story, and a close focus for the briefing */
  let userAz = -0.14, userEl = 0.5, W = 1, H = 1, mode = "overview";
  const cur = { tx: 0, ty: 1.2, tz: 0.4, R: 40, az: userAz, el: userEl };
  const v = new T.Vector3();
  function apply(s) {
    cam.position.set(s.tx + s.R * Math.cos(s.el) * Math.sin(s.az), s.ty + s.R * Math.sin(s.el), s.tz + s.R * Math.cos(s.el) * Math.cos(s.az));
    cam.lookAt(s.tx, s.ty, s.tz); cam.updateMatrixWorld();
  }
  const fits = (pts) => pts.every(([x, y, z]) => { v.set(x, y, z).project(cam); return Math.abs(v.x) < 0.96 && v.y < 0.88 && v.y > -0.9; });
  function fitR(s, pts) {
    const t = { ...s };
    let lo = 3, hi = 90;
    for (let k = 0; k < 18; k++) { t.R = (lo + hi) / 2; apply(t); if (fits(pts)) hi = t.R; else lo = t.R; }
    apply(cur);
    return hi;
  }
  function bandPts(si) { const p = []; for (const x of [-1.5, 1.5]) for (const z of [-3.05, 3.9]) p.push([bandX(si) + x, 0, z]); return p; }
  function allPts() {
    const p = [];
    for (let si = 0; si < 5; si++) p.push(...bandPts(si));
    mains.forEach((c) => { if (c.to > 0) p.push([c.tx, 0.14 + c.to + 0.7, c.tz]); });
    return p;
  }
  function overview() { const s = { tx: 0, ty: 1.2, tz: 0.4, az: userAz, el: userEl }; s.R = fitR(s, allPts()); return s; }
  function aimState(c) { const s = { tx: c.tx * 0.28, ty: 1.2, tz: 0.4, az: clamp(userAz + c.tx * 0.03, -0.9, 0.9), el: userEl }; s.R = fitR(s, allPts()) * 0.94; return s; }
  function focusState(c, k) {
    const s = { tx: c.tx, ty: 0.14 + c.to * 0.5, tz: c.tz, az: k % 2 ? 0.42 : -0.42, el: 0.36 };
    s.R = fitR(s, bandPts(c.si).concat([[c.tx, 0.14 + c.to + 0.6, c.tz]])) * 1.05;
    return s;
  }
  function flyTo(s, dur) {
    if (RM || dur <= 1) { Object.assign(cur, s); apply(cur); kick(); return; }
    const from = { ...cur };
    tween(dur, (ms) => { const t = easeIO(ms / dur); for (const k in s) cur[k] = lerp(from[k], s[k], t); apply(cur); }, null, "cam");
  }
  function resize() {
    W = fig.clientWidth; H = fig.clientHeight;
    renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix();
    const c = pinned && colOf(pinned);
    Object.assign(cur, mode === "brief" && c ? focusState(c, brief.i) : mode === "aim" && c ? aimState(c) : overview());
    apply(cur); kick();
  }
  const ro = new ResizeObserver(resize); ro.observe(fig);

  /* labels projected from 3D */
  const tagBox = $("tags");
  function renderTags() {
    const m = M(), out = [];
    const put = (cls, x, y, z, html) => { v.set(x, y, z).project(cam); out.push(`<span class="${cls}" style="left:${((v.x + 1) / 2 * W).toFixed(1)}px;top:${((1 - v.y) / 2 * H).toFixed(1)}px">${html}</span>`); };
    m.secs.forEach((s, si) => {
      put(`tag s-${esc(s.id)}`, bandX(si), 0, 3.55, `<i></i>${esc(W < 640 ? TINY[s.id] : SHORT[s.id])}`);
      const peak = mains.filter((c) => c.si === si && c.it).reduce((p, c) => (!p || c.it.c > p.it.c ? c : p), null);
      if (peak && peak.it.c > 1) put("tag peak", peak.x, 0.14 + peak.h + 0.55, peak.z, String(peak.it.c));
    });
    tagBox.innerHTML = out.join("");
  }

  /* animation loop: runs while visible and something moves */
  const tweens = new Map();
  let running = false, visible = true, beadT = 0, dragging = false, tk = 0;
  function tween(dur, fn, done, key) {
    if (RM) { fn(dur); if (done) done(); kick(); return; }
    tweens.set(key || "t" + tk++, { t0: performance.now(), dur, fn, done });
    kick();
  }
  function frame(now) {
    for (const [k, tw] of [...tweens]) {
      const ms = now - tw.t0;
      tw.fn(Math.min(ms, tw.dur));
      if (ms >= tw.dur && tweens.get(k) === tw) { tweens.delete(k); if (tw.done) tw.done(); }
    }
    const la = !RM && litArc();
    if (la) { beadT = (beadT + 0.012) % 1; bead.visible = true; bead.position.copy(la.curve.getPoint(beadT)); } else bead.visible = false;
    if (!RM) {
      drift();
      if (mode === "brief" && !brief.paused && !tweens.has("cam")) { cur.az += 0.0006; apply(cur); }
    }
    renderer.render(scene, cam); renderTags();
    if (visible && (tweens.size || dragging || !RM)) requestAnimationFrame(frame); else running = false;
  }
  function kick() { if (!running && visible) { running = true; requestAnimationFrame(frame); } }
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; if (visible) kick(); }).observe(fig);

  function morph(m, first) {
    mode = "overview";
    const total = targets(m, first);
    if (first) paintWorld();
    flyTo(overview(), first ? 1 : 900);
    arcs.forEach((a) => { a.mesh.visible = false; });
    bead.visible = false;
    tween(total, (ms) => {
      cols.forEach((c) => {
        const t = ease(clamp((ms - c.d0) / c.dd, 0, 1));
        c.h = lerp(c.from, c.to, t); c.g = lerp(c.fg, c.tg, t); c.x = lerp(c.fx, c.tx, t); c.z = lerp(c.fz, c.tz, t);
        paint(c);
      });
    }, () => {
      cols.forEach((c) => { c.ending = false; });
      buildArcs(m);
      tween(700, (ms) => arcs.forEach((a) => a.mesh.geometry.setDrawRange(0, Math.floor(a.n * ease(ms / 700) / 6) * 6)), null, "arcs");
    }, "morph");
  }
  function setTheme(next, animate) {
    const from = tt, dur = animate ? 1200 : 1;
    tween(dur, (ms) => { tt = lerp(from, next, ease(ms / dur)); paintWorld(); }, null, "theme");
  }

  /* pointer: drag to turn, click a column to select it */
  const ray = new T.Raycaster(), ptr = new T.Vector2();
  function pick(ev) {
    const r = cv.getBoundingClientRect();
    ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, cam);
    const hit = ray.intersectObjects(cols.filter((c) => c.mesh.visible && c.id).map((c) => c.mesh))[0];
    return hit ? hit.object.userData.c : null;
  }
  let sx = 0, sy = 0, moved = 0, pid = null;
  cv.addEventListener("pointerdown", (e) => { dragging = true; moved = 0; sx = e.clientX; sy = e.clientY; pid = e.pointerId; kick(); });
  addEventListener("pointermove", (e) => {
    if (dragging && e.pointerId === pid) {
      const dx = e.clientX - sx, dy = e.clientY - sy;
      moved += Math.abs(dx) + Math.abs(dy); sx = e.clientX; sy = e.clientY;
      if (moved < 6) return;
      userAz = clamp(userAz - dx * 0.005, -0.9, 0.9);
      if (e.pointerType === "mouse") userEl = clamp(userEl + dy * 0.004, 0.2, 0.95);
      if (mode === "overview") Object.assign(cur, overview());
      else { cur.az = clamp(cur.az - dx * 0.005, -1.2, 1.2); if (e.pointerType === "mouse") cur.el = clamp(cur.el + dy * 0.004, 0.15, 0.95); }
      apply(cur); return;
    }
    if (e.pointerType !== "mouse") return;
    if (e.target !== cv) return;
    const c = pick(e); setHover(c ? c.id : null);
  });
  cv.addEventListener("pointerleave", () => setHover(null));
  addEventListener("pointerup", (e) => {
    if (!dragging || e.pointerId !== pid) return;
    dragging = false;
    if (moved < 6) { const c = pick(e); if (c) select(c.id, "click"); else if (pinned) clearSel(); }
  });
  cv.addEventListener("pointercancel", () => { dragging = false; });

  return {
    morph, setTheme, kick,
    paintAll() { cols.forEach(paint); kick(); },
    aim(id) { const c = colOf(id); if (!c) return; mode = "aim"; flyTo(aimState(c), 900); },
    home() { mode = "overview"; flyTo(overview(), 900); },
    focus(id, k) { const c = colOf(id); if (!c) return; mode = "brief"; flyTo(focusState(c, k), 1600); },
  };
})();

if (!scene3) {
  $("fig").insertAdjacentHTML("afterbegin", `<svg id="flat" aria-hidden="true"></svg><p class="nogl">This browser can't draw the 3D landscape, so here it is flat.</p>`);
  const flatRo = new ResizeObserver(drawFlat); flatRo.observe($("fig"));
  $("flat").addEventListener("click", (e) => { const id = hitSky(e, $("flat")); if (id) select(id, "click"); });
}

/* ---------------------------------------------------------- the briefing */
function briefStops() {
  const m = M();
  return m.secs.flatMap((s) => s.slots.filter((sl) => sl.kind === "story" && !m.dupOf[sl.id]))
    .sort((a, b) => b.it.c - a.it.c || b.it.k - a.it.k).slice(0, 5).map((sl) => sl.id);
}
function startBrief() {
  if (brief.on) { endBrief(false); return; }
  Object.assign(brief, { on: true, i: 0, stops: briefStops(), paused: false });
  hovered = null;
  document.querySelector(".sky").scrollIntoView({ behavior: RM ? "auto" : "smooth" });
  $("play").lastElementChild.textContent = "Stop the briefing";
  track("briefing_start");
  goStop(0);
}
function goStop(i) {
  brief.i = i; brief.paused = false; pinned = brief.stops[i];
  if (scene3) scene3.focus(pinned, i);
  refreshSel();
  schedule(8000);
}
function schedule(ms) { clearTimeout(brief.timer); brief.left = ms; brief.start = performance.now(); brief.timer = setTimeout(nextStop, ms); }
function nextStop() {
  if (brief.i + 1 >= brief.stops.length) { track("briefing_complete"); endBrief(true); }
  else goStop(brief.i + 1);
}
function pauseBrief() {
  brief.paused = !brief.paused;
  if (brief.paused) { clearTimeout(brief.timer); brief.left -= performance.now() - brief.start; }
  else schedule(Math.max(300, brief.left));
  $("probe").classList.toggle("paused", brief.paused);
  const b = document.querySelector('[data-brief="pause"]');
  if (b) b.textContent = brief.paused ? "Resume" : "Pause";
  if (scene3) scene3.kick();
}
function endBrief(done) {
  if (!brief.on) return;
  clearTimeout(brief.timer);
  if (!done) track("briefing_stop", { at: brief.i + 1 });
  brief.on = false; brief.paused = false; pinned = null;
  $("play").lastElementChild.textContent = "Play the briefing";
  if (scene3) scene3.home();
  refreshSel();
}

/* ------------------------------------------------------------- the theme */
const SUN = `<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="4.2" fill="currentColor"/><g stroke="currentColor" stroke-width="1.6" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<line x1="10" y1="1.8" x2="10" y2="3.6" transform="rotate(${a} 10 10)"/>`).join("")}</g></svg>`;
const MOON = `<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M14.5 13.6A6.5 6.5 0 0 1 7.4 3.2a7 7 0 1 0 9.4 9.4 6.4 6.4 0 0 1-2.3 1z" fill="currentColor"/></svg>`;
function themeButton() {
  const night = document.documentElement.dataset.theme === "dark";
  $("sun").innerHTML = night ? SUN : MOON;
  $("sun").setAttribute("aria-label", night ? "Switch to sunrise" : "Switch to night");
}
function toggleTheme() {
  const night = document.documentElement.dataset.theme !== "dark";
  document.documentElement.dataset.theme = night ? "dark" : "light";
  themeButton();
  if (scene3) scene3.setTheme(night ? 1 : 0, true);
  track("theme_toggle", { to: night ? "night" : "sunrise" });
}

/* ------------------------------------------------------- how it works */
function renderVisit() {
  const el = $("visit");
  if (!el) return;
  const n = (k) => visit[k] || 0;
  el.textContent = `This visit so far: ${plural(n("story_open"), "story")} opened, ${plural(n("briefing_start"), "briefing")} started and ${n("briefing_complete")} finished, ${plural(n("picker_open"), "outlet picker")} opened, ${plural(n("landscape_select"), "column")} selected. Counted in this tab only; nothing leaves the page.`;
}
function renderHow() {
  const m = M(), d = m.day, mt = d.meta;
  const distinct = d.sectors.reduce((n, s) => n + s.count, 0);
  const rows = [
    ["Headlines fetched from the feeds", mt.scanned],
    ["Left after dropping shop and deal pages", mt.scanned - (mt.commerce || 0)],
    ["Distinct stories once duplicates are grouped", distinct],
    ["Published in the digest", mt.published],
    ["Drawn on the landscape", m.all.length],
  ];
  const failed = mt.failed.length ? `; ${mt.failed.join(", ")} did not` : "";
  $("howBody").innerHTML = `<h2 id="howT">${fmt(mt.scanned)} headlines in, ${m.all.length} columns out</h2>
  <p class="lede">How the digest for ${esc(prettyDay(d.date))} was made, with that day's real numbers. It all runs once a day on a free GitHub Actions machine, and the site is plain static files, so there is no server to keep alive.</p>
  <div class="funnel">${rows.map(([l, n]) => `<div class="fr"><span>${l}</span><div><div class="bar" style="width:${Math.max(1.5, (n / mt.scanned) * 100).toFixed(1)}%"></div></div><b>${fmt(n)}</b></div>`).join("")}</div>
  <ol class="steps">
    <li><h3>Collect</h3><p>${mt.total} public RSS feeds across five sectors, fetched at 05:50 IST by a scheduled GitHub Action, 16 at a time. No database, no API keys, no paid services: it costs nothing to run. On ${esc(shortDay(d.date))}, ${mt.ok} feeds answered${esc(failed)}.</p></li>
    <li><h3>Group the same story</h3><p>Each headline becomes a meaning vector from a small open model (all-MiniLM-L6-v2) running on the build machine. Two headlines are one story when they mean the same thing, or are close and share words. The thresholds were tuned on 124 hand-labelled pairs from the archive: they catch 41 of 71 true duplicates with 4 false merges, where the old word-matching rule caught 10 with 10 false merges.</p><p>The model only compares headlines. It never writes text, so every word on this page is a publisher's own.</p></li>
    <li><h3>Rank</h3><p>Each story scores its source's tier (6, 3.5 or 1.5 points), freshness (up to 5 points, halving every 12 hours), 4 points for each extra outlet (up to 16) and sector keywords. The top 10 then skips any story too close to one already shown, so one big story can't fill a sector. That day's loudest story scored ${m.loud.k} points.</p></li>
    <li><h3>Draw the landscape</h3><p>Height is reach: the number of outlets, on a log scale so one 28-outlet story doesn't flatten everything else. Glow is importance: the digest's rank. They stay separate on purpose. A tall dim column is everywhere but ranked lower; a short bright one is a well-sourced story few outlets picked up. Frontier usually stays low, which is honest: science news is rarely syndicated.</p></li>
  </ol>
  <div class="cols2">
    <div><h3>Choices and trade-offs</h3><ul>
      <li><b>Static files, rebuilt daily.</b> If a build fails, yesterday's page still loads.</li>
      <li><b>Publishers' words only.</b> No generated summaries, so nothing on the page can be invented.</li>
      <li><b>Repeats are linked, not hidden.</b> A story in two sectors appears in full once, with a link and an arc from the other.</li>
      <li><b>Topics over repetition.</b> On 9 December, seven "markets wait for the Fed" stories became one row, freeing six slots in Finance.</li>
      <li><b>Stories are followed, not repeated.</b> The same matching links a story across days, so a reader sees "Day 3" instead of something that looks new.</li>
      <li><b>The 3D view is optional.</b> The list renders first; without WebGL the landscape is drawn flat.</li>
    </ul></div>
    <div><h3>How success is measured</h3><ul>
      <li><b>North star:</b> readers who come back on 4 or more days a week.</li>
      <li><b>Stories opened per visit</b>, and from where: the list, the landscape card or the outlet picker.</li>
      <li><b>Briefing plays, and how many reach story 5.</b></li>
      <li><b>Outlet picker use</b> on multi-outlet stories: whether choosing the outlet matters to readers.</li>
      <li><b>Guardrails:</b> the first headline readable within 2.5 seconds on a mid-range phone, and the landscape never delays the list.</li>
    </ul><p class="visit" id="visit"></p></div>
  </div>`;
  renderVisit();
}

/* ---------------------------------------------------------------- days */
function showDay(i, first) {
  if (brief.on) endBrief(false);
  di = i; pinned = null; hovered = null;
  Object.keys(PICK).forEach((k) => delete PICK[k]);
  renderHead(); renderList(); renderRail(); probe(); renderHow(); drawStrip(); drawFlat();
  if (!first && location.hash !== "#" + D[i].date) history.replaceState(null, "", "#" + D[i].date);
  if (scene3) scene3.morph(M(), first);
}
let lastStep = 0;
function step(d, via) {
  const now = performance.now();
  if (now - lastStep < 700) return;
  const n = di + d;
  if (n < 0 || n >= D.length) return;
  lastStep = now; showDay(n);
  track("day_change", { via });
}

/* ----------------------------------------------- keyboard on the landscape */
function navItems() {
  const out = [];
  M().secs.forEach((s, si) => s.slots.forEach((sl, i) => out.push({ id: sl.id, gx: si * 2 + (i % 2), gy: Math.floor(i / 2) })));
  return out;
}
$("fig").addEventListener("keydown", (e) => {
  const k = e.key;
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Enter", "Escape", "Home", "End"].includes(k)) return;
  e.preventDefault(); e.stopPropagation();
  if (k === "Escape") { if (brief.on) endBrief(false); else clearSel(); return; }
  if (k === "Enter") { const a = document.querySelector("#probe a.go"); if (a) a.focus(); return; }
  const nav = navItems(), here = nav.find((n) => n.id === (pinned || slotIdOf(M().loud))) || nav[0];
  let next;
  if (k === "Home") next = nav[0];
  else if (k === "End") next = nav[nav.length - 1];
  else {
    const dx = k === "ArrowRight" ? 1 : k === "ArrowLeft" ? -1 : 0, dy = k === "ArrowUp" ? 1 : k === "ArrowDown" ? -1 : 0;
    const cost = (n) => (dx ? Math.abs(n.gx - here.gx) + 3 * Math.abs(n.gy - here.gy) : Math.abs(n.gy - here.gy) + 3 * Math.abs(n.gx - here.gx));
    next = nav.filter((n) => (dx ? Math.sign(n.gx - here.gx) === dx : Math.sign(n.gy - here.gy) === dy)).sort((a, b) => cost(a) - cost(b))[0];
  }
  if (next) select(next.id, "key");
});
$("fig").addEventListener("focus", () => {
  if (!pinned && !brief.on && $("fig").matches(":focus-visible")) select(slotIdOf(M().loud), "key");
});

/* ------------------------------------------------------- the skyline strip */
const strip = $("strip");
new IntersectionObserver(([e]) => {
  stripOn = !e.isIntersecting && e.boundingClientRect.top < 0;
  strip.classList.toggle("on", stripOn);
  document.documentElement.style.setProperty("--strip", stripOn ? "56px" : "0px");
  drawStrip();
}).observe($("fig"));
const stripRo = new ResizeObserver(drawStrip); stripRo.observe($("stripSvg"));
$("stripSvg").addEventListener("click", (e) => { const id = hitSky(e, $("stripSvg")); if (id) { select(id, "strip"); jump(id); } });
$("stripTop").addEventListener("click", () => document.querySelector(".sky").scrollIntoView({ behavior: RM ? "auto" : "smooth" }));

/* ---------------------------------------------------------------- events */
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-brief]");
  if (b) { const a = b.dataset.brief; if (a === "pause") pauseBrief(); else if (a === "next") { clearTimeout(brief.timer); nextStop(); } else endBrief(false); return; }
  const p = e.target.closest("[data-pick]");
  if (p) { e.preventDefault(); openPicker(p.dataset.pick); return; }
  const j = e.target.closest("[data-jump]");
  if (j) { e.preventDefault(); if ($("picker").open) $("picker").close(); jump(j.dataset.jump); return; }
  const s = e.target.closest(".sum");
  if (s) { s.classList.toggle("open"); return; }
  const a = e.target.closest("a[href^='http']");
  if (a) {
    const u = a.dataset.u || a.closest("[data-u]")?.dataset.u;
    if (u) markRead(u);
    track("story_open", { from: a.closest("#probe") ? "landscape card" : a.closest("dialog") ? "outlet picker" : "list" });
    if (a.closest("dialog")) $("picker").close();
    return;
  }
  if (e.target.closest("a, button, summary")) return;
  const r = e.target.closest(".row[data-key], .topic[data-key]");
  if (r) {
    const key = r.dataset.key, m = M();
    const id = m.byId[key] ? key : (/-topic-\d+$/.test(key) ? key.replace(/-\d+$/, "") : null);
    if (id) select(id, "row");
  }
});
$("px").addEventListener("click", () => $("picker").close());
$("picker").addEventListener("click", (e) => { if (e.target === $("picker")) $("picker").close(); });
$("prev").addEventListener("click", () => { lastStep = 0; step(-1, "button"); });
$("next").addEventListener("click", () => { lastStep = 0; step(1, "button"); });
$("sun").addEventListener("click", toggleTheme);
$("play").addEventListener("click", startBrief);
document.querySelector('a[href="#how"]').addEventListener("click", () => track("how_open"));
document.addEventListener("mouseover", (e) => {
  if (!e.target.closest || e.target.closest("canvas")) return;
  const r = e.target.closest(".row[data-key], .topic[data-key]");
  const key = r ? r.dataset.key : null, m = M();
  const id = key && (m.byId[key] ? key : (/-topic-\d+$/.test(key) ? key.replace(/-\d+$/, "") : null));
  setHover(id || null);
});
document.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || $("picker").open) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (e.key === "Escape" && brief.on) endBrief(false);
  else if (e.key === "ArrowLeft") { e.preventDefault(); step(-1, "key"); }
  else if (e.key === "ArrowRight") { e.preventDefault(); step(1, "key"); }
  else if (e.key === "t" || e.key === "T") toggleTheme();
  else if (e.key === "p" || e.key === "P") startBrief();
  else if (e.key === "j" || e.key === "k") {
    const rows = [...document.querySelectorAll("#list .sec > .row h3 a, #list .topic > summary, #list .topic[open] .row h3 a")].filter((x) => x.offsetParent);
    const i = rows.indexOf(document.activeElement);
    const n = rows[clamp(i + (e.key === "j" ? 1 : -1), 0, rows.length - 1)];
    if (n) { n.focus(); n.scrollIntoView({ block: "center", behavior: RM ? "auto" : "smooth" }); }
  }
});

if (!document.documentElement.dataset.theme) document.documentElement.dataset.theme = "light";
themeButton();
if (D.length) showDay(di, true);
else $("list").innerHTML = "<p>No digest data was found next to this page.</p>";
}
