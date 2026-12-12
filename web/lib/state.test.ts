import { describe, expect, it } from "vitest";
import { loadDigest } from "./data";
import { buildModel } from "./model";
import { initialState, reducer, type State } from "./state";

const dec9 = buildModel(loadDigest("2026-12-09"));
const dec10 = buildModel(loadDigest("2026-12-10"));
const base = (): State => initialState(dec9, ["2026-12-10", "2026-12-09"]);
const stops = ["a", "b", "c", "d", "e"];

describe("reducer", () => {
  it("selecting pins a slot and clears the hover", () => {
    const s = reducer({ ...base(), hovered: "x" }, { type: "select", id: "finance-0", via: "row" });
    expect(s.pinned).toBe("finance-0");
    expect(s.hovered).toBeNull();
  });

  it("selecting nothing clears the pin", () => {
    const s = reducer({ ...base(), pinned: "finance-0" }, { type: "select", id: null, via: "key" });
    expect(s.pinned).toBeNull();
  });

  it("hover sets and clears the hovered slot", () => {
    const s = reducer(base(), { type: "hover", id: "ai_tech-2" });
    expect(s.hovered).toBe("ai_tech-2");
    expect(reducer(s, { type: "hover", id: null }).hovered).toBeNull();
  });

  it("theme switches between sunrise and night", () => {
    const s = reducer(base(), { type: "theme" });
    expect(s.theme).toBe("night");
    expect(reducer(s, { type: "theme" }).theme).toBe("sunrise");
    expect(reducer(base(), { type: "theme", to: "night" }).theme).toBe("night");
  });

  it("a new day replaces the model and clears selection, briefing and errors", () => {
    const busy: State = { ...base(), pinned: "x", hovered: "y", brief: { stops, i: 2, paused: false }, error: "boom", loading: "2026-12-10" };
    const s = reducer(busy, { type: "day", model: dec10 });
    expect(s.model.date).toBe("2026-12-10");
    expect([s.pinned, s.hovered, s.brief, s.error, s.loading]).toEqual([null, null, null, null, null]);
  });

  it("loading and error are tracked", () => {
    const s = reducer(base(), { type: "loading", date: "2026-12-08" });
    expect(s.loading).toBe("2026-12-08");
    const e = reducer(s, { type: "error", message: "Couldn't load 8 December" });
    expect(e.error).toBe("Couldn't load 8 December");
    expect(e.loading).toBeNull();
  });

  it("the briefing steps through its stops and ends after the last", () => {
    let s = reducer(base(), { type: "brief", op: "start", stops });
    expect(s.brief).toEqual({ stops, i: 0, paused: false });
    s = reducer(s, { type: "brief", op: "next" });
    expect(s.brief?.i).toBe(1);
    s = reducer(s, { type: "brief", op: "pause" });
    expect(s.brief?.paused).toBe(true);
    s = reducer(s, { type: "brief", op: "resume" });
    expect(s.brief?.paused).toBe(false);
    for (let k = 0; k < 3; k++) s = reducer(s, { type: "brief", op: "next" });
    expect(s.brief?.i).toBe(4);
    expect(reducer(s, { type: "brief", op: "next" }).brief).toBeNull();
    expect(reducer(s, { type: "brief", op: "stop" }).brief).toBeNull();
  });

  it("a briefing pins its current stop", () => {
    const s = reducer(reducer(base(), { type: "brief", op: "start", stops }), { type: "brief", op: "next" });
    expect(s.pinned).toBe("b");
  });
});

describe("reducer: the reader and the briefing", () => {
  const playing = () => reducer(base(), { type: "brief", op: "start", stops });

  it("selecting a story ends the briefing", () => {
    const s = reducer(playing(), { type: "select", id: "finance-3", via: "click" });
    expect(s.brief).toBeNull();
    expect(s.pinned).toBe("finance-3");
  });

  it("hovering is ignored while the briefing plays", () => {
    const s = playing();
    expect(reducer(s, { type: "hover", id: "finance-3" })).toBe(s);
  });

  it("stopping the briefing clears its selection", () => {
    expect(reducer(playing(), { type: "brief", op: "stop" }).pinned).toBeNull();
  });

  it("finishing the briefing clears its selection", () => {
    let s = playing();
    for (let k = 0; k < 5; k++) s = reducer(s, { type: "brief", op: "next" });
    expect(s.brief).toBeNull();
    expect(s.pinned).toBeNull();
  });
});
