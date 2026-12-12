"""
Dedupe and ranking.

Two stories are "the same story" if they share a canonical URL, or if their
headlines mean the same thing. Meaning is judged by headline embeddings
(see similarity.py) backed by IDF-weighted word overlap; without embeddings
the word overlap is used alone. When several outlets carry the same story that
is strong evidence it matters, so duplicates are merged into one entry and the
number of distinct outlets becomes a ranking signal.

Merging is deliberately strict. A second, looser pass (select_top) keeps the
headline slots from filling up with different angles on one event: those are
not merged away, just moved below the fold.
"""

import math
import re
import unicodedata
from collections import Counter
from datetime import datetime, timezone
from urllib.parse import urlparse, urlunparse, parse_qsl, urlencode

# ---------------------------------------------------------------- ranking knobs

TIER_WEIGHT = {1: 6.0, 2: 3.5, 3: 1.5}

# Half-life in hours for the recency decay. A 12h-old story scores half the
# freshness points of a brand new one.
RECENCY_HALF_LIFE_H = 12.0
RECENCY_MAX = 5.0

# Each *additional* outlet carrying the story. Deliberately steep: cross-outlet
# corroboration is the single best "is this actually big" signal we have.
# Counted once per story, over distinct outlets (see outlet_key).
CORROBORATION_BONUS = 4.0
CORROBORATION_CAP = 16.0

# ----------------------------------------------------------------- dedupe knobs
#
# Tuned on 124 hand-labelled borderline headline pairs from the Aug-Dec 2026
# archive (cosine similarity of all-MiniLM-L6-v2 headline embeddings, and
# word overlap as computed by word_overlap below). The set is deliberately the
# hard middle -- clear duplicates score 0.85+ and merge trivially. On it the
# old single rule (word Jaccard >= 0.62) found 10 of 71 true duplicates with
# 10 false merges; these rules find 41 with 4, all near-misses inside one
# franchise. The misses are mostly "same event, different angle", which
# select_top keeps out of the top 10 instead.

MERGE_EMB_ALONE = 0.76        # this similar in meaning -> same story
MERGE_EMB_WITH_WORDS = 0.70   # ...or this similar AND
MERGE_WORDS_MID = 0.30        #    this much word overlap
MERGE_EMB_FLOOR = 0.60        # ...or this similar AND
MERGE_WORDS_HIGH = 0.50       #    this much word overlap (3+ words each side)

# Two clusters whose average headlines are this similar are one story.
MERGE_CLUSTERS = 0.80

# Without embeddings: word overlap alone, stricter (and 4+ shared words).
MERGE_WORDS_ONLY = 0.55

# Headline slots: no two shown stories may be at least this similar. Lower than
# the merge bar on purpose -- "Israel election: results" and "Israel election:
# explainer" are different articles, but ten of them is not a news digest.
DIVERSITY_EMB = 0.60
DIVERSITY_WORDS = 0.50        # fallback without embeddings

# ------------------------------------------------------------------ topic knobs
#
# A topic is several *different* stories about one subject -- on 9 Dec 2026
# seven of Finance's ten slots were markets waiting for the Fed, each a
# distinct article, none close enough to count as the same story. A topic
# takes one headline slot and keeps all its stories inside it.
#
# Headline embeddings group by subject but also by format ("X releases
# trailer" sits near "Y releases trailer" whatever X and Y are), so a group
# is only a topic if most of its headlines share a specific word: "Fed",
# "Nvidia", "Doomsday". Read on the Aug-Dec 2026 archive; see select_slots.

TOPIC_LINK = 0.35             # average similarity at which groups join
TOPIC_MIN = 3                 # stories in a topic, at least
TOPIC_ANCHOR_SHARE = 0.6      # the shared word is in this share of them (and 3+)
TOPIC_DAY_CAP = 0.12          # ...and in at most this share of the whole day
TOPIC_LOOSE_MEMBER = 0.40     # a story without the word stays only this close
TOPIC_ATTACH = 0.28           # a left-out story with the word joins this close
TOPIC_POOL = 35               # candidates considered: the stories a sector shows

