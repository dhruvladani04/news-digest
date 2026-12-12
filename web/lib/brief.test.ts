import { describe, expect, it } from "vitest";
import { loadDigest } from "./data";
import { buildModel } from "./model";
import { STOP_MS, briefStops } from "./brief";

const dec9 = buildModel(loadDigest("2026-12-09"));

describe("briefStops", () => {
  it("starts with the day's loudest story, the 15-outlet Entertainment one", () => {
    const stops = briefStops(dec9);
    expect(stops[0]).toBe(dec9.loudestSlot);
    expect(stops[0]).toMatch(/^entertainment-/);
  });

  it("has five distinct slots, loudest first", () => {
    const stops = briefStops(dec9);
    expect(stops.length).toBe(5);
    expect(new Set(stops).size).toBe(5);
    const outlets = stops.map((id) => dec9.sectors.flatMap((s) => s.slots).find((sl) => sl.id === id)!).map((sl) => (sl.kind === "story" ? sl.story.outlets : 0));
    expect([...outlets].sort((a, b) => b - a)).toEqual(outlets);
  });

  it("gives as many stops as a small day has stories", () => {
    const d = loadDigest("2026-12-09");
    d.sectors.forEach((s, i) => { s.top = i === 0 ? s.top.slice(0, 3) : []; s.more = []; });
    expect(briefStops(buildModel(d)).length).toBe(3);
  });

  it("counts a topic as its best story", () => {
    const d = loadDigest("2026-12-09");
    const en = d.sectors.find((s) => s.id === "entertainment")!;
    const loud = en.top.findIndex((x) => x.corroboration === 15);
    en.top[loud].topic = "en-t";
    en.top[(loud + 1) % en.top.length].topic = "en-t";
    en.topics = [{ id: "en-t", label: "Batman", size: 2 }];
    const m = buildModel(d);
    const stops = briefStops(m);
    const first = m.sectors.flatMap((s) => s.slots).find((sl) => sl.id === stops[0])!;
    expect(first.kind).toBe("topic");
  });

  it("stays 8 seconds on each stop", () => expect(STOP_MS).toBe(8000));
});
