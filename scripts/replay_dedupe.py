#!/usr/bin/env python3
"""
Re-run dedupe + ranking on archived digests, offline.

The archive stores each sector's top 10 + 25 "more" (already deduped by
whatever rank.py did that day), so this cannot reproduce a full run -- the raw
pool was ~800 stories -- but it shows what the current rules do to the stories
that were shown. Use it after touching a knob in rank.py:

    python scripts/replay_dedupe.py 2026-11-10 2026-12-07
    python scripts/replay_dedupe.py --all --summary
    python scripts/replay_dedupe.py --all --topics     # topic grouping only
"""

import argparse
import json
import sys
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import rank as R                       # noqa: E402
from fetch import tidy_summary         # noqa: E402
from similarity import Embedder        # noqa: E402

DATA = Path(__file__).resolve().parent.parent / "data"
TOP_N = 10


def load_items(sector):
    out = []
    for it in sector["top"] + sector["more"]:
        it = dict(it)
        if R.is_commerce(it["title"]):
            continue
        it["also_in"] = list(it.get("also_in") or [])
        it["summary"] = tidy_summary(it["title"], it.get("summary") or "", it["source"], it.get("feed", ""))
        it["_tokens"] = R.title_tokens(it["title"])
        out.append(it)
    return out


def replay_day(path, embedder):
    d = json.loads(path.read_text(encoding="utf-8"))
    now = datetime.fromisoformat(d["generated_at"])
    share = R.word_share([R.title_tokens(i["title"])
                          for s in d["sectors"] for i in s["top"] + s["more"]])
    out = []
    for sec in d["sectors"]:
        items = load_items(sec)
        vecs = embedder.encode([i["title"] for i in items])
        ranked = R.score_all(R.dedupe(items, vecs), now)
        top, _, topics = R.select_slots(ranked, TOP_N, share, prefix=sec["id"])
        out.append((sec, ranked, top, topics))
    return d, out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("dates", nargs="*")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--summary", action="store_true", help="one line per day/sector")
    ap.add_argument("--topics", action="store_true", help="only the topics, with their stories")
    args = ap.parse_args()

    paths = sorted(DATA.glob("20??-??-??.json")) if args.all else [DATA / f"{d}.json" for d in args.dates]
    emb = Embedder()
    for p in paths:
        d, sectors = replay_day(p, emb)
        for sec, ranked, top, topics in sectors:
            if args.topics:
                for t in topics:
                    print(f"\n{d['date']}  {sec['name']}: {t['label']} ({t['size']} stories)")
                    for it in top:
                        if it.get("topic") == t["id"]:
                            print(f"    {it['title'][:96]}")
                continue
            if args.summary:
                print(f"{d['date']}  {sec['name']:<28} {len(sec['top'] + sec['more']):>3} stored -> "
                      f"{len(ranked):>3} stories, top shows {len(top)}")
                continue
            print(f"\n## {d['date']} · {sec['name']}  (was {len(sec['top'])} cards, now {len(top)} distinct stories)")
            for it in top:
                topic = f"  <{it['topic']}>" if it.get("topic") else ""
                print(f"  {it['score']:5.1f}  {it['title'][:88]}  [{it['corroboration']} outlets]{topic}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