# Words that say what kind of story it is, or which sector, not what it is
# about. They cannot hold a topic together.
TOPIC_GENERIC_WORDS = """
    trailer teaser clip first look official release date season episode series
    show movie film review interview box office star cast studio studios
    ai tech stock stocks market markets share shares price prices
    investor investors rate rates us uk world global year week day top best
    big deal plan game games data model models company companies startup study
    research scientist scientists government president minister country war
    people million billion watch time back set get make
    reveal reveals revealed confirm confirms confirmed announce announces
    announced explain explains react reacts return returns drop drops share
    shares hit hits update updates
""".split()

# ...and words that only name a sector's own beat. Entertainment is weighted
# to Marvel and DC on purpose (KEYWORD_BOOSTS), so a run of different James
# Gunn stories keeps its slots; one film's coverage ("Doomsday") still groups.
TOPIC_SECTOR_WORDS = {
    "entertainment": """
        marvel mcu avengers spider man men deadpool thor loki fantastic four
        doctor strange wakanda daredevil punisher kevin feige dc dcu dceu comics
        universe batman superman wonder woman joker justice league james gunn
        peter safran aquaman flash peacemaker supergirl lantern lanterns
    """.split(),
}

STOPWORDS = {
    "a", "an", "the", "and", "or", "but", "of", "in", "on", "at", "to", "for",
    "with", "from", "by", "as", "is", "are", "was", "were", "be", "been", "it",
    "its", "this", "that", "these", "those", "will", "would", "can", "could",
    "has", "have", "had", "not", "no", "new", "says", "say", "said", "after",
    "over", "into", "amid", "how", "why", "what", "who", "his", "her", "their",
    "he", "she", "they", "them", "you", "your", "we", "our", "my", "than",
    "then", "there", "here", "about", "up", "out", "off", "just", "now", "more",
    "most", "very", "also", "only", "all", "any", "some", "per", "via", "vs",
    "amp", "watch", "video", "live", "update", "updates", "report", "reports",
    "reportedly", "exclusive", "breaking", "news", "today",
}

# Keyword boosts. Sector -> [(regex, points)]
KEYWORD_BOOSTS = {
    "ai_tech": [
        (r"\b(gpt|claude|gemini|llama|mistral|deepseek|qwen)\b", 3.0),
        (r"\b(open ?ai|anthropic|deepmind|nvidia|tsmc)\b", 2.5),
        (r"\b(benchmark|state[- ]of[- ]the[- ]art|breakthrough|releases?|launch(es|ed)?)\b", 1.5),
        (r"\b(chip|semiconductor|gpu|data ?cent(er|re))\b", 1.5),
        (r"\b(acqui(re|res|red|sition)|funding|ipo)\b", 1.5),
    ],
    "finance": [
        (r"\b(fed|federal reserve|rbi|ecb|boj|central bank)\b", 3.0),
        (r"\b(rate (cut|hike|decision)|inflation|cpi|gdp|recession)\b", 2.5),
        (r"\b(earnings|guidance|profit|revenue|beats?|misses?)\b", 1.5),
        (r"\b(nifty|sensex|s&p|nasdaq|dow|bond yield)\b", 1.5),
        (r"\b(bitcoin|ethereum|crypto)\b", 1.0),
    ],
    "geopolitics": [
        (r"\b(sanction|treaty|ceasefire|summit|tariff|embargo)\b", 3.0),
        (r"\b(strike|invasion|offensive|missile|escalat)\w*", 2.5),
        (r"\b(election|coup|referendum|parliament)\b", 2.0),
        (r"\b(china|russia|ukraine|israel|iran|india|taiwan|nato)\b", 1.5),
    ],
    "frontier": [
        (r"\b(series [a-e]|seed round|raises?|valuation|unicorn)\b", 3.0),
        (r"\b(study|research|discover(y|ed)|trial|published in)\b", 2.0),
        (r"\b(solar|battery|nuclear|fusion|grid|renewable|emissions)\b", 2.0),
        (r"\b(launch|orbit|mars|telescope|spacecraft)\b", 1.5),
    ],
    "entertainment": [
        # franchise focus -- these surface first, as requested
        (r"\b(marvel|mcu|avengers|spider[- ]?man|x[- ]men|deadpool|thor|loki|"
         r"fantastic four|doctor strange|wakanda|daredevil|punisher)\b", 5.0),
        (r"\b(dc(u|eu)?|batman|superman|wonder woman|joker|justice league|"
         r"james gunn|aquaman|the flash|peacemaker|supergirl)\b", 5.0),
        (r"\b(trailer|first look|teaser|casting|cast as|release date)\b", 2.5),
        (r"\b(box office|opening weekend|renewed|cancell?ed|season \d)\b", 2.0),
        (r"\b(oscar|emmy|golden globe|cannes|sundance)\b", 2.0),
    ],
}

