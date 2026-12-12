"""
Dedupe and ranking tests. Headlines are real ones from the data/ archive.

Tests that need the embedding model are skipped if it cannot be loaded; the
rest cover the word-overlap fallback and the helpers.
"""

import json
from datetime import datetime
from pathlib import Path

import rank as R
from conftest import make_item
from fetch import tidy_summary

DATA = Path(__file__).resolve().parent.parent / "data"
NOW = datetime.fromisoformat("2026-12-07T14:04:00+05:30")

CORENSWET = [
    ("David Corenswet on His Future as Superman After James Gunn’s DC Studios Exit: “I’m the Last One to Find Out”", "The Hollywood Reporter", 1),
    ("\"I will responsibly accept the call...\": David Corenswet breaks silence on his future as Superman after James Gunn's DC exit", "Big News Network.com", 3),
    ("David Corenswet Speaks to His Future as Superman After James Gunn & Peter Safran’s DC Studios’ Exit", "Just Jared", 3),
    ("Superman Actor David Corenswet Reacts To James Gunn's DC Studios Exit", "SlashFilm", 2),
    ("David Corenswet is uncertain about his Superman future after James Gunn's DC exit", "Film-News.co.uk", 3),
    ("David Corenswet Says He Doesn’t Know What His Future Holds as Superman", "TheWrap", 2),
]
OTHER_ENTERTAINMENT = [
    ("‘Spider-Man: Beyond the Spider-Verse’ Trailer Sees Miles Morales In the Wrong Universe Trying to Save His Father", "Hollywood Reporter", 1),
    ("Before Marvel And DC, James Gunn Made This R-Rated Superhero Movie With Rainn Wilson", "SlashFilm", 2),
    ("China Box Office: DC’s ‘Clayface’ Takes Top Spot Ahead of Disney’s ‘Hexed’ in Sluggish Market", "Variety", 1),
    ("Jeremy Latcham Takes Charge of DC Studios After $5.8 Billion in Marvel Hits", "Observer", 2),
]


def items_from(rows, sector="entertainment"):
    return [make_item(t, source=s, tier=tier, sector=sector) for t, s, tier in rows]


def run(items, embedder=None):
    vecs = embedder.encode([i["title"] for i in items]) if embedder else None
    return R.score_all(R.dedupe(items, vecs), NOW)


# ------------------------------------------------------------------- helpers

def test_tokens_keep_short_names_and_drop_numbers():
    toks = R.title_tokens("DC's AI chief: UK sets ₹12-13 IPO price band")
    assert {"dc", "ai", "uk"} <= toks
    assert "12" not in toks and "13" not in toks


def test_curly_and_straight_possessives_give_the_same_word():
    """'Google’s' (curly apostrophe, as most feeds write it) used to become
    'googl', so it never matched 'Google' in another headline."""
    assert R.title_tokens("I wore Google’s new AI glasses") \
        == R.title_tokens("I wore Google's new AI glasses")
    assert "google" in R.title_tokens("I wore Google’s new AI glasses")


def test_outlet_aliases_collapse_spellings():
    assert R.outlet_key("The Hollywood Reporter") == R.outlet_key("Hollywood Reporter")
    assert R.outlet_key("/Film") == R.outlet_key("SlashFilm")
    assert R.outlet_key("Big News Network.com") == R.outlet_key("Big News Network")
    assert R.outlet_key("Reuters") != R.outlet_key("AP News")


def test_templated_headlines_are_not_the_same_story():
    a = R.title_tokens("2026 U.S. Senate Election Results")
    b = R.title_tokens("2026 U.S. House Election Results")
    c = R.title_tokens("2026 Kansas Midterm Election Results")
    assert R.templated_pair(a, b) and R.templated_pair(b, c)
    assert not R.templated_pair(R.title_tokens(CORENSWET[0][0]), R.title_tokens(CORENSWET[4][0]))


