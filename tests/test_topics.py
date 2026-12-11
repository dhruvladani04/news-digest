"""
Topic grouping: several different stories about one subject share one
headline slot instead of filling the top 10.

Headlines are real ones from the data/ archive. Tests that need the
embedding model are skipped if it cannot be loaded.
"""

import json
from datetime import datetime
from pathlib import Path

import numpy as np
import pytest

import rank as R
from conftest import make_item

DATA = Path(__file__).resolve().parent.parent / "data"


def archived_day(date):
    """Every stored story of a day, re-deduped and re-ranked like a live run."""
    return json.loads((DATA / f"{date}.json").read_text(encoding="utf-8"))


def ranked_sector(day, sector_id, embedder):
    sec = next(s for s in day["sectors"] if s["id"] == sector_id)
    items = []
    for it in sec["top"] + sec["more"]:
        it = dict(it, also_in=list(it.get("also_in") or []))
        it.pop("topic", None)
        it["_tokens"] = R.title_tokens(it["title"])
        items.append(it)
    vecs = embedder.encode([i["title"] for i in items])
    return R.score_all(R.dedupe(items, vecs), datetime.fromisoformat(day["generated_at"]))


def day_share(day):
    return R.word_share([R.title_tokens(i["title"])
                         for s in day["sectors"] for i in s["top"] + s["more"]])


def slots_of(top):
    """Top list -> slots: a run of one topic's members is one slot."""
    out = []
    for it in top:
        if it.get("topic") and out and out[-1][0].get("topic") == it["topic"]:
            out[-1].append(it)
        else:
            out.append([it])
    return out


# ------------------------------------------------------------------- labels

def test_label_is_the_shared_phrase_in_its_own_spelling():
    titles = [
        "Fed raises rates, sees more hikes coming",
        "US stocks fall after US Fed rate hike",
        "Investors brace as Fed signals more rate hikes",
        "Dollar jumps after hawkish rate hike",
        "Here is how the latest rate hike will impact your money",
    ]
    members = [make_item(t, sector="finance") for t in titles]
    assert R.topic_label(members, R._stem("hike")) == "Rate hike"


def test_label_keeps_a_names_capitals():
    titles = [
        "James Gunn’s DC Studios reportedly derailed The Batman plans",
        "Corenswet reveals why James Gunn felt relieved to leave",
        "What happens to Peacemaker now that James Gunn has left",
    ]
    members = [make_item(t) for t in titles]
    assert R.topic_label(members, R._stem("james")) == "James Gunn"


def test_label_is_one_word_when_no_phrase_is_shared():
    titles = [
        "Gold trades steady as investors await Fed rate decision",
        "Global stocks steady ahead of Fed, AI jitters persist",
        "Rupee ends flat with focus turning to Fed decision",
    ]
    members = [make_item(t, sector="finance") for t in titles]
    assert R.topic_label(members, "fed") == "Fed"


def test_label_keeps_hyphenated_names_whole():
    k_pop = [make_item(t) for t in ["BTS returns as K-pop sales surge",
                                    "K-pop agencies face tax probe",
                                    "Why K-pop tours sell out in hours"]]
    assert R.topic_label(k_pop, "pop") == "K-pop"
    spider = [make_item(t, sector="finance") for t in ["Sony bets on Spider-Man games",
                                                       "Spider-Man sales lift Sony",
                                                       "Sony's Spider-Man unit grows"]]
    assert R.topic_label(spider, "spider") == "Spider-Man"


def test_label_keeps_the_small_words_inside_a_name():
    films = [make_item(t) for t in ["'Spider-Man: Brand New Day' hits $2 billion",
                                    "Brand New Day closes in on Top Gun: Maverick",
                                    "Why Brand New Day made more than Superman"]]
    assert R.topic_label(films, "brand") == "Brand New Day"