# A bare "DC" is Washington outside Entertainment ("Trump ... DC arch"), so
# outside that sector the DC tag needs DC-the-publisher words.
FRANCHISE_TAGS = [
    ("Marvel", r"\b(marvel|mcu|avengers|spider[- ]?man|x[- ]men|deadpool|thor|"
               r"loki|fantastic four|doctor strange|wakanda|daredevil|punisher|"
               r"kevin feige)\b", None),
    ("DC",     r"\b(dcu|dceu|dc studios|dc comics|dc universe|batman|superman|"
               r"wonder woman|joker|justice league|james gunn|aquaman|the flash|"
               r"peacemaker|supergirl)\b", r"\bdc\b"),
]

TRACKING_PARAMS = re.compile(
    r"^(utm_|fbclid|gclid|mc_cid|mc_eid|ref|ref_src|source|cmpid|ncid|at_|__twitter)"
)

# Outlets that arrive under more than one name (direct feed vs. Google News
# suffix). Keys are outlet_key() output; values are the canonical key.
OUTLET_ALIASES = {
    "film": "slashfilm",                 # "/Film"
    "thr": "hollywoodreporter",
    "ap": "apnews",
    "associatedpress": "apnews",
    "bbc": "bbcworld",
    "bbcnews": "bbcworld",
    "reutersworld": "reuters",
    "nytimes": "newyorktimes",
    "wsj": "wallstreetjournal",
    "ft": "financialtimes",
    "et": "economictimes",
    "theeconomictimes": "economictimes",
    "mint": "livemint",
    "livemintmarkets": "livemint",
    "gizmodoio9": "gizmodo",
    "io9": "gizmodo",
}

# Coupon / shopping-roundup pages that some tech feeds publish as articles.
COMMERCE_RE = re.compile(
    r"\b(promo|coupon|discount|voucher)\s+codes?\b"
    r"|\bcoupons?\b.*\b(20\d\d|off)\b"
    r"|\b(up to\s+)?\$?\d+\s?(%|percent)\s+off\b"
    r"|\b(black friday|cyber monday|prime day)\s+(deals?|bargains?|sales? on)\b"
    r"|\b(deals?|bargains?|discounts?|off)\b[^.]{0,40}\b(for|this)\s+(black friday|cyber monday|prime day)\b"
    r"|\b(biggest|lowest)\s+(discount|price)\s+(ever|yet|since)\b"
    r"|\bbest\b[^.]{0,40}\bdeals\b",
    re.I,
)


# --------------------------------------------------------------------- helpers

def canonical_url(url: str) -> str:
    """Strip tracking junk so the same article from two feeds collapses."""
    if not url:
        return ""
    try:
        p = urlparse(url.strip())
    except ValueError:
        return url.strip()
    q = [(k, v) for k, v in parse_qsl(p.query, keep_blank_values=True)
         if not TRACKING_PARAMS.match(k)]
    path = p.path.rstrip("/") or "/"
    netloc = p.netloc.lower()
    if netloc.startswith("www."):
        netloc = netloc[4:]
    if netloc.startswith("amp."):
        netloc = netloc[4:]
    return urlunparse(("https", netloc, path, "", urlencode(q), ""))


def is_commerce(title: str) -> bool:
    return bool(COMMERCE_RE.search(title or ""))


def outlet_key(name: str) -> str:
    """'The Hollywood Reporter', 'Hollywood Reporter' -> 'hollywoodreporter'."""
    s = unicodedata.normalize("NFKD", name or "").encode("ascii", "ignore").decode().lower()
    s = re.sub(r"^the\s+", "", s.strip())
    s = re.sub(r"\.(com|co\.uk|co\.in|in|org|net|io)$", "", s)
    s = re.sub(r"[^a-z0-9]+", "", s)
    return OUTLET_ALIASES.get(s, s)


def _ascii_lower(text: str) -> str:
    # possessives first: the ASCII step below deletes the curly apostrophe,
    # which turned "Google’s" into "googles"
    s = re.sub(r"['’]s\b", "", text or "")
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9 ]+", " ", s)