def test_commerce_filter():
    for t in ["Shark Promo Codes for November 2026",
              "Wayfair Coupons: Up to 80% Off October 2026",
              "Yeti Coolers Are up to 30% Off for Black Friday (2026)",
              "The Best Black Friday MacBook Deals Take Up to $300 Off",
              "Sony’s 1000XM4C headphones are a Black Friday bargain at $198"]:
        assert R.is_commerce(t), t
    for t in ["US Black Friday online sales to cross $13 billion, Adobe says",
              "Nvidia shares soar 31% as Jensen Huang's return sparks Wall Street rally",
              "Gold drops more than 2% on US rate-hike bets"]:
        assert not R.is_commerce(t), t


def test_dc_tag_only_means_comics_outside_entertainment_when_explicit():
    dc_arch = "Trump reportedly used TikTok settlement to fund DC arch and ballroom projects"
    assert "DC" not in R.franchise_tags(dc_arch, "ai_tech")
    assert "DC" in R.franchise_tags("DC Studios names new boss", "ai_tech")
    assert "DC" in R.franchise_tags("DC's Clayface tops box office", "entertainment")


def test_tidy_summary():
    hn = ("Article URL: https://twitter.com/x/status/1 Comments URL: "
          "https://news.ycombinator.com/item?id=1 Points: 364 # Comments: 95")
    assert tidy_summary("Claude now burns your own tokens", hn, "Hacker News", "Hacker News") \
        == "364 points · 95 comments on Hacker News"
    title = "James Gunn, Peter Safran out at DC Studios, Marvel veteran takes over"
    assert tidy_summary(title, title + " Yahoo", "Yahoo", "Google News Ent") == ""
    real = "The actor says he's \"the last one to find out\" about conversations."
    assert tidy_summary("David Corenswet Says He Doesn’t Know", real, "TheWrap", "TheWrap") == real


def test_same_outlet_under_two_names_counts_once():
    a = make_item(CORENSWET[0][0], source="The Hollywood Reporter", tier=1,
                  url="https://hollywoodreporter.com/corenswet")
    b = make_item(CORENSWET[0][0], source="Hollywood Reporter", tier=1,
                  url="https://hollywoodreporter.com/corenswet?utm_source=gn")
    out = run([a, b])
    assert len(out) == 1 and out[0]["also_in"] == [] and out[0]["corroboration"] == 1
    assert out[0]["also_links"] == []


def test_merged_outlets_keep_their_own_links():
    """The dashboard lets a reader pick which outlet's article to open, so each
    merged outlet keeps its own URL and headline."""
    title = "James Gunn and Peter Safran Exit DC Studios, With Former Marvel Executive Taking Over"
    face = make_item(title, source="Variety", tier=1, url="https://variety.com/gunn")
    a = make_item(title, source="Deadline", tier=2, url="https://deadline.com/gunn")
    b = make_item(title + " (Updated)", source="The Hollywood Reporter", tier=2,
                  url="https://hollywoodreporter.com/gunn")
    dup = make_item(title, source="Hollywood Reporter", tier=3,
                    url="https://news.google.com/rss/articles/xyz")
    out = run([face, a, b, dup])
    assert len(out) == 1
    story = out[0]
    assert story["source"] == "Variety" and story["url"] == "https://variety.com/gunn"
    links = {l["source"]: l for l in story["also_links"]}
    assert set(links) == {"Deadline", "The Hollywood Reporter"}   # THR counted once
    assert links["Deadline"]["url"] == "https://deadline.com/gunn"
    assert links["The Hollywood Reporter"]["title"].endswith("(Updated)")
    assert [l["source"] for l in story["also_links"]] == story["also_in"]


def test_outlets_known_only_by_name_have_no_link():
    """Replayed archive items carry also_in names without URLs; those stay in
    also_in (they count as corroboration) but get no link."""
    item = make_item("Wall Street begins 23-hour trading", source="Reuters", tier=1)
    item["also_in"] = ["Economic Times"]
    out = run([item])
    assert out[0]["also_in"] == ["Economic Times"] and out[0]["also_links"] == []


# --------------------------------------------------------- with embeddings

def test_corenswet_collapses_to_one_story(embedder):
    out = run(items_from(CORENSWET + OTHER_ENTERTAINMENT), embedder)
    corenswet = [s for s in out if "Corenswet" in s["title"]]
    assert len(corenswet) == 1
    assert corenswet[0]["corroboration"] == len(CORENSWET)
    assert len(out) == 1 + len(OTHER_ENTERTAINMENT)