def test_label_keeps_apostrophes_and_does_not_shout():
    ipo = [make_item(t) for t in ["Five details from Anthropic’s IPO filing",
                                  "Anthropic’s IPO values it at $300B",
                                  "What Anthropic’s IPO means for OpenAI"]]
    assert R.topic_label(ipo, "anthropic") == "Anthropic’s IPO"
    loud = [make_item(t) for t in ["DOOMSDAY POPCORN BUCKET REVEALED",
                                   "Doomsday merch shows Doom's base",
                                   "Doomsday runtime update"]]
    assert R.topic_label(loud, "doomsday") == "Doomsday"
    acronym = [make_item(t, sector="finance") for t in ["RBI holds rates", "RBI policy today",
                                                        "Rupee steady before RBI"]]
    assert R.topic_label(acronym, "rbi") == "RBI"


def test_headline_verbs_do_not_make_a_topic():
    """'Reveals' is how entertainment headlines are written, not a subject."""
    ranked = toy_entertainment([
        "Mister Miracle series reveals first look at Darkseid",
        "Studio reveals new look at two heroes",
        "Smallville star reveals revival talks",
        "Netflix reveals first details on new series",
        "Director reveals runtime after test screening",
    ])
    _, _, topics = R.select_slots(ranked, 4, {}, prefix="entertainment")
    assert topics == []


def test_word_share_counts_headlines_not_repeats():
    share = R.word_share([frozenset({"fed", "rate"}), frozenset({"fed"}),
                          frozenset({"gold"}), frozenset({"oil"})])
    assert share["fed"] == 0.5 and share["gold"] == 0.25


# ------------------------------------------------------------- slot filling

def unit(v):
    v = np.asarray(v, dtype="float32")
    return v / np.linalg.norm(v)


FED = ["Gold waits for the Fed", "Stocks slip before Fed", "Rupee flat ahead of Fed",
       "Dollar firm as Fed looms", "Bonds steady on Fed eve"]
OTHER = ["Oil rises on supply cut", "Spotify trims jobs", "Lululemon drops footwear",
         "Copper hits record", "Airline orders jets", "Retailer misses forecast",
         "Telecom merger approved", "Bank fined for lapses"]


def toy_ranked():
    """Five different stories on one subject -- each pair as close as real
    same-topic headlines (~0.42), well under the near-duplicate bar -- ranked
    among eight unrelated stories."""
    dims = 1 + len(FED) + len(OTHER)
    fed = []
    for k, t in enumerate(FED):
        it = make_item(t, sector="finance")
        v = np.zeros(dims, dtype="float32")
        v[0], v[1 + k] = 0.65, 0.76
        it["_vec"] = unit(v)
        fed.append(it)
    others = []
    for k, t in enumerate(OTHER):
        it = make_item(t, sector="finance")
        v = np.zeros(dims, dtype="float32")
        v[1 + len(FED) + k] = 1.0
        it["_vec"] = unit(v)
        others.append(it)
    ranked = [fed[0], others[0], fed[1], fed[2], others[1], fed[3],
              others[2], others[3], fed[4], others[4], others[5], others[6], others[7]]
    for i, it in enumerate(ranked):
        it["score"] = 100 - i
    return ranked


def test_a_topic_takes_one_slot_and_keeps_all_its_stories():
    ranked = toy_ranked()
    top, rest, topics = R.select_slots(ranked, 4, {}, prefix="finance")
    slots = slots_of(top)
    assert len(slots) == 4
    assert len(topics) == 1 and topics[0]["size"] == 5
    fed = [s for s in slots if len(s) > 1]
    assert len(fed) == 1 and len(fed[0]) == 5
    assert slots[0] is fed[0], "the topic sits where its best story ranked"
    assert [i["score"] for i in fed[0]] == sorted((i["score"] for i in fed[0]), reverse=True)


def test_a_subject_that_is_not_crowding_the_top_stays_as_single_stories():
    """Topics fix pile-ups. With 3 slots, only 2 of the 5 Fed stories would
    have been shown, so nothing is crowded out and nothing is grouped."""
    ranked = toy_ranked()
    top, _, topics = R.select_slots(ranked, 3, {}, prefix="finance")
    assert topics == []
    assert [i["title"] for i in top] == [FED[0], OTHER[0], FED[1]]