def _stem(w: str) -> str:
    for suf in ("ing", "ed", "es", "s"):
        if len(w) > len(suf) + 3 and w.endswith(suf):
            return w[: -len(suf)]
    return w


def title_tokens(title: str) -> frozenset:
    """Content words of a headline, lightly stemmed. Keeps 2-letter words
    ('DC', 'AI', 'UK') that the old len > 2 rule threw away; drops bare numbers,
    which are what template headlines vary ('Sets Rs 12-13 IPO Price Band')."""
    return frozenset(
        _stem(w) for w in _ascii_lower(title).split()
        if len(w) >= 2 and w not in STOPWORDS and not w.isdigit()
    )


def jaccard(a: frozenset, b: frozenset) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def idf_for(items):
    """IDF over the headlines being deduped, so 'superman' on a Superman-heavy
    day counts for less than 'corenswet'."""
    df = Counter()
    for it in items:
        df.update(it["_tokens"])
    n = len(items)
    return lambda t: math.log((n + 1) / (df[t] + 0.5)) + 1.0


def word_overlap(a: frozenset, b: frozenset, idf) -> float:
    """IDF-weighted overlap coefficient: shared weight / weight of the shorter
    headline. Unlike Jaccard it does not punish a long headline for carrying
    extra detail ('...: "I'm the Last One to Find Out"')."""
    shared = a & b
    if len(shared) < 2:
        return 0.0
    wa = sum(idf(t) for t in a)
    wb = sum(idf(t) for t in b)
    return sum(idf(t) for t in shared) / max(min(wa, wb), 1e-9)


def templated_pair(a: frozenset, b: frozenset) -> bool:
    """Short headlines that differ only by a swapped word: '2026 U.S. Senate
    Election Results' vs '2026 U.S. House Election Results'. Embeddings rate
    these as near-identical; they are different stories."""
    da, db = a - b, b - a
    return (bool(da) and bool(db) and len(da) + len(db) <= 3
            and len(a & b) >= 2 and max(len(a), len(b)) <= 6)


def swapped_subject(a: frozenset, b: frozenset) -> bool:
    """Same template, different subject: 'Fibe Sets IPO Price Band, Eyes Cr
    Valuation' vs 'OYO Parent PRISM Sets IPO Price Band...', or 'audio quality
    on Apple CarPlay' vs '...on Android Auto'. Everything is shared except a
    few words on each side, and those few words are the story."""
    da, db = a - b, b - a
    return bool(da) and bool(db) and len(da) <= 3 and len(db) <= 3 and len(a & b) >= 3


def same_story(a, b, sim, idf) -> bool:
    """sim: cosine similarity of the two headline embeddings, or None."""
    ta, tb = a["_tokens"], b["_tokens"]
    if templated_pair(ta, tb):
        return False
    words = word_overlap(ta, tb, idf)
    if sim is None:
        return words >= MERGE_WORDS_ONLY and len(ta & tb) >= 4 and not swapped_subject(ta, tb)
    if sim >= MERGE_EMB_ALONE:
        return True
    if swapped_subject(ta, tb):
        return False
    if sim >= MERGE_EMB_WITH_WORDS and words >= MERGE_WORDS_MID:
        return True
    if sim >= MERGE_EMB_FLOOR and words >= MERGE_WORDS_HIGH and min(len(ta), len(tb)) >= 3:
        return True
    return False


def keyword_score(text: str, sector: str) -> float:
    text = (text or "").lower()
    total = 0.0
    for pattern, pts in KEYWORD_BOOSTS.get(sector, []):
        if re.search(pattern, text):
            total += pts
    return total


def franchise_tags(text: str, sector: str = "entertainment"):
    text = (text or "").lower()
    tags = []
    for name, pat, sector_only in FRANCHISE_TAGS:
        if re.search(pat, text) or (
                sector_only and sector == "entertainment" and re.search(sector_only, text)):
            tags.append(name)
    return tags


def recency_points(published_iso: str, now: datetime) -> float:
    if not published_iso:
        return 0.0
    try:
        dt = datetime.fromisoformat(published_iso)
    except ValueError:
        return 0.0
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    age_h = max((now - dt).total_seconds() / 3600.0, 0.0)
    return RECENCY_MAX * (0.5 ** (age_h / RECENCY_HALF_LIFE_H))