def test_cluster_face_is_best_tier(embedder):
    out = run(items_from(CORENSWET), embedder)
    assert out[0]["source"] == "The Hollywood Reporter"


def test_template_and_different_subject_not_merged(embedder):
    rows = [
        ("Fibe Sets ₹170–₹179 IPO Price Band, Eyes ₹6,800 Cr Valuation", "Inc42", 2),
        ("OYO Parent PRISM Sets ₹12-13 IPO Price Band, Eyes ₹23,000 Cr Valuation", "Inc42", 2),
        ("2026 U.S. Senate Election Results", "NYT", 1),
        ("2026 U.S. House Election Results", "NYT", 1),
        ("How to improve your audio quality on Apple CarPlay", "The Verge", 2),
        ("How to improve your audio quality on Android Auto", "The Verge", 2),
    ]
    assert len(run(items_from(rows, "frontier"), embedder)) == len(rows)


def test_reworded_duplicates_merge(embedder):
    rows = [
        ("TikTok will pay $400 million to settle DOJ child privacy lawsuit", "The Verge", 2),
        ("TikTok reaches $400M settlement over children’s privacy lawsuit", "TechCrunch", 2),
        ("Zimbabwean boat accident death toll rises to 68 as more bodies recovered", "AP News", 1),
        ("Death toll in Zimbabwe ferry capsizing rises to 68: police", "Reuters", 1),
        ("US stocks begin 23-hour trading in new era for Wall Street", "Reuters", 1),
        ("Wall Street begins 23-hour trading", "Economic Times", 2),
    ]
    assert len(run(items_from(rows, "geopolitics"), embedder)) == 3


def test_top_slots_skip_other_angles_on_one_event(embedder):
    rows = [
        ("Partial results from Israel's contentious election show no clear winner", "AP News", 1),
        ("Explainer: What's at stake for Trump in Israel's deadlocked election?", "Reuters", 1),
        ("Israel's election deadlock is a sign of the country's deep divisions", "BBC World", 1),
        ("Putin seeks to expand ties with African countries at Russia-Africa summit", "AP News", 1),
        ("UN condemns US economic embargo of Cuba", "AP News", 1),
    ]
    ranked = run(items_from(rows, "geopolitics"), embedder)
    top, rest = R.select_top(ranked, 3)
    israel = [t for t in top if "Israel" in t["title"]]
    assert len(israel) == 1
    assert len(top) + len(rest) == len(ranked)          # nothing is dropped


def test_archived_worst_day_now_has_one_card_for_the_dc_shakeup(embedder):
    """10 Nov 2026: all ten Entertainment cards were the Gunn/Safran exit."""
    day = json.loads((DATA / "2026-11-10.json").read_text(encoding="utf-8"))
    sec = next(s for s in day["sectors"] if s["id"] == "entertainment")
    items = []
    for it in sec["top"] + sec["more"]:
        it = dict(it, also_in=list(it.get("also_in") or []))
        it["_tokens"] = R.title_tokens(it["title"])
        items.append(it)
    vecs = embedder.encode([i["title"] for i in items])
    ranked = R.score_all(R.dedupe(items, vecs), datetime.fromisoformat(day["generated_at"]))
    top, _ = R.select_top(ranked, 10)
    exit_cards = [t for t in top
                  if ("Gunn" in t["title"] and "Safran" in t["title"]
                      and any(w in t["title"].lower() for w in ("out", "exit", "step", "replac", "ouster")))]
    assert len(exit_cards) <= 2, [t["title"] for t in exit_cards]
    assert top[0]["corroboration"] >= 10


# ------------------------------------------------------------- no embeddings

def test_word_only_fallback_still_merges_close_rewrites():
    rows = [
        ("James Gunn and Peter Safran step down from DC Studios leadership as Marvel veteran Jeremy Latcham takes over", "The Hindu", 2),
        ("James Gunn and Peter Safran Exit DC Studios, With Former Marvel Executive Taking Over", "Substack", 3),
        ("Fibe Sets ₹170–₹179 IPO Price Band, Eyes ₹6,800 Cr Valuation", "Inc42", 2),
    ]
    out = run(items_from(rows))
    assert len(out) == 2