def toy_entertainment(titles):
    ranked = toy_ranked()
    for it, t in zip([i for i in ranked if i["title"] in FED], titles):
        it.update(title=t, sector="entertainment", _tokens=R.title_tokens(t))
    for it in ranked:
        it["sector"] = "entertainment"
    return ranked


def test_franchise_names_do_not_make_an_entertainment_topic():
    """Marvel and DC are weighted to the top of Entertainment on purpose; a
    run of different James Gunn stories stays as separate headlines."""
    ranked = toy_entertainment([
        "James Gunn confirms Blue Beetle's status",
        "James Gunn isn't sure why his project is compared to She-Hulk",
        "James Gunn on Peacemaker season 3 character",
        "James Gunn reveals a truth about Green Lantern",
        "James Gunn slams the door on Batman rumors",
    ])
    top, _, topics = R.select_slots(ranked, 4, {}, prefix="entertainment")
    assert topics == []
    assert len(top) == 4


def test_one_film_can_still_be_an_entertainment_topic():
    ranked = toy_entertainment([
        "Avengers: Doomsday test screening reactions praise Downey",
        "Marvel removed Steve Rogers from a Doomsday trailer scene",
        "The new Doomsday trailer could drop next month",
        "Everything to know about Doomsday",
        "Doomsday cast takes a global tour",
    ])
    _, _, topics = R.select_slots(ranked, 4, {}, prefix="entertainment")
    assert [t["label"] for t in topics] == ["Doomsday"]


def test_franchise_names_still_make_topics_in_other_sectors():
    """'Marvel' is a sector word only in Entertainment. Elsewhere, a pile-up
    of Disney-Marvel deal stories is a topic like any other."""
    ranked = toy_ranked()
    titles = ["Disney weighs Marvel spin-off", "Marvel unit valued at $40B",
              "Investors cheer Marvel split", "Marvel CFO named", "Marvel bonds rally"]
    for it, t in zip([i for i in ranked if i["title"] in FED], titles):
        it.update(title=t, _tokens=R.title_tokens(t))
    _, _, topics = R.select_slots(ranked, 4, {}, prefix="finance")
    assert [t["label"] for t in topics] == ["Marvel"]


def test_nothing_is_dropped_by_grouping():
    ranked = toy_ranked()
    top, rest, _ = R.select_slots(ranked, 4, {})
    assert sorted(id(i) for i in top + rest) == sorted(id(i) for i in ranked)


def test_topic_members_are_tagged_and_described():
    ranked = toy_ranked()
    top, _, topics = R.select_slots(ranked, 4, {}, prefix="finance")
    t = topics[0]
    assert t == {"id": "finance-1", "label": "Fed", "size": 5}
    assert [i["title"] for i in top if i.get("topic") == "finance-1"] == FED
    assert all("topic" not in i for i in top if i["title"] in OTHER)


def test_without_embeddings_slots_are_plain_stories():
    ranked = toy_ranked()
    for it in ranked:
        del it["_vec"]
    top, rest, topics = R.select_slots(ranked, 4, {})
    plain_top, plain_rest = R.select_top(ranked, 4)
    assert topics == [] and top == plain_top and rest == plain_rest


def test_a_word_common_across_the_day_cannot_hold_a_topic_together():
    ranked = toy_ranked()
    # the day's share of headlines with "fed" is above the cap
    top, _, topics = R.select_slots(ranked, 4, {"fed": 0.30})
    assert topics == []
    assert len(top) == 4


# -------------------------------------------------------- with embeddings

