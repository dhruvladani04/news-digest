# Daily Digest

A five-sector daily news digest. A scheduled GitHub Action pulls ~71 public RSS
feeds at 05:50 IST, collapses the same story across outlets, ranks what survives,
and commits a JSON file. Netlify redeploys a static dashboard on that commit.

No server, no database, no API keys, no paid tier. Total running cost: zero.

**Sectors** — AI & Tech · Finance & Markets · Geopolitics & Defense ·
Startups, Science & Energy · Entertainment (Marvel/DC weighted)

---

## Table of contents

- [Architecture](#architecture)
- [Setup](#setup)
- [The pipeline](#the-pipeline)
- [Deduplication](#deduplication)
- [Ranking](#ranking)
- [Fetching against hostile networks](#fetching-against-hostile-networks)
- [TLS interception](#tls-interception)
- [Data contract](#data-contract)
- [Operations](#operations)
- [Sharing](#sharing)
- [Analytics](#analytics)
- [New site (web/)](#new-site-web)
- [Design decisions](#design-decisions)
- [Extending it](#extending-it)

---

## Architecture

Three moving parts, each of which can fail without taking the others down.

```mermaid
flowchart LR
    subgraph sched["⏰ GitHub Actions"]
        cron["cron 00:20 UTC<br/>= 05:50 IST"]
        fetch["fetch.py"]
        commit["git commit<br/>data/*.json"]
        cron --> fetch --> commit
    end

    subgraph web["🌐 Publishers"]
        rss[("~71 RSS feeds<br/>5 sectors")]
    end

    subgraph repo["📦 Repository"]
        data[("data/<br/>YYYY-MM-DD.json<br/>index.json")]
        static["public/<br/>html · css · js"]
    end

    subgraph host["▲ Netlify"]
        cdn["static CDN"]
    end

    rss -->|"HTTPS GET<br/>16 parallel"| fetch
    commit --> data
    data -->|"push triggers<br/>deploy"| cdn
    static --> cdn
    cdn -->|"fetch data/*.json"| browser["🖥️ Dashboard"]

    style sched fill:#1f3a5f,stroke:#4c9aff,color:#e6edf3
    style repo fill:#1a3a2e,stroke:#4ec9a0,color:#e6edf3
    style host fill:#3a2a1a,stroke:#e8b04b,color:#e6edf3
    style web fill:#2a2a3a,stroke:#b98ae0,color:#e6edf3
```

**Why static.** The dashboard reads a JSON file the build already produced. There
is no runtime dependency on anything — no database to go down, no API to rate
limit, no cold start. If the build fails, yesterday's page is still being served.

**Where a run happens.** Entirely inside one GitHub Actions job. The repository
is the database; git history is the backup.

---

## Setup

Five steps, roughly ten minutes.

```mermaid
flowchart TD
    A["1 · Push to a<br/>PUBLIC GitHub repo"] --> B["2 · Settings → Actions →<br/>Workflow permissions →<br/>Read and write"]
    B --> C["3 · Actions → Daily news digest<br/>→ Run workflow"]
    C --> D{"data/*.json<br/>committed?"}
    D -->|no| E["Check the run log.<br/>403 on push = step 2 missed"]
    E --> B
    D -->|yes| F["4 · Netlify → Import<br/>from GitHub → Deploy"]
    F --> G["5 · Actions → Validate feeds<br/>→ prune what genuinely fails"]
    G --> H["✅ Autonomous"]

    style A fill:#1f3a5f,stroke:#4c9aff,color:#e6edf3
    style H fill:#1a3a2e,stroke:#4ec9a0,color:#e6edf3
    style E fill:#3a1f1f,stroke:#e2795b,color:#e6edf3
```

```bash
git add . && git commit -m "initial commit"
git remote add origin git@github.com:<you>/news-digest.git
git push -u origin main
```

Make the repo **public** — public repos get unlimited Actions minutes, private
ones draw down your 2,000/month free allowance.

Step 2 is the one people miss. Without write permission the fetch succeeds and
the push fails with a 403, so the run goes red having done all the work.

Netlify reads `netlify.toml`, so build command and publish directory are already
configured. Nothing to fill in. Analytics is optional and off until you add one
environment variable; see [Analytics](#analytics).

---

## The pipeline

```mermaid
flowchart TD
    start(["fetch.py --hours 24"]) --> pool

    subgraph pool["ThreadPoolExecutor · 16 workers"]
        f1["feed 1"]
        f2["feed 2"]
        fn["… feed 71"]
    end

    pool --> gate{"HTTP ok?"}
    gate -->|"error"| rec["record in<br/>meta.failed_feeds<br/><i>run continues</i>"]
    gate -->|"200"| blk{"block page?"}
    blk -->|"yes"| rec
    blk -->|"no"| parse["feedparser"]

    parse --> filt["per-entry filter"]
    filt --> d1{"has title<br/>and link?"}
    d1 -->|no| drop["drop"]
    d1 -->|yes| d2{"has a date?"}
    d2 -->|no| drop
    d2 -->|yes| d3{"within window?<br/>not future-dated?"}
    d3 -->|no| drop
    d3 -->|yes| clean["clean summary:<br/>strip HTML, unescape,<br/>drop CMS boilerplate,<br/>truncate at sentence"]

    clean --> split["partition by sector"]
    split --> dedupe["dedupe<br/><i>see below</i>"]
    dedupe --> score["score + sort"]
    score --> emit["top 10 + next 25<br/>per sector"]

    emit --> guard{"zero stories<br/>overall?"}
    guard -->|yes| abort["exit 1, write nothing<br/><i>yesterday stays live</i>"]
    guard -->|no| write["data/YYYY-MM-DD.json<br/>data/latest.json<br/>data/index.json"]

    style abort fill:#3a1f1f,stroke:#e2795b,color:#e6edf3
    style rec fill:#3a2a1a,stroke:#e8b04b,color:#e6edf3
    style write fill:#1a3a2e,stroke:#4ec9a0,color:#e6edf3
```

Two guards worth calling out.

**A dead feed never fails the run.** It is recorded in `meta.failed_feeds` and
skipped. Losing one source should not cost you the other seventy.

**An empty digest is never written.** If a run collects zero stories — network
partition, DNS failure, a bad edit to `feeds.py` — it exits non-zero *before*
touching `data/`. The previous day's file stays on disk and the site keeps
serving it. Failing loudly while degrading gracefully.

---

## Deduplication

Ten outlets carrying the same story should appear once, not ten times. Outlets
reword headlines freely, so exact or near-exact matching is not enough — the
old rule (word Jaccard ≥ 0.62) left days like 10 Nov 2026 with **all ten**
Entertainment cards on the Gunn/Safran exit, and the corroboration bonus then
pushed every fragment up the list.

Dedupe now judges *meaning* with a small sentence-embedding model and uses word
overlap as a second opinion. Then a looser pass keeps the headline slots varied.

```mermaid
flowchart TD
    inp["stories in one sector<br/><i>coupon / deal pages already dropped</i>"] --> sortd["sort by tier asc,<br/>then summary length desc"]
    sortd --> p1["<b>Pass 1 — exact</b><br/>same canonical URL"]
    p1 --> emb["embed every headline<br/>all-MiniLM-L6-v2 via fastembed<br/><i>384-d vector, no text generated</i>"]
    emb --> p2{"<b>Pass 2 — same story as a cluster's leader?</b><br/>cosine ≥ 0.76<br/>or cosine ≥ 0.70 and words ≥ 0.30<br/>or cosine ≥ 0.60 and words ≥ 0.50<br/><i>vetoed if a template with a swapped subject</i>"}
    p2 -->|yes| join["join that cluster"]
    p2 -->|no| new["start a new cluster"]
    join --> p3["<b>Pass 3</b> — merge clusters whose<br/>average headlines ≥ 0.80"]
    new --> p3
    p3 --> face["one card per cluster:<br/>best-tier, most typical headline<br/>EARLIEST timestamp<br/>distinct outlets → also_in"]
    face --> score["score_all()"]
    score --> top{"<b>select_top</b><br/>skip any story ≥ 0.60 similar<br/>to one already in the top 10"}
    top --> shown["top 10"]
    top --> more["everything else, in score order,<br/>behind 'show more'"]

    style p2 fill:#1f3a5f,stroke:#4c9aff,color:#e6edf3
    style top fill:#1f3a5f,stroke:#4c9aff,color:#e6edf3
    style shown fill:#1a3a2e,stroke:#4ec9a0,color:#e6edf3
```

**Why embeddings, and why not an LLM.** An embedding model turns a headline into
a vector; it never writes anything, so it cannot put a wrong sentence on the
page — the reason the pipeline has no LLM still holds. It runs on the Actions
runner (ONNX, no torch, no API key), the 87 MB model is cached between runs,
and a day's headlines embed in a few seconds. "David Corenswet is uncertain about
his Superman future after James Gunn's DC exit" and THR's "David Corenswet on His
Future as Superman After James Gunn's DC Studios Exit" score 0.95; the word rule
gave them 0.5.

**Why word overlap still matters.** Embeddings rate *templates* as similar:
"Fibe Sets ₹170–₹179 IPO Price Band…" vs "OYO Parent PRISM Sets ₹12-13 IPO Price
Band…" (0.65), "2026 U.S. Senate Election Results" vs "…House Election Results"
(0.82). Two vetoes catch those: a short headline that differs by one swapped word
is never merged, and below 0.76 neither is a pair that shares everything except
1–3 words on each side — those few words are the story. Word overlap is
IDF-weighted over the day's headlines and measured against the *shorter* headline,
so a long headline is not punished for extra detail.

**Leader clustering, not chaining.** A story joins a cluster only if it matches
the cluster's leader (or matches a member and stays close to the leader).
Transitive linking would chain the announcement, the analysis and the reaction
pieces into one blob. Pass 3 then reunites clusters a big story split into, by
comparing cluster averages, which do not drift.

**Merge rules.** The *earliest* timestamp is kept — that is when the story broke.
The face of the cluster is the best-tier member whose headline is most typical of
the cluster (not the longest summary, which on 10 Nov picked an analysis piece).
Outlets are counted once each: `outlet_key()` folds "The Hollywood Reporter" /
"Hollywood Reporter" and "/Film" / "SlashFilm" together, so corroboration is not
double-counted.

**Diversity.** Merging is strict on purpose. Different articles about one event —
results, explainer, live blog — stay separate stories, but `select_top` lets only
one of them into the ten headline slots. The others lead the "show more" list.

**How the thresholds were set.** 124 borderline headline pairs from the archive
were labelled by hand (the hard middle; clear duplicates score 0.85+). On that set
the old rule found 10 of 71 duplicates with 10 false merges; the current rules find
41 with 4, all near-misses inside one franchise. Most misses are "same event,
different angle", which the diversity pass handles.

**If the model is unavailable** (fastembed missing, Hugging Face down, or
`DIGEST_EMBEDDINGS=off`) the run logs a warning and dedupes on word overlap alone
(≥ 0.55 with 4+ shared words). `meta.dedupe` records which mode built the day.

**Tuning.** The `MERGE_*` and `DIVERSITY_*` constants at the top of `rank.py`.
After changing one, replay the archive and run the tests:

```bash
python scripts/replay_dedupe.py 2026-11-10 2026-12-07   # before/after per sector
python scripts/replay_dedupe.py --all --summary
python -m pytest -q
```

---

## Ranking

Every story gets a score; highest first within its sector.

```mermaid
flowchart LR
    subgraph signals["score components"]
        direction TB
        T["<b>Source tier</b><br/>1 → 6.0 · 2 → 3.5 · 3 → 1.5"]
        R["<b>Recency</b><br/>5.0 × 0.5^(age/12h)<br/>max 5.0"]
        C["<b>Corroboration</b><br/>4.0 × extra outlets<br/>capped at 16.0"]
        K["<b>Keywords</b><br/>1.0–5.0, per sector rules"]
    end
    signals --> sum(("Σ")) --> sort["sort desc<br/>tie-break on published"]
    sort --> top["top 10 shown"]
    sort --> more["next 25 behind<br/>'show more'"]

    style C fill:#1f3a5f,stroke:#4c9aff,color:#e6edf3
    style sum fill:#1a3a2e,stroke:#4ec9a0,color:#e6edf3
```

| Signal | Weight | Rationale |
|---|---:|---|
| Source tier | 6.0 / 3.5 / 1.5 | wires and primary sources over aggregators. 14 feeds are tier 1, 32 tier 2, 25 tier 3 |
| Recency | ≤ 5.0, 12h half-life | a 12-hour-old story scores half a fresh one |
| Corroboration | 4.0 per extra outlet, cap 16.0 | **weighted heaviest on purpose** |
| Keywords | 1.0–5.0 | 23 sector-specific rules; Marvel/DC score 5.0 in Entertainment |

**Why corroboration dominates.** Without a language model in the loop, the
strongest available evidence that a story matters is that many independent
newsrooms independently decided to run it. Eleven outlets covering the same
Superman story is a far better signal than any keyword list. The cap exists so a
single viral item cannot bury everything else.

**If you dislike that behaviour** — say it crowds out good single-source
reporting — lower `CORROBORATION_BONUS` in `rank.py`. All the knobs sit at the
top of that file, deliberately.

### Topics

On 9 Dec 2026 seven of Finance's ten headline slots were markets waiting for the
Fed: different articles from different desks, none close enough to merge as one
story, together crowding out everything else. `select_slots` now gives such a
pile-up **one slot**, where its best story ranks, with all its stories inside;
the dashboard shows the best one and "Show the other 9". The freed slots go to
other news (that morning: a Houthi strike on Riyadh, Spotify layoffs).

A group of stories is a topic when all three hold:

| Rule | Why |
|---|---|
| Headline embeddings cluster at ≥ 0.35 average similarity | subject, loosely |
| 60%+ of the headlines share a specific word, in ≤ 12% of the day's headlines | embeddings also cluster by format: five unrelated trailers look alike to them. "Trailer", "stocks", "AI", "reveals" — and in Entertainment the Marvel/DC names, which are weighted up on purpose — cannot hold a topic |
| 3+ of its stories would have been shown anyway | it is a pile-up. Three unrelated OpenAI stories spread down the page stay as they are |

Stories without the shared word must stay close to the rest (≥ 0.40), and
stories with it that the clustering missed join at ≥ 0.28. The label is the
shared word or phrase as the headlines write it: "Fed", "Rate hike", "K-pop".

Across the Aug–Dec 2026 archive (126 days) this makes 146 topics, about one
sector-day in four: mostly Finance (65: "Fed", "Rate hike", "RBI", "Oil"), then
AI & Tech (35), Geopolitics (30), Entertainment (10, single films such as
"Brand New Day") and Science (6).
Known miss: "Investors bet on higher interest rates into 2029" is a Fed story
that never says Fed, and is no closer to the others than unrelated news is.
To see what the rules do after changing a knob:

```bash
python scripts/replay_dedupe.py --all --topics
```

---

## Fetching against hostile networks

Publishers and middleboxes break naive feed fetchers in several distinct ways,
and each needs a *different* answer. `http_client.py` reads the first error and
tries only the fallbacks that could plausibly fix that specific error.

```mermaid
flowchart TD
    A["GET · browser User-Agent"] --> B{"outcome"}

    B -->|"200"| OK(["✅ parse"])
    B -->|"403 · 406 · 451"| ID["retry as<br/><b>feed reader</b> UA"]
    B -->|"cert not trusted"| TS["retry against<br/><b>OS trust store</b>"]
    B -->|"other SSL error"| TLS["retry with<br/><b>relaxed ciphers</b>"]
    B -->|"429 · 5xx"| BO["urllib3 backoff<br/>honours Retry-After"]
    B -->|"404 · 410 · timeout"| STOP(["❌ fail now"])

    ID --> C{"ok?"}
    C -->|yes| OK
    C -->|no| TLS2["relaxed ciphers"] --> D{"ok?"}
    D -->|yes| OK
    D -->|no| STOP

    TS --> E{"ok?"}
    E -->|yes| OK
    E -->|no| STOP
    TLS --> F{"ok?"}
    F -->|yes| OK
    F -->|no| STOP
    BO --> B

    style OK fill:#1a3a2e,stroke:#4ec9a0,color:#e6edf3
    style STOP fill:#3a1f1f,stroke:#e2795b,color:#e6edf3
```

| Error | Fallback | Why that one |
|---|---|---|
| `403` `406` `451` | feed-reader User-Agent | a UA containing `python-requests` is the most widely blocked signature there is; many publishers block generic clients on `/feed/` but explicitly allow Feedly |
| untrusted certificate | OS trust store, **once** | a *trust* problem — no User-Agent or cipher list can make an untrusted chain trusted |
| other SSL errors | relaxed ciphers, **once** | a *handshake* problem — some servers negotiate in ways OpenSSL 3 refuses by default |
| `429` `5xx` | exponential backoff | transient; honours `Retry-After` |
| `404` `410` timeout | none — fail immediately | a missing feed will not appear under a different User-Agent |

**Three things make this fast rather than slow.** Retrying a certificate failure
through every rung originally cost ~40 seconds per feed:

1. `connect=0` on the retry policy. urllib3 classifies a TLS failure as a
   connection error and would otherwise retry it three times with backoff.
2. Error-directed routing — a cert failure never tries cipher relaxation,
   because ciphers cannot fix trust.
3. **Never varying the User-Agent on a TLS failure.** The User-Agent is sent
   *after* the handshake completes, so it cannot possibly influence one. Those
   attempts were pure latency on a hopeless case.

Result: ~40s → ~1s per failing feed.

**Verification is never disabled.** Certificate and hostname checking stay on at
every rung. The OS-trust path changes *which* CAs are trusted, never *whether*
trust is checked. Feeds rescued by a fallback are recorded in
`meta.fallback_strategies`, so fragile sources are visible.

---

## TLS interception

Symptom: a group of related sites fail with a certificate error, your browser
opens them fine, and CI has no trouble at all.

```
SSLCertVerificationError('A certificate chain processed, but terminated in a
root certificate which is not trusted by the trust provider.')
```

Trust backends word the same failure differently. OpenSSL (what `certifi` uses)
says *unable to get local issuer certificate*; Windows CryptoAPI says
*terminated in a root certificate which is not trusted*. Either way the chain is
well-formed — the question is **who signed it**.

```mermaid
flowchart TD
    A["certificate rejected"] --> B{"fails against<br/>certifi only?"}
    B -->|yes| C["truststore fixes it<br/><i>already a dependency</i>"]
    B -->|"no — fails against<br/>the OS store too"| D["the chain is being<br/><b>replaced in transit</b>"]
    D --> E["scripts/diagnose_tls.py"]
    E --> F{"issuer is a<br/>public CA?"}
    F -->|yes| G["not interception —<br/>look elsewhere"]
    F -->|no| H["<b>named:</b> antivirus,<br/>firewall, proxy or ISP"]
    H --> I{"who controls it?"}
    I -->|"you — antivirus"| J["disable HTTPS scanning"]
    I -->|"someone else —<br/>FortiGate, Zscaler…"| K["different network,<br/>ask the admin,<br/>or just rely on CI"]

    style D fill:#3a1f1f,stroke:#e2795b,color:#e6edf3
    style H fill:#3a2a1a,stroke:#e8b04b,color:#e6edf3
    style C fill:#1a3a2e,stroke:#4ec9a0,color:#e6edf3
```

```bash
uv add cryptography          # optional, for exact issuer names
uv run python scripts/diagnose_tls.py
```

It reads the certificate actually presented by failing hosts, compares against a
control group of working hosts, and prints the issuer. Real output from a
FortiGate 60F doing category-based inspection:

```
Hosts that failed validation
  MITM www.cbr.com          3401B  issued by Fortinet (FGT60FTK22099U2H)
  MITM screenrant.com       3455B  issued by Fortinet (FGT60FTK22099U2H)
Hosts that validated fine (control group)
  ok   www.bbc.co.uk        2042B  issued by GlobalSign nv-sa
  ok   variety.com           923B  issued by Let's Encrypt (YE1)
```

One appliance signing every failing host while the control group gets normal
public CAs. Note the certificate sizes: five unrelated publishers within 54 bytes
of each other is one issuer working from one template.

**Importing the appliance's root CA is not a fix.** It silences the certificate
error, but if the appliance is *blocking* rather than merely inspecting, you then
receive its block page over a nicely trusted connection — HTTP 200, HTML body,
zero entries. `looks_like_block_page()` catches those before feedparser sees
them and reports `blocked by a network filter (not the publisher)`, so a censored
source is never mistaken for a quiet news day.

**There is deliberately no `--insecure` flag**, for exactly that reason.

None of this affects production. GitHub-hosted runners are not behind your
network's middleboxes.

---

## Data contract

One file per day, plus an index. The dashboard reads nothing else.

```
data/
├── index.json          { updated, latest, dates[] }   ← date picker
├── latest.json         copy of the newest digest       ← fast first paint
└── YYYY-MM-DD.json     the digest                      ← permanent archive
```

```jsonc
{
  "date": "2026-08-06",
  "generated_at": "2026-08-06T05:52:11+05:30",   // IST
  "window_hours": 24,
  "sectors": [
    {
      "id": "entertainment",
      "name": "Entertainment",
      "blurb": "Film, television and the comic-book universes",
      "count": 47,                    // unique stories after dedupe
      "top":  [ /* 10 headline slots: Story objects; a topic's stories
                   sit together in one slot, so top can hold more than 10 */ ],
      "more": [ /* next 25 */ ],
      "topics": [                     // pile-ups grouped into one slot; [] most days
        { "id": "finance-1", "label": "Fed", "size": 10 }
      ]                               // absent in digests before Dec 2026
    }
  ],
  "meta": {
    "feeds_total": 71,
    "feeds_ok": 56,
    "failed_feeds": [ { "feed": "CBR", "error": "SSL: untrusted certificate" } ],
    "items_fetched": 812,             // before dedupe
    "items_published": 174,
    "commerce_filtered": 9,           // coupon / deal pages dropped
    "dedupe": "embeddings+words",     // or "words only" if the model failed
    "per_feed": { "BBC World": 38 },
    "fallback_strategies": { "Business Standard": "legacy-tls" }
  }
}
```

**Story object:**

```jsonc
{
  "title": "Marvel Studios sets release date for new Avengers film",
  "url": "https://variety.com/...",           // as published, for the link
  "canonical_url": "https://variety.com/...", // normalised, for dedupe
  "source": "Variety",
  "feed": "Variety",                          // differs when via Google News
  "tier": 2,
  "sector": "entertainment",
  "author": "Staff Reporter",
  "published": "2026-08-06T04:12:00+00:00",   // UTC, earliest seen
  "summary": "…",                             // publisher's own, ≤420 chars;
                                              // "" when it only repeated the headline
  "also_in": ["ScreenRant", "CBR"],           // other distinct outlets, from dedupe
  "also_links": [                             // each of those outlets' own article,
    { "source": "ScreenRant",                 // for the "choose outlet" picker;
      "url": "https://screenrant.com/…",      // absent in digests before Dec 2026
      "title": "…" }                          // (those cards open directly)
  ],
  "corroboration": 3,                         // 1 + len(also_in)
  "topic": "finance-1",                       // only on a topic's stories, all in top
  "tags": ["Marvel"],
  "score": 29.07
}
```

Fields prefixed `_` are internal and stripped before serialisation — asserted in
the test suite.

---

## Operations

### Running locally

```bash
uv add -r requirements.txt                      # once

uv run python scripts/fetch.py --dry-run        # fetch + report, write nothing
uv run python scripts/fetch.py                  # build today
uv run python scripts/fetch.py --hours 48       # wider window (Mondays)

mkdir public\data
copy data\*.json public\data\
uv run python -m http.server -d public 8000     # localhost:8000
```

Plain pip works identically — drop the `uv run` prefix.

### On-time runs

GitHub starts scheduled workflows when it has capacity, and on this repo that has
meant anything from 03:00 to 14:00 IST. For a digest that is ready at 05:50, trigger
the workflow from an external scheduler instead and keep the GitHub cron as a
fallback (it skips itself when today's file already exists):

1. Create a fine-grained personal access token: this repository only,
   permission **Actions: Read and write**. Nothing else.
2. In a free scheduler such as cron-job.org, add a job for **00:20 UTC** daily:
   - `POST https://api.github.com/repos/<owner>/<repo>/actions/workflows/daily.yml/dispatches`
   - headers: `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`
   - body: `{"ref":"main"}`
3. Use the scheduler's "test run" and confirm a run appears under **Actions**.

The token can only start workflows in this repo; rotate it when it expires.

### Feed health

```bash
uv run python scripts/validate_feeds.py             # colour-coded per feed
uv run python scripts/validate_feeds.py --verbose   # full error text
uv run python scripts/validate_feeds.py --json h.json
```

Also runs in CI — **Actions → Validate feeds** — weekly on Sundays and on
demand, writing a table into the run summary.

> **Prune based on the CI result, not your laptop.** SSL and 403 failures are
> frequently local. The daily job runs on GitHub's network; that is the verdict
> that matters.

### Runbook

| Symptom | Cause | Fix |
|---|---|---|
| Workflow red, `403` on push | write permission not granted | Settings → Actions → Workflow permissions → Read and write |
| Workflow green, site unchanged | no new stories, so no commit | expected — check `meta.items_published` in the log |
| `exit 1, refusing to write` | zero stories collected | check `failed_feeds`; usually a network blip, site keeps serving yesterday |
| One sector suddenly thin | feeds rotted | run Validate feeds; add replacements |
| Digest arrives late | GitHub cron drift — has started anywhere from 03:00 to 14:00 IST | set up the external trigger in "On-time runs" |
| `dedupe: words only` in the log | embedding model failed to load | check the warning line; the digest still builds, with more duplicates |
| Netlify build fails on first deploy | `data/` empty | run the digest workflow once first; `netlify.toml` tolerates it either way |
| `share images skipped` in the Netlify log | `npm ci` or `share/build.mjs` failed | the digest still deployed; read the lines above it, run `cd share && npm test` |
| Shared link previews show an old picture | the social site cached it | images redraw on every deploy; most sites refetch within a day |
| Feeds fail locally, fine in CI | TLS interception | `scripts/diagnose_tls.py` — see above |

### Cost and limits

| Resource | Usage | Free tier |
|---|---|---|
| Actions minutes | ~2 min/day | unlimited on public repos |
| Netlify builds | ~30/month | 300/month |
| Netlify bandwidth | negligible | 100 GB/month |
| Netlify build time | ~25 s extra for share images | 300 min/month |
| Umami Cloud events | a few hundred a day at today's audience | 100K/month (Hobby) |
| Repo size | see below | 1 GB soft limit |

**Archive growth**, measured against the real story shape rather than guessed:

| | |
|---|---:|
| bytes per story (420-char summary dominates) | ~960 |
| stories per day (5 sectors × 35) | 175 |
| per day | ~165 KB |
| per year, uncompressed | ~59 MB |
| per year, as git stores it | ~13 MB |

Comfortable for well over a decade against GitHub's 1 GB soft limit, and the
daily JSON the browser downloads is ~165 KB — fine, but not nothing on mobile.

If you ever want it smaller, the levers in order of effect: drop `MORE_N` from
25 (the "show more" tail is most of the bytes), cut `SUMMARY_CHARS` from 420, or
stop emitting `canonical_url` in the output — it exists for deduplication and
the dashboard never reads it.

---

## Sharing

Every day in the archive has a share picture and a link that shows it.

```
https://<site>/d/2026-12-09/      link-preview page; people are sent on to /?date=2026-12-09
https://<site>/share/2026-12-09.png  1200x630 picture of that day
```

The **Share** button in the dashboard opens a sheet with the picture, *Copy link*,
*Download image*, and the phone's own share sheet where the browser has one.

**How it is made.** `share/build.mjs` runs in the Netlify build. For each date in
`data/index.json` it draws the day with `share/skyline.mjs` (an SVG: one block of
columns per sector, height = outlets on a log scale, white-gold lid = rank on the
digest's score) and renders it with resvg and the bundled Schibsted Grotesk font.
126 days take about 20 s. Nothing is committed: the pictures and preview pages
are rebuilt on every deploy, so a change to the design reaches the whole archive.

**Why a separate page per day.** Link previews are read by crawlers that do not run
JavaScript, so the tags must be in the HTML at the URL being shared. The dashboard
is one page that picks the day in JavaScript; `/d/<date>/` is a tiny static page
with that day's tags, which forwards people with a script (not a meta refresh,
which some crawlers follow to the home page's tags).

**Height scale.** Full height is 16 outlets, not the day's loudest story, so a
quiet day looks quiet next to a loud one.

```bash
cd share
npm ci
npm test                                     # 11 tests
node build.mjs --out ../public               # writes public/share/ and public/d/ (git-ignored)
```

`skyline.mjs` has no dependencies and does no I/O, so the planned Next.js build can
import it unchanged.

---

## Analytics

[Umami Cloud](https://umami.is) on the free Hobby plan: 100K events a month and six
months of history. It sets no cookies and stores nothing on the reader's device, so
there is no consent banner, and browsers that send Do Not Track are not counted.

**Turning it on.** Create a website in Umami Cloud, then in Netlify go to *Site
configuration → Environment variables* and add `UMAMI_WEBSITE_ID`. The next deploy
switches it on. It is only ever on for production deploys: previews and local runs
send nothing. To watch events while developing, run
`localStorage.digestTrackDebug = "1"` in the console; they are logged there.

**What is counted.** Page views come from Umami itself. The dashboard adds:

| Event | Data | Answers |
|---|---|---|
| `story_open` | `from`: card / picker, `sector` | do people leave to read, and from which sectors? |
| `picker_open` | `sector`, `outlets` | is the outlet choice used? |
| `day_change` | `via`: button / key / menu | is the archive used, and how? |
| `sector_jump` | `via`: chip / key | are the sector shortcuts used? |
| `more_open` | `sector` | is the "show more" tail worth its bytes? |
| `theme_toggle` | `to` | — |
| `share_open` | `latest` | how often does someone think of sharing? |
| `share` | `method`: copy / native / download | which way do they share? |
| `share_arrival` | `latest` | do shared links bring people in? |

The new site at `/new/` (see [New site (web/)](#new-site-web)) sends the same events,
with `story_open` `from` = card / picker / probe and `day_change` `via` = button / key /
history, and adds:

| Event | Data | Answers |
|---|---|---|
| `landscape_select` | `via`: click / row / strip / key | is the landscape used to explore? |
| `topic_open` | `label` | do readers open grouped topics? |
| `briefing_start` | — | is the briefing found? |
| `briefing_stop` | `at`: stop 1–5 | where do people give up on it? |
| `briefing_complete` | — | how many reach story 5? |
| `how_open` | — | does anyone read how it works? |

**The number that matters** is readers who come back four or more days a week:
a daily digest is working when it becomes a habit. Umami counts visitors without
cookies, so its returning-visitor figures are estimates; read them as a trend, not
an exact count.

---

## New site (web/)

The landscape redesign lives in `web/`: a Next.js app, statically exported, served
at `/new/` beside the current dashboard until it replaces it. The day's stories are
drawn as a 3D landscape (one column per story; height is how many outlets ran it,
glow is the digest's rank) above the same ranked list. It reads the same files as
the dashboard (`data/<date>.json`, `data/index.json`, see [Data contract](#data-contract))
and changes nothing in the pipeline. The spec is
`docs/superpowers/specs/2026-12-12-landscape-site.md`.

**How it is built and served.** `next build` reads `data/` at build time and writes
one static page per day (`out/<date>/index.html`) plus the front page (the newest
day), each with its own link preview: title, the day's finding, and the share
picture `share/build.mjs` draws (`/share/<date>.png`, see [Sharing](#sharing)).
Netlify's build (`netlify.toml`, step 3) copies `web/out` to `public/new/`; if that
step fails the current dashboard still deploys. In the browser, changing day
fetches `/data/<date>.json` and redraws in place with a real URL. The 3D scene
(three.js) loads after the page and falls back to a flat skyline without WebGL.

**Running it.**

```bash
cd web
npm ci
npm run dev          # http://localhost:3000/new/ (copies data/ to public/data first)
npm test             # unit tests (Vitest)
npx playwright test  # builds, serves out/ like Netlify on :4321, drives Chrome
```

The e2e tests need Google Chrome installed (`channel: "chrome"`). They build with
`NEXT_PUBLIC_E2E=1`, which exposes the scene as `window.__landscape` for the tests;
production builds never set it.

**Keyboard.** Tab into the landscape, arrows move between columns, Home/End, Enter
goes to the story's link, Esc clears. Anywhere on the page: ← → change day, T theme,
P plays the briefing, J/K move through the list.

**Moving it from `/new/` to `/`.**

1. In `web/next.config.ts` set `BASE_PATH = ""`.
2. In `netlify.toml`, step 3: copy `web/out/*` into `public/` instead of
   `public/new/`, after the data and share steps, so `public/data/` and
   `public/share/` stay. Point the not-found redirect at `/*` → `/404.html` and the
   immutable cache header at `/_next/static/*`.
3. Delete the old dashboard (`public/index.html`, `app.js`, `style.css`,
   `analytics.js`) and stop `share/build.mjs` writing `public/d/`: every day's own
   page now carries its link preview, so old `/d/<date>/` links can redirect to
   `/<date>/`.
4. In `web/e2e/serve.mjs` serve `out/` at `/`, and update the e2e URLs.

---

## Design decisions

**Static JSON over a database.** The read pattern is "one day's digest, occasionally
an older one" — a file per day serves that perfectly. Git gives free versioning,
free backup and a free audit trail. A database would add an operational surface
with nothing to show for it.

**Commit the data into the repo.** It makes each build reproducible and each
day's output diffable, and it is what triggers the Netlify deploy. The tradeoff
is repo growth — ~13 MB/year as git stores it, so roughly a decade of headroom
against the 1 GB soft limit. If that ever became a problem the fix is to prune
old files from `data/`; the dashboard reads `index.json`, so it simply stops
offering dates that no longer exist.

**RSS only, no news API.** Free tiers cap at ~100 requests/day and often delay
24 hours. 71 publisher feeds cost nothing, have no quota, and come straight from
the source.

**Publisher summaries only, never scraped article text.** What publishers put in
their own feeds is what feeds are for. Scraping full article text to republish
would be a copyright problem, and it would break constantly against paywalls and
bot protection.

**No LLM in the pipeline.** It was a real option — better summaries, genuine
editorial judgement — but it introduces an API key, a per-run cost, latency, and
a failure mode that is hard to detect (a plausible-sounding wrong summary).
Corroboration counting gets most of the signal deterministically. Easy to add
later at the `score_all()` boundary if you want it.

**Embeddings for dedupe are not an exception to that.** The model only maps
headlines to vectors for comparison; nothing it produces is shown to a reader.
It is free, deterministic, runs on the runner, and the pipeline degrades to word
overlap if it ever fails to load.

**Vanilla JS, no framework.** The dashboard fetches one JSON file and renders
list items. React would add a build step, a toolchain and ~40 KB to do that.

**Fail loudly, degrade gracefully.** One feed dying is absorbed silently and
recorded. Every feed dying stops the write entirely so yesterday's good digest
survives. The distinction between those two cases is the whole design.

---

## Extending it

**Add a feed** — append to the right block in `scripts/feeds.py`:

```python
("Name", "https://example.com/feed/", "ai_tech", 2),   # name, url, sector, tier
```

Then `uv run python scripts/validate_feeds.py` to confirm it resolves. Tier
drives ranking weight, so be honest about it.

**Add a sector** — append to `SECTORS` in `feeds.py`, add feeds tagged with the
new id, add a keyword block in `rank.py`, and add a `.s-<id>` accent colour in
`public/style.css`. The dashboard builds its navigation from the data, so
nothing else needs touching.

**Change the schedule** — `cron` in `.github/workflows/daily.yml`. It is UTC, so
subtract 5:30 for IST. For a second run at 18:00 IST (12:30 UTC), add a second
entry rather than trying to express both in one expression:

```yaml
on:
  schedule:
    - cron: "20 0 * * *"     # 05:50 IST
    - cron: "30 12 * * *"    # 18:00 IST
```

Both runs write to the same IST date file, so the evening one supersedes the
morning digest rather than creating a second entry.

**Tune ranking** — constants at the top of `rank.py`. The two worth touching
first are `CORROBORATION_BONUS` and the `MERGE_*` / `DIVERSITY_*` dedupe knobs
(see Deduplication for how to replay the archive after a change).

**Add an LLM summary layer** — hook in after `score_all()` in `fetch.py`, where
you have a ranked list per sector. Write the result into a new field; the
dashboard ignores fields it does not know.

### Layout

```
.github/workflows/
  daily.yml              05:50 IST build + commit
  validate.yml           weekly + on-demand feed health
  test.yml               pytest, plus the share/ tests, on every push to the code
scripts/
  fetch.py               pipeline entry point
  feeds.py               feed registry — edit this to add sources
  rank.py                dedupe + scoring + headline-slot diversity
  similarity.py          headline embeddings (fastembed), with fallback
  replay_dedupe.py       re-run dedupe on archived days, offline
  http_client.py         hardened fetching, error-directed fallbacks
  validate_feeds.py      feed health check
  diagnose_tls.py        identifies TLS interception
tests/                   dedupe tests built from archived headlines
data/                    generated; one file per day, permanent
public/                  dashboard — index.html, app.js, style.css, analytics.js
share/                   share pictures + link-preview pages, built on deploy (Node)
  skyline.mjs            draws one day as a 1200x630 SVG
  build.mjs              renders every day, finishes index.html for the deploy
  fonts/                 Schibsted Grotesk (SIL Open Font License, OFL.txt)
netlify.toml             build config (copies data/, runs share/build.mjs)
```

### Dashboard shortcuts

`1`–`5` jump to a sector · `←` `→` step through the archive · `t` toggles theme.
The **Share** button is in the top bar.

---

## Notes

**Reuters and AP** killed their public RSS years ago, so both route through
Google News search feeds. Those return Google redirect links rather than direct
article URLs. If that bothers you, delete the three `news.google.com` entries —
BBC, NPR, Guardian, Al Jazeera, DW and France 24 still carry wire copy.

**Cron drift.** GitHub's scheduler runs late under load, sometimes 15–20 minutes.
Hence 00:20 UTC rather than 00:30.

**Timezone.** Digest dates are IST. `fetch.py` converts explicitly rather than
relying on runner locale, which is UTC.