# ----------------------------------------------------------------------- dedupe

def dedupe(items, vectors=None):
    """
    Collapse duplicate stories into one entry per story.

    items   : dicts with title, source, tier, summary, published, canonical_url,
              also_in and _tokens.
    vectors : optional (n, d) array of unit-length headline embeddings in the
              same order as items (similarity.Embedder.encode). None -> word
              overlap only.

    Clustering is leader-based, not transitive: a story joins a cluster only if
    it is the same story as that cluster's leader (or near-identical to one of
    its members and still close to the leader). Transitive linking lets a big
    day chain the news, the analysis and the reaction pieces into one blob.

    Each cluster becomes one entry: the best-tier member closest to the rest of
    the cluster is the face of it, every other outlet lands in also_in, the
    earliest timestamp is kept (when the story broke).
    """
    if not items:
        return []
    for k, it in enumerate(items):
        it["_i"] = k
    order = sorted(items, key=lambda i: (i["tier"], -len(i.get("summary") or "")))
    idf = idf_for(items)
    sim_matrix = (vectors @ vectors.T) if vectors is not None else None

    def sim(a, b):
        return None if sim_matrix is None else float(sim_matrix[a["_i"], b["_i"]])

    clusters = []        # list of lists of items; [0] is the leader
    by_url = {}
    buckets = {}         # token -> cluster indexes (candidates without embeddings)

    for it in order:
        cu = it.get("canonical_url")
        if cu and cu in by_url:
            clusters[by_url[cu]].append(it)
            continue

        if sim_matrix is not None:
            row = sim_matrix[it["_i"]]
            candidates = [c for c, members in enumerate(clusters)
                          if max(row[m["_i"]] for m in members) >= MERGE_EMB_FLOOR]
        else:
            candidates = {c for tok in it["_tokens"] for c in buckets.get(tok, ())}

        best, best_score = None, -1.0
        for c in candidates:
            leader = clusters[c][0]
            s_lead = sim(it, leader)
            joins = same_story(it, leader, s_lead, idf)
            if not joins and sim_matrix is not None and s_lead >= MERGE_EMB_FLOOR:
                # same story as a member already in the cluster, and still
                # close to its leader (the second condition stops chaining)
                joins = any(sim(it, m) >= MERGE_EMB_ALONE and same_story(it, m, sim(it, m), idf)
                            for m in clusters[c][1:])
            if joins:
                score = s_lead if s_lead is not None else word_overlap(
                    it["_tokens"], leader["_tokens"], idf)
                if score > best_score:
                    best, best_score = c, score

        if best is None:
            clusters.append([it])
            best = len(clusters) - 1
            for tok in it["_tokens"]:
                buckets.setdefault(tok, []).append(best)
        else:
            clusters[best].append(it)
        if cu:
            by_url.setdefault(cu, best)

    if vectors is not None:
        clusters = _merge_close_clusters(clusters, vectors, idf)
    return [_collapse(members, sim_matrix, vectors) for members in clusters]


def _merge_close_clusters(clusters, vectors, idf):
    """Second pass: a big story can open two or three clusters whose leaders
    are worded too differently to match each other. Their centroids -- the
    average of every member headline -- still sit together, and unlike single
    members they do not drift toward neighbouring stories."""
    import numpy as np

    def centroid(members):
        c = vectors[[m["_i"] for m in members]].mean(axis=0)
        return c / (np.linalg.norm(c) or 1.0)

    merged = []
    cents = []
    for members in clusters:
        c = centroid(members)
        target = None
        for k, other in enumerate(merged):
            if (float(c @ cents[k]) >= MERGE_CLUSTERS
                    and not templated_pair(members[0]["_tokens"], other[0]["_tokens"])
                    and not swapped_subject(members[0]["_tokens"], other[0]["_tokens"])):
                target = k
                break
        if target is None:
            merged.append(list(members))
            cents.append(c)
        else:
            merged[target].extend(members)
            cents[target] = centroid(merged[target])
    return merged