def test_9_dec_finance_fed_pile_up_becomes_one_topic(embedder):
    """9 Dec 2026: seven of Finance's ten headline slots were markets waiting
    for the Fed."""
    day = archived_day("2026-12-09")
    ranked = ranked_sector(day, "finance", embedder)
    top, rest, topics = R.select_slots(ranked, 10, day_share(day), prefix="finance")
    slots = slots_of(top)
    assert len(slots) == 10

    fed = next(t for t in topics if t["label"] == "Fed")
    members = [i["title"] for i in top if i.get("topic") == fed["id"]]
    assert fed["size"] == len(members) >= 8, members
    # carries the word but sat below the cut: pulled in by the second pass
    assert any("India bonds bolted" in m for m in members), members
    # different news, same morning
    assert not any("Houthi" in m or "Spotify" in m for m in members)
    single = [s[0]["title"] for s in slots if len(s) == 1]
    assert any("Houthi" in t for t in single) and any("Spotify" in t for t in single)


def test_9_dec_doomsday_topic_leaves_out_the_godzilla_trailer(embedder):
    """The Godzilla trailer clusters with the Doomsday stories on wording
    alone; it does not say "Doomsday" and is not close enough to stay."""
    day = archived_day("2026-12-09")
    pool = R.distinct_stories(ranked_sector(day, "entertainment", embedder))[:R.TOPIC_POOL]
    topics = R.find_topics(pool, day_share(day))
    doomsday = next(t for t in topics if t.anchor == "doomsday")
    titles = [m["title"] for m in doomsday]
    assert len(titles) >= 3
    assert not any("Godzilla" in t for t in titles), titles


def test_unrelated_trailers_are_not_a_topic(embedder):
    """Embeddings put 'X releases trailer' headlines together whatever X is;
    'trailer' says what kind of article it is, not what it is about."""
    day = archived_day("2026-12-09")
    ranked = ranked_sector(day, "entertainment", embedder)
    top, rest, topics = R.select_slots(ranked, 10, day_share(day), prefix="entertainment")
    for t in topics:
        assert t["label"].lower() not in {"trailer", "teaser", "first teaser"}
    sonic = next(i for i in top + rest if "Sonic The Hedgehog 4" in i["title"])
    simpsons = next(i for i in top + rest if "Simpsons Movie 2" in i["title"])
    assert not (sonic.get("topic") and sonic.get("topic") == simpsons.get("topic"))


def test_10_dec_rate_hike_topic_is_named_by_its_phrase(embedder):
    """10 Dec 2026, the day after: the Fed raised rates and eleven Finance
    stories followed it."""
    day = archived_day("2026-12-10")
    _, _, topics = R.select_slots(ranked_sector(day, "finance", embedder), 10,
                                  day_share(day), prefix="finance")
    assert [t["label"] for t in topics if t["size"] >= 5] == ["Rate hike"], topics


# ------------------------------------------------------------ digest output

def test_the_digest_records_topics_for_the_dashboard(embedder):
    """fetch.rank_sectors writes each sector's topics and tags their stories,
    and nothing internal (_vec, _tokens) leaks into the JSON."""
    from fetch import rank_sectors
    day = archived_day("2026-12-09")
    items = []
    for sec in day["sectors"]:
        for it in sec["top"] + sec["more"]:
            it = {k: v for k, v in it.items() if k not in ("topic", "score", "corroboration", "tags")}
            it["also_in"] = list(it.get("also_in") or [])
            it["_tokens"] = R.title_tokens(it["title"])
            items.append(it)

    sectors, kept = rank_sectors(items, embedder, datetime.fromisoformat(day["generated_at"]))

    finance = next(s for s in sectors if s["id"] == "finance")
    fed = next(t for t in finance["topics"] if t["label"] == "Fed")
    tagged = [i for i in finance["top"] if i.get("topic") == fed["id"]]
    assert len(tagged) == fed["size"] >= 8
    assert len(slots_of(finance["top"])) == 10
    assert all("topic" not in i for i in finance["more"])
    assert all(isinstance(s["topics"], list) for s in sectors)
    text = json.dumps(sectors, ensure_ascii=False)
    assert '"_vec"' not in text and '"_tokens"' not in text
    assert kept == sum(len(s["top"]) + len(s["more"]) for s in sectors)
