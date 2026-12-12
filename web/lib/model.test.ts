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