def _collapse(members, sim_matrix, vectors):
    best_tier = min(m["tier"] for m in members)
    faces = [m for m in members if m["tier"] == best_tier]
    if sim_matrix is not None and len(members) > 2 and len(faces) > 1:
        # the most typical headline, not the longest summary: on 10 Nov the old
        # rule fronted an analysis piece instead of the announcement
        idx = [m["_i"] for m in members]
        faces.sort(key=lambda f: -float(sim_matrix[f["_i"], idx].mean()))
    keeper = faces[0]
    seen = {outlet_key(keeper["source"])}
    keeper["also_in"] = _unique_outlets(keeper.get("also_in") or [], seen)
    kept = {outlet_key(n) for n in keeper["also_in"]}
    keeper["also_links"] = [l for l in keeper.get("also_links") or []
                            if outlet_key(l["source"]) in kept]
    for m in members:
        if m is keeper:
            continue
        _merge(keeper, m, seen)
    if vectors is not None:
        import numpy as np
        centroid = vectors[[m["_i"] for m in members]].mean(axis=0)
        keeper["_vec"] = centroid / (np.linalg.norm(centroid) or 1.0)
    return keeper


def _unique_outlets(names, seen):
    out = []
    for n in names:
        k = outlet_key(n)
        if k and k not in seen:
            seen.add(k)
            out.append(n)
    return out


def _merge(keeper, other, seen):
    # Each outlet keeps a link to its own article, so the dashboard can let the
    # reader choose whose version to open. Outlets known only by name (also_in
    # of a replayed archive item) still count, but have no link.
    known = {outlet_key(l["source"]): l for l in other.get("also_links") or []}
    own = {"source": other["source"], "url": other.get("url"), "title": other.get("title")}
    candidates = [(other["source"], own)] + [
        (n, known.get(outlet_key(n))) for n in other.get("also_in") or []]
    for name, link in candidates:
        k = outlet_key(name)
        if k and k not in seen:
            seen.add(k)
            keeper["also_in"].append(name)
            if link and link.get("url"):
                keeper["also_links"].append(link)
    # keep the earliest publication time we saw -- that is when the story broke
    if other.get("published") and (
        not keeper.get("published") or other["published"] < keeper["published"]
    ):
        keeper["published"] = other["published"]
    # the face keeps its own summary (it matches its headline); borrow one only
    # if it has none
    if not keeper.get("summary") and other.get("summary"):
        keeper["summary"] = other["summary"]


# ------------------------------------------------------------------------ score

def score_all(items, now: datetime):
    for it in items:
        blob = f"{it['title']} {it.get('summary') or ''}"
        corro = min(len(it["also_in"]) * CORROBORATION_BONUS, CORROBORATION_CAP)
        it["corroboration"] = len(it["also_in"]) + 1
        it["tags"] = franchise_tags(blob, it["sector"])
        it["score"] = round(
            TIER_WEIGHT.get(it["tier"], 1.0)
            + recency_points(it.get("published"), now)
            + corro
            + keyword_score(blob, it["sector"]),
            2,
        )
    return sorted(items, key=lambda i: (-i["score"], i.get("published") or ""))


def select_top(ranked, n):
    """
    Fill the n headline slots in score order, skipping any story too close to
    one already shown. Skipped stories are not dropped: they lead the list
    behind "show more", still in score order.
    """
    top = []
    have_vecs = bool(ranked) and all("_vec" in it for it in ranked)
    idf = idf_for(ranked) if not have_vecs and ranked else None
    for it in ranked:
        if len(top) >= n:
            break
        if not any(_too_close(it, t, have_vecs, idf) for t in top):
            top.append(it)
    shown = {id(t) for t in top}
    rest = [it for it in ranked if id(it) not in shown]
    return top, rest


def _too_close(a, b, have_vecs, idf):
    if have_vecs:
        return float(a["_vec"] @ b["_vec"]) >= DIVERSITY_EMB
    return word_overlap(a["_tokens"], b["_tokens"], idf) >= DIVERSITY_WORDS


# ----------------------------------------------------------------------- topics

def _stems(words):
    return frozenset(_stem(_ascii_lower(w).strip()) for w in words)


TOPIC_GENERIC = _stems(TOPIC_GENERIC_WORDS)
TOPIC_SECTOR = {sector: _stems(words) for sector, words in TOPIC_SECTOR_WORDS.items()}


