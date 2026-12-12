"""Build the prototype's data.js from the seven archived digests of 4 to 10 Dec 2026.

Cross-sector links: the project's own embedder (cosine on headlines) across
sectors, top 10 + more. Topics: 9 Dec Finance "Fed decision" group, by rule.

Usage, from the repo root:
    python design/landscape-prototype/extract.py design/landscape-prototype/data.js
"""
import json, re, sys, os
sys.path.insert(0, os.path.join(os.getcwd(), "scripts"))
from similarity import Embedder

DAYS = [f"2026-12-{d:02d}" for d in range(4, 11)]  # the days the approved prototype shows
THREAD = float(os.getenv("XT", "0.62"))
prev_pool, next_th = [], [0]
THRESH = float(os.getenv("XS", "0.62"))
FED = re.compile(r"\bFed\b(?! officials)", re.I)
emb = Embedder()


def slim(x, full):
    d = {"t": x["title"], "s": x["source"], "u": x["url"], "c": x.get("corroboration", 1),
         "k": round(x.get("score", 0), 2), "r": x.get("tier", 3), "p": x.get("published", ""),
         "g": x.get("tags") or []}
    if full:
        sm = (x.get("summary") or "").strip()
        if len(sm) > 260:
            sm = sm[:257].rsplit(" ", 1)[0] + "…"
        d["m"] = sm
        d["a"] = [{"s": l["source"], "u": l["url"],
                   **({"t": l["title"][:140]} if l.get("title") and l["title"] != x["title"] else {})}
                  for l in (x.get("also_links") or []) if l.get("url")]
        d["n"] = [o for o in (x.get("also_in") or [])]
    return d


out = []
for day in DAYS:
    raw = json.load(open(f"data/{day}.json", encoding="utf-8"))
    sectors = []
    for s in raw["sectors"]:
        top, more = list(s["top"]), list(s.get("more") or [])
        topic = None
        if day == "2026-12-09" and s["id"] == "finance":
            pool = top + more
            fed = [x for x in pool[:10] if FED.search(x["title"])]
            rest = [x for x in pool if x not in fed and not FED.search(x["title"])]
            # topic sits where its best story ranked
            first = min(pool.index(x) for x in fed)
            topic = {"name": "Markets wait for the Fed decision", "at": first,
                     "items": [slim(x, True) for x in fed]}
            top, more = rest[:9], rest[9:]
        sectors.append({"id": s["id"], "name": s["name"], "blurb": s.get("blurb", ""),
                        "count": s["count"], "top": [slim(x, True) for x in top],
                        "more": [slim(x, False) for x in more], "topic": topic})

    # cross-sector links on headline meaning
    flat = [(si, "top", i, x["t"]) for si, s in enumerate(sectors) for i, x in enumerate(s["top"])]
    flat += [(si, "more", i, x["t"]) for si, s in enumerate(sectors) for i, x in enumerate(s["more"])]
    vec = emb.encode([f[3] for f in flat])
    links = []
    if vec is not None:
        sim = vec @ vec.T
        for a in range(len(flat)):
            for b in range(a + 1, len(flat)):
                if flat[a][0] == flat[b][0] or sim[a, b] < THRESH:
                    continue
                if flat[a][1] == "more" and flat[b][1] == "more":
                    continue
                links.append({"a": [sectors[flat[a][0]]["id"], flat[a][1], flat[a][2]],
                              "b": [sectors[flat[b][0]]["id"], flat[b][1], flat[b][2]],
                              "sim": round(float(sim[a, b]), 2)})
                pass
    # threads: the same story on consecutive days (any sector, top or more)
    pool = [x for s in sectors for x in s["top"] + s["more"] + ((s["topic"] or {}).get("items") or [])]
    pv = emb.encode([x["t"] for x in pool])
    if prev_pool and pv is not None:
        sim = pv @ prev_vec.T
        for i, x in enumerate(pool):
            j = int(sim[i].argmax())
            if sim[i, j] >= THREAD:
                x["th"] = prev_pool[j]["th"]
    for x in pool:
        if "th" not in x:
            next_th[0] += 1; x["th"] = next_th[0]
    prev_pool, prev_vec = pool, pv
    m = raw["meta"]
    out.append({"date": day, "built": raw["generated_at"], "window": raw.get("window_hours", 24),
                "meta": {"ok": m.get("feeds_ok"), "total": m.get("feeds_total"),
                         "scanned": m.get("items_fetched"), "published": m.get("items_published"), "commerce": m.get("commerce_filtered", 0), "dedupe": m.get("dedupe", ""),
                         "failed": [f["feed"] for f in m.get("failed_feeds", [])]},
                "sectors": sectors, "links": links})

dest = sys.argv[1]
with open(dest, "w", encoding="utf-8") as f:
    f.write("window.DIGESTS=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
seen = set()
for d in out:
    allx = [x for s in d["sectors"] for x in s["top"] + s["more"] + ((s["topic"] or {}).get("items") or [])]
    top = [x for s in d["sectors"] for x in s["top"]]
    cont = [x for x in top if x["th"] in seen]
    print(d["date"], "links", len(d["links"]), "top continuing", len(cont), "e.g.", [x["t"][:50] for x in cont[:3]], file=sys.stderr)
    seen = {x["th"] for x in allx}
print("bytes", os.path.getsize(dest), "embeddings", vec is not None, file=sys.stderr)
