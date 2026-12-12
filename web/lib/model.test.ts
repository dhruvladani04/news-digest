import { describe, expect, it } from "vitest";
import { loadDigest } from "./data";
import { allStories, buildModel, finding } from "./model";
import type { Digest, RawStory } from "./types";

const dec9 = () => loadDigest("2026-12-09");
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

describe("buildModel on 9 December", () => {
  const m = buildModel(dec9());

  it("gives every sector ten story slots", () => {
    expect(m.sectors.map((s) => s.slots.length)).toEqual([10, 10, 10, 10, 10]);
    expect(m.sectors.every((s) => s.slots.every((sl) => sl.kind === "story"))).toBe(true);
  });

  it("finds the loudest story", () => {
    expect(m.loudest?.outlets).toBe(15);
    expect(m.loudest?.sector).toBe("entertainment");
  });

  it("ranks every shown story once, best score first", () => {
    const stories = allStories(m);
    expect(stories.map((s) => s.rank).sort((a, b) => a - b)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
    const best = stories.reduce((p, c) => (c.score > p.score ? c : p));
    expect(best.rank).toBe(1);
    expect(best.g).toBe(1);
    expect(Math.min(...stories.map((s) => s.g))).toBe(0);
  });

  it("reads the day's numbers from meta", () => {
    expect(m.meta).toMatchObject({ feedsOk: 65, feedsTotal: 71, fetched: 1077, commerce: 11, unique: 855, published: 175, shown: 50 });
    expect(m.meta.failedFeeds).toContain("IGN");
  });

  it("states the day's finding", () => {
    const f = finding(m);
    expect(f.startsWith("The loudest story reached 15 outlets, in Entertainment.")).toBe(true);
    expect(f).toContain("Every Frontier story came from a single outlet.");
  });
});

describe("buildModel edge cases", () => {
  it("finds the archive's loudest day, 8 December, at 28 outlets", () => {
    expect(buildModel(loadDigest("2026-12-08")).loudest?.outlets).toBe(28);
  });

  it("groups a topic's stories into one slot", () => {
    const d: Digest = clone(dec9());
    const fin = d.sectors[1];
    fin.top.slice(1, 8).forEach((s) => (s.topic = "finance-1"));
    fin.topics = [{ id: "finance-1", label: "Fed", size: 7 }];
    const sec = buildModel(d).sectors[1];
    expect(sec.slots.length).toBe(4);
    const slot = sec.slots[1];
    expect(slot.kind).toBe("topic");
    if (slot.kind !== "topic") throw new Error("not a topic");
    expect(slot.label).toBe("Fed");
    expect(slot.stories.length).toBe(7);
    expect(slot.id).toBe(slot.stories[0].id);
  });

  it("lists each outlet once, the story's own first", () => {
    const d: Digest = clone(dec9());
    const s: RawStory = d.sectors[0].top[0];
    s.also_links = [
      { source: "A", url: "https://a.example/1", title: "a" },
      { source: "A again", url: "https://a.example/1", title: "a" },
      { source: "B", url: "https://b.example/1", title: "b" },
    ];
    const story = buildModel(d).sectors[0].slots[0];
    if (story.kind !== "story") throw new Error("not a story");
    expect(story.story.links.map((l) => l.source)).toEqual([s.source, "A", "B"]);
  });

  it("gives old digests one link per story", () => {
    const m = buildModel(loadDigest("2026-08-06"));
    expect(allStories(m).every((s) => s.links.length === 1)).toBe(true);
  });

  it("handles a sector with no stories", () => {
    const d: Digest = clone(dec9());
    d.sectors[3].top = [];
    const m = buildModel(d);
    expect(m.sectors[3].slots).toEqual([]);
    expect(finding(m)).not.toContain("Frontier");
  });

  it("handles a day with no stories at all", () => {
    const d: Digest = clone(dec9());
    d.sectors.forEach((s) => (s.top = []));
    const m = buildModel(d);
    expect(m.loudest).toBeNull();
    expect(finding(m)).toBe("No stories were published for this day.");
  });

  it("makes unsafe links inert and keeps titles verbatim", () => {
    const d: Digest = clone(dec9());
    d.sectors[0].top[0].url = "javascript:alert(1)";
    d.sectors[0].top[0].title = "<b>&</b>";
    const story = buildModel(d).sectors[0].slots[0];
    if (story.kind !== "story") throw new Error("not a story");
    expect(story.story.url).toBe("#");
    expect(story.story.links[0].url).toBe("#");
    expect(story.story.title).toBe("<b>&</b>");
  });
});

describe("buildModel, review follow-ups", () => {
  it("keeps every story of a topic when top holds more than ten (the pipeline's shape)", () => {
    const d: Digest = clone(dec9());
    const fin = d.sectors[1];
    // 16 stories: a 7-story topic at slot 1 plus 9 single slots
    fin.top = [...fin.top, ...fin.more.slice(0, 6)];
    fin.top.slice(1, 8).forEach((s) => (s.topic = "finance-1"));
    fin.topics = [{ id: "finance-1", label: "Fed", size: 7 }];
    const m = buildModel(d);
    const sec = m.sectors[1];
    expect(fin.top.length).toBe(16);
    expect(sec.slots.length).toBe(10);
    expect(sec.slots[2].id).toBe("finance-8");
    expect(sec.slots.flatMap((s) => (s.kind === "story" ? [s.story] : s.stories)).length).toBe(16);
    expect(allStories(m).map((s) => s.rank).sort((a, b) => a - b)).toEqual(Array.from({ length: 56 }, (_, i) => i + 1));
  });

  it("groups topic members that are not next to each other, and ignores unknown topic ids", () => {
    const d: Digest = clone(dec9());
    const fin = d.sectors[1];
    [1, 4, 6].forEach((i) => (fin.top[i].topic = "finance-1"));
    fin.top[8].topic = "finance-9"; // not listed in topics
    fin.topics = [{ id: "finance-1", label: "Fed", size: 3 }];
    const sec = buildModel(d).sectors[1];
    expect(sec.slots.length).toBe(8);
    const t = sec.slots[1];
    expect(t.kind === "topic" && t.stories.map((s) => s.id)).toEqual(["finance-1", "finance-4", "finance-6"]);
    expect(sec.slots.some((s) => s.kind === "story" && s.id === "finance-8")).toBe(true);
  });

  it("drops a sector it does not know, so ids stay unique", () => {
    const d: Digest = clone(dec9());
    d.sectors[4].id = "sports";
    const m = buildModel(d);
    expect(m.sectors.map((s) => s.id)).toEqual(["ai_tech", "finance", "geopolitics", "frontier"]);
    const ids = allStories(m).map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("does not list the story's own article twice", () => {
    const d: Digest = clone(dec9());
    const s = d.sectors[0].top[0];
    s.also_links = [{ source: "Sister feed", url: s.url, title: s.title }];
    const slot = buildModel(d).sectors[0].slots[0];
    expect(slot.kind === "story" && slot.story.links.length).toBe(1);
  });

  it("spaces g evenly between the best and the worst rank", () => {
    const stories = allStories(buildModel(dec9()));
    const r11 = stories.find((s) => s.rank === 11)!;
    expect(r11.g).toBeCloseTo(1 - 10 / 49, 10);
  });

  it("names the loudest story's slot", () => {
    const d: Digest = clone(dec9());
    const ent = d.sectors[4];
    const loudIdx = ent.top.findIndex((s) => s.corroboration === 15);
    ent.top[loudIdx - 1 >= 0 ? loudIdx - 1 : loudIdx + 1].topic = "entertainment-1";
    ent.top[loudIdx].topic = "entertainment-1";
    ent.topics = [{ id: "entertainment-1", label: "Batman", size: 2 }];
    const m = buildModel(d);
    const slot = m.sectors[4].slots.find((s) => s.id === m.loudestSlot)!;
    expect(slot.kind).toBe("topic");
    expect(buildModel(dec9()).loudestSlot).toBe(buildModel(dec9()).loudest!.id);
  });

  it("lists three single-outlet sectors as A, B and C", () => {
    const d: Digest = clone(dec9());
    [1, 2, 3].forEach((i) => d.sectors[i].top.forEach((s) => (s.corroboration = 1)));
    expect(finding(buildModel(d))).toContain("Every Finance, Geopolitics and Frontier story came from a single outlet.");
  });
});

describe("outlets without a link", () => {
  it("lists outlets the pipeline counted but kept no link for", () => {
    const d: Digest = clone(dec9());
    const s = d.sectors[0].top[0];
    s.also_in = ["A", "B", "C"];
    s.also_links = [{ source: "A", url: "https://a.example/1", title: "a" }];
    const slot = buildModel(d).sectors[0].slots[0];
    expect(slot.kind === "story" && slot.story.unlinked).toEqual(["B", "C"]);
  });

  it("an old digest's outlets are all unlinked except the story's own", () => {
    const m = buildModel(loadDigest("2026-08-06"));
    const multi = allStories(m).find((s) => s.outlets > 1)!;
    expect(multi.unlinked.length).toBe(multi.outlets - 1);
  });
});