def word_share(token_sets):
    """Share of headlines each word appears in. Pass every story of the day,
    all sectors: a word in one headline of eight ('Trump' most days) is too
    common to name a topic."""
    n = len(token_sets)
    counts = Counter(t for ts in token_sets for t in ts)
    return {t: c / n for t, c in counts.items()} if n else {}


def _words(title):
    """A headline's content words in order, as (token, word as written)."""
    out = []
    for w in re.findall(r"[^\W_]+", re.sub(r"['’]s\b", "", title or "")):
        t = _ascii_lower(w).strip()
        if len(t) >= 2 and " " not in t and t not in STOPWORDS and not t.isdigit():
            out.append((_stem(t), w))
    return out


def topic_label(members, anchor):
    """The shared word, or the two-word phrase it sits in when most of the
    headlines use that phrase ('Rate hike', 'James Gunn'), in the spelling
    the headlines use most (ties: the best-ranked headline's)."""
    need = max(TOPIC_MIN, math.ceil(TOPIC_ANCHOR_SHARE * len(members)))
    phrases = Counter()
    spellings = {}       # key -> Counter of how it is written
    for m in members:
        words = _words(m["title"])
        seen = set()
        for (a, wa), (b, wb) in zip(words, words[1:]):
            if anchor in (a, b) and a != b and (a, b) not in seen:
                seen.add((a, b))
                phrases[(a, b)] += 1
                spellings.setdefault((a, b), Counter())[f"{wa} {wb}".lower()] += 1
        for t, w in words:
            if t == anchor:
                spellings.setdefault(anchor, Counter())[w] += 1
    best = max(phrases.items(), key=lambda kv: kv[1], default=(None, 0))
    key = best[0] if best[1] >= need else anchor
    if key not in spellings:
        return anchor
    # Counter.most_common keeps first-seen order on ties: the best-ranked headline
    label = spellings[key].most_common(1)[0][0]
    # Find it as written, with any hyphenated parts ("K-pop", "Spider-Man"):
    # the tokens above split on hyphens and drop one-letter pieces.
    # up to two small words between a phrase's words ("Brand [New] Day")
    core = r"(?:\W+[^\W_]+){0,2}?\W+".join(re.escape(w) for w in label.split())
    pattern = rf"(?<![\w-])(?:[^\W_]+-)*{core}(?:-[^\W_]+)*(?![\w-])"
    for m in members:
        hit = re.search(pattern, m["title"], re.I)
        if not hit or (key != anchor and hit.group(0).islower()):
            continue
        written = re.sub(r"[^\w'’-]+", " ", hit.group(0))
        if _shouted(written):
            continue        # "DOOMSDAY POPCORN BUCKET": look for a calmer headline
        label = written
        break
    else:
        if _shouted(label):
            label = label.title()
    return label[:1].upper() + label[1:]


def _shouted(text):
    """All capitals and longer than an acronym ('RBI', 'NASA' are fine)."""
    letters = re.sub(r"[^A-Za-z]", "", text)
    return text.isupper() and len(letters) > 4


def _anchor(members, share):
    """The specific word most of a group's headlines share, or None."""
    need = max(TOPIC_MIN, math.ceil(TOPIC_ANCHOR_SHARE * len(members)))
    counts = Counter(t for m in members for t in m["_tokens"])
    beat = TOPIC_SECTOR.get(members[0].get("sector"), frozenset())
    ok = [(c, -share.get(t, 0.0), t) for t, c in counts.items()
          if c >= need and t not in TOPIC_GENERIC and t not in beat
          and share.get(t, 0.0) <= TOPIC_DAY_CAP]
    if not ok:
        return None
    # most headlines first, then the rarer word across the day, then a stable order
    return min(ok, key=lambda x: (-x[0], -x[1], x[2]))[2]


def _average_link(sims, threshold):
    groups = [[i] for i in range(len(sims))]
    while len(groups) > 1:
        best, pair = threshold, None
        for a in range(len(groups)):
            for b in range(a + 1, len(groups)):
                s = float(sims[groups[a]][:, groups[b]].mean())
                if s >= best:
                    best, pair = s, (a, b)
        if pair is None:
            break
        a, b = pair
        groups[a] += groups.pop(b)
    return groups


def find_topics(candidates, share):
    """
    Topics among candidates (stories in score order, each with _vec): groups
    of TOPIC_MIN+ stories that are about one subject.

    1. Average-linkage clustering of headline embeddings at TOPIC_LINK.
    2. A group needs a specific word in most of its headlines (_anchor); a
       group without one is a format ("...trailer") or a sector ("AI ...")
       and is dropped. Stories in it without the word must be close to the
       rest (TOPIC_LOOSE_MEMBER) or leave.
    3. Stories left over that do carry a topic's word join it if they are
       reasonably close (TOPIC_ATTACH): "India bonds bolted in place as Fed
       decision looms" is a Fed story worded unlike the others.

    Returns lists of members in score order, best-ranked topic first, each
    with its anchor word as the list's .anchor attribute (see _Topic).
    """
    if len(candidates) < TOPIC_MIN:
        return []
    import numpy as np
    vecs = np.stack([c["_vec"] for c in candidates])
    sims = vecs @ vecs.T

    topics = []
    for group in _average_link(sims, TOPIC_LINK):
        if len(group) < TOPIC_MIN:
            continue
        anchor = _anchor([candidates[i] for i in group], share)
        if anchor is None:
            continue
        with_word = [i for i in group if anchor in candidates[i]["_tokens"]]
        kept = [i for i in group if i in with_word or
                float(sims[i, [j for j in with_word if j != i]].mean()) >= TOPIC_LOOSE_MEMBER]
        if len(kept) >= TOPIC_MIN:
            topics.append(_Topic(anchor, kept))

    taken = {i for t in topics for i in t}
    for i in range(len(candidates)):
        if i in taken:
            continue
        fits = [(float(sims[i, t].mean()), k) for k, t in enumerate(topics)
                if t.anchor in candidates[i]["_tokens"]]
        best = max(fits, default=(0.0, None))
        if best[0] >= TOPIC_ATTACH:
            topics[best[1]].append(i)

    out = []
    for t in sorted(topics, key=min):
        members = _Topic(t.anchor, [candidates[i] for i in sorted(t)])
        out.append(members)
    return out


class _Topic(list):
    """A list of members that remembers the word holding it together."""
    def __init__(self, anchor, members):
        super().__init__(members)
        self.anchor = anchor


def distinct_stories(ranked):
    """Stories in score order, skipping any too close to one already kept:
    the candidates for headline slots (see select_top)."""
    out = []
    for it in ranked:
        if not any(_too_close(it, d, True, None) for d in out):
            out.append(it)
    return out


def select_slots(ranked, n, share, prefix="topic"):
    """
    Fill n headline slots like select_top, except that a pile-up -- a topic
    (find_topics) with TOPIC_MIN+ stories among the n that would be shown --
    takes one slot, where its best story ranks, and brings all its stories
    with it. That frees the slots it used to fill for other news.

    Returns (top, rest, topics):
      top    : stories in slot order; a topic's members are consecutive and
               carry "topic": its id
      rest   : everything else, in score order -- nothing is dropped
      topics : [{"id", "label", "size"}] for the topics that got a slot

    Without embeddings there are no topics, and the result is select_top's.
    """
    if not ranked or not all("_vec" in it for it in ranked):
        top, rest = select_top(ranked, n)
        return top, rest, []

    distinct = distinct_stories(ranked)
    # Only a pile-up becomes a topic: TOPIC_MIN+ of its stories would have
    # filled headline slots on their own. Three unrelated OpenAI stories spread
    # down the page are news, not a pile-up, and stay as they are.
    would_show = {id(it) for it in distinct[:n]}
    groups = [g for g in find_topics(distinct[:TOPIC_POOL], share)
              if sum(id(m) in would_show for m in g) >= TOPIC_MIN]
    group_of = {id(m): k for k, g in enumerate(groups) for m in g}

    slots, placed = [], set()
    for it in distinct:
        if len(slots) >= n:
            break
        k = group_of.get(id(it))
        if k is None:
            slots.append([it])
        elif k not in placed:
            placed.add(k)
            slots.append(groups[k])

    topics = []
    for slot in slots:
        if isinstance(slot, _Topic):
            tid = f"{prefix}-{len(topics) + 1}"
            for m in slot:
                m["topic"] = tid
            topics.append({"id": tid, "label": topic_label(slot, slot.anchor), "size": len(slot)})

    top = [it for slot in slots for it in slot]
    shown = {id(it) for it in top}
    rest = [it for it in ranked if id(it) not in shown]
    return top, rest, topics
